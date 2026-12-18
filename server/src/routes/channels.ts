import { Request, Response, Router } from "express";
import { and, count, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import {
  channelAdmins,
  channelFollowers,
  channelPosts,
  channelReactions,
  channels,
  mediaBlobs,
  users,
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import { recordChannelAnalytics } from "../services/analytics";

const channelsRouter = Router();

channelsRouter.use(requireAuth);

const createChannelSchema = z.object({
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9_]{3,32}$/,
      "Handle must be 3-32 lowercase letters, numbers, or underscores"
    ),
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(500).nullable().optional(),
  iconBlobId: z.string().uuid().nullable().optional(),
  isPublic: z.boolean().default(true),
});

const createPostSchema = z
  .object({
    body: z.string().trim().max(4000).nullable().optional(),
    mediaBlobId: z.string().uuid().nullable().optional(),
  })
  .refine((data) => Boolean((data.body && data.body.length > 0) || data.mediaBlobId), {
    message: "Post must have text or media",
  });

async function isChannelAdminOrOwner(
  channelId: string,
  userId: string
): Promise<boolean> {
  const [ch] = await db
    .select({ ownerId: channels.ownerId })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1);

  if (!ch) return false;
  if (ch.ownerId === userId) return true;

  const [adm] = await db
    .select({ userId: channelAdmins.userId })
    .from(channelAdmins)
    .where(
      and(
        eq(channelAdmins.channelId, channelId),
        eq(channelAdmins.userId, userId)
      )
    )
    .limit(1);

  return Boolean(adm);
}

channelsRouter.get("/", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

  try {
    const [followedRows, adminRows, visibleChannels] = await Promise.all([
      db
        .select({
          channelId: channelFollowers.channelId,
          muted: channelFollowers.muted,
        })
        .from(channelFollowers)
        .where(eq(channelFollowers.userId, userId)),
      db
        .select({ channelId: channelAdmins.channelId })
        .from(channelAdmins)
        .where(eq(channelAdmins.userId, userId)),
      db
        .select()
        .from(channels)
        .where(
          q.length >= 2
            ? or(
                ilike(channels.handle, `%${q.replace(/^@/, "")}%`),
                ilike(channels.name, `%${q}%`)
              )
            : undefined
        )
        .orderBy(desc(channels.createdAt))
        .limit(50),
    ]);

    const followMap = new Map(followedRows.map((r) => [r.channelId, r.muted]));
    const adminSet = new Set(adminRows.map((r) => r.channelId));

    const filtered = visibleChannels.filter(
      (c) =>
        c.isPublic ||
        c.ownerId === userId ||
        followMap.has(c.id) ||
        adminSet.has(c.id)
    );

    const enriched = await Promise.all(
      filtered.map(async (c) => {
        const [fc] = await db
          .select({ value: count() })
          .from(channelFollowers)
          .where(eq(channelFollowers.channelId, c.id));

        return {
          id: c.id,
          ownerId: c.ownerId,
          handle: c.handle,
          name: c.name,
          description: c.description,
          iconBlobId: c.iconBlobId,
          isPublic: c.isPublic,
          createdAt: c.createdAt.toISOString(),
          followerCount: Number(fc?.value ?? 0),
          isFollowing: followMap.has(c.id),
          muted: followMap.get(c.id) ?? false,
          isAdmin: c.ownerId === userId || adminSet.has(c.id),
          isOwner: c.ownerId === userId,
        };
      })
    );

    res.status(200).json({ channels: enriched });
  } catch (err) {
    console.error("List channels error:", err);
    res.status(500).json({ error: "Unable to load channels" });
  }
});

channelsRouter.post("/", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = createChannelSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid channel data",
    });
    return;
  }

  const { handle, name, description, iconBlobId, isPublic } = parsed.data;

  try {
    if (iconBlobId) {
      const [icon] = await db.select({id:mediaBlobs.id}).from(mediaBlobs)
        .where(and(eq(mediaBlobs.id,iconBlobId), eq(mediaBlobs.ownerId,userId))).limit(1);
      if (!icon) {
        res.status(400).json({error:"Invalid channel icon"});
        return;
      }
    }
    const [existing] = await db
      .select({ id: channels.id })
      .from(channels)
      .where(eq(channels.handle, handle))
      .limit(1);

    if (existing) {
      res.status(409).json({ error: "Channel handle is already taken" });
      return;
    }

    const created = await db.transaction(async (tx) => {
      const [channel] = await tx
        .insert(channels)
        .values({
          ownerId: userId,
          handle,
          name,
          description: description ?? null,
          iconBlobId: iconBlobId ?? null,
          isPublic,
        })
        .returning();

      await tx.insert(channelAdmins).values({
        channelId: channel.id,
        userId,
      });

      await tx.insert(channelFollowers).values({
        channelId: channel.id,
        userId,
      });

      return channel;
    });

    res.status(201).json({
      channel: {
        id: created.id,
        ownerId: created.ownerId,
        handle: created.handle,
        name: created.name,
        description: created.description,
        iconBlobId: created.iconBlobId,
        isPublic: created.isPublic,
        createdAt: created.createdAt.toISOString(),
        followerCount: 1,
        isFollowing: true,
        muted: false,
        isAdmin: true,
        isOwner: true,
      },
    });
  } catch (err) {
    console.error("Create channel error:", err);
    res.status(500).json({ error: "Unable to create channel" });
  }
});

