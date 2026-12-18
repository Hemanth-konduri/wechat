import { recentCalls } from "../services/callHistory";
import { Request, Response, Router } from "express";
import {
  and, sql,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  or,
} from "drizzle-orm";
import { z } from "zod";
import { db, withUserTx } from "../db";
import {
  conversationMembers,
  conversations,
  groupInfo,
  messageReactions,
  messageRecipients,
  messages,
  pinnedMessages,
  starredMessages,
  users,
} from "../db/schema";
import { syncChatContacts } from "../services/chatContacts";
import { requireAuth } from "../middleware/auth";
import { recordUserAnalytics } from "../services/analytics";
import {
  getUserPrivacySettings,
  isBlockedEitherWay,
} from "../services/privacy";
import { getSocketServer } from "../sockets/hub";
import { isUserOnline } from "../sockets/presence";
import type { EncryptedMessagePayload } from "../types/chat";

import { cardRoutes, ensureCards, cardVisibility, CardConflict } from "./cardResponses";

const messagesRouter = Router();

messagesRouter.use(requireAuth);
messagesRouter.use(cardRoutes);

const msgKindSchema = z.enum([
  "text",
  "image",
  "video",
  "sticker",
  "voice",
  "file",
  "folder",
  "location",
  "live_location",
  "poll",
  "poll_vote",
  "event",
  "event_rsvp",
  "decision",
  "system",
]);

const base64Schema = z
  .string()
  .min(1)
  .refine((val) => {
    try {
      return Buffer.from(val, "base64").length > 0;
    } catch {
      return false;
    }
  }, "Invalid base64 payload");

const sendMessageSchema = z.object({
  conversationId: z.string().uuid(),
  clientMsgId: z.string().uuid(),
  visibility: cardVisibility.optional(),
  finalize: z.object({ id: z.string().uuid(), revision: z.number().int().nonnegative() }).optional(),
  kind: msgKindSchema.default("text"),
  ciphertext: base64Schema,
  keyEpoch: z.number().int().positive().optional(),
  mediaBlobId: z.string().uuid().nullable().optional(),
  replyToId: z.string().uuid().nullable().optional(),
  expiresInSec: z.number().int().positive().nullable().optional(),
  recipients: z
    .array(
      z.object({
        recipientId: z.string().uuid(),
        wrappedKey: base64Schema,
      })
    )
    .min(1)
    .max(250),
});

async function getActiveMembers(conversationId: string) {
  return db
    .select({
      userId: conversationMembers.userId,
      role: conversationMembers.role,
      disappearSec: conversationMembers.disappearSec,
    })
    .from(conversationMembers)
    .where(
      and(
        eq(conversationMembers.conversationId, conversationId),
        isNull(conversationMembers.leftAt)
      )
    );
}

