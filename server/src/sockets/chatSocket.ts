import { saveCall } from "../services/callHistory";
import type { CallRecord } from "../types/chat";
import { createHmac, randomUUID } from "node:crypto";
import { z } from "zod";
import type { CallIceCandidatePayload, CallEndReason } from "../types/chat";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db, withUserTx } from "../db";
import {
  users,
  blocks,
  contacts,
  conversationMembers,
  conversations,
  messageRecipients,
  presence,
} from "../db/schema";
import { canViewSetting, getUserPrivacySettings } from "../services/privacy";
import { verifyAccessToken } from "../utils/crypto";
import { onCallBlock, setSocketServer, type TypedSocketServer } from "./hub";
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

const sdp = z.string().min(1).max(65536);
const callIdSchema = z.string().min(1).max(80);
const offerSchema = z.object({
  callId: callIdSchema, conversationId: z.string().uuid(), targetUserId: z.string().uuid(),
  mediaType: z.enum(["audio", "video"]),
  sdp: z.object({type:z.literal("offer"),sdp}),
});
const iceSchema = z.object({
  candidate:z.string().max(2048), sdpMid:z.string().max(64).nullish(),
  sdpMLineIndex:z.number().int().min(0).max(32).nullish(), usernameFragment:z.string().max(256).nullish(),
});

