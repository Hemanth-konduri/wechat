import { Request, Response, Router } from "express";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withUserTx } from "../db";
import {
  auditLog,
  identityKeys,
  oneTimePrekeys,
  signedPrekeys,
  users,
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import { hashIp } from "../utils/crypto";
import { usernameSchema } from "../utils/validation";

const keysRouter = Router();

const base64BytesSchema = (minBytes: number, maxBytes: number) =>
  z
    .string()
    .min(1)
    .refine((val) => {
      try {
        const buf = Buffer.from(val, "base64");
        return buf.length >= minBytes && buf.length <= maxBytes;
      } catch {
        return false;
      }
    }, `Expected base64 payload of ${minBytes}-${maxBytes} bytes`);

const publishBundleSchema = z.object({
  identityPub: base64BytesSchema(32, 128),
  fingerprint: z.string().trim().min(10).max(128),
  signedPrekey: z.object({
    id: z.number().int().positive(),
    publicKey: base64BytesSchema(32, 128),
    signature: base64BytesSchema(32, 128),
  }),
  oneTimePrekeys: z
    .array(
      z.object({
        id: z.number().int().positive(),
        publicKey: base64BytesSchema(32, 128),
      })
    )
    .max(100)
    .optional(),
  replaceExisting: z.boolean().optional(),
});

const uploadPrekeysSchema = z.object({
  prekeys: z
    .array(
      z.object({
        id: z.number().int().positive(),
        publicKey: base64BytesSchema(32, 128),
      })
    )
    .min(1)
    .max(100),
});

keysRouter.use(requireAuth);

keysRouter.get("/status", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  try {
    const [identity] = await db
      .select()
      .from(identityKeys)
      .where(eq(identityKeys.userId, userId))
      .limit(1);

    const [latestSigned] = await db
      .select({ id: signedPrekeys.id })
      .from(signedPrekeys)
      .where(eq(signedPrekeys.userId, userId))
      .orderBy(desc(signedPrekeys.createdAt))
      .limit(1);

    const [otkCount] = await db
      .select({ value: count() })
      .from(oneTimePrekeys)
      .where(eq(oneTimePrekeys.userId, userId));

    res.status(200).json({
      hasIdentityKey: Boolean(identity),
      identityPub: identity ? identity.identityPub.toString("base64") : null,
      fingerprint: identity ? identity.fingerprint : null,
      activeSignedPrekeyId: latestSigned ? latestSigned.id : null,
      oneTimePrekeyCount: Number(otkCount?.value ?? 0),
    });
  } catch (err) {
    console.error("Key status error:", err);
    res.status(500).json({ error: "Unable to load key status" });
  }
});

keysRouter.put("/bundle", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = publishBundleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid key bundle payload",
    });
    return;
  }

  const {
    identityPub,
    fingerprint,
    signedPrekey,
    oneTimePrekeys: otks,
    replaceExisting,
  } = parsed.data;
  const ipHash = hashIp(req.ip);

  try {
    const result = await withUserTx(userId, async (tx) => {
      const [existingIdentity] = await tx
        .select({ userId: identityKeys.userId })
        .from(identityKeys)
        .where(eq(identityKeys.userId, userId))
        .limit(1);

      const isRotation = Boolean(existingIdentity) || Boolean(replaceExisting);

      if (isRotation) {
        await tx
          .delete(oneTimePrekeys)
          .where(eq(oneTimePrekeys.userId, userId));
        await tx
          .delete(signedPrekeys)
          .where(eq(signedPrekeys.userId, userId));
      }

      await tx
        .insert(identityKeys)
        .values({
          userId,
          identityPub: Buffer.from(identityPub, "base64"),
          fingerprint,
        })
        .onConflictDoUpdate({
          target: identityKeys.userId,
          set: {
            identityPub: Buffer.from(identityPub, "base64"),
            fingerprint,
            createdAt: new Date(),
          },
        });

      await tx
        .insert(signedPrekeys)
        .values({
          id: signedPrekey.id,
          userId,
          publicKey: Buffer.from(signedPrekey.publicKey, "base64"),
          signature: Buffer.from(signedPrekey.signature, "base64"),
        })
        .onConflictDoUpdate({
          target: [signedPrekeys.userId, signedPrekeys.id],
          set: {
            publicKey: Buffer.from(signedPrekey.publicKey, "base64"),
            signature: Buffer.from(signedPrekey.signature, "base64"),
            createdAt: new Date(),
          },
        });

      if (otks && otks.length > 0) {
        await tx
          .insert(oneTimePrekeys)
          .values(
            otks.map((item) => ({
              id: item.id,
              userId,
              publicKey: Buffer.from(item.publicKey, "base64"),
            }))
          )
          .onConflictDoNothing();
      }

      const [otkCount] = await tx
        .select({ value: count() })
        .from(oneTimePrekeys)
        .where(eq(oneTimePrekeys.userId, userId));

      await tx.insert(auditLog).values({
        userId,
        event: isRotation ? "keys_rotated" : "keys_published",
        ipHash,
        meta: {
          signedPrekeyId: signedPrekey.id,
          uploadedOtks: otks?.length ?? 0,
        },
      });

      return {
        oneTimePrekeyCount: Number(otkCount?.value ?? 0),
      };
    });

    res.status(200).json({
      ok: true,
      fingerprint,
      oneTimePrekeyCount: result.oneTimePrekeyCount,
    });
  } catch (err) {
    console.error("Publish key bundle error:", err);
    res.status(500).json({ error: "Unable to publish key bundle" });
  }
});

