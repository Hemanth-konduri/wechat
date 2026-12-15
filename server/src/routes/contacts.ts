import { Request, Response, Router } from "express";
import { and, desc, eq, ilike, ne, or } from "drizzle-orm";
import { z } from "zod";
import { db, withUserTx } from "../db";
import { auditLog, blocks, contacts, users } from "../db/schema";
import { requireAuth } from "../middleware/auth";
import {
  getVisibleProfileDetails,
  isBlockedEitherWay,
} from "../services/privacy";
import { hashIp } from "../utils/crypto";
import { usernameSchema } from "../utils/validation";

const contactsRouter = Router();

contactsRouter.use(requireAuth);

const requestContactSchema = z
  .object({
    userId: z.string().uuid().optional(),
    username: usernameSchema.optional(),
  })
  .refine((data) => Boolean(data.userId || data.username), {
    message: "Provide userId or username",
  });

const nicknameSchema = z.object({
  nickname: z
    .string()
    .trim()
    .max(50, "Nickname must be 50 characters or fewer")
    .nullable(),
});

contactsRouter.get("/", async (req: Request, res: Response) => {
  const { userId } = req.auth!;

  try {
    const [acceptedRows, incomingRows, outgoingRows, blockedRows] =
      await Promise.all([
        db
          .select({
            nickname: contacts.nickname,
            createdAt: contacts.createdAt,
            user: {
              id: users.id,
              username: users.username,
              displayName: users.displayName,
              about: users.about,
              avatarBlobId: users.avatarBlobId,
            },
          })
          .from(contacts)
          .innerJoin(users, eq(users.id, contacts.contactId))
          .where(
            and(
              eq(contacts.ownerId, userId),
              eq(contacts.status, "accepted"),
              eq(users.isActive, true)
            )
          )
          .orderBy(users.displayName),

        db
          .select({
            createdAt: contacts.createdAt,
            user: {
              id: users.id,
              username: users.username,
              displayName: users.displayName,
            },
          })
          .from(contacts)
          .innerJoin(users, eq(users.id, contacts.ownerId))
          .where(
            and(
              eq(contacts.contactId, userId),
              eq(contacts.status, "pending"),
              eq(users.isActive, true)
            )
          )
          .orderBy(desc(contacts.createdAt)),

        db
          .select({
            createdAt: contacts.createdAt,
            user: {
              id: users.id,
              username: users.username,
              displayName: users.displayName,
            },
          })
          .from(contacts)
          .innerJoin(users, eq(users.id, contacts.contactId))
          .where(
            and(
              eq(contacts.ownerId, userId),
              eq(contacts.status, "pending"),
              eq(users.isActive, true)
            )
          )
          .orderBy(desc(contacts.createdAt)),

        db
          .select({
            createdAt: blocks.createdAt,
            user: {
              id: users.id,
              username: users.username,
              displayName: users.displayName,
            },
          })
          .from(blocks)
          .innerJoin(users, eq(users.id, blocks.blockedId))
          .where(eq(blocks.blockerId, userId))
          .orderBy(desc(blocks.createdAt)),
      ]);

    const enrichedContacts = await Promise.all(
      acceptedRows.map(async (row) => {
        const profile = await getVisibleProfileDetails(userId, row.user);
        return {
          ...profile,
          nickname: row.nickname,
          addedAt: row.createdAt.toISOString(),
        };
      })
    );

    res.status(200).json({
      contacts: enrichedContacts,
      incomingRequests: incomingRows.map((row) => ({
        userId: row.user.id,
        username: row.user.username,
        displayName: row.user.displayName,
        createdAt: row.createdAt.toISOString(),
      })),
      outgoingRequests: outgoingRows.map((row) => ({
        userId: row.user.id,
        username: row.user.username,
        displayName: row.user.displayName,
        createdAt: row.createdAt.toISOString(),
      })),
      blocked: blockedRows.map((row) => ({
        userId: row.user.id,
        username: row.user.username,
        displayName: row.user.displayName,
        blockedAt: row.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("List contacts error:", err);
    res.status(500).json({ error: "Unable to load contacts" });
  }
});

contactsRouter.get("/search", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

  if (q.length < 2) {
    res.status(200).json({ users: [] });
    return;
  }

  try {
    const pattern = `%${q.replace(/^@/, "")}%`;
    const candidates = await db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
      })
      .from(users)
      .where(
        and(
          ne(users.id, userId),
          eq(users.isActive, true),
          or(ilike(users.username, pattern), ilike(users.displayName, pattern))
        )
      )
      .limit(20);

    const results = [];
    for (const candidate of candidates) {
      const blocked = await isBlockedEitherWay(userId, candidate.id);
      if (blocked) continue;

      const [outgoing] = await db
        .select({ status: contacts.status })
        .from(contacts)
        .where(
          and(
            eq(contacts.ownerId, userId),
            eq(contacts.contactId, candidate.id)
          )
        )
        .limit(1);

      const [incoming] = await db
        .select({ status: contacts.status })
        .from(contacts)
        .where(
          and(
            eq(contacts.ownerId, candidate.id),
            eq(contacts.contactId, userId)
          )
        )
        .limit(1);

      let relation:
        | "none"
        | "accepted"
        | "pending_outgoing"
        | "pending_incoming" = "none";
      if (outgoing?.status === "accepted") {
        relation = "accepted";
      } else if (outgoing?.status === "pending") {
        relation = "pending_outgoing";
      } else if (incoming?.status === "pending") {
        relation = "pending_incoming";
      }

      results.push({
        id: candidate.id,
        username: candidate.username,
        displayName: candidate.displayName,
        relation,
      });
    }

    res.status(200).json({ users: results });
  } catch (err) {
    console.error("Search users error:", err);
    res.status(500).json({ error: "Unable to search users" });
  }
});

contactsRouter.post("/request", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = requestContactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid contact request",
    });
    return;
  }

  try {
    const [target] = await db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        isActive: users.isActive,
      })
      .from(users)
      .where(
        parsed.data.userId
          ? eq(users.id, parsed.data.userId)
          : eq(users.username, parsed.data.username!)
      )
      .limit(1);

    if (!target || !target.isActive) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    if (target.id === userId) {
      res.status(400).json({ error: "You cannot add yourself as a contact" });
      return;
    }

    if (await isBlockedEitherWay(userId, target.id)) {
      res.status(403).json({ error: "Cannot send contact request" });
      return;
    }

    const status = await db.transaction(async (tx) => {
      const [existingOutgoing] = await tx
        .select({ status: contacts.status })
        .from(contacts)
        .where(
          and(eq(contacts.ownerId, userId), eq(contacts.contactId, target.id))
        )
        .limit(1);

      if (existingOutgoing?.status === "accepted") {
        return "accepted" as const;
      }

      const [existingIncoming] = await tx
        .select({ status: contacts.status })
        .from(contacts)
        .where(
          and(eq(contacts.ownerId, target.id), eq(contacts.contactId, userId))
        )
        .limit(1);

      if (existingIncoming?.status === "pending") {
        await tx
          .update(contacts)
          .set({ status: "accepted" })
          .where(
            and(eq(contacts.ownerId, target.id), eq(contacts.contactId, userId))
          );

        await tx
          .insert(contacts)
          .values({
            ownerId: userId,
            contactId: target.id,
            status: "accepted",
          })
          .onConflictDoUpdate({
            target: [contacts.ownerId, contacts.contactId],
            set: { status: "accepted" },
          });

        return "accepted" as const;
      }

      await tx
        .insert(contacts)
        .values({
          ownerId: userId,
          contactId: target.id,
          status: "pending",
        })
        .onConflictDoUpdate({
          target: [contacts.ownerId, contacts.contactId],
          set: { status: "pending", createdAt: new Date() },
        });

      return "pending" as const;
    });

    res.status(200).json({
      ok: true,
      status,
      target: {
        id: target.id,
        username: target.username,
        displayName: target.displayName,
      },
    });
  } catch (err) {
    console.error("Send contact request error:", err);
    res.status(500).json({ error: "Unable to send contact request" });
  }
});