messagesRouter.get(
  "/:conversationId",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.conversationId);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid conversation ID" });
      return;
    }
    const conversationId = parsedId.data;

    const beforeParam =
      typeof req.query.before === "string" ? new Date(req.query.before) : null;
    const limitParam = Math.min(
      Math.max(Number(req.query.limit) || 50, 1),
      100
    );

    try {
      const members = await getActiveMembers(conversationId);
      if (!members.some((m) => m.userId === userId)) {
        res.status(403).json({ error: "Not a member of this conversation" });
        return;
      }

      const now = new Date();
      const history = recentCalls(conversationId,userId,
        beforeParam && !Number.isNaN(beforeParam.getTime()) ? beforeParam : null,limitParam)
        .catch(() => { console.error("Unable to load call history"); return []; });
      const rows = await withUserTx(userId, async (tx) => {
        const msgRows = await tx
          .select({
            id: messages.id,
            conversationId: messages.conversationId,
            senderId: messages.senderId,
            senderUsername: users.username,
            senderDisplayName: users.displayName,
            clientMsgId: messages.clientMsgId,
            kind: messages.kind,
            ciphertext: messages.ciphertext,
            keyEpoch: messages.keyEpoch,
            mediaBlobId: messages.mediaBlobId,
            replyToId: messages.replyToId,
            createdAt: messages.createdAt,
            editedAt: messages.editedAt,
            deletedAt: messages.deletedAt,
            expiresAt: messages.expiresAt,
          })
          .from(messages)
          .innerJoin(users, eq(users.id, messages.senderId))
          .where(
            and(
              eq(messages.conversationId, conversationId),
              or(isNull(messages.expiresAt), gt(messages.expiresAt, now)),
              beforeParam && !Number.isNaN(beforeParam.getTime())
                ? lt(messages.createdAt, beforeParam)
                : undefined
            )
          )
          .orderBy(desc(messages.createdAt))
          .limit(limitParam);

        if (msgRows.length === 0) {
          return [];
        }

        const msgIds = msgRows.map((m) => m.id);

        await tx
          .update(messageRecipients)
          .set({ deliveredAt: now })
          .where(
            and(
              inArray(messageRecipients.messageId, msgIds),
              eq(messageRecipients.recipientId, userId),
              isNull(messageRecipients.deliveredAt)
            )
          );

        const [recipientRows, reactionRows, starredRows, pinnedRows] =
          await Promise.all([
            tx
              .select({
                messageId: messageRecipients.messageId,
                recipientId: messageRecipients.recipientId,
                wrappedKey: messageRecipients.wrappedKey,
                deliveredAt: messageRecipients.deliveredAt,
                readAt: messageRecipients.readAt,
              })
              .from(messageRecipients)
              .where(inArray(messageRecipients.messageId, msgIds)),
            tx
              .select({
                messageId: messageReactions.messageId,
                userId: messageReactions.userId,
                reactionCt: messageReactions.reactionCt,
              })
              .from(messageReactions)
              .where(inArray(messageReactions.messageId, msgIds)),
            tx
              .select({ messageId: starredMessages.messageId })
              .from(starredMessages)
              .where(
                and(
                  eq(starredMessages.userId, userId),
                  inArray(starredMessages.messageId, msgIds)
                )
              ),
            tx
              .select({ messageId: pinnedMessages.messageId })
              .from(pinnedMessages)
              .where(
                and(
                  eq(pinnedMessages.conversationId, conversationId),
                  inArray(pinnedMessages.messageId, msgIds)
                )
              ),
          ]);

        const starredSet = new Set(starredRows.map((r) => r.messageId));
        const pinnedSet = new Set(pinnedRows.map((r) => r.messageId));

        return msgRows.reverse().map((m): EncryptedMessagePayload => {
          const recRowsForMsg = recipientRows.filter(
            (r) => r.messageId === m.id
          );
          const myRec = recRowsForMsg.find((r) => r.recipientId === userId);
          const deliveredCount = recRowsForMsg.filter(
            (r) => r.recipientId !== m.senderId && r.deliveredAt !== null
          ).length;
          const readCount = recRowsForMsg.filter(
            (r) => r.recipientId !== m.senderId && r.readAt !== null
          ).length;

          return {
            id: m.id,
            conversationId: m.conversationId,
            senderId: m.senderId,
            senderUsername: m.senderUsername,
            senderDisplayName: m.senderDisplayName,
            clientMsgId: m.clientMsgId,
            kind: m.kind,
            ciphertext: m.ciphertext.toString("base64"),
            wrappedKey: myRec ? myRec.wrappedKey.toString("base64") : null,
            keyEpoch: m.keyEpoch,
            mediaBlobId: m.mediaBlobId,
            replyToId: m.replyToId,
            createdAt: m.createdAt.toISOString(),
            editedAt: m.editedAt ? m.editedAt.toISOString() : null,
            deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
            expiresAt: m.expiresAt ? m.expiresAt.toISOString() : null,
            reactions: reactionRows
              .filter((r) => r.messageId === m.id)
              .map((r) => ({
                userId: r.userId,
                reactionCt: r.reactionCt.toString("base64"),
              })),
            isStarred: starredSet.has(m.id),
            isPinned: pinnedSet.has(m.id),
            deliveredCount,
            readCount,
          };
        });
      });

      res.status(200).json({ messages: rows, calls: await history });
    } catch (err) {
      console.error("Load messages error:", err);
      res.status(500).json({ error: "Unable to load messages" });
    }
  }
);

