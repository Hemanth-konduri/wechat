import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { AuthUser } from "../types/auth";
import type {
  CallEndReason,
  CallMediaType,
  ClientToServerEvents,
  ServerToClientEvents,
} from "../types/chat";
import type { ConversationSummary } from "../types/messaging";

export type CallPhase =
  | "idle"
  | "outgoing"
  | "incoming"
  | "connecting"
  | "active"
  | "ended";

export interface CallSessionState {
  phase: CallPhase;
  callId: string;
  conversationId: string;
  peerId: string;
  peerName: string;
  peerAvatarBlobId?: string | null;
  peerAvatarUrl?: string | null;
  mediaType: CallMediaType;
  isMuted: boolean;
  isCameraOff: boolean;
  facingMode: "user" | "environment";
  statusText: string;
  startedAt: number | null;
}

const INITIAL_CALL: CallSessionState = {
  phase: "idle",
  callId: "",
  conversationId: "",
  peerId: "",
  peerName: "",
  peerAvatarBlobId: null,
  peerAvatarUrl: null,
  mediaType: "audio",
  isMuted: false,
  isCameraOff: false,
  facingMode: "user",
  statusText: "",
  startedAt: null,
};

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl.split(",").map((url: string) => url.trim()).filter(Boolean),
      username: import.meta.env.VITE_TURN_USERNAME || undefined,
      credential: import.meta.env.VITE_TURN_CREDENTIAL || undefined,
    });
  }
  return servers;
}

