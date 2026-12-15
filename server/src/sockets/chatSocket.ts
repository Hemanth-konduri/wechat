import { and, eq, isNull } from "drizzle-orm";
import { db, withUserTx } from "../db";
import {
  contacts,
  conversationMembers,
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
    const [targetPrivacy, contactRows] = await Promise.all([
      getUserPrivacySettings(userId),
      db
        .select({ contactId: contacts.contactId })
        .from(contacts)
        .where(
          and(eq(contacts.ownerId, userId), eq(contacts.status, "accepted"))
        ),
    ]);

    for (const row of contactRows) {
      if (!isUserOnline(row.contactId)) continue;

      const [canOnline, canLastSeen] = await Promise.all([
        canViewSetting(row.contactId, userId, "online", targetPrivacy),
        canViewSetting(row.contactId, userId, "last_seen", targetPrivacy),
      ]);

      if (!canOnline && !canLastSeen) continue;

      io.to(`user:${row.contactId}`).emit("presence_update", {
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