contactsRouter.post("/:userId/accept", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.userId);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }
  const requesterId = parsedId.data;

  try {
    const accepted = await db.transaction(async (tx) => {
      const updated = await tx
        .update(contacts)
        .set({ status: "accepted" })
        .where(
          and(
            eq(contacts.ownerId, requesterId),
            eq(contacts.contactId, userId),
            eq(contacts.status, "pending")
          )
        )
        .returning({ ownerId: contacts.ownerId });

      if (updated.length === 0) {
        return false;
      }

      await tx
        .insert(contacts)
        .values({
          ownerId: userId,
          contactId: requesterId,
          status: "accepted",
        })
        .onConflictDoUpdate({
          target: [contacts.ownerId, contacts.contactId],
          set: { status: "accepted" },
        });

      return true;
    });

    if (!accepted) {
      res.status(404).json({ error: "Pending contact request not found" });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Accept contact request error:", err);
    res.status(500).json({ error: "Unable to accept contact request" });
  }
});

contactsRouter.post("/:userId/reject", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.userId);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }

  try {
    const rejected = await db
      .update(contacts)
      .set({ status: "rejected" })
      .where(
        and(
          eq(contacts.ownerId, parsedId.data),
          eq(contacts.contactId, userId),
          eq(contacts.status, "pending")
        )
      )
      .returning({ ownerId: contacts.ownerId });

    if (rejected.length === 0) {
      res.status(404).json({ error: "Pending contact request not found" });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Reject contact request error:", err);
    res.status(500).json({ error: "Unable to reject contact request" });
  }
});

