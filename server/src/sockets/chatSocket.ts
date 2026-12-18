import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db, withUserTx } from "../db";
import {
  blocks,
  contacts,
  conversationMembers,
  conversations,
  messageRecipients,
  presence,
} from "../db/schema";
import { canViewSetting, getUserPrivacySettings } from "../services/privacy";
import { verifyAccessToken } from "../utils/crypto";
import { setSocketServer, type TypedSocketServer } from "./hub";
import {
  isUserOnline,
  markSocketOffline,
  markSocketOnline,
} from "./presence";

async function broadcastPresenceToContacts(
  io: TypedSocketServer,
  userId: string,
  isOnline: boolean,
  lastSeenAt: string | null
) {
  try {
    const [targetPrivacy, contactRows, myDirectConvs] = await Promise.all([
      getUserPrivacySettings(userId),
      db
        .select({ contactId: contacts.contactId })
        .from(contacts)
        .where(
          and(eq(contacts.ownerId, userId), eq(contacts.status, "accepted"))
        ),
      db
        .select({ conversationId: conversationMembers.conversationId })
        .from(conversationMembers)
        .innerJoin(
          conversations,
          eq(conversations.id, conversationMembers.conversationId)
        )
        .where(
          and(
            eq(conversationMembers.userId, userId),
            eq(conversations.type, "direct"),
            isNull(conversationMembers.leftAt)
          )
        ),
    ]);

    const recipientIds = new Set<string>(contactRows.map((r) => r.contactId));

    if (myDirectConvs.length > 0) {
      const convIds = myDirectConvs.map((c) => c.conversationId);
      const peers = await db
        .select({ userId: conversationMembers.userId })
        .from(conversationMembers)
        .where(
          and(
            inArray(conversationMembers.conversationId, convIds),
            isNull(conversationMembers.leftAt)
          )
        );

      for (const p of peers) {
        if (p.userId !== userId) {
          recipientIds.add(p.userId);
        }
      }
    }

    for (const targetUserId of recipientIds) {
      if (!isUserOnline(targetUserId)) continue;

      const [canOnline, canLastSeen] = await Promise.all([
        canViewSetting(targetUserId, userId, "online", targetPrivacy),
        canViewSetting(targetUserId, userId, "last_seen", targetPrivacy),
      ]);

      if (!canOnline && !canLastSeen) continue;

      io.to(`user:${targetUserId}`).emit("presence_update", {
        userId,
        isOnline: canOnline ? isOnline : false,
        lastSeenAt: canLastSeen ? lastSeenAt : null,
      });
    }
  } catch (err) {
    console.error("Presence broadcast error:", err);
  }
}

async function flushPendingDeliveries(io: TypedSocketServer, userId: string) {
  try {
    const deliveredCount = await withUserTx(userId, async (tx) => {
      const rows = await tx
        .update(messageRecipients)
        .set({ deliveredAt: new Date() })
        .where(
          and(
            eq(messageRecipients.recipientId, userId),
            isNull(messageRecipients.deliveredAt)
          )
        )
        .returning({ messageId: messageRecipients.messageId });
      return rows.length;
    });

    if (deliveredCount > 0) {
      io.to(`user:${userId}`).emit("sync_conversations");
    }
  } catch (err) {
    console.error("Flush pending deliveries error:", err);
  }
}

