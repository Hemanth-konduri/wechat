import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownRight,
  ArrowUpRight,
  Maximize,
  Minimize,
  CameraOff,
  FlipHorizontal2,
  LockKeyhole,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Shield,
  Signal,
  Smile,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react";
import { reactions, type CallSessionState } from "../../hooks/useWebRtcCall";
import { blockUser } from "../../lib/api";
import { UserAvatar } from "./UserAvatar";
import "./calls.css";

interface CallOverlayProps {
  call: CallSessionState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  elapsedSeconds: number;
  onAccept: (audioOnly?: boolean) => void;
  onDecline: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onFlipCamera: () => void;
  onReaction: (reaction: string) => void;
  onReport: () => void;
}

function time(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

function useRinging(incoming: boolean, outgoing: boolean) {
  useEffect(() => {
    if ((!incoming && !outgoing) || !window.AudioContext) return;
    const ctx = new AudioContext();
    const ring = () => {
      if (ctx.state !== "running") return;
      const notes = incoming ? [523, 659, 784, 659] : [392, 494];
      notes.forEach((hz, i) => {
        const t = ctx.currentTime + i * 0.17;
        const wave = ctx.createOscillator(),
          volume = ctx.createGain();
        wave.frequency.value = hz;
        volume.gain.setValueAtTime(0, t);
        volume.gain.linearRampToValueAtTime(0.054, t + 0.025);
        volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
        wave.connect(volume).connect(ctx.destination);
        wave.start(t);
        wave.stop(t + 0.4);
      });
    };
    void ctx
      .resume()
      .then(ring)
      .catch(() => {});
    const timer = window.setInterval(ring, incoming ? 2900 : 3700);
    return () => {
      clearInterval(timer);
      void ctx.close().catch(() => {});
    };
  }, [incoming, outgoing]);
}

function Control({
  label,
  action,
  icon,
  mode = "",
  pressed,
  disabled,
}: {
  label: string;
  action: () => void;
  icon: ReactNode;
  mode?: string;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={action}
      type="button"
      className={"call-action " + mode}
    >
      <span>{icon}</span>
      {label}
    </button>
  );
}

export function CallOverlay(props: CallOverlayProps) {
  if (props.call.phase === "idle") return null;
  return createPortal(<CallRoom key={props.call.callId} {...props} />, document.body);
}

function CallRoom({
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
  onReaction,
  onReport,
}: CallOverlayProps) {
  const audio = useRef<HTMLAudioElement>(null),
    local = useRef<HTMLVideoElement>(null),
    remote = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [needsPlay, setNeedsPlay] = useState(false);
  const [fill, setFill] = useState(true);
  useEffect(() => setFill(true), [call.callId]);
  const [quiet, setQuiet] = useState(false);
  const [mini, setMini] = useState(false);
  const [panel, setPanel] = useState<"safety" | "emoji" | null>(null);
  const [corner, setCorner] = useState({ right: true, bottom: false });
  const [silent, setSilent] = useState(false);
  const incoming = call.phase === "incoming",
    active = call.phase === "active",
    ended = call.phase === "ended";
  const video = call.mediaType === "video";
  const seeingVideo = video && active && !call.peerCameraOff && !!remoteStream?.getVideoTracks().length;
  const preview = video && !call.isCameraOff && !!localStream?.getVideoTracks().length;
  const status = call.reconnecting ? "Reconnecting…" : active ? time(elapsedSeconds) : call.statusText;
  const sound = remoteStream?.getAudioTracks()[0];
  useRinging(incoming && !silent, call.phase === "outgoing" && !!localStream);

  useEffect(() => {
    const el = audio.current!;
    if (!sound) return;
    el.srcObject = new MediaStream([sound]);
    let cancelled = false;
    void el
      .play()
      .then(() => {
        if (!cancelled) setNeedsPlay(false);
      })
      .catch(() => {
        if (!cancelled) setNeedsPlay(true);
      });
    return () => {
      cancelled = true;
      el.srcObject = null;
    };
  }, [sound]);

  useEffect(() => {
    const el = remote.current;
    if (!el) return;
    el.srcObject = remoteStream;
    return () => {
      el.srcObject = null;
    };
  }, [remoteStream, seeingVideo, mini]);
  useEffect(() => {
    const el = local.current;
    if (!el) return;
    el.srcObject = localStream;
    return () => {
      el.srcObject = null;
    };
  }, [localStream, preview, mini]);
  useEffect(() => {
    const el = dialog.current!;
    if (!mini && !el.open) {
      el.showModal();
      el.focus();
    }
    if (mini && el.open) el.close();
    return () => {
      if (el.open) el.close();
    };
  }, [mini]);
  useEffect(() => {
    if (ended || !active) setPanel(null);
  }, [active, ended]);

  function safety() {
    setPanel((p) => (p === "safety" ? null : "safety"));
  }
  function minimize() {
    if (active) {
      setPanel(null);
      setMini(true);
    }
  }
  async function block() {
    if (!window.confirm("End this call and block this person on Breev?")) return;
    onEnd();
    try {
      await blockUser(call.peerId);
    } catch {
      window.alert("Call ended. Blocking failed. Try again from Contacts.");
    }
  }

  return (
    <>
      <audio ref={audio} autoPlay playsInline muted={quiet} />
      {mini && (
        <aside className="call-mini">
          <button onClick={() => setMini(false)} aria-label="Return to call">
            <ArrowUpRight size={19} />
            <b>{call.peerName}</b> {status}
          </button>
          {!ended && (
            <>
              <button
                aria-label={call.isMuted ? "Unmute microphone" : "Mute microphone"}
                onClick={onToggleMute}
              >
                {call.isMuted ? <MicOff /> : <Mic />}
              </button>
              {preview && (
                <button aria-label="Stop camera" onClick={onToggleCamera}>
                  <Video />
                </button>
              )}
              <button aria-label="End call" className="call-end" onClick={onEnd}>
                <PhoneOff />
              </button>
            </>
          )}
        </aside>
      )}
      <dialog
        tabIndex={-1}
        ref={dialog}
        className="call-room"
        aria-label={(video ? "Video" : "Voice") + " call with " + call.peerName}
        onCancel={(e) => {
          e.preventDefault();
          if (panel) setPanel(null);
          else if (incoming) onDecline();
          else minimize();
        }}
      >
        <div className="call-stage">
          {!mini && seeingVideo && (
            <video
              ref={remote}
              muted
              autoPlay
              playsInline
              className="call-remote"
              style={{ objectFit: fill ? "cover" : "contain" }}
            />
          )}
          <div className="call-shade" />
          <header className="call-top">
            {active && (
              <button title="Minimize" aria-label="Minimize call" onClick={minimize}>
                <ArrowDownRight />
              </button>
            )}
            <div className="call-title">
              <strong>{active ? call.peerName : video ? "Video call" : "Voice call"}</strong>
              <span>{active ? status : "Breev"}</span>
            </div>
            {active && (
              <span className="call-quality" data-quality={call.quality}>
                <Signal size={16} />
                {call.quality}
              </span>
            )}
            {seeingVideo && (
              <button title={fill ? "Fit video" : "Fill screen"} aria-label={fill ? "Fit video" : "Fill screen"} onClick={() => setFill(!fill)}>
                {fill ? <Minimize size={20} /> : <Maximize size={20} />}
              </button>
            )}
            {incoming && (
              <button
                onClick={() => setSilent(!silent)}
                aria-label={silent ? "Enable ringtone" : "Silence ringtone"}
              >
                {silent ? <VolumeX /> : <Volume2 />}
              </button>
            )}
            {!ended && (
              <button aria-label="Call safety" title="Call safety" onClick={safety}>
                <Shield size={21} />
              </button>
            )}
          </header>
          <main className="call-center">
            {!seeingVideo && (
              <>
                <div
                  className="call-portrait"
                  data-wave={incoming || call.phase === "outgoing" || (call.speaking && !call.peerMuted)}
                >
                  <UserAvatar
                    seed={call.peerId}
                    name={call.peerName}
                    avatarUrl={call.peerAvatarUrl}
                    avatarBlobId={call.peerAvatarBlobId}
                    size="xl"
                  />
                </div>
                <h2>{call.peerName}</h2>
                {call.peerUsername && <small>@{call.peerUsername}</small>}
                <p role="status">{active && call.peerCameraOff && video ? "Camera off" : status}</p>
              </>
            )}
            {call.reaction && (
              <div className="call-reaction" key={call.reaction}>
                {call.reaction}
              </div>
            )}
            {!mini && preview && (
              <video
                muted
                autoPlay
                playsInline
                ref={local}
                aria-label="Your camera preview"
                className="call-preview"
                style={{
                  [corner.right ? "right" : "left"]: "4%",
                  [corner.bottom ? "bottom" : "top"]: "4%",
                  transform: call.facingMode === "user" ? "scaleX(-1)" : "none",
                }}
                onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                onPointerUp={(e) =>
                  setCorner({ right: e.clientX > innerWidth / 2, bottom: e.clientY > innerHeight / 2 })
                }
              />
            )}
          </main>
          <footer className="call-bottom">
            {active && call.peerMuted && (
              <p className="call-notice">
                <MicOff size={14} /> {call.peerName} muted
              </p>
            )}
            {active && call.notice && <p className="call-notice">{call.notice}</p>}
            {needsPlay && sound && (
              <button
                className="call-notice"
                onClick={() =>
                  void audio.current
                    ?.play()
                    .then(() => setNeedsPlay(false))
                    .catch(() => {})
                }
              >
                Tap to hear the call
              </button>
            )}
            {panel === "safety" && !ended && (
              <section className="call-panel">
                <strong>Call safety</strong>
                <p>
                  Only answer people you recognize. Never share passwords or verification codes. A direct
                  call may reveal your network address to the other person.
                </p>
                <button onClick={block}>End and block</button>
                <button
                  onClick={() => {
                    dialog.current?.close();
                    onEnd();
                    onReport();
                  }}
                >
                  End and report
                </button>
                <button onClick={safety}>Close</button>
              </section>
            )}
            {active && panel === "emoji" && (
              <div className="call-panel call-emojis">
                {reactions.map((r) => (
                  <button
                    key={r}
                    onClick={() => {
                      onReaction(r);
                      setPanel(null);
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}
            {incoming ? (
              <div className="call-dock incoming">
                <Control label="Decline" action={onDecline} icon={<PhoneOff />} mode="call-end" />
                {video && (
                  <Control label="Camera off" action={() => onAccept(true)} icon={<CameraOff />} />
                )}
                <Control
                  label="Answer"
                  action={() => onAccept(false)}
                  icon={video ? <Video /> : <Phone />}
                  mode="call-accept"
                />
              </div>
            ) : (
              !ended && (
                <div className="call-dock">
                  <Control
                    label={call.isMuted ? "Unmute" : "Mute"}
                    action={onToggleMute}
                    disabled={!localStream}
                    pressed={call.isMuted}
                    icon={call.isMuted ? <MicOff /> : <Mic />}
                  />
                  {video && (
                    <Control
                      label={call.isCameraOff ? "Video on" : "Video off"}
                      action={onToggleCamera}
                      disabled={!localStream || (call.cameraBusy && call.isCameraOff)}
                      pressed={call.isCameraOff}
                      icon={call.isCameraOff ? <VideoOff /> : <Video />}
                    />
                  )}
                  <Control label="End" action={onEnd} icon={<PhoneOff />} mode="call-end" />
                  {video ? (
                    <Control
                      label="Flip"
                      action={onFlipCamera}
                      disabled={!preview || call.cameraBusy}
                      icon={<FlipHorizontal2 />}
                    />
                  ) : (
                    <Control
                      label={quiet ? "Sound on" : "Sound off"}
                      action={() => setQuiet(!quiet)}
                      pressed={quiet}
                      icon={quiet ? <VolumeX /> : <Volume2 />}
                    />
                  )}
                  {active && call.interactive && (
                    <Control
                      label="React"
                      action={() => setPanel(panel === "emoji" ? null : "emoji")}
                      icon={<Smile />}
                    />
                  )}
                </div>
              )
            )}
            {!ended && (
              <div className="call-caption">
                <LockKeyhole size={13} />
                {active ? "Encrypted media" : incoming ? "Your mic and camera are off" : "Private call"}
              </div>
            )}
          </footer>
        </div>
      </dialog>
    </>
  );
}
