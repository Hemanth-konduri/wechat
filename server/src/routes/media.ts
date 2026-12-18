import { pipeline } from "node:stream/promises";
import { b2 } from "../services/b2";
import { cloudMedia, prepareCloud, purgeUnlinked, StorageFull, UploadBatch } from "../services/cloudMedia";
import { pool } from "../db";
import crypto, { randomUUID } from "crypto";
import express, { Request, Response, Router } from "express";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, withUserTx } from "../db";
import {
  channelAdmins,
  channelFollowers,
  channelPosts,
  channels,
  conversationMembers,
  groupInfo,
  mediaBlobs,
  messages,
  stories,
  storyViewers,
  users,
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import { canViewSetting } from "../services/privacy";
import { mediaStorage } from "../services/storage";

const mediaRouter = Router();
const MAX_MEDIA_BYTES = 104_857_600; // 100 MB (matches schema.sql constraint)

mediaRouter.use(requireAuth);

async function canAccessMediaBlob(
  viewerId: string,
  blob: typeof mediaBlobs.$inferSelect
): Promise<boolean> {
  if (blob.ownerId === viewerId) return true;

  const visibleInChat = await withUserTx(viewerId, async (tx) => {
    const rows = await tx
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(eq(messages.mediaBlobId, blob.id), isNull(messages.deletedAt))
      )
      .limit(1);
    return rows.length > 0;
  });
  if (visibleInChat) return true;

  const [avatarOwner] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.avatarBlobId, blob.id), eq(users.isActive, true)))
    .limit(1);

  if (avatarOwner) {
    return canViewSetting(viewerId, avatarOwner.id, "profile_photo");
  }

  const [groupWithIcon] = await db
    .select({ conversationId: groupInfo.conversationId })
    .from(groupInfo)
    .where(eq(groupInfo.iconBlobId, blob.id))
    .limit(1);

  if (groupWithIcon) {
    const [member] = await db
      .select({ userId: conversationMembers.userId })
      .from(conversationMembers)
      .where(
        and(
          eq(conversationMembers.conversationId, groupWithIcon.conversationId),
          eq(conversationMembers.userId, viewerId),
          isNull(conversationMembers.leftAt)
        )
      )
      .limit(1);
    if (member) return true;
  }

  const now = new Date();
  const [storyRow] = await db
    .select({ id: stories.id })
    .from(stories)
    .innerJoin(storyViewers, eq(storyViewers.storyId, stories.id))
    .where(
      and(
        eq(stories.mediaBlobId, blob.id),
        gt(stories.expiresAt, now),
        eq(storyViewers.viewerId, viewerId)
      )
    )
    .limit(1);

  if (storyRow) return true;

  const [channelIcon] = await db.select({ channelId: channels.id, isPublic: channels.isPublic, ownerId: channels.ownerId })
    .from(channels).where(and(eq(channels.iconBlobId, blob.id), eq(channels.ownerId, blob.ownerId))).limit(1);
  const [channelPost] = await db
    .select({
      channelId: channels.id,
      isPublic: channels.isPublic,
      ownerId: channels.ownerId,
    })
    .from(channelPosts)
    .innerJoin(channels, eq(channels.id, channelPosts.channelId))
    .where(
      and(
        eq(channelPosts.mediaBlobId, blob.id),
        isNull(channelPosts.deletedAt)
      )
    )
    .limit(1);

  const channelPostRow = channelIcon ?? channelPost;
  if (channelPostRow) {
    if (channelPostRow.isPublic || channelPostRow.ownerId === viewerId) {
      return true;
    }
    const [follower] = await db
      .select({ userId: channelFollowers.userId })
      .from(channelFollowers)
      .where(
        and(
          eq(channelFollowers.channelId, channelPostRow.channelId),
          eq(channelFollowers.userId, viewerId)
        )
      )
      .limit(1);
    if (follower) return true;

    const [admin] = await db
      .select({ userId: channelAdmins.userId })
      .from(channelAdmins)
      .where(
        and(
          eq(channelAdmins.channelId, channelPostRow.channelId),
          eq(channelAdmins.userId, viewerId)
        )
      )
      .limit(1);
    if (admin) return true;
  }

  return false;
}

