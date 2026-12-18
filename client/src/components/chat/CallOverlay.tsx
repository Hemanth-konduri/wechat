import { useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
} from "lucide-react";
import type { CallSessionState } from "../../hooks/useWebRtcCall";
import { UserAvatar } from "./UserAvatar";

interface CallOverlayProps {
  call: CallSessionState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  elapsedSeconds: number;
  onAccept: () => void;
  onDecline: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onFlipCamera: () => void;
}

function formatDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CallOverlay({
  call,
  localStream,
  remoteStream,
  elapsedSeconds,
  onAccept,
  onDecline,
  onEnd,
  onToggleMute,
  onToggleCamera,
  onFlipCamera,
}: CallOverlayProps) {
  const [needsPlay, setNeedsPlay] = useState(false);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, call.phase]);

  useEffect(() => {
    let cancelled = false;
    const media = remoteVideoRef.current ?? remoteAudioRef.current;
    setNeedsPlay(false);
    if (media) {
      media.srcObject = remoteStream;
      if (remoteStream) void media.play().catch(() => {
        if (!cancelled) setNeedsPlay(true);
      });
    }
    return () => { cancelled = true; };
  }, [remoteStream, call.phase]);

  if (call.phase === "idle") return null;

  const isVideo = call.mediaType === "video";
  const subtitle =
    call.phase === "active" ? formatDuration(elapsedSeconds) : call.statusText;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${isVideo ? "Video" : "Audio"} call with ${call.peerName}`}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#112421] text-white"
    >
      {needsPlay && (
        <button type="button" className="absolute left-1/2 top-1/2 z-20 -translate-x-1/2 rounded-full bg-white px-5 py-3 text-[#226f65]"
          onClick={() => {
            const media = remoteVideoRef.current ?? remoteAudioRef.current;
            void media?.play().then(() => setNeedsPlay(false)).catch(() => setNeedsPlay(true));
          }}>Tap to hear the call</button>
      )}
      {/* Hidden audio element for audio-only calls */}
      {!isVideo && <audio ref={remoteAudioRef} autoPlay playsInline />}

      {/* Remote video background when in active video call */}
      {isVideo && remoteStream && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}

      {/* Subtle gradient overlay */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/65" />

      {/* Top info bar */}
      <header className="relative z-10 flex items-center justify-between px-6 pt-6 sm:px-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-200/80">
            {isVideo ? "Video call" : "Voice call"}
          </p>
          <h2 className="mt-0.5 text-xl font-bold">{call.peerName}</h2>
          <p className="mt-0.5 text-sm text-white/80">{subtitle}</p>
        </div>

        {/* Floating local preview for video */}
        {isVideo && localStream && !call.isCameraOff && (
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="h-32 w-24 rounded-2xl border border-white/25 object-cover shadow-lg sm:h-40 sm:w-28"
          />
        )}
      </header>

      {/* Center avatar when audio call or video hasn't connected yet */}
      {(!isVideo || call.phase !== "active") && (
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
          <div
            className={`rounded-full p-2 ${
              call.phase === "outgoing" || call.phase === "incoming"
                ? "animate-pulse bg-emerald-400/20"
                : "bg-white/10"
            }`}
          >
            <UserAvatar
              seed={call.peerId}
              name={call.peerName}
              avatarBlobId={call.peerAvatarBlobId}
              avatarUrl={call.peerAvatarUrl}
              size="xl"
            />
          </div>
          <p className="mt-4 text-lg font-semibold">{call.peerName}</p>
          <p className="mt-1 text-sm text-white/75">{subtitle}</p>
        </div>
      )}

      {/* Bottom controls */}
      <footer className="relative z-10 flex items-center justify-center gap-4 pb-10 pt-4">
        {call.phase === "incoming" ? (
          <>
            <button
              type="button"
              onClick={onDecline}
              aria-label="Decline call"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition hover:bg-rose-500"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={onAccept}
              aria-label="Accept call"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition hover:bg-emerald-500"
            >
              {isVideo ? (
                <Video className="h-6 w-6" />
              ) : (
                <Phone className="h-6 w-6" />
              )}
            </button>
          </>
        ) : call.phase === "ended" ? null : (
          <>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={call.isMuted ? "Unmute microphone" : "Mute microphone"}
              className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                call.isMuted
                  ? "bg-white text-[#112421]"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {call.isMuted ? (
                <MicOff className="h-5 w-5" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </button>

            {isVideo && (
              <>
                <button
                  type="button"
                  onClick={onToggleCamera}
                  aria-label={
                    call.isCameraOff ? "Turn camera on" : "Turn camera off"
                  }
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                    call.isCameraOff
                      ? "bg-white text-[#112421]"
                      : "bg-white/15 text-white hover:bg-white/25"
                  }`}
                >
                  {call.isCameraOff ? (
                    <VideoOff className="h-5 w-5" />
                  ) : (
                    <Video className="h-5 w-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onFlipCamera}
                  aria-label="Switch camera"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
                >
                  <RefreshCw className="h-5 w-5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onEnd}
              aria-label="End call"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition hover:bg-rose-500"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