export function useWebRtcCall({
  currentUser,
  socket,
  isPreview,
  avatarMap,
}: {
  currentUser: AuthUser;
  socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  isPreview: boolean;
  avatarMap: Record<string, string>;
}) {
  const [call, setCall] = useState<CallSessionState>(INITIAL_CALL);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const callRef = useRef(call);
  callRef.current = call;

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const mediaGeneration = useRef(0);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const ringTimeoutRef = useRef<number | null>(null);
  const resetTimeoutRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (ringTimeoutRef.current !== null) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (resetTimeoutRef.current !== null) {
      window.clearTimeout(resetTimeoutRef.current);
      resetTimeoutRef.current = null;
    }
  }, []);

  const stopStreamsAndPc = useCallback(() => {
    mediaGeneration.current++;
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    pendingOfferRef.current = null;
    pendingCandidatesRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
  }, []);

  const finishCall = useCallback(
    (statusText: string) => {
      clearTimers();
      stopStreamsAndPc();
      setCall((prev) => ({
        ...prev,
        phase: "ended",
        statusText,
        startedAt: null,
      }));
      resetTimeoutRef.current = window.setTimeout(() => {
        setCall(INITIAL_CALL);
        setElapsedSeconds(0);
      }, 1700);
    },
    [clearTimers, stopStreamsAndPc]
  );

  const createPeerConnection = useCallback(
    (callId: string, targetUserId: string) => {
      const pc = new RTCPeerConnection({ iceServers: buildIceServers() });
      const inbound = new MediaStream();
      setRemoteStream(inbound);

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => {
          inbound.addTrack(track);
        });
        if (!event.streams[0]) {
          inbound.addTrack(event.track);
        }
        setRemoteStream(new MediaStream(inbound.getTracks()));
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit("call_ice", {
            callId,
            targetUserId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          clearTimers();
          setCall((prev) =>
            prev.phase === "idle" || prev.phase === "ended"
              ? prev
              : {
                  ...prev,
                  phase: "active",
                  statusText: "Connected",
                  startedAt: prev.startedAt ?? Date.now(),
                }
          );
        } else if (
          pc.connectionState === "failed" ||
          pc.connectionState === "closed"
        ) {
          if (callRef.current.phase !== "ended" && callRef.current.phase !== "idle") {
            socket.emit("call_end", {callId, targetUserId, reason:"ended"});
            finishCall("Connection lost");
          }
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [clearTimers, finishCall, socket]
  );

  const acquireMedia = useCallback(
    async (mediaType: CallMediaType, facingMode: "user" | "environment") => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Calling is not supported in this browser.");
      }
      const generation = mediaGeneration.current;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mediaType === "video" ? { facingMode } : false,
      });
      if (generation !== mediaGeneration.current) {
        stream.getTracks().forEach(track => track.stop());
        return null;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);
      return stream;
    },
    []
  );

  const startCall = useCallback(
    async ({
      conversation,
      title,
      avatarUrl,
      mediaType,
    }: {
      conversation: ConversationSummary;
      title: string;
      avatarUrl?: string | null;
      mediaType: CallMediaType;
    }): Promise<string | null> => {
      if (isPreview) {
        return "Calling is disabled in preview mode.";
      }
      if (conversation.type !== "direct" || !conversation.peer) {
        return "1-on-1 calls are available in direct chats.";
      }
      if (!socket.connected) {
        return "Connecting to chat server. Please try again in a moment.";
      }
      if (callRef.current.phase !== "idle") {
        return "You are already in a call.";
      }

      const callId = crypto.randomUUID();
      const targetUserId = conversation.peer.id;

      clearTimers();
      setElapsedSeconds(0);
      setCall({
        phase: "outgoing",
        callId,
        conversationId: conversation.id,
        peerId: targetUserId,
        peerName: title,
        peerAvatarBlobId: conversation.peer.avatarBlobId,
        peerAvatarUrl: avatarUrl ?? avatarMap[targetUserId] ?? null,
        mediaType,
        isMuted: false,
        isCameraOff: mediaType === "audio",
        facingMode: "user",
        statusText: "Calling...",
        startedAt: null,
      });

      try {
        const stream = await acquireMedia(mediaType, "user");
        if (!stream) return null;
        const pc = createPeerConnection(callId, targetUserId);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        socket.emit("call_offer", {
          callId,
          conversationId: conversation.id,
          targetUserId,
          callerName: currentUser.displayName,
          callerAvatarBlobId: currentUser.avatarBlobId,
          mediaType,
          sdp: offer,
        });

        ringTimeoutRef.current = window.setTimeout(() => {
          if (callRef.current.phase === "outgoing") {
            socket.emit("call_end", {
              callId,
              targetUserId,
              reason: "missed",
            });
            finishCall("No answer");
          }
        }, 45000);

        return null;
      } catch (err) {
        stopStreamsAndPc();
        setCall(INITIAL_CALL);
        return err instanceof Error
          ? err.message
          : "Could not access microphone or camera.";
      }
    },
    [
      acquireMedia,
      avatarMap,
      clearTimers,
      createPeerConnection,
      currentUser.avatarBlobId,
      currentUser.displayName,
      finishCall,
      isPreview,
      socket,
      stopStreamsAndPc,
    ]
  );

  const acceptCall = useCallback(async () => {
    const active = callRef.current;
    const offer = pendingOfferRef.current;
    if (active.phase !== "incoming" || !offer) return;

    clearTimers();
    setCall((prev) => ({
      ...prev,
      phase: "connecting",
      statusText: "Connecting...",
    }));

    try {
      const stream = await acquireMedia(active.mediaType, "user");
      if (!stream) return;
      const pc = createPeerConnection(active.callId, active.peerId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      for (const candidate of pendingCandidatesRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      }
      pendingCandidatesRef.current = [];
      pendingOfferRef.current = null;

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socket.emit("call_answer", {
        callId: active.callId,
        targetUserId: active.peerId,
        sdp: answer,
      });
    } catch (err) {
      socket.emit("call_end", {
        callId: active.callId,
        targetUserId: active.peerId,
        reason: "ended",
      });
      finishCall(
        err instanceof Error
          ? err.message
          : "Could not access microphone or camera."
      );
    }
  }, [acquireMedia, clearTimers, createPeerConnection, finishCall, socket]);

  const declineCall = useCallback(() => {
    const active = callRef.current;
    if (active.phase !== "incoming") return;
    socket.emit("call_end", {
      callId: active.callId,
      targetUserId: active.peerId,
      reason: "declined",
    });
    finishCall("Call declined");
  }, [finishCall, socket]);

  const endCall = useCallback(() => {
    const active = callRef.current;
    if (active.phase === "idle" || active.phase === "ended") return;
    socket.emit("call_end", {
      callId: active.callId,
      targetUserId: active.peerId,
      reason: "ended",
    });
    finishCall("Call ended");
  }, [finishCall, socket]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !callRef.current.isMuted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setCall((prev) => ({ ...prev, isMuted: nextMuted }));
  }, []);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !callRef.current.isCameraOff;
    stream.getVideoTracks().forEach((track) => {
      track.enabled = !nextOff;
    });
    setCall((prev) => ({ ...prev, isCameraOff: nextOff }));
  }, []);

  const flipCamera = useCallback(async () => {
    const stream = localStreamRef.current;
    const pc = pcRef.current;
    if (!stream || !pc || callRef.current.mediaType !== "video") return;

    const nextFacing =
      callRef.current.facingMode === "user" ? "environment" : "user";
    try {
      const replacement = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
      });
      const newTrack = replacement.getVideoTracks()[0];
      if (!newTrack) return;

      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (sender) {
        await sender.replaceTrack(newTrack);
      }

      stream.getVideoTracks().forEach((t) => {
        t.stop();
        stream.removeTrack(t);
      });
      stream.addTrack(newTrack);
      setLocalStream(new MediaStream(stream.getTracks()));
      setCall((prev) => ({
        ...prev,
        facingMode: nextFacing,
        isCameraOff: false,
      }));
    } catch {
      // Ignore if device only has one camera
    }
  }, []);

  useEffect(() => {
    if (call.phase !== "active" || !call.startedAt) return;
    const id = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - call.startedAt!) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [call.phase, call.startedAt]);

  useEffect(() => {
    if (isPreview) return;

    const onOffer = (payload: Parameters<ServerToClientEvents["call_offer"]>[0]) => {
      if (callRef.current.phase !== "idle") {
        socket.emit("call_end", {
          callId: payload.callId,
          targetUserId: payload.fromUserId,
          reason: "busy",
        });
        return;
      }

      clearTimers();
      pendingOfferRef.current = payload.sdp;
      pendingCandidatesRef.current = [];
      setElapsedSeconds(0);
      callRef.current = {
        phase: "incoming",
        callId: payload.callId,
        conversationId: payload.conversationId,
        peerId: payload.fromUserId,
        peerName: payload.callerName,
        peerAvatarBlobId: payload.callerAvatarBlobId ?? null,
        peerAvatarUrl: avatarMap[payload.fromUserId] ?? null,
        mediaType: payload.mediaType,
        isMuted: false,
        isCameraOff: payload.mediaType === "audio",
        facingMode: "user",
        statusText:
          payload.mediaType === "video"
            ? "Incoming video call"
            : "Incoming audio call",
        startedAt: null,
      };
      setCall(callRef.current);

      ringTimeoutRef.current = window.setTimeout(() => {
        if (
          callRef.current.phase === "incoming" &&
          callRef.current.callId === payload.callId
        ) {
          finishCall("Missed call");
        }
      }, 45000);
    };

    const onAnswer = async (
      payload: Parameters<ServerToClientEvents["call_answer"]>[0]
    ) => {
      const active = callRef.current;
      const pc = pcRef.current;
      if (!pc || active.callId !== payload.callId) return;

      try {
        clearTimers();
        setCall((prev) => ({
          ...prev,
          phase: "connecting",
          statusText: "Connecting...",
        }));
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        for (const candidate of pendingCandidatesRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
        pendingCandidatesRef.current = [];
      } catch {
        socket.emit("call_end", {callId: active.callId, targetUserId: active.peerId, reason:"ended"});
        finishCall("Connection failed");
      }
    };

    const onIce = async (
      payload: Parameters<ServerToClientEvents["call_ice"]>[0]
    ) => {
      const active = callRef.current;
      const pc = pcRef.current;
      if (active.callId !== payload.callId) return;
      if (!pc || !pc.remoteDescription) {
        pendingCandidatesRef.current.push(payload.candidate);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch {
        // Ignore stale ICE candidates
      }
    };

    const onEnd = (payload: Parameters<ServerToClientEvents["call_end"]>[0]) => {
      if (callRef.current.callId !== payload.callId) return;
      const reasonMap: Record<CallEndReason, string> = {
        ended: "Call ended",
        declined: "Call declined",
        busy: "User is on another call",
        missed: "Missed call",
      };
      finishCall(reasonMap[payload.reason ?? "ended"]);
    };

    const onUnavailable = (
      payload: Parameters<ServerToClientEvents["call_unavailable"]>[0]
    ) => {
      if (callRef.current.callId !== payload.callId) return;
      const text =
        payload.reason === "offline"
          ? "User is offline"
          : payload.reason === "blocked"
            ? "Unable to call this user"
            : "Call unavailable";
      finishCall(text);
    };

    const onDisconnect = () => {
      if (callRef.current.phase !== "idle" && callRef.current.phase !== "ended") {
        finishCall("Connection lost");
      }
    };
    socket.on("disconnect", onDisconnect);
    socket.on("call_offer", onOffer);
    socket.on("call_answer", onAnswer);
    socket.on("call_ice", onIce);
    socket.on("call_end", onEnd);
    socket.on("call_unavailable", onUnavailable);

    return () => {
      socket.off("disconnect", onDisconnect);
      socket.off("call_offer", onOffer);
      socket.off("call_answer", onAnswer);
      socket.off("call_ice", onIce);
      socket.off("call_end", onEnd);
      socket.off("call_unavailable", onUnavailable);
    };
  }, [avatarMap, clearTimers, finishCall, isPreview, socket]);

  useEffect(() => {
    return () => {
      clearTimers();
      stopStreamsAndPc();
    };
  }, [clearTimers, stopStreamsAndPc]);

  return {
    call,
    localStream,
    remoteStream,
    elapsedSeconds,
    startCall,
    acceptCall,
    declineCall,
    endCall,
    toggleMute,
    toggleCamera,
    flipCamera,
  };
}
