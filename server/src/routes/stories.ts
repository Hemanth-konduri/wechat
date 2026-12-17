import { Request, Response, Router } from "express";
import { and, desc, eq, gt, inArray, exists, notExists, or, sql, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import {
  blocks,
  contacts,
  privacyExceptions,
  signedPrekeys,
  identityKeys,
  mediaBlobs,
  stories,
  storyViewers,
  users,
} from "../db/schema";
import { backfillChatContacts } from "../services/chatContacts";
import { requireAuth } from "../middleware/auth";
import { recordUserAnalytics } from "../services/analytics";
import { getUserPrivacySettings } from "../services/privacy";
import { getSocketServer } from "../sockets/hub";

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
      .max(10000),
  })
  .refine((data) => Boolean(data.mediaBlobId || data.captionCt), {
    message: "Story must have media or caption",
  });

async function allowedStoryViewers(userId: string) {
  const privacy = await getUserPrivacySettings(userId);
  const visibility = privacy?.storiesVis ?? "everyone";
  if (visibility === "nobody") return { audience: new Set([userId]), visibility };
  const exceptions = await db
    .select({ id: privacyExceptions.targetId, allow: privacyExceptions.allow })
    .from(privacyExceptions)
    .where(and(eq(privacyExceptions.userId, userId), eq(privacyExceptions.setting, "stories")));
  const overrides = new Map(exceptions.map(({ id, allow }) => [id, allow]));
  const includeContacts = visibility === "contacts" ||
    (visibility === "except" && !exceptions.some((entry) => entry.allow));

  if (includeContacts) await backfillChatContacts(userId);

  // Only include accounts for which the composer can fetch a complete key bundle.
  const candidates = await db
    .select({ id: users.id, contact: contacts.contactId })
    .from(users)
    .innerJoin(identityKeys, eq(identityKeys.userId, users.id))
    .leftJoin(contacts, and(
      eq(contacts.ownerId, userId),
      eq(contacts.contactId, users.id),
      eq(contacts.status, "accepted")
    ))
    .where(and(
      eq(users.isActive, true),
      exists(db.select().from(signedPrekeys).where(eq(signedPrekeys.userId, users.id))),
      notExists(db.select().from(blocks).where(or(
        and(eq(blocks.blockerId, userId), eq(blocks.blockedId, users.id)),
        and(eq(blocks.blockedId, userId), eq(blocks.blockerId, users.id))
      )))
    ));

  const audience = new Set([userId]);
  for (const { id, contact } of candidates) {
    if (overrides.get(id) ?? (visibility === "everyone" || (includeContacts && contact !== null))) {
      audience.add(id);
    }
  }
  return { audience, visibility };
}

storiesRouter.get("/allowed-viewers", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  try {
    const { audience, visibility } = await allowedStoryViewers(userId);
    res.status(200).json({ viewerIds: [...audience], visibility });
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
    const { audience } = await allowedStoryViewers(userId);
    const submitted = new Set(viewers.map((viewer) => viewer.viewerId));
    if (submitted.size !== viewers.length || !submitted.has(userId) || viewers.some((viewer) => !audience.has(viewer.viewerId))) {
      res.status(409).json({ error: "Story audience changed. Please try posting again." });
      return;
    }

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

    const io = getSocketServer();
    if (io) {
      for (const v of viewers) {
        if (v.viewerId !== userId) {
          io.to(`user:${v.viewerId}`).emit("story_posted", {
            authorId: userId,
            storyId: created.id,
          });
        }
      }
    }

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

async function notifyStoryChange(storyId: string, authorId: string) {
  const io = getSocketServer();
  if (!io) return;
  const recipients = await db.select({ id: storyViewers.viewerId })
    .from(storyViewers).where(eq(storyViewers.storyId, storyId));
  for (const { id } of recipients) {
    io.to(`user:${id}`).emit("story_posted", { storyId, authorId });
  }
}

// Edits replace only the encrypted payload. They cannot extend the lifetime,
// change the underlying file or give another viewer a decryption key.
storiesRouter.patch("/:id", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = z.object({
    id: z.string().uuid(),
    captionCt: z.string().base64().min(4),
    previous: z.string().base64().min(4),
  }).safeParse({ ...req.body, id: req.params.id });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid story edit" });
    return;
  }
  const { id, captionCt, previous } = parsed.data;
  try {
    const [saved] = await db.update(stories)
      .set({ captionCt: Buffer.from(captionCt, "base64") })
      .where(and(eq(stories.id, id), eq(stories.authorId, userId),
        gt(stories.expiresAt, new Date()), eq(stories.captionCt, Buffer.from(previous, "base64"))))
      .returning({ id: stories.id });
    if (!saved) {
      res.status(409).json({ error: "This story changed or expired. Reopen it before editing." });
      return;
    }
    void notifyStoryChange(id, userId).catch(console.error);
    res.json({ ok: true });
  } catch (err) {
    console.error("Edit story error:", err);
    res.status(500).json({ error: "Unable to save story changes" });
  }
});