keysRouter.post("/prekeys", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = uploadPrekeysSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid prekey batch",
    });
    return;
  }

  try {
    const [identity] = await db
      .select({ userId: identityKeys.userId })
      .from(identityKeys)
      .where(eq(identityKeys.userId, userId))
      .limit(1);

    if (!identity) {
      res.status(409).json({
        error: "Publish an identity key bundle before uploading prekeys",
      });
      return;
    }

    await db
      .insert(oneTimePrekeys)
      .values(
        parsed.data.prekeys.map((item) => ({
          id: item.id,
          userId,
          publicKey: Buffer.from(item.publicKey, "base64"),
        }))
      )
      .onConflictDoNothing();

    const [otkCount] = await db
      .select({ value: count() })
      .from(oneTimePrekeys)
      .where(eq(oneTimePrekeys.userId, userId));

    res.status(200).json({
      ok: true,
      oneTimePrekeyCount: Number(otkCount?.value ?? 0),
    });
  } catch (err) {
    console.error("Upload prekeys error:", err);
    res.status(500).json({ error: "Unable to upload prekeys" });
  }
});

keysRouter.get("/bundle/:userId", async (req: Request, res: Response) => {
  const parsedId = z.string().uuid().safeParse(req.params.userId);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }
  const targetUserId = parsedId.data;

  try {
    const bundle = await db.transaction(async (tx) => {
      const [targetUser] = await tx
        .select({
          id: users.id,
          username: users.username,
          displayName: users.displayName,
          isActive: users.isActive,
        })
        .from(users)
        .where(and(eq(users.id, targetUserId), eq(users.isActive, true)))
        .limit(1);

      if (!targetUser) {
        return { error: "User not found", status: 404 as const };
      }

      const [identity] = await tx
        .select()
        .from(identityKeys)
        .where(eq(identityKeys.userId, targetUserId))
        .limit(1);

      const [signed] = await tx
        .select()
        .from(signedPrekeys)
        .where(eq(signedPrekeys.userId, targetUserId))
        .orderBy(desc(signedPrekeys.createdAt))
        .limit(1);

      if (!identity || !signed) {
        return {
          error: "Recipient has not set up encryption keys yet",
          status: 404 as const,
        };
      }

      const consumed = await tx.execute<{
        id: number | string;
        public_key: Buffer;
      }>(sql`
        DELETE FROM one_time_prekeys
        WHERE user_id = ${targetUserId}
          AND id = (
            SELECT id
            FROM one_time_prekeys
            WHERE user_id = ${targetUserId}
            ORDER BY id ASC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          )
        RETURNING id, public_key
      `);

      const otRow = consumed.rows[0];

      return {
        status: 200 as const,
        data: {
          userId: targetUser.id,
          username: targetUser.username,
          displayName: targetUser.displayName,
          identityPub: identity.identityPub.toString("base64"),
          fingerprint: identity.fingerprint,
          signedPrekey: {
            id: signed.id,
            publicKey: signed.publicKey.toString("base64"),
            signature: signed.signature.toString("base64"),
          },
          oneTimePrekey: otRow
            ? {
                id: Number(otRow.id),
                publicKey: Buffer.from(otRow.public_key).toString("base64"),
              }
            : null,
        },
      };
    });

    if ("error" in bundle) {
      res.status(bundle.status).json({ error: bundle.error });
      return;
    }

    res.status(200).json(bundle.data);
  } catch (err) {
    console.error("Fetch prekey bundle error:", err);
    res.status(500).json({ error: "Unable to fetch prekey bundle" });
  }
});

keysRouter.get(
  "/fingerprint/by-username/:username",
  async (req: Request, res: Response) => {
    const parsedUsername = usernameSchema.safeParse(req.params.username);

    if (!parsedUsername.success) {
      res.status(400).json({ error: "Invalid username" });
      return;
    }

    try {
      const [row] = await db
        .select({
          userId: users.id,
          username: users.username,
          displayName: users.displayName,
          identityPub: identityKeys.identityPub,
          fingerprint: identityKeys.fingerprint,
        })
        .from(users)
        .innerJoin(identityKeys, eq(identityKeys.userId, users.id))
        .where(
          and(
            eq(users.username, parsedUsername.data),
            eq(users.isActive, true)
          )
        )
        .limit(1);

      if (!row) {
        res.status(404).json({
          error: "User not found or encryption keys not initialized",
        });
        return;
      }

      res.status(200).json({
        userId: row.userId,
        username: row.username,
        displayName: row.displayName,
        identityPub: row.identityPub.toString("base64"),
        fingerprint: row.fingerprint,
      });
    } catch (err) {
      console.error("Fingerprint lookup error:", err);
      res.status(500).json({ error: "Unable to look up fingerprint" });
    }
  }
);

keysRouter.get("/fingerprint/:userId", async (req: Request, res: Response) => {
  const parsedId = z.string().uuid().safeParse(req.params.userId);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }

  try {
    const [row] = await db
      .select({
        userId: users.id,
        username: users.username,
        displayName: users.displayName,
        identityPub: identityKeys.identityPub,
        fingerprint: identityKeys.fingerprint,
      })
      .from(users)
      .innerJoin(identityKeys, eq(identityKeys.userId, users.id))
      .where(and(eq(users.id, parsedId.data), eq(users.isActive, true)))
      .limit(1);

    if (!row) {
      res.status(404).json({
        error: "User not found or encryption keys not initialized",
      });
      return;
    }

    res.status(200).json({
      userId: row.userId,
      username: row.username,
      displayName: row.displayName,
      identityPub: row.identityPub.toString("base64"),
      fingerprint: row.fingerprint,
    });
  } catch (err) {
    console.error("Fingerprint lookup error:", err);
    res.status(500).json({ error: "Unable to look up fingerprint" });
  }
});

export default keysRouter;