channelsRouter.post("/:id/follow", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid channel ID" });
    return;
  }

  try {
    const [ch] = await db
      .select({ id: channels.id, isPublic: channels.isPublic, ownerId: channels.ownerId })
      .from(channels)
      .where(eq(channels.id, parsedId.data))
      .limit(1);

    if (!ch || (!ch.isPublic && ch.ownerId !== userId)) {
      res.status(404).json({ error: "Channel not found" });
      return;
    }

    await db
      .insert(channelFollowers)
      .values({ channelId: ch.id, userId })
      .onConflictDoNothing();

    void recordChannelAnalytics(ch.id, { newFollowers: 1 });

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Follow channel error:", err);
    res.status(500).json({ error: "Unable to follow channel" });
  }
});

channelsRouter.delete("/:id/follow", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid channel ID" });
    return;
  }

  try {
    const deleted = await db
      .delete(channelFollowers)
      .where(
        and(
          eq(channelFollowers.channelId, parsedId.data),
          eq(channelFollowers.userId, userId)
        )
      )
      .returning({ channelId: channelFollowers.channelId });

    if (deleted.length > 0) {
      void recordChannelAnalytics(parsedId.data, { unfollows: 1 });
    }
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Unfollow channel error:", err);
    res.status(500).json({ error: "Unable to unfollow channel" });
  }
});

channelsRouter.patch("/:id/mute", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  const parsedBody = z.object({ muted: z.boolean() }).safeParse(req.body);
  if (!parsedId.success || !parsedBody.success) {
    res.status(400).json({ error: "Invalid mute update" });
    return;
  }

  try {
    await db
      .update(channelFollowers)
      .set({ muted: parsedBody.data.muted })
      .where(
        and(
          eq(channelFollowers.channelId, parsedId.data),
          eq(channelFollowers.userId, userId)
        )
      );
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Mute channel error:", err);
    res.status(500).json({ error: "Unable to update mute setting" });
  }
});

channelsRouter.get("/:id/posts", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid channel ID" });
    return;
  }

  try {
    const [ch] = await db
      .select()
      .from(channels)
      .where(eq(channels.id, parsedId.data))
      .limit(1);

    if (!ch) {
      res.status(404).json({ error: "Channel not found" });
      return;
    }

    if (!ch.isPublic && !(await isChannelAdminOrOwner(ch.id, userId))) {
      const [follower] = await db
        .select({ userId: channelFollowers.userId })
        .from(channelFollowers)
        .where(
          and(
            eq(channelFollowers.channelId, ch.id),
            eq(channelFollowers.userId, userId)
          )
        )
        .limit(1);
      if (!follower) {
        res.status(403).json({ error: "Private channel" });
        return;
      }
    }

    const postRows = await db
      .select({
        id: channelPosts.id,
        channelId: channelPosts.channelId,
        authorId: channelPosts.authorId,
        authorUsername: users.username,
        authorDisplayName: users.displayName,
        body: channelPosts.body,
        mediaBlobId: channelPosts.mediaBlobId,
        createdAt: channelPosts.createdAt,
      })
      .from(channelPosts)
      .innerJoin(users, eq(users.id, channelPosts.authorId))
      .where(
        and(
          eq(channelPosts.channelId, ch.id),
          isNull(channelPosts.deletedAt)
        )
      )
      .orderBy(desc(channelPosts.createdAt))
      .limit(50);

    const enrichedPosts = await Promise.all(
      postRows.reverse().map(async (post) => {
        const reacts = await db
          .select({
            userId: channelReactions.userId,
            emoji: channelReactions.emoji,
          })
          .from(channelReactions)
          .where(eq(channelReactions.postId, post.id));

        const counts: Record<string, number> = {};
        let myReaction: string | null = null;
        for (const r of reacts) {
          counts[r.emoji] = (counts[r.emoji] || 0) + 1;
          if (r.userId === userId) myReaction = r.emoji;
        }

        return {
          id: post.id,
          channelId: post.channelId,
          authorId: post.authorId,
          authorUsername: post.authorUsername,
          authorDisplayName: post.authorDisplayName,
          body: post.body,
          mediaBlobId: post.mediaBlobId,
          createdAt: post.createdAt.toISOString(),
          reactions: counts,
          myReaction,
        };
      })
    );

    if (postRows.length > 0) {
      void recordChannelAnalytics(ch.id, { postViews: 1 });
    }

    res.status(200).json({ posts: enrichedPosts });
  } catch (err) {
    console.error("Load channel posts error:", err);
    res.status(500).json({ error: "Unable to load channel posts" });
  }
});

