import { filterVoice } from "./callNoise";
import { currentRelay } from "../lib/socket";
import { camera, captureError, microphone, monitor, type Quality } from "./callMedia";
import { useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { AuthUser } from "../types/auth";
import type {
  CallEndReason,
  CallMediaType,
  ClientToServerEvents,
  ServerToClientEvents,
} from "../types/chat";
import type { ConversationSummary } from "../types/messaging";

export type CallPhase = "idle" | "outgoing" | "incoming" | "connecting" | "active" | "ended";

export interface CallSessionState {
  phase: CallPhase;
  callId: string;
  conversationId: string;
  peerId: string;
  peerName: string;
  peerUsername?: string;
  peerMuted?: boolean;
  peerCameraOff?: boolean;
  interactive?: boolean;
  speaking?: boolean;
  reconnecting?: boolean;
  quality?: Quality;
  reaction?: string;
  notice?: string;
  cameraBusy?: boolean;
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
  peerUsername: undefined,
  peerMuted: false,
  peerCameraOff: false,
  interactive: false,
  speaking: false,
  reconnecting: false,
  quality: "Checking",
  reaction: undefined,
  notice: undefined,
  cameraBusy: false,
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

export const reactions = ["❤️", "👏", "😂", "👍", "🎉"];
interface Session {
  id: string;
  peer: string;
  signaled: boolean;
  ready: boolean;
  ice: RTCIceCandidateInit[];
  outgoing: RTCIceCandidateInit[];
  pc?: RTCPeerConnection;
  channel?: RTCDataChannel;
  offer?: RTCSessionDescriptionInit;
  local?: MediaStream;
  deadline?: number;
  retryTimer?: number;
  retrying?: boolean;
  retries?: number;
  applyingRemote?: boolean;
  hasRelay?: boolean;
  reactionTimer?: number;
  lastReaction: number;
  stopStats?: () => void;
  voice?: ReturnType<typeof filterVoice>;
  videoSender?: RTCRtpSender;
  cameraRequest?: symbol;
}

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  const relay = currentRelay();
  if (relay) return [...servers, relay];
  const turnUrl = import.meta.env.VITE_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl
        .split(",")
        .map((url: string) => url.trim())
        .filter(Boolean),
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
  const [call, renderCall] = useState<CallSessionState>(INITIAL_CALL);
  const callRef = useRef(call);
  const [localStream, setLocal] = useState<MediaStream | null>(null);
  const [remoteStream, setRemote] = useState<MediaStream | null>(null);
  const [elapsedSeconds, setElapsed] = useState(0);
  const session = useRef<Session | null>(null);
  const reset = useRef<number | undefined>(undefined);
  const avatars = useRef(avatarMap);
  avatars.current = avatarMap;

  function change(next: Partial<CallSessionState>) {
    callRef.current = { ...callRef.current, ...next };
    renderCall(callRef.current);
  }

  function dispose(s: Session) {
    session.current = null;
    clearTimeout(s.deadline);
    clearTimeout(s.retryTimer);
    clearTimeout(s.reactionTimer);
    s.stopStats?.();
    s.voice?.stop();
    s.channel?.close();
    s.pc?.close();
    s.local?.getTracks().forEach((t) => t.stop());
  }

  function finish(s: Session, statusText: string, reason?: CallEndReason) {
    if (session.current !== s) return;
    if (reason && socket.connected && s.signaled) {
      socket.emit("call_end", { callId: s.id, targetUserId: s.peer, reason });
    }
    dispose(s);
    setLocal(null);
    setRemote(null);
    change({ phase: "ended", statusText, startedAt: null, reaction: undefined, speaking: false });
    reset.current = window.setTimeout(() => {
      callRef.current = INITIAL_CALL;
      renderCall(INITIAL_CALL);
      setElapsed(0);
    }, 2500);
  }

  function timeout(s: Session, ms: number, message: string, reason: CallEndReason = "ended") {
    clearTimeout(s.deadline);
    s.deadline = window.setTimeout(() => finish(s, message, reason), ms);
  }

  function begin(id: string, peer: string, incoming: boolean): Session {
    const s: Session = {
      id,
      peer,
      signaled: incoming,
      ready: false,
      ice: [],
      outgoing: [],
      lastReaction: 0,
    };
    session.current = s;
    setElapsed(0);
    return s;
  }

  function sendState(s: Session) {
    if (s.channel?.readyState !== "open") return;
    const { isMuted, isCameraOff } = callRef.current;
    s.channel.send(JSON.stringify({ muted: isMuted, cameraOff: isCameraOff }));
  }

  function showReaction(s: Session, reaction: string) {
    if (session.current !== s || !reactions.includes(reaction)) return;
    clearTimeout(s.reactionTimer);
    change({ reaction });
    s.reactionTimer = window.setTimeout(() => {
      if (session.current === s) change({ reaction: undefined });
    }, 2200);
  }

  function attachChannel(s: Session, channel: RTCDataChannel) {
    if (session.current !== s || channel.label !== "breev-control" || s.channel) {
      channel.close();
      return;
    }
    s.channel = channel;
    channel.onopen = () => {
      if (session.current !== s) return;
      change({ interactive: true });
      sendState(s);
    };
    channel.onclose = () => {
      if (session.current === s) change({ interactive: false });
    };
    channel.onmessage = ({ data }) => {
      if (session.current !== s || typeof data !== "string" || data.length > 128) return;
      try {
        const state = JSON.parse(data);
        if (typeof state?.muted === "boolean" && typeof state.cameraOff === "boolean") {
          change({ peerMuted: state.muted, peerCameraOff: state.cameraOff });
        } else if (state?.reaction && Date.now() - s.lastReaction > 700) {
          s.lastReaction = Date.now();
          showReaction(s, state.reaction);
        }
      } catch {
        /* Ignore unrecognized peer messages. */
      }
    };
    if (channel.readyState === "open") channel.onopen?.(new Event("open"));
  }

  function react(reaction: string) {
    const s = session.current;
    if (!s || s.channel?.readyState !== "open" || !reactions.includes(reaction)) return;
    s.channel.send(JSON.stringify({ reaction }));
    showReaction(s, reaction);
  }

  function sendCandidate(s: Session, candidate: RTCIceCandidateInit) {
    if (session.current !== s || !socket.connected) return;
    if (!s.ready) s.outgoing.push(candidate);
    else socket.emit("call_ice", { callId: s.id, targetUserId: s.peer, candidate });
  }

  async function receiveDescription(s: Session, description: RTCSessionDescriptionInit) {
    const pc = s.pc!;
    s.applyingRemote = true;
    try {
      await pc.setRemoteDescription(description);
    } finally {
      s.applyingRemote = false;
    }
    for (const ice of s.ice.splice(0)) {
      if (session.current !== s) return;
      await pc.addIceCandidate(ice).catch(() => {});
    }
  }

  function routeError(s: Session) {
    return s.hasRelay ? "No media route. Try another network." : "Direct call failed. No relay configured.";
  }

  // A new ICE exchange uses the existing tracks and does not ring again.
  // Include gathered candidates in the SDP as well as trickling late ones.
  async function retryRoute(s: Session, incoming?: RTCSessionDescriptionInit) {
    const pc = s.pc;
    if (!pc || session.current !== s || !socket.connected) return;
    try {
      if (incoming?.type === "answer") {
        if (s.offer || !s.retrying || pc.signalingState !== "have-local-offer") return;
        await receiveDescription(s, incoming);
        return;
      }
      if (!!incoming !== !!s.offer || pc.signalingState !== "stable" || (s.retries ?? 0) >= 3) return;
      s.retries = (s.retries ?? 0) + 1;
      s.retrying = true;
      s.ready = false;
      change({ reconnecting: true, statusText: "Trying another route..." });
      timeout(s, 18000, routeError(s));
      const servers = buildIceServers();
      if (currentRelay()) {
        pc.setConfiguration({ ...pc.getConfiguration(), iceServers: servers });
        s.hasRelay = true;
      }
      if (incoming) await receiveDescription(s, incoming);
      const desc = incoming ? await pc.createAnswer() : await pc.createOffer({iceRestart: true});
      await pc.setLocalDescription(desc);
      const until = Date.now() + 1200;
      while (session.current === s && pc.iceGatheringState !== "complete" && Date.now() < until) {
        await new Promise(resolve => window.setTimeout(resolve, 60));
      }
      if (session.current !== s || !pc.localDescription || !socket.connected) return;
      socket.emit("call_restart", {
        callId: s.id, targetUserId: s.peer, sdp: pc.localDescription.toJSON(),
      });
      s.ready = true;
      for (const candidate of s.outgoing.splice(0)) sendCandidate(s, candidate);
    } catch {
      finish(s, routeError(s), "ended");
    }
  }

  function scheduleRetry(s: Session, delay: number) {
    if (s.offer || s.retrying || s.retryTimer !== undefined) return;
    s.retryTimer = window.setTimeout(() => {
      s.retryTimer = undefined;
      if (s.pc?.connectionState !== "connected") void retryRoute(s);
    }, delay);
  }

  function observeTrack(s: Session, track: MediaStreamTrack) {
    track.onended = () => {
      if (session.current !== s || !s.local?.getTracks().includes(track)) return;
      if (track.kind === "audio") finish(s, "Microphone disconnected", "ended");
      else cameraOff(s);
    };
  }

  async function connect(s: Session, video: boolean) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Media unavailable");
    const local = await navigator.mediaDevices.getUserMedia({
      audio: microphone,
      video: video ? camera("user") : false,
    });
    if (session.current !== s) {
      local.getTracks().forEach((t) => t.stop());
      return;
    }
    s.local = local;
    if (
      import.meta.env.VITE_CALL_RELAY_ONLY === "true" &&
      !currentRelay() &&
      !import.meta.env.VITE_TURN_URL
    ) {
      finish(s, "Private call relay unavailable", "ended");
      return;
    }
    s.hasRelay = Boolean(currentRelay() || import.meta.env.VITE_TURN_URL);
    const pc = new RTCPeerConnection({
      iceServers: buildIceServers(),
      iceTransportPolicy: import.meta.env.VITE_CALL_RELAY_ONLY === "true" ? "relay" : "all",
    });
    s.pc = pc;
    const remote = new MediaStream();
    pc.ontrack = ({ track }) => {
      if (session.current !== s) return;
      remote.addTrack(track);
      setRemote(new MediaStream(remote.getTracks()));
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) sendCandidate(s, candidate.toJSON());
    };
    pc.onconnectionstatechange = () => {
      if (session.current !== s) return;
      if (pc.connectionState === "connected") {
        if (!callRef.current.startedAt) socket.emit("call_connected", {callId:s.id});
        clearTimeout(s.deadline);
        clearTimeout(s.retryTimer);
        s.retryTimer = undefined;
        s.retrying = false;
        change({
          phase: "active",
          startedAt: callRef.current.startedAt ?? Date.now(),
          statusText: "Connected",
          reconnecting: false,
        });
      } else if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
        change({ reconnecting: true, statusText: "Reconnecting…" });
        if (!s.retrying) {
          timeout(s, 22000, routeError(s));
          scheduleRetry(s, pc.connectionState === "failed" ? 0 : 2500);
        }
      } else if (pc.connectionState === "closed") {
        finish(s, "Connection lost", "ended");
      }
    };
    s.stopStats = monitor(pc, (quality, speaking) => {
      if (
        session.current === s &&
        (callRef.current.quality !== quality || callRef.current.speaking !== speaking)
      )
        change({ quality, speaking });
    });
    if (s.offer) pc.ondatachannel = ({ channel }) => attachChannel(s, channel);
    else attachChannel(s, pc.createDataChannel("breev-control"));

    for (const track of local.getTracks()) {
      if (track.kind === "video" && document.hidden) {
        track.stop();
        local.removeTrack(track);
        change({ isCameraOff: true });
        continue;
      }
      observeTrack(s, track);
      const sender = pc.addTrack(track, local);
      if (track.kind === "audio") s.voice = filterVoice(track, sender);
      if (track.kind === "video") s.videoSender = sender;
    }
    setLocal(local);
    if (s.offer) await receiveDescription(s, s.offer);
    if (session.current !== s) return;
    if (callRef.current.mediaType === "video" && !s.videoSender) {
      const videoLine =
        pc.getTransceivers().find((t) => t.receiver.track.kind === "video") ??
        pc.addTransceiver("video", { direction: "sendrecv" });
      videoLine.direction = "sendrecv";
      s.videoSender = videoLine.sender;
    }
    const description = s.offer ? await pc.createAnswer() : await pc.createOffer();
    await pc.setLocalDescription(description);
    if (session.current !== s) return;
    const base = { callId: s.id, targetUserId: s.peer, sdp: description };
    if (s.offer) {
      timeout(s, 30000, routeError(s));
      socket.emit("call_answer", base);
    } else {
      socket.emit("call_offer", {
        ...base,
        conversationId: callRef.current.conversationId,
        callerName: currentUser.displayName,
        callerAvatarBlobId: currentUser.avatarBlobId,
        mediaType: callRef.current.mediaType,
      });
      s.signaled = true;
      change({ statusText: "Calling…" });
      timeout(s, 45000, "No answer", "missed");
    }
    s.ready = true;
    for (const candidate of s.outgoing.splice(0)) sendCandidate(s, candidate);
  }

  async function startCall({
    conversation,
    title,
    avatarUrl,
    mediaType,
  }: {
    conversation: ConversationSummary;
    title: string;
    avatarUrl?: string | null;
    mediaType: CallMediaType;
  }): Promise<string | null> {
    if (isPreview) return "Calling is disabled in preview mode.";
    if (conversation.type !== "direct" || !conversation.peer) return "Choose a direct chat to call.";
    if (!socket.connected) return "Waiting for the call server. Try again shortly.";
    if (callRef.current.phase !== "idle") return "You are already in a call.";
    const peer = conversation.peer;
    const s = begin(crypto.randomUUID(), peer.id, false);
    change({
      ...INITIAL_CALL,
      phase: "outgoing",
      callId: s.id,
      conversationId: conversation.id,
      peerId: s.peer,
      peerName: title,
      peerUsername: peer.username,
      peerAvatarBlobId: peer.avatarBlobId,
      peerAvatarUrl: avatarUrl ?? avatars.current[peer.id],
      mediaType,
      isCameraOff: mediaType === "audio",
      statusText: "Getting ready…",
    });
    timeout(s, 35000, "Permission request expired");
    try {
      await connect(s, mediaType === "video");
    } catch (error) {
      if (session.current !== s) return null;
      const message = captureError(error);
      finish(s, message, "ended");
      return message;
    }
    return null;
  }

  async function acceptCall(audioOnly = false) {
    const s = session.current;
    if (!s?.offer || callRef.current.phase !== "incoming") return;
    const video = !audioOnly && callRef.current.mediaType === "video";
    change({ phase: "connecting", statusText: "Connecting…", isCameraOff: !video });
    timeout(s, 30000, "Could not connect");
    try {
      await connect(s, video);
    } catch (error) {
      finish(s, captureError(error), "ended");
    }
  }

  function endCall() {
    const s = session.current;
    if (s) finish(s, "Call ended", "ended");
  }
  function declineCall() {
    const s = session.current;
    if (s && callRef.current.phase === "incoming") finish(s, "Declined", "declined");
  }
  function toggleMute() {
    const s = session.current;
    if (!s?.local) return;
    const muted = !callRef.current.isMuted;
    s.local.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
    s.voice?.setMuted(muted);
    change({ isMuted: muted });
    sendState(s);
  }
  function cameraOff(s: Session) {
    if (!s.local || !s.videoSender) return;
    s.cameraRequest = undefined;
    for (const t of s.local.getVideoTracks()) {
      t.stop();
      s.local.removeTrack(t);
    }
    void s.videoSender.replaceTrack(null).catch(() => {});
    change({ isCameraOff: true, cameraBusy: false });
    setLocal(new MediaStream(s.local.getTracks()));
    sendState(s);
  }
  async function switchCamera(flip: boolean) {
    const s = session.current;
    if (!s?.local || !s.videoSender || document.hidden) return;
    if (!flip && !callRef.current.isCameraOff) return cameraOff(s);
    if (s.cameraRequest || (flip && callRef.current.isCameraOff)) return;
    const facing = callRef.current.facingMode;
    const next = flip ? (facing === "user" ? "environment" : "user") : facing;
    const request = Symbol();
    s.cameraRequest = request;
    change({ cameraBusy: true, notice: undefined });
    let replacement: MediaStreamTrack | undefined;
    try {
      const capture = await navigator.mediaDevices.getUserMedia({
        video: camera(next, flip),
        audio: false,
      });
      replacement = capture.getVideoTracks()[0];
      if (session.current !== s || s.cameraRequest !== request || document.hidden) return;
      await s.videoSender.replaceTrack(replacement);
      if (session.current !== s || s.cameraRequest !== request || document.hidden) return;
      for (const t of s.local.getVideoTracks()) {
        t.stop();
        s.local.removeTrack(t);
      }
      s.local.addTrack(replacement);
      observeTrack(s, replacement);
      replacement = undefined;
      change({ facingMode: next, isCameraOff: false });
      setLocal(new MediaStream(s.local.getTracks()));
      sendState(s);
    } catch {
      if (session.current === s && s.cameraRequest === request)
        change({ notice: flip ? "Could not switch cameras" : "Camera unavailable. Check permissions." });
    } finally {
      replacement?.stop();
      if (session.current === s && s.cameraRequest === request) {
        s.cameraRequest = undefined;
        change({ cameraBusy: false });
      }
    }
  }

  useEffect(() => {
    if (!call.startedAt) return;
    const id = window.setInterval(
      () => setElapsed(Math.floor((Date.now() - call.startedAt!) / 1000)),
      1000,
    );
    return () => clearInterval(id);
  }, [call.startedAt]);

  useEffect(() => {
    if (isPreview) return;
    const onOffer: ServerToClientEvents["call_offer"] = (p) => {
      if (callRef.current.phase !== "idle") {
        socket.emit("call_end", { callId: p.callId, targetUserId: p.fromUserId, reason: "busy" });
        return;
      }
      if (p.sdp?.type !== "offer" || !p.sdp.sdp || p.sdp.sdp.length > 65536) return;
      const s = begin(p.callId, p.fromUserId, true);
      s.offer = p.sdp;
      change({
        ...INITIAL_CALL,
        phase: "incoming",
        callId: s.id,
        conversationId: p.conversationId,
        peerId: s.peer,
        peerName: p.callerName,
        peerUsername: p.callerUsername,
        peerAvatarUrl: avatars.current[s.peer],
        mediaType: p.mediaType,
        isCameraOff: true,
        statusText: p.mediaType === "video" ? "Incoming video call" : "Incoming voice call",
      });
      timeout(s, 45000, "Missed call", "missed");
    };
    const onAnswer: ServerToClientEvents["call_answer"] = async (p) => {
      const s = session.current;
      if (!s?.pc || s.id !== p.callId || s.peer !== p.fromUserId || callRef.current.phase !== "outgoing")
        return;
      change({ phase: "connecting", statusText: "Connecting…" });
      timeout(s, 25000, routeError(s));
      try {
        await receiveDescription(s, p.sdp);
        if (session.current === s) scheduleRetry(s, 6500);
      } catch {
        finish(s, "Connection failed", "ended");
      }
    };
    const onRestart: ServerToClientEvents["call_restart"] = (p) => {
      const s = session.current;
      if (!s || s.id !== p.callId || s.peer !== p.fromUserId) return;
      if (p.sdp.type !== (s.offer ? "offer" : "answer")) return;
      void retryRoute(s, p.sdp);
    };
    const onIce: ServerToClientEvents["call_ice"] = (p) => {
      const s = session.current;
      if (!s || s.id !== p.callId || s.peer !== p.fromUserId) return;
      if (!s.applyingRemote && s.pc?.remoteDescription) void s.pc.addIceCandidate(p.candidate).catch(() => {});
      else if (s.ice.length < 96) s.ice.push(p.candidate);
    };
    const onEnd: ServerToClientEvents["call_end"] = (p) => {
      const s = session.current;
      if (!s || s.id !== p.callId || s.peer !== p.fromUserId) return;
      finish(
        s,
        {
          ended: "Call ended",
          declined: "Call declined",
          busy: "Already on a call",
          missed: "Missed call",
        }[p.reason ?? "ended"],
      );
    };
    const unavailable: ServerToClientEvents["call_unavailable"] = (p) => {
      const s = session.current;
      if (s?.id === p.callId)
        finish(
          s,
          p.reason === "limited"
            ? "Too many calls. Try again in a minute."
            : p.reason === "busy"
              ? "Already on a call"
              : p.reason === "offline"
                ? "Currently offline"
                : "Call unavailable",
        );
    };
    const disconnect = () => {
      if (session.current) finish(session.current, "Connection lost");
    };
    const hide = () => {
      if (document.hidden && session.current) cameraOff(session.current);
    };
    socket.on("call_offer", onOffer);
    socket.on("call_answer", onAnswer);
    socket.on("call_restart", onRestart);
    socket.on("call_ice", onIce);
    socket.on("call_end", onEnd);
    socket.on("call_unavailable", unavailable);
    socket.on("disconnect", disconnect);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", endCall);
    return () => {
      socket.off("call_offer", onOffer);
      socket.off("call_answer", onAnswer);
      socket.off("call_restart", onRestart);
      socket.off("call_ice", onIce);
      socket.off("call_end", onEnd);
      socket.off("call_unavailable", unavailable);
      socket.off("disconnect", disconnect);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", endCall);
      const s = session.current;
      if (s) {
        if (s.signaled && socket.connected)
          socket.emit("call_end", { callId: s.id, targetUserId: s.peer, reason: "ended" });
        dispose(s);
      }
      clearTimeout(reset.current);
    };
  }, [socket, isPreview, currentUser.id]);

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
    toggleCamera: () => void switchCamera(false),
    flipCamera: () => switchCamera(true),
    react,
  };
}
