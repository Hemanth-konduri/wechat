import { ChevronLeft, ChevronRight, Eye, Heart, Music, Pause, Pencil, Play, Send, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { deleteStory, markStoryViewed, storyActivity, type StoryActivity } from "../../../lib/api";
import { storyFile } from "../../../lib/storyLibrary";
import type { DecryptedStoryItem } from "../../../types/community";
import { WECHAT_STICKERS } from "../../../config/stickers";
import { UserAvatar } from "../UserAvatar";
import { STORY_BG_PRESETS, STORY_FONT_CLASSES, buildFilterCss, startAmbientTrack } from "./storyStyles";

interface ViewerProps {
  story: DecryptedStoryItem;
  authorStories?: DecryptedStoryItem[];
  currentUserId: string;
  avatarUrl?: string | null;
  isPreview?: boolean;
  previewUrl?: string;
  onClose: () => void;
  onViewed?: (id: string) => void;
  onDeleted?: (id: string) => void;
  onEdit?: (story: DecryptedStoryItem) => void;
  onReplyToStory?: (id: string, username: string, name: string, text: string) => Promise<void>;
}

export function StoryWorkspaceView(props: ViewerProps) {
  const slides = props.authorStories?.length ? props.authorStories : [props.story];
  const [id, setId] = useState(props.story.id);
  const index = Math.max(0, slides.findIndex((item) => item.id === id));
  const story = slides[index];
  const navigate = useCallback((offset: number) => {
    const target = slides[index + offset];
    if (target) setId(target.id);
    else if (offset > 0) props.onClose();
  }, [index, slides, props.onClose]);

  return (
    <div className="story-view story-scene">
      <button className="story-arrow" aria-label="Previous story" disabled={!index} onClick={() => navigate(-1)}><ChevronLeft /></button>
      <StorySlide key={story.id + (story.storyMeta?.editedAt ?? "")} {...props} story={story} index={index} count={slides.length} navigate={navigate} />
      <button className="story-arrow" aria-label="Next story" disabled={index + 1 === slides.length} onClick={() => navigate(1)}><ChevronRight /></button>
    </div>
  );
}

function StorySlide({ story, currentUserId, avatarUrl, isPreview, previewUrl, onClose, onViewed,
  onDeleted, onEdit, onReplyToStory, index, count, navigate }: ViewerProps & {
    index: number; count: number; navigate: (offset: number) => void;
  }) {
  const meta = story.storyMeta;
  const own = story.authorId === currentUserId;
  const media = story.decryptedMedia;
  const video = media?.mimeType.startsWith("video/");
  const voice = meta?.mode === "voice";
  const [url, setUrl] = useState(previewUrl);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const [held, setHeld] = useState(false);
  const [muted, setMuted] = useState(!!video);
  const [covered, setCovered] = useState(!!meta?.reveal);
  const [showViewers, setShowViewers] = useState(false);
  const [reply, setReply] = useState("");
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [ready, setReady] = useState(!media);
  const [activity, setActivity] = useState<StoryActivity>({ liked: false, vote: null, votes: [0, 0], likes: [] });
  const player = useRef<HTMLVideoElement | null>(null);
  const elapsed = useRef(0);
  const responded = useRef(false);
  const down = useRef<{ x: number; time: number } | null>(null);
  const stopped = paused || hidden || held || covered || showViewers || typing || busy || !!error || !ready;
  const start = meta?.videoTrimStart ?? 0;
  const end = meta?.videoTrimEnd;
  const duration = Math.max(3, Math.min(30, meta?.duration ?? 7));
  const totalVotes = activity.votes[0] + activity.votes[1];
  const results = own || activity.vote !== null;
  const link = safeLink(meta?.link);

  useEffect(() => {
    if (!media || previewUrl) return;
    let stale = false;
    let objectUrl = "";
    storyFile(story).then((file) => {
      if (file && !stale) {
        objectUrl = URL.createObjectURL(file);
        setUrl(objectUrl);
      }
    }).catch(() => { if (!stale) setError("Couldn’t load story media."); });
    return () => { stale = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [media?.blobId, previewUrl]);

  useEffect(() => {
    if (own || story.viewedAt || story.decryptionError || !ready || covered || hidden) return;
    if (isPreview) onViewed?.(story.id);
    else void markStoryViewed(story.id).then(() => onViewed?.(story.id)).catch(() => undefined);
  }, [story.id, story.viewedAt, ready, covered, hidden, own, isPreview, onViewed, story.decryptionError]);

  useEffect(() => {
    if (isPreview) return;
    let stale = false;
    storyActivity(story.id).then((data) => { if (!stale && (!responded.current || own)) setActivity(data); }).catch(() => undefined);
    return () => { stale = true; };
  }, [story.id, isPreview, showViewers]);

  useEffect(() => {
    function visibility() { setHidden(document.hidden); }
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") { if (showViewers) setShowViewers(false); else onClose(); return; }
      if (typing || busy || showViewers) return;
      if (event.key === "ArrowLeft") navigate(-1);
      if (event.key === "ArrowRight") navigate(1);
      if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        setPaused((value) => !value);
      }
    }
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("keydown", key);
    };
  }, [navigate, onClose, typing, busy, showViewers]);

  useEffect(() => {
    if (!stopped && meta?.musicId && !muted) return startAmbientTrack(meta.musicId);
  }, [stopped, meta?.musicId, muted]);

  useEffect(() => {
    const el = player.current;
    if (!el) return;
    if (stopped) el.pause();
    else void el.play().catch((err) => { if (err.name !== "AbortError") setPaused(true); });
  }, [stopped, url]);

  useEffect(() => {
    if (stopped) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      elapsed.current += (now - last) / 1000;
      last = now;
      const el = player.current;
      const length = el ? (end ?? el.duration) - start : duration;
      const fraction = el ? (el.currentTime - start) / length : elapsed.current / duration;
      if (Number.isFinite(fraction)) setProgress(Math.max(0, Math.min(1, fraction)));
      if (fraction >= 1) { clearInterval(timer); navigate(1); }
    }, 50);
    return () => clearInterval(timer);
  }, [stopped, duration, start, end, navigate]);

  async function respond(change: { liked: boolean } | { vote: number }) {
    if (busy) return;
    if (isPreview) {
      if ("liked" in change) setActivity({ ...activity, liked: change.liked });
      else setActivity({ ...activity, vote: change.vote, votes: [0, 1].map((i) => Number(i === change.vote)) });
      return;
    }
    setBusy(true);
    responded.current = true;
    try { setActivity(await storyActivity(story.id, change)); }
    catch { responded.current = false; setError("Couldn’t save your response."); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!own || isPreview || busy || !confirm("Delete this story for everyone?")) return;
    setBusy(true);
    try {
      await deleteStory(story.id);
      onDeleted?.(story.id);
      onClose();
    } catch { setError("Couldn’t delete this story."); }
    finally { setBusy(false); }
  }

  async function send(text: string) {
    if (!onReplyToStory || !text.trim() || isPreview || busy) return;
    setBusy(true);
    try {
      await onReplyToStory(story.authorId, story.authorUsername, story.authorDisplayName,
        meta?.question ? meta.question + " — " + text.trim() : text.trim());
      setReply("");
      setSent(true);
    } catch { setError("Couldn’t send your reply."); }
    finally { setBusy(false); }
  }

  const filter = buildFilterCss(meta?.filter, meta?.brightness, meta?.contrast, meta?.saturation);
  const background = STORY_BG_PRESETS.find((p) => p.value === meta?.bgColor)?.value ?? STORY_BG_PRESETS[0].value;
  return (
    <section className="story-slide" style={{ background: media && !voice ? "#19302d" : background }}>
      {media && url && (video || voice ? (
        <video ref={player} src={url} muted={muted} playsInline preload="auto"
          className={voice ? "hidden" : "absolute inset-0 h-full w-full"}
          style={{ filter, objectFit: meta?.fit ?? "contain" }}
          onLoadedMetadata={(e) => { if (start) e.currentTarget.currentTime = start; }}
          onCanPlay={() => setReady(true)} onEnded={() => navigate(1)}
          onError={() => setError("This recording can’t play on this device.")} />
      ) : (
        <img src={url} alt="Story" className="absolute inset-0 h-full w-full"
          onLoad={() => setReady(true)} onError={() => setError("Couldn’t display photo.")}
          style={{ filter, objectFit: meta?.fit ?? "contain", transform: "rotate(" + (meta?.rotation ?? 0) + "deg)" }} />
      ))}
      <div className="story-touch" onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        down.current = { x: e.clientX, time: Date.now() };
        setHeld(true);
      }} onPointerCancel={() => { down.current = null; setHeld(false); }}
        onPointerUp={(e) => {
          setHeld(false);
          if (!down.current) return;
          const dx = e.clientX - down.current.x;
          const rect = e.currentTarget.getBoundingClientRect();
          if (Math.abs(dx) > 45) navigate(dx < 0 ? 1 : -1);
          else if (Date.now() - down.current.time < 280) navigate(e.clientX - rect.left < rect.width * .32 ? -1 : 1);
          down.current = null;
        }}>
        {!ready && !error && <span>Loading…</span>}
        {story.decryptionError && <p>Story unavailable on this device</p>}
        {!media && !story.decryptionError && (
          <div className={STORY_FONT_CLASSES[meta?.fontStyle ?? "sans"]}>
            {meta?.heading && <h2>{meta.heading}</h2>}
            {story.decryptedCaption !== meta?.heading && <p>{story.decryptedCaption}</p>}
          </div>
        )}
        {voice && ready && <div className="story-wave">
          {(meta?.voicePeaks ?? []).map((height, i) => <i key={i} style={{height: height + "%"}} />)}
        </div>}
      </div>
      {!!meta?.drawings?.length && <svg viewBox="0 0 360 640" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
        {meta.drawings.map((stroke, i) => <polyline key={i} fill="none" stroke={stroke.color} strokeWidth={stroke.size}
          strokeLinecap="round" strokeLinejoin="round" points={stroke.points.map((pt) => pt.x * 360 + "," + pt.y * 640).join(" ")} />)}
      </svg>}
      {meta?.layers?.map((layer) => (
        <div key={layer.id} className="story-overlay" style={{
          top: layer.y + "%", left: layer.x + "%", color: layer.color,
          transform: "translate(-50%,-50%) rotate(" + (layer.angle ?? 0) + "deg) scale(" + (layer.scale ?? 1) + ")",
        }}>
          {layer.type === "sticker" ? WECHAT_STICKERS.some((s) => s.svgUrl === layer.svgUrl)
            ? <img src={layer.svgUrl} alt={layer.content} className="h-20 w-20" />
            : <span className="text-4xl">{layer.content}</span>
            : <span className={layer.bgPill ? "rounded-xl bg-black/60 px-3 py-1" : ""}>{layer.content}</span>}
        </div>
      ))}
      {covered && <button className="story-cover" onClick={() => setCovered(false)}>Tap to reveal ✨</button>}
      <header>
        <div className="story-progress">
          {Array.from({ length: count }, (_, i) => <i key={i}><b style={{ width: (i < index ? 100 : i === index ? progress * 100 : 0) + "%" }} /></i>)}
        </div>
        <div className="flex items-center gap-1">
          <UserAvatar seed={story.authorId} name={story.authorDisplayName} avatarUrl={avatarUrl} size="sm" />
          <div className="ml-1 min-w-0 flex-1">
            <strong className="block truncate text-sm">{own ? "My story" : story.authorDisplayName}</strong>
            <small>{new Date(story.createdAt).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"})}{meta?.editedAt && " · Edited"}</small>
          </div>
          {(meta?.musicId || video || voice) && <button aria-label={muted ? "Unmute" : "Mute"} onClick={() => setMuted(!muted)}>{muted ? <VolumeX/> : <Volume2/>}</button>}
          <button aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused(!paused)}>{paused ? <Play/> : <Pause/>}</button>
          <button aria-label="Close story" onClick={onClose}><X/></button>
        </div>
        {meta?.musicTitle && <small className="mt-1 flex items-center gap-1 truncate"><Music size={13}/>{meta.musicTitle}</small>}
      </header>
      {!covered && <footer>
        {media && <p className="story-caption">{story.decryptedCaption}</p>}
        {meta?.countdown && <Countdown until={meta.countdown} />}
        {link && <a href={link.href} target="_blank" rel="noopener noreferrer" onClick={() => setPaused(true)}>{link.hostname} ↗</a>}
        {meta?.poll && <div className="story-poll">
          <strong>{meta.poll.question}</strong>
          <div className="flex gap-1">
            {meta.poll.options.map((option, i) => <button key={i} disabled={own || busy} aria-pressed={activity.vote === i}
              onClick={() => void respond({ vote: i })}>{option}{results && " · " + (totalVotes ? Math.round(activity.votes[i] / totalVotes * 100) : 0) + "%"}</button>)}
          </div>
          {results && <small>{totalVotes} votes</small>}
        </div>}
        {meta?.question && <p className="story-caption">{meta.question}</p>}
        {own ? (
          <div className="story-actions">
            {onViewed && <button onClick={() => setShowViewers(true)}><Eye/> {story.viewReceipts?.length ?? 0} views · {activity.likes.length} ♥</button>}
            {onEdit && !story.decryptionError && <button aria-label="Edit story" onClick={() => onEdit(story)}><Pencil/></button>}
            {onDeleted && <button disabled={isPreview || busy} aria-label="Delete story" onClick={() => void remove()}><Trash2/></button>}
          </div>
        ) : (
          <>
            <div className="story-actions">
              <button aria-pressed={activity.liked} aria-label="Like story" onClick={() => void respond({liked: !activity.liked})}>
                <Heart fill={activity.liked ? "#ff977b" : "none"}/>
              </button>
              {!meta?.repliesOff && onReplyToStory && ["🔥","😂","😮","👏"].map((emoji) =>
                <button key={emoji} disabled={busy || isPreview} onClick={() => void send(emoji)}>{emoji}</button>)}
            </div>
            {!meta?.repliesOff && onReplyToStory && <form onSubmit={(e) => {e.preventDefault(); void send(reply);}}>
              <input value={reply} maxLength={1000} disabled={isPreview} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
                onChange={(e) => {setReply(e.target.value); setSent(false);}}
                placeholder={sent ? "Reply sent" : isPreview ? "Replies disabled in preview" : "Reply privately…"} />
              <button disabled={!reply.trim() || busy} aria-label="Send reply"><Send/></button>
            </form>}
          </>
        )}
      </footer>}
      {showViewers && <div className="story-viewers">
        <button className="float-right" onClick={() => setShowViewers(false)} aria-label="Close viewers"><X/></button>
        <strong>Viewed by</strong>
        {!story.viewReceipts?.length && <p>No views yet.</p>}
        {story.viewReceipts?.map((r) => <p key={r.viewerId}>{r.displayName} {activity.likes.includes(r.viewerId) && "❤️"} · {new Date(r.viewedAt).toLocaleTimeString()}</p>)}
      </div>}
      {error && <button className="story-error" onClick={() => setError("")}>{error} ×</button>}
    </section>
  );
}

function safeLink(value?: string) {
  try {
    const url = new URL(value ?? "");
    if (url.protocol === "https:" && !url.username && !url.password) return url;
  } catch { return; }
}

function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000));
  return <p className="story-caption">{seconds ? Math.floor(seconds / 3600) + "h " + Math.floor(seconds / 60) % 60 + "m " + seconds % 60 + "s" : "Time’s up!"}</p>;
}