contactsRouter.patch("/:userId", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.userId);
  const parsedBody = nicknameSchema.safeParse(req.body);
  if (!parsedId.success || !parsedBody.success) {
    res.status(400).json({ error: "Invalid nickname update" });
    return;
  }

  try {
    const updated = await db
      .update(contacts)
      .set({
        nickname:
          parsedBody.data.nickname && parsedBody.data.nickname.length > 0
            ? parsedBody.data.nickname
            : null,
      })
      .where(
        and(
          eq(contacts.ownerId, userId),
          eq(contacts.contactId, parsedId.data),
          eq(contacts.status, "accepted")
        )
      )
      .returning({ contactId: contacts.contactId });

    if (updated.length === 0) {
      res.status(404).json({ error: "Contact not found" });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Update nickname error:", err);
    res.status(500).json({ error: "Unable to update nickname" });
  }
});

contactsRouter.delete("/:userId", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.userId);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }
  const targetId = parsedId.data;

  try {
    await db
      .delete(contacts)
      .where(
        or(
          and(eq(contacts.ownerId, userId), eq(contacts.contactId, targetId)),
          and(eq(contacts.ownerId, targetId), eq(contacts.contactId, userId))
        )
      );

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Delete contact error:", err);
    res.status(500).json({ error: "Unable to remove contact" });
  }
});

contactsRouter.post("/:userId/block", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.userId);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }
  const targetId = parsedId.data;

  if (targetId === userId) {
    res.status(400).json({ error: "You cannot block yourself" });
    return;
  }

  const ipHash = hashIp(req.ip);

  try {
    await withUserTx(userId, async (tx) => {
      await tx
        .insert(blocks)
        .values({ blockerId: userId, blockedId: targetId })
        .onConflictDoNothing();

      await tx
        .delete(contacts)
        .where(
          or(
            and(eq(contacts.ownerId, userId), eq(contacts.contactId, targetId)),
            and(eq(contacts.ownerId, targetId), eq(contacts.contactId, userId))
          )
        );

      await tx.insert(auditLog).values({
        userId,
        event: "user_blocked",
        ipHash,
        meta: { blockedId: targetId },
      });
    });

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Block user error:", err);
    res.status(500).json({ error: "Unable to block user" });
  }
});

contactsRouter.delete("/:userId/block", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.userId);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }
  const targetId = parsedId.data;
  const ipHash = hashIp(req.ip);

  try {
    await withUserTx(userId, async (tx) => {
      await tx
        .delete(blocks)
        .where(
          and(eq(blocks.blockerId, userId), eq(blocks.blockedId, targetId))
        );

      await tx.insert(auditLog).values({
        userId,
        event: "user_unblocked",
        ipHash,
        meta: { blockedId: targetId },
      });
    });

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Unblock user error:", err);
    res.status(500).json({ error: "Unable to unblock user" });
  }
});

export default contactsRouter;