messagesRouter.post("/", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid message payload",
    });
    return;
  }

  const {
    conversationId,
    clientMsgId,
    visibility, finalize, kind,
    ciphertext,
    keyEpoch,
    mediaBlobId,
    replyToId,
    expiresInSec,
    recipients,
  } = parsed.data;

  try {
    const [[conv], members, [senderUser]] = await Promise.all([
      db.select().from(conversations).where(eq(conversations.id, conversationId)).limit(1),
      getActiveMembers(conversationId),
      db.select({ username: users.username, displayName: users.displayName })
        .from(users).where(eq(users.id, userId)).limit(1),
    ]);

    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const senderMembership = members.find((m) => m.userId === userId);
    if (!senderMembership) {
      res.status(403).json({ error: "Not a member of this conversation" });
      return;
    }

    if (conv.type === "group") {
      const [group] = await db
        .select({ onlyAdminsPost: groupInfo.onlyAdminsPost })
        .from(groupInfo)
        .where(eq(groupInfo.conversationId, conversationId))
        .limit(1);

      if (
        group?.onlyAdminsPost &&
        senderMembership.role !== "owner" &&
        senderMembership.role !== "admin"
      ) {
        res.status(403).json({ error: "Only group admins can post here" });
        return;
      }
    } else {
      const peer = members.find((m) => m.userId !== userId);
      if (peer && (await isBlockedEitherWay(userId, peer.userId))) {
        res.status(403).json({ error: "Cannot send message to blocked user" });
        return;
      }
    }


    const activeMemberIds = new Set(members.map((m) => m.userId));
    const validRecipients = recipients.filter((r) =>
      activeMemberIds.has(r.recipientId)
    );

    if ((visibility && !["poll","event","decision"].includes(kind)) || (finalize && (kind !== "decision" || visibility))) {
      res.status(400).json({error:"Invalid card type"});
      return;
    }
    if (visibility || finalize) await ensureCards();
    const effectiveDisappearSec =
      expiresInSec !== undefined ? expiresInSec : senderMembership.disappearSec;
    const now = new Date();
    const expiresAt = effectiveDisappearSec
      ? new Date(now.getTime() + effectiveDisappearSec * 1000)
      : null;

    const { inserted, duplicate, recipientMap, addedContact } = await withUserTx(
      userId,
      async (tx) => {
        const [existing] = await tx
          .select()
          .from(messages)
          .where(
            and(
              eq(messages.senderId, userId),
              eq(messages.clientMsgId, clientMsgId)
            )
          )
          .limit(1);

        if (existing) {
          const [senderRec] = await tx
            .select({ wrappedKey: messageRecipients.wrappedKey })
            .from(messageRecipients)
            .where(
              and(
                eq(messageRecipients.messageId, existing.id),
                eq(messageRecipients.recipientId, userId)
              )
            )
            .limit(1);

          return {
            inserted: existing,
            duplicate: true,
            recipientMap: new Map(
              senderRec ? [[userId, senderRec.wrappedKey.toString("base64")]] : []
            ),
          };
        }

        if (finalize) {
          const closed = await tx.execute(sql`UPDATE chat_cards c SET closed=true FROM messages m
            WHERE m.id=c.message_id AND m.id=${finalize.id} AND m.sender_id=${userId}
              AND m.conversation_id=${conversationId} AND c.revision=${finalize.revision}
              AND NOT c.closed AND m.deleted_at IS NULL AND (m.expires_at IS NULL OR m.expires_at>now())
            RETURNING c.message_id`);
          if (!closed.rows.length) throw new CardConflict();
        }
        const [created] = await tx
          .insert(messages)
          .values({
            conversationId,
            senderId: userId,
            clientMsgId,
            kind,
            ciphertext: Buffer.from(ciphertext, "base64"),
            keyEpoch: keyEpoch ?? 1,
            mediaBlobId: mediaBlobId ?? null,
            replyToId: replyToId ?? null,
            expiresAt,
          })
          .returning();

        if (visibility) await tx.execute(sql`INSERT INTO chat_cards(message_id,visibility) VALUES(${created.id},${visibility})`);
        const map = new Map<string, string>();
        if (validRecipients.length > 0) {
          await tx
            .insert(messageRecipients)
            .values(
              validRecipients.map((r) => {
                map.set(r.recipientId, r.wrappedKey);
                const onlineNow = isUserOnline(r.recipientId);
                return {
                  messageId: created.id,
                  recipientId: r.recipientId,
                  wrappedKey: Buffer.from(r.wrappedKey, "base64"),
                  deliveredAt:
                    r.recipientId === userId || onlineNow ? now : null,
                  readAt: r.recipientId === userId ? now : null,
                };
              })
            )
            .onConflictDoNothing();
        }

        const addedContact = conv.type === "direct" &&
          await syncChatContacts(tx, userId, conversationId);
        return { inserted: created, duplicate: false, recipientMap: map, addedContact };
      }
    );

    const deliveredCount = Array.from(recipientMap.keys()).filter(
      (id) => id !== userId && isUserOnline(id)
    ).length;

    const buildPayload = (wrappedKey: string | null): EncryptedMessagePayload => ({
      id: inserted.id,
      conversationId: inserted.conversationId,
      senderId: inserted.senderId,
      senderUsername: senderUser.username,
      senderDisplayName: senderUser.displayName,
      clientMsgId: inserted.clientMsgId,
      kind: inserted.kind,
      ciphertext: inserted.ciphertext.toString("base64"),
      wrappedKey,
      keyEpoch: inserted.keyEpoch,
      mediaBlobId: inserted.mediaBlobId,
      replyToId: inserted.replyToId,
      createdAt: inserted.createdAt.toISOString(),
      editedAt: inserted.editedAt ? inserted.editedAt.toISOString() : null,
      deletedAt: inserted.deletedAt ? inserted.deletedAt.toISOString() : null,
      expiresAt: inserted.expiresAt ? inserted.expiresAt.toISOString() : null,
      reactions: [],
      isStarred: false,
      isPinned: false,
      deliveredCount,
      readCount: 0,
    });

    if (!duplicate) {
      const io = getSocketServer();
      if (io) {
        if (addedContact) io.to(`user:${userId}`).emit("contacts_updated");
        for (const member of members) {
          if (finalize) io.to("user:" + member.userId).emit("card_changed", finalize.id);
          const wrapped = recipientMap.get(member.userId) ?? null;
          io.to(`user:${member.userId}`).emit(
            "new_message",
            buildPayload(wrapped)
          );
        }
      }

      void recordUserAnalytics(userId, {
        messagesSent: 1,
        mediaSent: inserted.mediaBlobId ? 1 : 0,
      });
      for (const member of members) {
        if (member.userId !== userId) {
          void recordUserAnalytics(member.userId, { messagesReceived: 1 });
        }
      }
    }

    res.status(duplicate ? 200 : 201).json({
      message: buildPayload(recipientMap.get(userId) ?? null),
      duplicate,
    });
  } catch (err) {
    if (err instanceof CardConflict) { res.status(409).json({error:"Responses changed or this card closed. Review the latest totals."}); return; }
    console.error("Send message error:", err);
    res.status(500).json({ error: "Unable to send message" });
  }
});

