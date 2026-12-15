import { Request, Response, Router } from "express";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import {
  contacts,
  identityKeys,
  mediaBlobs,
  stories,
  storyViewers,
  users,
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import { recordUserAnalytics } from "../services/analytics";
import { canViewSetting, getUserPrivacySettings } from "../services/privacy";

const storiesRouter = Router();

storiesRouter.use(requireAuth);

const createStorySchema = z
  .object({
    mediaBlobId: z.string().uuid().nullable().optional(),
    captionCt: z.string().min(1).nullable().optional(),
    viewers: z
      .array(
        z.object({
          viewerId: z.string().uuid(),
          wrappedKey: z.string().min(1),
        })
      )
      .min(1)
      .max(250),
  })
  .refine((data) => Boolean(data.mediaBlobId || data.captionCt), {
    message: "Story must have media or caption",
  });

storiesRouter.get("/allowed-viewers", async (req: Request, res: Response) => {
  const { userId } = req.auth!;

  try {
    const [authorPrivacy, contactRows] = await Promise.all([
      getUserPrivacySettings(userId),
      db
        .select({ contactId: contacts.contactId })
        .from(contacts)
        .innerJoin(identityKeys, eq(identityKeys.userId, contacts.contactId))
        .where(
          and(eq(contacts.ownerId, userId), eq(contacts.status, "accepted"))
        ),
    ]);

    const viewerIds: string[] = [userId];
    for (const row of contactRows) {
      const allowed = await canViewSetting(
        row.contactId,
        userId,
        "stories",
        authorPrivacy
      );
      if (allowed) {
        viewerIds.push(row.contactId);
      }
    }

    res.status(200).json({ viewerIds });
  } catch (err) {
    console.error("Allowed story viewers error:", err);
    res.status(500).json({ error: "Unable to load allowed story viewers" });
  }
});

storiesRouter.get("/", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const now = new Date();

  try {
    const visibleRows = await db
      .select({
        id: stories.id,
        authorId: stories.authorId,
        authorUsername: users.username,
        authorDisplayName: users.displayName,
        mediaBlobId: stories.mediaBlobId,
        captionCt: stories.captionCt,
        createdAt: stories.createdAt,
        expiresAt: stories.expiresAt,
        wrappedKey: storyViewers.wrappedKey,
        viewedAt: storyViewers.viewedAt,
      })
      .from(storyViewers)
      .innerJoin(stories, eq(stories.id, storyViewers.storyId))
      .innerJoin(users, eq(users.id, stories.authorId))
      .where(
        and(
          eq(storyViewers.viewerId, userId),
          gt(stories.expiresAt, now),
          eq(users.isActive, true)
        )
      )
      .orderBy(desc(stories.createdAt));

    const ownStoryIds = visibleRows
      .filter((r) => r.authorId === userId)
      .map((r) => r.id);

    const receiptRows =
      ownStoryIds.length > 0
        ? await db
            .select({
              storyId: storyViewers.storyId,
              viewerId: storyViewers.viewerId,
              viewedAt: storyViewers.viewedAt,
              username: users.username,
              displayName: users.displayName,
            })
            .from(storyViewers)
            .innerJoin(users, eq(users.id, storyViewers.viewerId))
            .where(inArray(storyViewers.storyId, ownStoryIds))
        : [];

    res.status(200).json({
      stories: visibleRows.map((row) => ({
        id: row.id,
        authorId: row.authorId,
        authorUsername: row.authorUsername,
        authorDisplayName: row.authorDisplayName,
        mediaBlobId: row.mediaBlobId,
        captionCt: row.captionCt ? row.captionCt.toString("base64") : null,
        wrappedKey: row.wrappedKey.toString("base64"),
        createdAt: row.createdAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        viewedAt: row.viewedAt ? row.viewedAt.toISOString() : null,
        viewReceipts:
          row.authorId === userId
            ? receiptRows
                .filter((r) => r.storyId === row.id && r.viewerId !== userId && r.viewedAt !== null)
                .map((r) => ({
                  viewerId: r.viewerId,
                  username: r.username,
                  displayName: r.displayName,
                  viewedAt: r.viewedAt!.toISOString(),
                }))
            : undefined,
      })),
    });
  } catch (err) {
    console.error("Load stories error:", err);
    res.status(500).json({ error: "Unable to load stories" });
  }
});

storiesRouter.post("/", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = createStorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid story payload",
    });
    return;
  }

  const { mediaBlobId, captionCt, viewers } = parsed.data;

  try {
    if (mediaBlobId) {
      const [blob] = await db
        .select({ id: mediaBlobs.id })
        .from(mediaBlobs)
        .where(
          and(eq(mediaBlobs.id, mediaBlobId), eq(mediaBlobs.ownerId, userId))
        )
        .limit(1);

      if (!blob) {
        res.status(404).json({ error: "Story media blob not found" });
        return;
      }
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const created = await db.transaction(async (tx) => {
      const [story] = await tx
        .insert(stories)
        .values({
          authorId: userId,
          mediaBlobId: mediaBlobId ?? null,
          captionCt: captionCt ? Buffer.from(captionCt, "base64") : null,
          createdAt: now,
          expiresAt,
        })
        .returning();

      await tx
        .insert(storyViewers)
        .values(
          viewers.map((v) => ({
            storyId: story.id,
            viewerId: v.viewerId,
            wrappedKey: Buffer.from(v.wrappedKey, "base64"),
            viewedAt: v.viewerId === userId ? now : null,
          }))
        )
        .onConflictDoNothing();

      return story;
    });

    void recordUserAnalytics(userId, { storiesPosted: 1 });

    res.status(201).json({
      story: {
        id: created.id,
        createdAt: created.createdAt.toISOString(),
        expiresAt: created.expiresAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("Create story error:", err);
    res.status(500).json({ error: "Unable to publish story" });
  }
});

storiesRouter.post("/:id/view", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid story ID" });
    return;
  }

  try {
    const now = new Date();
    const updated = await db
      .update(storyViewers)
      .set({ viewedAt: now })
      .where(
        and(
          eq(storyViewers.storyId, parsedId.data),
          eq(storyViewers.viewerId, userId)
        )
      )
      .returning({ storyId: storyViewers.storyId });

    if (updated.length > 0) {
      void recordUserAnalytics(userId, { storyViews: 1 });
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Mark story viewed error:", err);
    res.status(500).json({ error: "Unable to record story view" });
  }
});

storiesRouter.delete("/:id", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid story ID" });
    return;
  }

  try {
    const deleted = await db
      .delete(stories)
      .where(and(eq(stories.id, parsedId.data), eq(stories.authorId, userId)))
      .returning({ id: stories.id });

    if (deleted.length === 0) {
      res.status(404).json({ error: "Story not found" });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Delete story error:", err);
    res.status(500).json({ error: "Unable to delete story" });
  }
});

export default storiesRouter;