channelsRouter.post("/:id/posts", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  const parsedBody = createPostSchema.safeParse(req.body);
  if (!parsedId.success || !parsedBody.success) {
    res.status(400).json({
      error: parsedBody.success
        ? "Invalid channel ID"
        : parsedBody.error.issues[0]?.message || "Invalid post payload",
    });
    return;
  }

  try {
    if (!(await isChannelAdminOrOwner(parsedId.data, userId))) {
      res.status(403).json({ error: "Only channel admins can publish posts" });
      return;
    }

    if (parsedBody.data.mediaBlobId) {
      const [blob] = await db
        .select({ id: mediaBlobs.id })
        .from(mediaBlobs)
        .where(
          and(
            eq(mediaBlobs.id, parsedBody.data.mediaBlobId),
            eq(mediaBlobs.ownerId, userId)
          )
        )
        .limit(1);
      if (!blob) {
        res.status(404).json({ error: "Channel media blob not found" });
        return;
      }
    }

    const [created] = await db
      .insert(channelPosts)
      .values({
        channelId: parsedId.data,
        authorId: userId,
        body: parsedBody.data.body ?? null,
        mediaBlobId: parsedBody.data.mediaBlobId ?? null,
      })
      .returning();

    const [author] = await db
      .select({ username: users.username, displayName: users.displayName })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    res.status(201).json({
      post: {
        id: created.id,
        channelId: created.channelId,
        authorId: created.authorId,
        authorUsername: author.username,
        authorDisplayName: author.displayName,
        body: created.body,
        mediaBlobId: created.mediaBlobId,
        createdAt: created.createdAt.toISOString(),
        reactions: {},
        myReaction: null,
      },
    });
  } catch (err) {
    console.error("Create channel post error:", err);
    res.status(500).json({ error: "Unable to publish channel post" });
  }
});

channelsRouter.delete(
  "/:id/posts/:postId",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedChanId = z.string().uuid().safeParse(req.params.id);
    const parsedPostId = z.string().uuid().safeParse(req.params.postId);
    if (!parsedChanId.success || !parsedPostId.success) {
      res.status(400).json({ error: "Invalid IDs" });
      return;
    }

    try {
      if (!(await isChannelAdminOrOwner(parsedChanId.data, userId))) {
        res.status(403).json({ error: "Only channel admins can delete posts" });
        return;
      }

      await db
        .update(channelPosts)
        .set({ deletedAt: new Date() })
        .where(
          and(
            eq(channelPosts.id, parsedPostId.data),
            eq(channelPosts.channelId, parsedChanId.data)
          )
        );

      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Delete channel post error:", err);
      res.status(500).json({ error: "Unable to delete post" });
    }
  }
);

channelsRouter.put(
  "/:id/posts/:postId/reaction",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedPostId = z.string().uuid().safeParse(req.params.postId);
    const parsedBody = z
      .object({ emoji: z.string().trim().min(1).max(16).nullable() })
      .safeParse(req.body);
    if (!parsedPostId.success || !parsedBody.success) {
      res.status(400).json({ error: "Invalid channel reaction payload" });
      return;
    }

    try {
      if (parsedBody.data.emoji === null) {
        await db
          .delete(channelReactions)
          .where(
            and(
              eq(channelReactions.postId, parsedPostId.data),
              eq(channelReactions.userId, userId)
            )
          );
      } else {
        await db
          .insert(channelReactions)
          .values({
            postId: parsedPostId.data,
            userId,
            emoji: parsedBody.data.emoji,
          })
          .onConflictDoUpdate({
            target: [channelReactions.postId, channelReactions.userId],
            set: { emoji: parsedBody.data.emoji },
          });

        const parsedChanId = z.string().uuid().safeParse(req.params.id);
        if (parsedChanId.success) {
          void recordChannelAnalytics(parsedChanId.data, { reactions: 1 });
        }
      }

      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Channel reaction error:", err);
      res.status(500).json({ error: "Unable to update channel reaction" });
    }
  }
);

export default channelsRouter;