messagesRouter.patch("/:messageId", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.messageId);
  const parsedBody = z.object({ ciphertext: base64Schema }).safeParse(req.body);
  if (!parsedId.success || !parsedBody.success) {
    res.status(400).json({ error: "Invalid message edit payload" });
    return;
  }

  try {
    const editedAt = new Date();
    const updated = await withUserTx(userId, async (tx) => {
      const rows = await tx
        .update(messages)
        .set({
          ciphertext: Buffer.from(parsedBody.data.ciphertext, "base64"),
          editedAt,
        })
        .where(
          and(
            eq(messages.id, parsedId.data),
            eq(messages.senderId, userId),
            isNull(messages.deletedAt)
          )
        )
        .returning({
          id: messages.id,
          conversationId: messages.conversationId,
        });
      return rows[0] ?? null;
    });

    if (!updated) {
      res.status(404).json({ error: "Message not found or cannot be edited" });
      return;
    }

    const io = getSocketServer();
    if (io) {
      const members = await getActiveMembers(updated.conversationId);
      for (const m of members) {
        io.to(`user:${m.userId}`).emit("message_updated", {
          conversationId: updated.conversationId,
          messageId: updated.id,
          ciphertext: parsedBody.data.ciphertext,
          editedAt: editedAt.toISOString(),
        });
      }
    }

    res.status(200).json({ ok: true, editedAt: editedAt.toISOString() });
  } catch (err) {
    console.error("Edit message error:", err);
    res.status(500).json({ error: "Unable to edit message" });
  }
});