mediaRouter.post(
  "/upload",
  express.raw({
    type: "application/octet-stream",
    limit: MAX_MEDIA_BYTES,
  }),
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;

    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({
        error: "Expected non-empty application/octet-stream body",
      });
      return;
    }

    const buf = req.body;
    if (buf.length > MAX_MEDIA_BYTES) {
      res.status(413).json({ error: "File exceeds 100 MB limit" });
      return;
    }

    const computedSha256 = crypto.createHash("sha256").update(buf).digest();
    const expectedShaHeader = req.headers["x-ciphertext-sha256"];
    if (typeof expectedShaHeader === "string" && expectedShaHeader.trim()) {
      const expectedBuf = Buffer.from(expectedShaHeader.trim(), "base64");
      if (!computedSha256.equals(expectedBuf)) {
        res.status(400).json({ error: "Ciphertext SHA-256 mismatch" });
        return;
      }
    }

    const expiresHeader = req.headers["x-expires-in-sec"];
    let expiresAt: Date | null = null;
    if (typeof expiresHeader === "string" && expiresHeader.trim()) {
      const sec = Number(expiresHeader);
      if (Number.isFinite(sec) && sec > 0) {
        expiresAt = new Date(Date.now() + sec * 1000);
      }
    }

    const blobId = randomUUID();
    const storagePath = `${blobId}.bin`;

    try {
      if (b2) {
        await prepareCloud();
        const tx = await pool.connect();
        const batch = new UploadBatch();
        try {
          await tx.query("BEGIN");
          await tx.query(`INSERT INTO media_blobs
            (id,owner_id,storage_path,size_bytes,ciphertext_sha256,expires_at)
            VALUES ($1,$2,$3,$4,$5,$6)`,
            [blobId, userId, storagePath, buf.length, computedSha256, expiresAt]);
          await batch.store(tx, { media: blobId }, [buf]);
          await batch.commit(tx);
        } catch (err) {
          await batch.rollback(tx);
          throw err;
        } finally { tx.release(); }
        res.status(201).json({ id: blobId, sizeBytes: buf.length,
          ciphertextSha256: computedSha256.toString("base64"), expiresAt });
        return;
      }
      await mediaStorage.saveBlob(storagePath, buf);

      const [created] = await db
        .insert(mediaBlobs)
        .values({
          id: blobId,
          ownerId: userId,
          storagePath,
          sizeBytes: buf.length,
          ciphertextSha256: computedSha256,
          expiresAt,
        })
        .returning();

      res.status(201).json({
        id: created.id,
        sizeBytes: created.sizeBytes,
        ciphertextSha256: created.ciphertextSha256.toString("base64"),
        expiresAt: created.expiresAt ? created.expiresAt.toISOString() : null,
      });
    } catch (err) {
      if (!b2) await mediaStorage.deleteBlob(storagePath).catch(() => undefined);
      if (err instanceof StorageFull) {
        res.status(507).json({ error: err.message });
        return;
      }
      console.error("Media upload error:", (err as Error).name);
      res.status(500).json({ error: "Unable to store media blob" });
    }
  }
);

mediaRouter.get("/:id", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid media blob ID" });
    return;
  }

  try {
    const [blob] = await db
      .select()
      .from(mediaBlobs)
      .where(eq(mediaBlobs.id, parsedId.data))
      .limit(1);

    if (!blob) {
      res.status(404).json({ error: "Media blob not found" });
      return;
    }

    if (blob.expiresAt && blob.expiresAt.getTime() <= Date.now()) {
      res.status(410).json({ error: "Media blob has expired" });
      return;
    }

    const allowed = await canAccessMediaBlob(userId, blob);
    if (!allowed) {
      res.status(403).json({ error: "Access denied to this media blob" });
      return;
    }

    const remote = await cloudMedia(blob.id);
    if (!remote && !(await mediaStorage.blobExists(blob.storagePath))) {
      res.status(404).json({ error: "Stored media file missing" });
      return;
    }

    if (remote && (!remote.digest.equals(blob.ciphertextSha256) || remote.byte_count !== blob.sizeBytes))
      throw new Error("Media integrity check failed");
    const stream = remote ? await b2!.stream(remote) : mediaStorage.readBlobStream(blob.storagePath);
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Length", String(blob.sizeBytes));
    res.setHeader(
      "X-Ciphertext-Sha256",
      blob.ciphertextSha256.toString("base64")
    );
    res.setHeader("Cache-Control", "private, max-age=3600");

    await pipeline(stream, res);
  } catch (err) {
    if (res.destroyed || res.headersSent) return;
    console.error("Media download error:", (err as Error).name);
    res.status(500).json({ error: "Unable to download media blob" });
  }
});

mediaRouter.delete("/:id", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid media blob ID" });
    return;
  }

  try {
    const [deleted] = await db
      .delete(mediaBlobs)
      .where(
        and(eq(mediaBlobs.id, parsedId.data), eq(mediaBlobs.ownerId, userId))
      )
      .returning({ storagePath: mediaBlobs.storagePath });

    if (!deleted) {
      res.status(404).json({ error: "Media blob not found" });
      return;
    }

    await mediaStorage.deleteBlob(deleted.storagePath);
    void purgeUnlinked().catch(() => console.warn("B2 deletion queued for retry"));
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Delete media error:", err);
    res.status(500).json({ error: "Unable to delete media blob" });
  }
});

export default mediaRouter;
