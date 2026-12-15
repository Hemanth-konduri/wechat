import { Request, Response, Router } from "express";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, withUserTx } from "../db";
import {
  mediaBlobs,
  privacyExceptions,
  privacySettings,
  userSettings,
  users,
} from "../db/schema";
import { requireAuth } from "../middleware/auth";

const settingsRouter = Router();

settingsRouter.use(requireAuth);

const visibilitySchema = z.enum(["everyone", "contacts", "nobody", "except"]);

const settingKeySchema = z.enum([
  "last_seen",
  "online",
  "profile_photo",
  "about",
  "stories",
  "groups_add",
  "live_location",
]);

const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Display name is required")
    .max(50, "Display name must be 50 characters or fewer"),
  about: z
    .string()
    .trim()
    .max(140, "About must be 140 characters or fewer")
    .nullable(),
});

const privacyPatchSchema = z.object({
  lastSeenVis: visibilitySchema.optional(),
  onlineVis: visibilitySchema.optional(),
  profilePhotoVis: visibilitySchema.optional(),
  aboutVis: visibilitySchema.optional(),
  storiesVis: visibilitySchema.optional(),
  groupsAddVis: visibilitySchema.optional(),
  liveLocationVis: visibilitySchema.optional(),
  readReceipts: z.boolean().optional(),
  typingIndicator: z.boolean().optional(),
  defaultDisappearSec: z.number().int().positive().nullable().optional(),
  analyticsEnabled: z.boolean().optional(),
});

const exceptionsPutSchema = z.object({
  setting: settingKeySchema,
  exceptions: z
    .array(
      z.object({
        targetId: z.string().uuid(),
        allow: z.boolean(),
      })
    )
    .max(200),
});

const preferencesPatchSchema = z.object({
  theme: z.enum(["dark", "light", "system"]).optional(),
  language: z.string().trim().min(2).max(16).optional(),
  enterToSend: z.boolean().optional(),
  mediaAutodownload: z.record(z.string(), z.unknown()).optional(),
  notificationPrefs: z.record(z.string(), z.unknown()).optional(),
});

settingsRouter.get("/", async (req: Request, res: Response) => {
  const { userId } = req.auth!;

  try {
    const [userRow] = await db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        about: users.about,
        avatarBlobId: users.avatarBlobId,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const [privacyRow, prefsRow, exceptionRows] = await Promise.all([
      withUserTx(userId, async (tx) => {
        const [row] = await tx
          .select()
          .from(privacySettings)
          .where(eq(privacySettings.userId, userId))
          .limit(1);
        return row ?? null;
      }),
      db
        .select()
        .from(userSettings)
        .where(eq(userSettings.userId, userId))
        .limit(1)
        .then((rows) => rows[0] ?? null),
      db
        .select({
          setting: privacyExceptions.setting,
          targetId: privacyExceptions.targetId,
          allow: privacyExceptions.allow,
          username: users.username,
          displayName: users.displayName,
        })
        .from(privacyExceptions)
        .innerJoin(users, eq(users.id, privacyExceptions.targetId))
        .where(eq(privacyExceptions.userId, userId)),
    ]);

    res.status(200).json({
      profile: userRow,
      privacy: privacyRow,
      exceptions: exceptionRows,
      preferences: prefsRow,
    });
  } catch (err) {
    console.error("Load settings error:", err);
    res.status(500).json({ error: "Unable to load settings" });
  }
});

settingsRouter.patch("/profile", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid profile data",
    });
    return;
  }

  const { displayName, about } = parsed.data;
  try {
    const [updated] = await db
      .update(users)
      .set({
        displayName,
        about: about && about.length > 0 ? about : null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        about: users.about,
        avatarBlobId: users.avatarBlobId,
        createdAt: users.createdAt,
      });

    res.status(200).json({
      profile: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ error: "Unable to update profile" });
  }
});

settingsRouter.patch("/avatar", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = z
    .object({ avatarBlobId: z.string().uuid().nullable() })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid avatarBlobId" });
    return;
  }

  try {
    if (parsed.data.avatarBlobId) {
      const [blob] = await db
        .select({ id: mediaBlobs.id })
        .from(mediaBlobs)
        .where(
          and(
            eq(mediaBlobs.id, parsed.data.avatarBlobId),
            eq(mediaBlobs.ownerId, userId)
          )
        )
        .limit(1);

      if (!blob) {
        res.status(404).json({ error: "Avatar media blob not found" });
        return;
      }
    }

    const [updated] = await db
      .update(users)
      .set({
        avatarBlobId: parsed.data.avatarBlobId,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        about: users.about,
        avatarBlobId: users.avatarBlobId,
        createdAt: users.createdAt,
      });

    res.status(200).json({
      profile: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("Update avatar error:", err);
    res.status(500).json({ error: "Unable to update avatar" });
  }
});

settingsRouter.patch("/privacy", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = privacyPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid privacy settings",
    });
    return;
  }

  try {
    const updated = await withUserTx(userId, async (tx) => {
      const [row] = await tx
        .update(privacySettings)
        .set({
          ...parsed.data,
          updatedAt: new Date(),
        })
        .where(eq(privacySettings.userId, userId))
        .returning();
      return row;
    });

    res.status(200).json({ privacy: updated });
  } catch (err) {
    console.error("Update privacy settings error:", err);
    res.status(500).json({ error: "Unable to update privacy settings" });
  }
});

settingsRouter.put(
  "/privacy/exceptions",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsed = exceptionsPutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid exceptions payload",
      });
      return;
    }

    const { setting, exceptions } = parsed.data;
    const filtered = exceptions.filter((item) => item.targetId !== userId);

    try {
      await db.transaction(async (tx) => {
        await tx
          .delete(privacyExceptions)
          .where(
            and(
              eq(privacyExceptions.userId, userId),
              eq(privacyExceptions.setting, setting)
            )
          );

        if (filtered.length > 0) {
          await tx
            .insert(privacyExceptions)
            .values(
              filtered.map((item) => ({
                userId,
                setting,
                targetId: item.targetId,
                allow: item.allow,
              }))
            )
            .onConflictDoNothing();
        }
      });

      const updatedRows = await db
        .select({
          setting: privacyExceptions.setting,
          targetId: privacyExceptions.targetId,
          allow: privacyExceptions.allow,
          username: users.username,
          displayName: users.displayName,
        })
        .from(privacyExceptions)
        .innerJoin(users, eq(users.id, privacyExceptions.targetId))
        .where(eq(privacyExceptions.userId, userId));

      res.status(200).json({ exceptions: updatedRows });
    } catch (err) {
      console.error("Update privacy exceptions error:", err);
      res.status(500).json({ error: "Unable to update privacy exceptions" });
    }
  }
);

settingsRouter.patch("/preferences", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = preferencesPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid preferences payload",
    });
    return;
  }

  try {
    const [updated] = await db
      .update(userSettings)
      .set(parsed.data)
      .where(eq(userSettings.userId, userId))
      .returning();

    res.status(200).json({ preferences: updated });
  } catch (err) {
    console.error("Update preferences error:", err);
    res.status(500).json({ error: "Unable to update preferences" });
  }
});

export default settingsRouter;