messagesRouter.delete("/:messageId", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.messageId);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid message ID" });
    return;
  }

  try {
    const deletedAt = new Date();
    const deleted = await withUserTx(userId, async (tx) => {
      const rows = await tx
        .update(messages)
        .set({
          deletedAt,
          ciphertext: Buffer.alloc(0),
        })
        .where(
          and(
            eq(messages.id, parsedId.data),
            eq(messages.senderId, userId),
            isNull(messages.deletedAt)
          )
        )
        .returning({
          id: messages.id,
          conversationId: messages.conversationId,
        });
      return rows[0] ?? null;
    });

    if (!deleted) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    const io = getSocketServer();
    if (io) {
      const members = await getActiveMembers(deleted.conversationId);
      for (const m of members) {
        io.to(`user:${m.userId}`).emit("message_deleted", {
          conversationId: deleted.conversationId,
          messageId: deleted.id,
          deletedAt: deletedAt.toISOString(),
        });
      }
    }

    res.status(200).json({ ok: true, deletedAt: deletedAt.toISOString() });
  } catch (err) {
    console.error("Delete message error:", err);
    res.status(500).json({ error: "Unable to delete message" });
  }
});

messagesRouter.post(
  "/:messageId/read",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.messageId);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid message ID" });
      return;
    }

    try {
      const now = new Date();
      const result = await withUserTx(userId, async (tx) => {
        const [msg] = await tx
          .select({
            id: messages.id,
            conversationId: messages.conversationId,
            senderId: messages.senderId,
          })
          .from(messages)
          .where(eq(messages.id, parsedId.data))
          .limit(1);

        if (!msg) return null;

        const [rec] = await tx
          .select({
            deliveredAt: messageRecipients.deliveredAt,
            readAt: messageRecipients.readAt,
          })
          .from(messageRecipients)
          .where(
            and(
              eq(messageRecipients.messageId, msg.id),
              eq(messageRecipients.recipientId, userId)
            )
          )
          .limit(1);

        if (!rec) return null;

        const convMessageIds = await tx
          .select({ id: messages.id })
          .from(messages)
          .where(eq(messages.conversationId, msg.conversationId));

        if (convMessageIds.length > 0) {
          await tx
            .update(messageRecipients)
            .set({
              deliveredAt: rec.deliveredAt ?? now,
              readAt: now,
            })
            .where(
              and(
                eq(messageRecipients.recipientId, userId),
                isNull(messageRecipients.readAt),
                inArray(
                  messageRecipients.messageId,
                  convMessageIds.map((m) => m.id)
                )
              )
            );
        }

        return { msg, newlyRead: !rec.readAt };
      });

      if (!result) {
        res.status(404).json({ error: "Message recipient record not found" });
        return;
      }

      if (result.newlyRead && result.msg.senderId !== userId) {
        const privacy = await getUserPrivacySettings(userId);
        if (!privacy || privacy.readReceipts) {
          getSocketServer()
            ?.to(`user:${result.msg.senderId}`)
            .emit("message_read", {
              conversationId: result.msg.conversationId,
              messageId: result.msg.id,
              readerId: userId,
              readAt: now.toISOString(),
            });
        }
      }

      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Mark message read error:", err);
      res.status(500).json({ error: "Unable to mark message read" });
    }
  }
);

