import type { CallIceCandidatePayload, CallEndReason } from "../types/chat";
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
      // A phone can reconnect while the privacy or last-seen queries are pending.
      if (isUserOnline(userId) !== isOnline) return;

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

  type Call = {
    id: string;
    caller: string;
    source: string;
    recipient: string;
    ringing: Set<string>;
    answered?: string;
    early: CallIceCandidatePayload[];
    timer: NodeJS.Timeout;
  };
  const calls = new Map<string, Call>();
  function remove(call: Call) {
    clearTimeout(call.timer);
    calls.delete(call.id);
  }
  function finish(call: Call, from: string, reason: CallEndReason = "ended") {
    remove(call);
    const event = { callId: call.id, reason };
    if (from !== call.source) {
      io.to(call.source).emit("call_end", { ...event, fromUserId: call.recipient });
    }
    for (const id of call.ringing) {
      if (id !== from) io.to(id).emit("call_end", { ...event, fromUserId: call.caller });
    }
  }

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
      const id = payload.callId;
      if (calls.has(id) || payload.targetUserId === userId) return;
      if ([...calls.values()].some(call => call.source === socket.id)) return;
      // Reserve the call before awaiting membership so trickle ICE cannot overtake it.
      const call: Call = {
        id, caller: userId, source: socket.id, recipient: payload.targetUserId,
        ringing: new Set(), early: [],
        timer: setTimeout(() => finish(call, "", "missed"), 60000),
      };
      calls.set(id, call);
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

        if (calls.get(id) !== call) return;
        const callerInConv = members.some((m) => m.userId === userId);
        const targetInConv = members.some((m) => m.userId === payload.targetUserId);
        if (!callerInConv || !targetInConv) {
          remove(call);
          socket.emit("call_unavailable", {
            callId: payload.callId,
            reason: "not_member",
          });
          return;
        }
        if (blockRows.length > 0) {
          remove(call);
          socket.emit("call_unavailable", {
            callId: payload.callId,
            reason: "blocked",
          });
          return;
        }
        if (!isUserOnline(payload.targetUserId)) {
          remove(call);
          socket.emit("call_unavailable", {
            callId: payload.callId,
            reason: "offline",
          });
          return;
        }

        call.ringing = new Set(io.sockets.adapter.rooms.get("user:" + call.recipient));
        io.to([...call.ringing]).emit("call_offer", {
          callId: payload.callId,
          conversationId: payload.conversationId,
          fromUserId: userId,
          callerName: payload.callerName,
          callerAvatarBlobId: payload.callerAvatarBlobId,
          mediaType: payload.mediaType,
          sdp: payload.sdp,
        });
        for (const candidate of call.early) {
          io.to([...call.ringing]).emit("call_ice", { callId: id, fromUserId: userId, candidate });
        }
        call.early = [];
      } catch (err) {
        if (calls.get(id) === call) finish(call, "");
        console.error("Call offer error:", err);
      }
    });

    socket.on("call_answer", (payload) => {
      if (!payload?.callId || !payload?.targetUserId || !payload?.sdp) return;
      const call = calls.get(payload.callId);
      if (!call || call.answered || !call.ringing.has(socket.id) || payload.targetUserId !== call.caller) return;
      clearTimeout(call.timer);
      call.answered = socket.id;
      for (const other of call.ringing) {
        if (other !== socket.id) io.to(other).emit("call_end", {
          callId: call.id, fromUserId: call.caller, reason: "ended",
        });
      }
      call.ringing = new Set([socket.id]);
      io.to(call.source).emit("call_answer", {
        callId: call.id, fromUserId: userId, sdp: payload.sdp,
      });
    });

    socket.on("call_ice", (payload) => {
      const call = calls.get(payload?.callId);
      if (!call || !payload.candidate) return;
      const event = { callId: call.id, fromUserId: userId, candidate: payload.candidate };
      if (call.source === socket.id && payload.targetUserId === call.recipient) {
        if (call.ringing.size) io.to([...call.ringing]).emit("call_ice", event);
        else if (call.early.length < 64) call.early.push(payload.candidate);
      } else if (socket.id === call.answered && payload.targetUserId === call.caller) {
        io.to(call.source).emit("call_ice", event);
      }
    });

    socket.on("call_end", (payload) => {
      const call = calls.get(payload?.callId);
      if (!call || (call.source !== socket.id && !call.ringing.has(socket.id))) return;
      if (payload.reason === "busy" && call.ringing.size > 1 && call.ringing.delete(socket.id)) return;
      finish(call, socket.id, payload.reason);
    });

    socket.on("disconnect", async () => {
      for (const call of calls.values()) {
        if (call.source === socket.id || (call.ringing.delete(socket.id) && !call.ringing.size)) {
          finish(call, socket.id);
        }
      }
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