// Older installations have no migration runner. Initialise the optional
// response table once, without making reads of the story feed depend on DDL.
let ready: Promise<void> | undefined;
async function ensureResponses() {
  const existing = await db.execute(sql`SELECT to_regclass('story_responses') AS name`);
  if (!existing.rows[0]?.name) {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS story_responses (
  story_id UUID NOT NULL,
  viewer_id UUID NOT NULL,
  liked BOOLEAN NOT NULL DEFAULT FALSE,
  vote SMALLINT CHECK (vote IN (0, 1)),
  PRIMARY KEY (story_id, viewer_id),
  FOREIGN KEY (story_id, viewer_id) REFERENCES story_viewers(story_id, viewer_id) ON DELETE CASCADE
);`);
  }
}

async function storyActivity(req: Request, res: Response) {
  const { userId } = req.auth!;
  const id = z.string().uuid().safeParse(req.params.id);
  const change = z.union([
    z.object({ liked: z.boolean() }).strict(),
    z.object({ vote: z.union([z.literal(0), z.literal(1)]) }).strict(),
  ]).safeParse(req.body);
  if (!id.success || (req.method === "POST" && !change.success)) {
    res.status(400).json({ error: "Invalid story response" });
    return;
  }
  const storyId = id.data;
  try {
    const [story] = await db.select({ author: stories.authorId })
      .from(stories).innerJoin(storyViewers, eq(stories.id, storyViewers.storyId))
      .where(and(eq(stories.id, storyId), eq(storyViewers.viewerId, userId),
        gt(stories.expiresAt, new Date())));
    if (!story || (req.method === "POST" && story.author === userId)) {
      res.status(404).json({ error: "Story unavailable" });
      return;
    }
    ready ??= ensureResponses().catch((err) => { ready = undefined; throw err; });
    await ready;
    if (req.method === "POST" && change.success) {
      const field = "liked" in change.data ? sql`liked` : sql`vote`;
      const value = "liked" in change.data ? change.data.liked : change.data.vote;
      await db.execute(sql`
        INSERT INTO story_responses (story_id, viewer_id, ${field})
        VALUES (${storyId}, ${userId}, ${value})
        ON CONFLICT (story_id, viewer_id) DO UPDATE SET ${field} = excluded.${field}
      `);
    }
    const result = await db.execute<{ viewer_id: string; liked: boolean; vote: number | null }>(
      sql`SELECT viewer_id, liked, vote FROM story_responses WHERE story_id = ${storyId}`
    );
    const mine = result.rows.find((r) => r.viewer_id === userId);
    res.json({
      liked: mine?.liked ?? false, vote: mine?.vote ?? null,
      votes: [0, 1].map((i) => result.rows.filter((r) => r.vote === i).length),
      likes: story.author === userId ? result.rows.filter((r) => r.liked).map((r) => r.viewer_id) : [],
    });
  } catch (err) {
    console.error("Story activity error:", err);
    res.status(500).json({ error: "Unable to load story activity" });
  }
}

storiesRouter.route("/:id/activity").get(storyActivity).post(storyActivity);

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
          isNull(storyViewers.viewedAt),
          eq(storyViewers.viewerId, userId)
        )
      )
      .returning({ storyId: storyViewers.storyId });

    if (updated.length > 0) {
      void recordUserAnalytics(userId, { storyViews: 1 });
      const [row] = await db.select({ authorId: stories.authorId }).from(stories)
        .where(eq(stories.id, parsedId.data));
      if (row) getSocketServer()?.to(`user:${row.authorId}`).emit("story_posted", { storyId: parsedId.data, authorId: row.authorId });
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
    const viewers = await db.select({ id: storyViewers.viewerId })
      .from(storyViewers).innerJoin(stories, eq(stories.id, storyViewers.storyId))
      .where(and(eq(stories.id, parsedId.data), eq(stories.authorId, userId)));
    const deleted = await db
      .delete(stories)
      .where(and(eq(stories.id, parsedId.data), eq(stories.authorId, userId)))
      .returning({ id: stories.id });

    if (deleted.length === 0) {
      res.status(404).json({ error: "Story not found" });
      return;
    }

    for (const { id } of viewers) {
      getSocketServer()?.to(`user:${id}`).emit("story_posted", { storyId: parsedId.data, authorId: userId });
    }
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Delete story error:", err);
    res.status(500).json({ error: "Unable to delete story" });
  }
});

export default storiesRouter;