export function registerChatHandlers(io: TypedSocketServer) {
  setSocketServer(io);

  type Call = {
    id: string;
    caller: string;
    source: string;
    recipient: string;
    ringing: Set<string>;
    answered?: string;
    conversationId: string;
    mediaType: CallRecord["mediaType"];
    eligible?: boolean;
    lifetime?: number;
    connectedAt?: number;
    early: CallIceCandidatePayload[];
    candidates: number;
    restarts?: number;
    restarting?: boolean;
    timer: NodeJS.Timeout;
  };
  const calls = new Map<string, Call>();
  const attempts = new Map<string, number>();
  onCallBlock((a,b) => {
    for (const call of calls.values()) {
      if ((call.caller===a && call.recipient===b) || (call.recipient===a && call.caller===b)) finish(call,"");
    }
  });
  function remove(call: Call) {
    clearTimeout(call.timer);
    calls.delete(call.id);
  }
  function record(call: Call, outcome: CallRecord["outcome"]) {
    if (!call.eligible) return;
    call.eligible = false;
    const now = Date.now();
    const row: CallRecord = {
      id: randomUUID(), conversationId:call.conversationId, caller:call.caller, recipient:call.recipient,
      mediaType:call.mediaType, outcome, createdAt:new Date(now).toISOString(),
      seconds:call.connectedAt ? Math.max(1,Math.round((now-call.connectedAt)/1000)) : 0,
      expiresAt:call.lifetime ? new Date(now+call.lifetime*1000).toISOString() : null,
    };
    io.to(["user:"+call.caller, "user:"+call.recipient]).emit("call_history",row);
    void saveCall(row).catch(() => console.error("Unable to save call history"));
  }
  function finish(call: Call, from: string, reason: CallEndReason = "ended") {
    remove(call);
    record(call, call.connectedAt ? "connected" : call.answered ? "failed"
      : reason === "declined" || reason === "busy" ? reason : "missed");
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

    const secret = process.env.TURN_SHARED_SECRET?.trim();
    const staticUser = process.env.TURN_USERNAME?.trim();
    const staticCred = process.env.TURN_CREDENTIAL?.trim();
    const urls = process.env.TURN_URLS?.split(",").map(v=>v.trim()).filter(v=>/^turns?:[^\s]+$/.test(v));
    if (urls?.length && (secret || (staticUser && staticCred))) {
      const issue = () => {
        const expires = Math.floor(Date.now()/1000) + 3600;
        const turnUser = secret ? expires + ":" + randomUUID() : staticUser!;
        const credential = secret
          ? createHmac("sha1", secret).update(turnUser).digest("base64")
          : staticCred!;
        socket.emit("call_relay", {urls,username:turnUser,credential,expires});
      };
      issue();
      const renewal = setInterval(issue, 45*60*1000);
      renewal.unref();
      socket.once("disconnect", () => clearInterval(renewal));
    }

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

    socket.on("call_offer", async (input) => {
      const parsed = offerSchema.safeParse(input);
      if (!parsed.success) return;
      const payload = parsed.data;
      const id = payload.callId;
      if (calls.has(id) || payload.targetUserId === userId) return;
      const count = attempts.get(userId) ?? 0;
      if (count >= 6) {
        socket.emit("call_unavailable", {callId:id, reason:"limited"});
        return;
      }
      if (!count) setTimeout(() => attempts.delete(userId),60000).unref();
      attempts.set(userId, count + 1);
      if ([...calls.values()].some(call => call.caller === userId || call.recipient === userId)) {
        socket.emit("call_unavailable", {callId:id, reason:"busy"});
        return;
      }
      // Reserve the call before awaiting membership so trickle ICE cannot overtake it.
      const call: Call = {
        id, caller: userId, source: socket.id, recipient: payload.targetUserId,
        conversationId:payload.conversationId, mediaType:payload.mediaType,
        ringing: new Set(), early: [], candidates: 0,
        timer: setTimeout(() => finish(call, "", "missed"), 60000),
      };
      calls.set(id, call);
      try {
        const [members, blockRows] = await Promise.all([
          db
            .select({ userId: conversationMembers.userId, name:users.displayName, handle:users.username, lifetime:conversationMembers.disappearSec })
            .from(conversationMembers)
            .innerJoin(users,eq(users.id,conversationMembers.userId))
            .innerJoin(conversations,eq(conversations.id,conversationMembers.conversationId))
            .where(
              and(
                eq(conversationMembers.conversationId, payload.conversationId),
                eq(users.isActive,true), eq(conversations.type,"direct"),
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
        const callerInConv = members.find((m) => m.userId === userId);
        const targetInConv = members.some((m) => m.userId === payload.targetUserId);
        if (members.length !== 2 || !callerInConv || !targetInConv) {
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
        call.eligible = true;
        call.lifetime = callerInConv.lifetime ?? undefined;
        if ([...calls.values()].some(c => c !== call && (c.caller === call.recipient || (c.recipient === call.recipient && c.ringing.size)))) {
          remove(call);
          record(call,"busy");
          socket.emit("call_unavailable", {callId:id, reason:"busy"});
          return;
        }
        if (!isUserOnline(payload.targetUserId)) {
          record(call,"missed");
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
          callerName: callerInConv.name,
          callerUsername: callerInConv.handle,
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

    socket.on("call_connected", payload => {
      const call = calls.get(payload?.callId);
      if (call?.answered && (call.source === socket.id || call.answered === socket.id)) {
        call.connectedAt ??= Date.now();
      }
    });

    socket.on("call_answer", (payload) => {
      if (!payload?.callId || !payload?.targetUserId || !payload?.sdp || payload.sdp.type !== "answer" || !sdp.safeParse(payload.sdp.sdp).success) return;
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
        callId: call.id, fromUserId: userId, sdp: {type:"answer",sdp:payload.sdp.sdp},
      });
    });

    // Only the original caller may start a new ICE generation, and only
    // the device that picked up may answer it. Never ring sibling devices again.
    socket.on("call_restart", (payload) => {
      const call = calls.get(payload?.callId);
      if (!call?.answered || !sdp.safeParse(payload.sdp?.sdp).success) return;
      const offer = socket.id === call.source;
      if (offer) {
        if (payload.targetUserId !== call.recipient || payload.sdp.type !== "offer" ||
            call.restarting || (call.restarts ?? 0) >= 3) return;
        call.restarts = (call.restarts ?? 0) + 1;
        call.restarting = true;
        call.candidates = 0;
      } else {
        if (socket.id !== call.answered || payload.targetUserId !== call.caller ||
            payload.sdp.type !== "answer" || !call.restarting) return;
        call.restarting = false;
      }
      io.to(offer ? call.answered : call.source).emit("call_restart", {
        callId: call.id, fromUserId: userId,
        sdp: {type: offer ? "offer" : "answer", sdp: payload.sdp.sdp},
      });
    });

    socket.on("call_ice", (payload) => {
      const call = calls.get(payload?.callId);
      if (!call || (socket.id !== call.source && socket.id !== call.answered) || call.candidates >= 192) return;
      const parsed = iceSchema.safeParse(payload.candidate);
      if (!parsed.success) return;
      call.candidates++;
      const event = { callId: call.id, fromUserId: userId, candidate: parsed.data };
      if (call.source === socket.id && payload.targetUserId === call.recipient) {
        if (call.ringing.size) io.to([...call.ringing]).emit("call_ice", event);
        else if (call.early.length < 64) call.early.push(parsed.data);
      } else if (socket.id === call.answered && payload.targetUserId === call.caller) {
        io.to(call.source).emit("call_ice", event);
      }
    });

    socket.on("call_end", (payload) => {
      const call = calls.get(payload?.callId);
      if (!call || (call.source !== socket.id && !call.ringing.has(socket.id))) return;
      if (payload.reason === "busy" && call.ringing.size > 1 && call.ringing.delete(socket.id)) return;
      const reason = z.enum(["busy","declined","missed","ended"]).safeParse(payload.reason);
      finish(call, socket.id, reason.success ? reason.data : "ended");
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