export function registerChatHandlers(io: TypedSocketServer) {
  setSocketServer(io);

  io.use((socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === "string"
        ? socket.handshake.auth.token
        : "";

    if (!token) {
      next(new Error("Unauthorized: missing access token"));
      return;
    }

    try {
      const payload = verifyAccessToken(token);
      socket.data.userId = payload.sub;
      socket.data.sessionId = payload.sid;
      socket.data.username = payload.username;
      next();
    } catch {
      next(new Error("Unauthorized: invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const { userId, username } = socket.data;
    socket.join(`user:${userId}`);

    const becameOnline = markSocketOnline(userId, socket.id);
    if (becameOnline) {
      void broadcastPresenceToContacts(io, userId, true, null);
    }
    void flushPendingDeliveries(io, userId);

    console.log(`Socket connected: ${socket.id} (${username})`);

    socket.on("conversation_typing", async ({ conversationId, isTyping }) => {
      if (!conversationId) return;

      try {
        const privacy = await getUserPrivacySettings(userId);
        if (privacy && !privacy.typingIndicator) {
          return;
        }

        const members = await db
          .select({ userId: conversationMembers.userId })
          .from(conversationMembers)
          .where(
            and(
              eq(conversationMembers.conversationId, conversationId),
              isNull(conversationMembers.leftAt)
            )
          );

        const isActiveMember = members.some((m) => m.userId === userId);
        if (!isActiveMember) return;

        for (const member of members) {
          if (member.userId === userId) continue;
          io.to(`user:${member.userId}`).emit("conversation_typing", {
            conversationId,
            userId,
            username,
            isTyping,
          });
        }
      } catch (err) {
        console.error("Typing event error:", err);
      }
    });

    socket.on("call_offer", async (payload) => {
      if (!payload?.callId || !payload?.conversationId || !payload?.targetUserId) {
        return;
      }
      try {
        const [members, blockRows] = await Promise.all([
          db
            .select({ userId: conversationMembers.userId })
            .from(conversationMembers)
            .where(
              and(
                eq(conversationMembers.conversationId, payload.conversationId),
                isNull(conversationMembers.leftAt)
              )
            ),
          db
            .select({ blockerId: blocks.blockerId })
            .from(blocks)
            .where(
              or(
                and(
                  eq(blocks.blockerId, userId),
                  eq(blocks.blockedId, payload.targetUserId)
                ),
                and(
                  eq(blocks.blockerId, payload.targetUserId),
                  eq(blocks.blockedId, userId)
                )
              )
            )
            .limit(1),
        ]);

        const callerInConv = members.some((m) => m.userId === userId);
        const targetInConv = members.some((m) => m.userId === payload.targetUserId);
        if (!callerInConv || !targetInConv) {
          socket.emit("call_unavailable", {
            callId: payload.callId,
            reason: "not_member",
          });
          return;
        }
        if (blockRows.length > 0) {
          socket.emit("call_unavailable", {
            callId: payload.callId,
            reason: "blocked",
          });
          return;
        }
        if (!isUserOnline(payload.targetUserId)) {
          socket.emit("call_unavailable", {
            callId: payload.callId,
            reason: "offline",
          });
          return;
        }

        io.to(`user:${payload.targetUserId}`).emit("call_offer", {
          callId: payload.callId,
          conversationId: payload.conversationId,
          fromUserId: userId,
          callerName: payload.callerName,
          callerAvatarBlobId: payload.callerAvatarBlobId,
          mediaType: payload.mediaType,
          sdp: payload.sdp,
        });
      } catch (err) {
        console.error("Call offer error:", err);
      }
    });

    socket.on("call_answer", (payload) => {
      if (!payload?.callId || !payload?.targetUserId || !payload?.sdp) return;
      io.to(`user:${payload.targetUserId}`).emit("call_answer", {
        callId: payload.callId,
        fromUserId: userId,
        sdp: payload.sdp,
      });
    });

    socket.on("call_ice", (payload) => {
      if (!payload?.callId || !payload?.targetUserId || !payload?.candidate) return;
      io.to(`user:${payload.targetUserId}`).emit("call_ice", {
        callId: payload.callId,
        fromUserId: userId,
        candidate: payload.candidate,
      });
    });

    socket.on("call_end", (payload) => {
      if (!payload?.callId || !payload?.targetUserId) return;
      io.to(`user:${payload.targetUserId}`).emit("call_end", {
        callId: payload.callId,
        fromUserId: userId,
        reason: payload.reason,
      });
    });

    socket.on("disconnect", async () => {
      const wentOffline = markSocketOffline(userId, socket.id);
      if (wentOffline) {
        const now = new Date();
        try {
          await db
            .insert(presence)
            .values({ userId, lastSeenAt: now })
            .onConflictDoUpdate({
              target: presence.userId,
              set: { lastSeenAt: now },
            });
        } catch (err) {
          console.error("Failed to persist last_seen_at:", err);
        }
        void broadcastPresenceToContacts(io, userId, false, now.toISOString());
      }

      console.log(`Socket disconnected: ${socket.id}`);
    });
  });
}