messagesRouter.put(
  "/:messageId/reaction",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.messageId);
    const parsedBody = z
      .object({ reactionCt: base64Schema.nullable() })
      .safeParse(req.body);
    if (!parsedId.success || !parsedBody.success) {
      res.status(400).json({ error: "Invalid reaction payload" });
      return;
    }

    try {
      const msg = await withUserTx(userId, async (tx) => {
        const [row] = await tx
          .select({
            id: messages.id,
            conversationId: messages.conversationId,
          })
          .from(messages)
          .where(eq(messages.id, parsedId.data))
          .limit(1);
        return row ?? null;
      });

      if (!msg) {
        res.status(404).json({ error: "Message not found" });
        return;
      }

      if (parsedBody.data.reactionCt === null) {
        await db
          .delete(messageReactions)
          .where(
            and(
              eq(messageReactions.messageId, msg.id),
              eq(messageReactions.userId, userId)
            )
          );
      } else {
        const buf = Buffer.from(parsedBody.data.reactionCt, "base64");
        await db
          .insert(messageReactions)
          .values({
            messageId: msg.id,
            userId,
            reactionCt: buf,
          })
          .onConflictDoUpdate({
            target: [messageReactions.messageId, messageReactions.userId],
            set: { reactionCt: buf, createdAt: new Date() },
          });
      }

      const io = getSocketServer();
      if (io) {
        const members = await getActiveMembers(msg.conversationId);
        for (const m of members) {
          io.to(`user:${m.userId}`).emit("message_reaction", {
            conversationId: msg.conversationId,
            messageId: msg.id,
            userId,
            reactionCt: parsedBody.data.reactionCt,
          });
        }
      }

      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Reaction error:", err);
      res.status(500).json({ error: "Unable to update reaction" });
    }
  }
);

messagesRouter.post(
  "/:messageId/star",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.messageId);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid message ID" });
      return;
    }

    try {
      const msg = await withUserTx(userId, async (tx) => {
        const [row] = await tx
          .select({ id: messages.id })
          .from(messages)
          .where(eq(messages.id, parsedId.data))
          .limit(1);
        return row ?? null;
      });

      if (!msg) {
        res.status(404).json({ error: "Message not found" });
        return;
      }

      await db
        .insert(starredMessages)
        .values({ userId, messageId: msg.id })
        .onConflictDoNothing();

      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Star message error:", err);
      res.status(500).json({ error: "Unable to star message" });
    }
  }
);

messagesRouter.delete(
  "/:messageId/star",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.messageId);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid message ID" });
      return;
    }

    try {
      await db
        .delete(starredMessages)
        .where(
          and(
            eq(starredMessages.userId, userId),
            eq(starredMessages.messageId, parsedId.data)
          )
        );
      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Unstar message error:", err);
      res.status(500).json({ error: "Unable to unstar message" });
    }
  }
);

messagesRouter.post("/:messageId/pin", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.messageId);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid message ID" });
    return;
  }

  try {
    const msg = await withUserTx(userId, async (tx) => {
      const [row] = await tx
        .select({ id: messages.id, conversationId: messages.conversationId })
        .from(messages)
        .where(eq(messages.id, parsedId.data))
        .limit(1);
      return row ?? null;
    });

    if (!msg) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    await db
      .insert(pinnedMessages)
      .values({
        conversationId: msg.conversationId,
        messageId: msg.id,
        pinnedBy: userId,
      })
      .onConflictDoNothing();

    const io = getSocketServer();
    if (io) {
      const members = await getActiveMembers(msg.conversationId);
      for (const m of members) {
        io.to(`user:${m.userId}`).emit("conversation_updated", {
          conversationId: msg.conversationId,
        });
      }
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Pin message error:", err);
    res.status(500).json({ error: "Unable to pin message" });
  }
});

messagesRouter.delete(
  "/:messageId/pin",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.messageId);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid message ID" });
      return;
    }

    try {
      const msg = await withUserTx(userId, async (tx) => {
        const [row] = await tx
          .select({ id: messages.id, conversationId: messages.conversationId })
          .from(messages)
          .where(eq(messages.id, parsedId.data))
          .limit(1);
        return row ?? null;
      });

      if (!msg) {
        res.status(404).json({ error: "Message not found" });
        return;
      }

      await db
        .delete(pinnedMessages)
        .where(
          and(
            eq(pinnedMessages.conversationId, msg.conversationId),
            eq(pinnedMessages.messageId, msg.id)
          )
        );

      const io = getSocketServer();
      if (io) {
        const members = await getActiveMembers(msg.conversationId);
        for (const m of members) {
          io.to(`user:${m.userId}`).emit("conversation_updated", {
            conversationId: msg.conversationId,
          });
        }
      }

      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Unpin message error:", err);
      res.status(500).json({ error: "Unable to unpin message" });
    }
  }
);

export default messagesRouter;
