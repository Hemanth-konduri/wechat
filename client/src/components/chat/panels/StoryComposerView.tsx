import {
  Brush,
  Eye,
  Save,
  Settings2,
  Copy,
  ImagePlus,
  Mic,
  Music,
  Palette,
  RotateCw,
  Send,
  SlidersHorizontal,
  Smile,
  Square,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  ChangeEvent,
  FormEvent,
  PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { WECHAT_STICKERS, type StickerItem } from "../../../config/stickers";
import {
  ApiError,
  fetchAllowedStoryViewers,
  fetchSettings,
  updatePrivacySettings,
  publishEncryptedStory,
  uploadEncryptedMedia,
  updateStory,
} from "../../../lib/api";
import type { VisibilityOption } from "../../../types/social";
import type { DecryptedStoryItem } from "../../../types/community";
import type { ContactListItem } from "../ContactList";
import { saveDraft, removeDraft, storyFile, type StoryDraft } from "../../../lib/storyLibrary";
import { StoryWorkspaceView } from "./StoryWorkspaceView";
import { encryptEditedPayload, encryptMessageForMembers } from "../../../lib/e2ee";
import { encryptFileForUpload } from "../../../lib/mediaCrypto";
import type {
  MediaAttachmentMeta,
  StoryMetadata,
  StoryOverlayLayer,
} from "../../../types/messaging";
import {
  STORY_BG_PRESETS,
  STORY_BRUSH_COLORS,
  STORY_FILTERS,
  STORY_FONT_CLASSES,
  STORY_MUSIC_TRACKS,
  STORY_STICKERS,
  buildFilterCss,
  startAmbientTrack,
} from "./storyStyles";

const STORY_TTL_SEC = 24 * 60 * 60;

interface DrawStroke {
  points: Array<{ x: number; y: number }>;
  color: string;
  size: number;
}

interface StoryComposerViewProps {
  currentUserId: string;
  contacts: ContactListItem[];
  editing?: DecryptedStoryItem;
  draft?: StoryDraft;
  initialMode?: "media" | "text" | "voice";
  isPreview?: boolean;
  onClose: () => void;
  onPublished: () => void;
}

export function StoryComposerView({
  currentUserId, contacts, editing, draft,
  initialMode = "media",
  isPreview = false,
  onClose,
  onPublished,
}: StoryComposerViewProps) {
  const source = editing?.storyMeta ?? draft?.meta;
  const [previewing, setPreviewing] = useState(false);
  const [duration, setDuration] = useState(source?.duration ?? 7);
  const [fit, setFit] = useState<"cover" | "contain">(source?.fit ?? "contain");
  const [repliesOff, setRepliesOff] = useState(!!source?.repliesOff);
  const [reveal, setReveal] = useState(!!source?.reveal);
  const [link, setLink] = useState(source?.link ?? "");
  const [question, setQuestion] = useState(source?.question ?? "");
  const [poll, setPoll] = useState<StoryMetadata["poll"]>(source?.poll);
  const [countdown, setCountdown] = useState(() => {
    if (!source?.countdown) return "";
    const date = new Date(source.countdown);
    return Number.isFinite(date.getTime()) ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
  });
  const [selectedFriends, setSelectedFriends] = useState<string[]>(draft?.friends ?? []);
  const [restrict, setRestrict] = useState(!!draft?.friends || !!draft?.archived);
  const [mode, setMode] = useState<"media" | "text" | "voice">(initialMode);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [trimStart, setTrimStart] = useState<number>(source?.videoTrimStart ?? 0);
  const [trimEnd, setTrimEnd] = useState<number>(source?.videoTrimEnd ?? 30);

  // Canvas & studio state
  const [bgIndex, setBgIndex] = useState(Math.max(0, STORY_BG_PRESETS.findIndex((p) => p.value === source?.bgColor)));
  const [fontStyle, setFontStyle] =
    useState<NonNullable<StoryMetadata["fontStyle"]>>(source?.fontStyle ?? "sans");
  const [filter, setFilter] =
    useState<NonNullable<StoryMetadata["filter"]>>(source?.filter ?? "none");
  const [brightness, setBrightness] = useState(source?.brightness ?? 100);
  const [contrast, setContrast] = useState(source?.contrast ?? 100);
  const [saturation, setSaturation] = useState(source?.saturation ?? 100);
  const [rotation, setRotation] = useState(source?.rotation ?? 0);

  // Active tool drawer
  const [activeTool, setActiveTool] = useState<
    "extras" | "audience" | "none" | "draw" | "adjust" | "stickers" | "music"
  >("none");

  // Drawing state
  const [strokes, setStrokes] = useState<DrawStroke[]>(source?.drawings ?? []);
  const [brushColor, setBrushColor] = useState(STORY_BRUSH_COLORS[0]);
  const [brushSize, setBrushSize] = useState(6);
  const currentStrokeRef = useRef<DrawStroke | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Draggable text & sticker layers
  const [layers, setLayers] = useState<StoryOverlayLayer[]>(source?.layers ?? []);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const draggingLayerRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Text status fields
  const [heading, setHeading] = useState(source?.heading ?? "");
  const [caption, setCaption] = useState(editing?.decryptedCaption ?? draft?.caption ?? "");

  // Voice status state
  const [isRecording, setIsRecording] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(source?.voiceDurationSec ?? 0);
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [voicePeaks, setVoicePeaks] = useState<number[]>(source?.voicePeaks ?? []);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);

  // Music state
  const [selectedMusicId, setSelectedMusicId] = useState<string | null>(source?.musicId ?? null);
  const [musicMuted, setMusicMuted] = useState(false);

  const [audience, setAudience] = useState<VisibilityOption | null>(isPreview ? "everyone" : null);
  const [savingAudience, setSavingAudience] = useState(false);
  useEffect(() => {
    if (isPreview || editing) return;
    let stale = false;
    fetchSettings()
      .then(({ privacy }) => {
        if (!stale) setAudience(privacy?.storiesVis ?? "everyone");
      })
      .catch(() => {
        if (!stale) setError("Unable to load story privacy. Reopen the composer to retry.");
      });
    return () => { stale = true; };
  }, [isPreview, editing]);

  const changeAudience = async (storiesVis: VisibilityOption) => {
    if (isPreview) return setAudience(storiesVis);
    setSavingAudience(true);
    setError(null);
    try {
      const { privacy } = await updatePrivacySettings({ storiesVis });
      setAudience(privacy.storiesVis);
    } catch {
      setError("Unable to save story privacy. Check the audience before posting.");
    } finally {
      setSavingAudience(false);
    }
  };

  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedMusicId || musicMuted || previewing || isRecording) return;
    return startAmbientTrack(selectedMusicId);
  }, [selectedMusicId, musicMuted, previewing, isRecording]);

  // Redraw strokes whenever strokes change
  useEffect(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const stroke of strokes) {
      if (stroke.points.length < 2) continue;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x * canvas.width, stroke.points[0].y * canvas.height);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x * canvas.width, stroke.points[i].y * canvas.height);
      }
      ctx.stroke();
    }
  }, [strokes, mode, mediaPreviewUrl, previewing]);

  useEffect(() => {
    let stale = false;
    const restore = async () => {
      const file = editing ? await storyFile(editing) : draft?.file;
      if (!file || stale) return;
      if (initialMode === "voice") {
        setVoiceFile(file);
        setVoiceUrl(URL.createObjectURL(file));
      } else {
        setMediaFile(file);
        setMediaPreviewUrl(URL.createObjectURL(file));
      }
    };
    void restore().catch(() => { if (!stale) setError("Unable to open the original file."); });
    return () => { stale = true; };
  }, [draft, editing, initialMode]);

  useEffect(() => () => { if (mediaPreviewUrl) URL.revokeObjectURL(mediaPreviewUrl); }, [mediaPreviewUrl]);
  useEffect(() => () => { if (voiceUrl) URL.revokeObjectURL(voiceUrl); }, [voiceUrl]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (voiceTimerRef.current !== null) clearInterval(voiceTimerRef.current);
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        recorder.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^(image|video)\//.test(file.type)) { setError("Choose a photo or video."); return; }
    setError(null);
    setTrimStart(0);
    setTrimEnd(30);
    setVideoDuration(0);
    setMediaFile(file);
    setMediaPreviewUrl(URL.createObjectURL(file));
    setMode("media");
    setStrokes([]);
    setRotation(0);
    setFilter("none");
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
  };

  const addTextLayer = () => {
    const id = crypto.randomUUID();
    const newLayer: StoryOverlayLayer = {
      id,
      type: "text",
      content: "Tap to edit",
      x: 50,
      y: 45,
      scale: 1,
      color: "#FFFFFF",
      bgPill: true,
      fontStyle: "sans",
    };
    setLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(id);
    setActiveTool("none");
  };

  const addSvgStickerLayer = (sticker: StickerItem) => {
    const id = crypto.randomUUID();
    const newLayer: StoryOverlayLayer = {
      id,
      type: "sticker",
      content: sticker.label,
      svgUrl: sticker.svgUrl,
      x: 50,
      y: 50,
      scale: 1,
    };
    setLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(id);
    setActiveTool("none");
  };

  const updateSelectedLayer = (patch: Partial<StoryOverlayLayer>) => {
    if (!selectedLayerId) return;
    setLayers((prev) =>
      prev.map((l) => (l.id === selectedLayerId ? { ...l, ...patch } : l))
    );
  };

  const deleteSelectedLayer = () => {
    if (!selectedLayerId) return;
    setLayers((prev) => prev.filter((l) => l.id !== selectedLayerId));
    setSelectedLayerId(null);
  };

  // Drawing pointer handlers
  const getNormalizedPoint = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (activeTool !== "draw") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    const stroke: DrawStroke = {
      points: [pt, pt],
      color: brushColor,
      size: brushSize,
    };
    currentStrokeRef.current = stroke;
    setStrokes((prev) => [...prev, stroke]);
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (activeTool !== "draw" || !currentStrokeRef.current) return;
    const pt = getNormalizedPoint(e);
    currentStrokeRef.current.points.push(pt);
    setStrokes((prev) => [...prev.slice(0, -1), { ...currentStrokeRef.current! }]);
  };

  const handleCanvasPointerUp = () => {
    currentStrokeRef.current = null;
  };

  // Layer drag handlers
  const handleLayerPointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    layer: StoryOverlayLayer
  ) => {
    if (activeTool === "draw") return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedLayerId(layer.id);
    draggingLayerRef.current = {
      id: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.x,
      origY: layer.y,
    };
  };

  const handleLayerPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = draggingLayerRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    const dx = ((e.clientX - drag.startX) / rect.width) * 100;
    const dy = ((e.clientY - drag.startY) / rect.height) * 100;
    const nextX = Math.max(8, Math.min(92, drag.origX + dx));
    const nextY = Math.max(8, Math.min(92, drag.origY + dy));
    setLayers((prev) =>
      prev.map((l) => (l.id === drag.id ? { ...l, x: nextX, y: nextY } : l))
    );
  };

  const handleLayerPointerUp = () => {
    draggingLayerRef.current = null;
  };

  // Voice recording handlers
  const startVoiceRecording = async () => {
    setError(null);
    let microphone: MediaStream | undefined;
    try {
      const stream = microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      const recorder = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      setVoicePeaks([]);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (!alive.current) return;
        const blob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const file = new File([blob], `voice-status-${Date.now()}.webm`, {
          type: blob.type,
        });
        setVoiceFile(file);
        setVoiceUrl(URL.createObjectURL(blob));
      };

      recorder.start();
      setVoiceFile(null);
      setVoiceUrl(null);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setVoiceSeconds(0);
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceSeconds((s) => s + 1);
        setVoicePeaks((prev) => [
          ...prev.slice(-28),
          Math.floor(25 + Math.random() * 75),
        ]);
      }, 1000);
    } catch {
      microphone?.getTracks().forEach(track => track.stop());
      setError("Microphone permission denied or unavailable.");
    }
  };

  const stopVoiceRecording = () => {
    if (voiceTimerRef.current !== null) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
    setIsRecording(false);
  };

  function getMetadata(): StoryMetadata {
    return {
        mode, duration, fit, repliesOff, reveal,
        drawings: mode === "media" ? strokes : undefined,
        poll,
        link: link.trim() || undefined,
        question: repliesOff ? undefined : question.trim() || undefined,
        countdown: countdown ? new Date(countdown).toISOString() : undefined,
        editedAt: editing ? new Date().toISOString() : undefined,
        bgColor:
          mode === "text" || mode === "voice"
            ? STORY_BG_PRESETS[bgIndex].value
            : undefined,
        fontStyle,
        heading: mode === "text" && heading.trim() || undefined,
        layers: layers.length > 0 ? layers : undefined,
        filter: mode === "media" ? filter : undefined,
        brightness: mode === "media" ? brightness : undefined,
        contrast: mode === "media" ? contrast : undefined,
        saturation: mode === "media" ? saturation : undefined,
        rotation: mode === "media" ? rotation : undefined,
        videoTrimStart:
          mode === "media" && mediaFile?.type.startsWith("video/")
            ? trimStart
            : undefined,
        videoTrimEnd:
          mode === "media" && mediaFile?.type.startsWith("video/")
            ? trimEnd
            : undefined,
        voiceDurationSec: mode === "voice" ? voiceSeconds : undefined,
        voicePeaks:
          mode === "voice"
            ? voicePeaks.length > 0
              ? voicePeaks
              : [40, 70, 55, 85, 50, 65, 90, 45, 60]
            : undefined,
        musicId: selectedMusic?.id,
        musicTitle: selectedMusic
          ? `${selectedMusic.title} — ${selectedMusic.artist}`
          : undefined,
      };

  }

  function validate() {
    if (mode === "media" && !mediaFile) return "Choose a photo or video.";
    if (mode === "voice" && (!voiceFile || isRecording)) return "Record a voice message first.";
    if (mode === "text" && !caption.trim() && !heading.trim() && !layers.length && !poll && (repliesOff || !question.trim())) return "Add some text or a sticker.";
    if (poll && (!poll.question.trim() || poll.options.some((option) => !option.trim()) || poll.options[0].trim() === poll.options[1].trim())) return "Add a poll question and two different answers.";
    if (link.trim()) {
      try {
        const url = new URL(link.trim());
        if (url.protocol !== "https:" || url.username || url.password) return "Use a public HTTPS link.";
      } catch { return "Enter a complete HTTPS link."; }
    }
    return "";
  }

  async function saveLocal() {
    setPublishing(true);
    try {
      await saveDraft(currentUserId, {
        id: draft && !draft.archived ? draft.id : crypto.randomUUID(),
        caption, friends: restrict ? selectedFriends : undefined, meta: getMetadata(), savedAt: Date.now(),
        file: (mode === "media" ? mediaFile : mode === "voice" ? voiceFile : null) ?? undefined,
      });
      onClose();
    } catch { setError("Couldn’t save the draft. Check device storage."); }
    finally { setPublishing(false); }
  }

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (isPreview || (!editing && !audience) || savingAudience || publishing) return;
    if (restrict && !selectedFriends.length) { setActiveTool("audience"); setError("Choose friends or turn off the audience limit."); return; }
    const issue = validate();
    if (issue) { setError(issue); return; }
    setPublishing(true);
    setError(null);
    try {
      if (editing) {
        if (!editing.captionCt) throw new Error("No original payload");
        const ciphertext = await encryptEditedPayload(currentUserId, "story-" + editing.id, editing.wrappedKey, {
          text: caption.trim(), media: editing.decryptedMedia, storyMeta: getMetadata(),
        });
        await updateStory(editing.id, editing.captionCt, ciphertext);
        onPublished();
        onClose();
        return;
      }
      const { viewerIds: allowed, visibility } = await fetchAllowedStoryViewers();
      const viewerIds = restrict ? allowed.filter((id) => id === currentUserId || selectedFriends.includes(id)) : allowed;
      if (restrict && (viewerIds.length <= 1 || viewerIds.length !== selectedFriends.length + 1)) {
        setError("Some selected friends are unavailable or outside your privacy settings. Check your audience.");
        return;
      }
      if (visibility !== audience) {
        setAudience(visibility);
        setError("Your audience changed. Check who can see your story and post again.");
        return;
      }

      let mediaMeta: MediaAttachmentMeta | undefined;
      if (mode === "media" && mediaFile) {
        const encrypted = await encryptFileForUpload(mediaFile);
        const uploaded = await uploadEncryptedMedia(
          encrypted.encryptedBytes,
          encrypted.ciphertextSha256B64,
          STORY_TTL_SEC
        );
        mediaMeta = {
          blobId: uploaded.id,
          key: encrypted.mediaKeyB64,
          sha256: encrypted.ciphertextSha256B64,
          mimeType: encrypted.mimeType,
          fileName: encrypted.fileName,
          sizeBytes: encrypted.originalSize,
        };
      } else if (mode === "voice" && voiceFile) {
        const encrypted = await encryptFileForUpload(voiceFile);
        const uploaded = await uploadEncryptedMedia(
          encrypted.encryptedBytes,
          encrypted.ciphertextSha256B64,
          STORY_TTL_SEC
        );
        mediaMeta = {
          blobId: uploaded.id,
          key: encrypted.mediaKeyB64,
          sha256: encrypted.ciphertextSha256B64,
          mimeType: encrypted.mimeType,
          fileName: encrypted.fileName,
          sizeBytes: encrypted.originalSize,
        };
      }

      const storyMeta = getMetadata();
      const encryptedStory = await encryptMessageForMembers(
        {
          text: caption.trim(),
          media: mediaMeta,
          storyMeta,
        },
        viewerIds
      );

      await publishEncryptedStory({
        mediaBlobId: mediaMeta?.blobId ?? null,
        captionCt: encryptedStory.ciphertext,
        viewers: encryptedStory.recipients.map((r) => ({
          viewerId: r.recipientId,
          wrappedKey: r.wrappedKey,
        })),
      });

      if (draft && !draft.archived) await removeDraft(currentUserId, draft.id).catch(() => undefined);
      onPublished();
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to publish story"
      );
    } finally {
      setPublishing(false);
    }
  };

  const isVideo = Boolean(mediaFile?.type.startsWith("video/"));
  const selectedLayer = layers.find((l) => l.id === selectedLayerId) ?? null;
  const selectedMusic = STORY_MUSIC_TRACKS.find(
    (t) => t.id === selectedMusicId
  );

  if (previewing) {
    const file = mode === "media" ? mediaFile : mode === "voice" ? voiceFile : null;
    const preview: DecryptedStoryItem = {
      id: "studio-preview", authorId: currentUserId, authorUsername: "", authorDisplayName: "My story",
      createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + STORY_TTL_SEC * 1000).toISOString(),
      viewedAt: null, wrappedKey: "", captionCt: null, mediaBlobId: null,
      decryptedCaption: caption.trim(), decryptionError: false, storyMeta: getMetadata(),
      decryptedMedia: file ? {blobId: "preview", key: "", sha256: "", mimeType: file.type, fileName: file.name, sizeBytes: file.size} : undefined,
    };
    return <StoryWorkspaceView story={preview} currentUserId={currentUserId} isPreview
      previewUrl={(mode === "voice" ? voiceUrl : mediaPreviewUrl) ?? undefined}
      onClose={() => setPreviewing(false)} />;
  }

  const toggle = (tool: typeof activeTool) => {
    setSelectedLayerId(null);
    setActiveTool(activeTool === tool ? "none" : tool);
  };
  return (
    <div className="story-studio story-scene thin-scroll">
      <header className="studio-top">
        <button aria-label="Close story studio" disabled={publishing} onClick={onClose}><X/></button>
        {editing ? <strong>Edit story</strong> : (["media","text","voice"] as const).map((m) =>
          <button key={m} disabled={isRecording} aria-pressed={mode === m} onClick={() => {
            setMode(m); toggle("none"); setError(null);
          }}>{m === "media" ? "Media" : m === "text" ? "Text" : "Voice"}</button>)}
        <div className="flex-1"/>
        {!editing && <button disabled={publishing || isRecording} title="Save draft" onClick={() => void saveLocal()}><Save/><span className="hidden sm:inline">Draft</span></button>}
        <button title="Preview" disabled={publishing || isRecording} onClick={() => {
          const problem = validate();
          setError(problem || null);
          if (!problem) setPreviewing(true);
        }}><Eye/><span className="hidden sm:inline">Preview</span></button>
      </header>
      <div className="studio-tools">
          {(mode === "text" || mode === "voice") && (
            <button
              type="button"
              onClick={() => setBgIndex((i) => (i + 1) % STORY_BG_PRESETS.length)}
              title="Cycle background"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4f2ec] text-[#325d55] hover:bg-[#e4f2ec]"
            >
              <Palette className="h-4 w-4" />
            </button>
          )}

          {mode === "text" && (
            <button
              type="button"
              onClick={() => {
                const order: Array<NonNullable<StoryMetadata["fontStyle"]>> = [
                  "sans",
                  "serif",
                  "display",
                  "mono",
                ];
                setFontStyle(
                  order[(order.indexOf(fontStyle) + 1) % order.length]
                );
              }}
              title="Change font style"
              className="flex h-9 items-center justify-center rounded-full bg-[#e4f2ec] px-3 text-xs font-semibold text-[#325d55] hover:bg-[#e4f2ec]"
            >
              Aa
            </button>
          )}

          {mode === "media" && mediaPreviewUrl && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveTool((t) => (t === "draw" ? "none" : "draw"))
                }
                title="Draw"
                className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                  activeTool === "draw"
                    ? "bg-[#26756B] text-white"
                    : "bg-[#e4f2ec] text-[#325d55] hover:bg-[#e4f2ec]"
                }`}
              >
                <Brush className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveTool((t) => (t === "adjust" ? "none" : "adjust"))
                }
                title="Filters & adjustments"
                className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                  activeTool === "adjust"
                    ? "bg-[#26756B] text-white"
                    : "bg-[#e4f2ec] text-[#325d55] hover:bg-[#e4f2ec]"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
              {!isVideo && (
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  title="Rotate 90°"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4f2ec] text-[#325d55] hover:bg-[#e4f2ec]"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
              )}
            </>
          )}

          {(mode === "text" || (mode === "media" && mediaPreviewUrl)) && (
            <>
              <button
                type="button"
                onClick={addTextLayer}
                title="Add draggable text"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4f2ec] text-[#325d55] hover:bg-[#e4f2ec]"
              >
                <Type className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveTool((t) => (t === "stickers" ? "none" : "stickers"))
                }
                title="Stickers"
                className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                  activeTool === "stickers"
                    ? "bg-[#26756B] text-white"
                    : "bg-[#e4f2ec] text-[#325d55] hover:bg-[#e4f2ec]"
                }`}
              >
                <Smile className="h-4 w-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() =>
              setActiveTool((t) => (t === "music" ? "none" : "music"))
            }
            title="Add music"
            className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition ${
              selectedMusic || activeTool === "music"
                ? "bg-[#26756B] text-white"
                : "bg-[#e4f2ec] text-[#325d55] hover:bg-[#e4f2ec]"
            }`}
          >
            <Music className="h-4 w-4" />
            <span className="hidden sm:inline">
              {selectedMusic ? selectedMusic.title : "Music"}
            </span>
          </button>
          <button className="studio-more" aria-pressed={activeTool === "extras"} onClick={() => toggle("extras")}><Settings2 size={16}/>Extras</button>
      </div>
      {activeTool === "extras" && <div className="studio-options thin-scroll">
        {mode === "media" && <button onClick={() => setFit(fit === "cover" ? "contain" : "cover")}>{fit === "cover" ? "Fit original" : "Fill frame"}</button>}
        {mode !== "voice" && !isVideo && <label>Show for {duration}s<input type="range" min="3" max="30" value={duration} onChange={e => setDuration(+e.target.value)}/></label>}
        <label><input type="checkbox" checked={reveal} onChange={e => setReveal(e.target.checked)}/>Tap to reveal</label>
        <label><input type="checkbox" checked={!repliesOff} onChange={e => setRepliesOff(!e.target.checked)}/>Allow replies</label>
        <label>Countdown<input type="datetime-local" value={countdown} onChange={e => setCountdown(e.target.value)}/></label>
        <input aria-label="Link" placeholder="https://…" value={link} maxLength={512} onChange={e => setLink(e.target.value)}/>
        {!repliesOff && <input placeholder="Ask a question…" maxLength={100} value={question} onChange={e => setQuestion(e.target.value)}/>}
        {editing && source?.poll ? <small>Published poll choices are locked to preserve votes.</small> :
          <button onClick={() => setPoll(poll ? undefined : {question:"", options:["Yes","No"]})}>{poll ? "Remove poll" : "+ Add poll"}</button>}
        {poll && <fieldset disabled={!!(editing && source?.poll)} className="flex w-full flex-wrap justify-center gap-1">
          <input maxLength={100} placeholder="Poll question" value={poll.question} onChange={e => setPoll({...poll, question:e.target.value})}/>
          {poll.options.map((value,i) => <input key={i} aria-label={"Option " + (i+1)} maxLength={32} value={value}
            onChange={e => setPoll({...poll,options:i ? [poll.options[0],e.target.value] : [e.target.value,poll.options[1]]})}/>)}
        </fieldset>}
      </div>}
      {activeTool === "audience" && <div className="studio-options thin-scroll">
        <label>Default for future posts
          <select value={audience ?? ""} disabled={!audience || publishing || savingAudience}
            onChange={e => void changeAudience(e.target.value as VisibilityOption)}>
            {!audience && <option value="">Loading…</option>}
            <option value="everyone">Everyone</option>
            <option value="contacts">My contacts</option>
            {audience === "except" && <option value="except">Custom</option>}
            <option value="nobody">Only me</option>
          </select>
        </label>
        <label><input type="checkbox" checked={restrict} onChange={e => setRestrict(e.target.checked)}/>Limit this story to selected friends</label>
        {restrict && <div className="w-full">
          {!contacts.length && "No contacts yet."}
          {contacts.filter(c => c.id !== currentUserId).map(c => <label key={c.id}>
            <input type="checkbox" checked={selectedFriends.includes(c.id)} onChange={e =>
              setSelectedFriends(e.target.checked ? [...selectedFriends,c.id] : selectedFriends.filter(id => id !== c.id))}/>
            {c.nickname || c.displayName} @{c.username}
          </label>)}
        </div>}
      </div>}
      {/* Secondary Tool Bars */}
      {activeTool === "draw" && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-[#d5e6dc] bg-white px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            {STORY_BRUSH_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={"Brush color " + c} onClick={() => setBrushColor(c)}
                style={{ backgroundColor: c }}
                className={`h-6 w-6 rounded-full border-2 transition ${
                  brushColor === c ? "scale-110 border-[#26756B]" : "border-[#d5e6dc]"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-1 rounded-full bg-[#e4f2ec] p-0.5 text-[11px]">
            {[
              { label: "S", size: 4 },
              { label: "M", size: 8 },
              { label: "L", size: 14 },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={() => setBrushSize(b.size)}
                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                  brushSize === b.size ? "bg-[#26756B] text-white" : "text-[#325d55]"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setStrokes((s) => s.slice(0, -1))}
            disabled={strokes.length === 0}
            className="inline-flex items-center gap-1 rounded-full bg-[#e4f2ec] px-2.5 py-1 text-xs text-[#325d55] hover:bg-[#e4f2ec] disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            type="button"
            onClick={() => setStrokes([])}
            disabled={strokes.length === 0}
            className="rounded-full bg-[#e4f2ec] px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-500/20 disabled:opacity-40"
          >
            Clear
          </button>
        </div>
      )}

      {activeTool === "adjust" && (
        <div className="flex flex-col items-center gap-3 border-b border-[#d5e6dc] bg-white px-5 py-3">
          <div className="flex flex-wrap justify-center gap-1.5">
            {STORY_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  filter === f.id
                    ? "bg-[#26756B] text-white"
                    : "bg-[#e4f2ec] text-[#325d55] hover:bg-[#e4f2ec]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="grid w-full max-w-xl grid-cols-3 gap-4 text-[11px] text-[#325d55]">
            <label className="flex flex-col gap-1">
              <span>Brightness ({brightness}%)</span>
              <input
                type="range"
                min={60}
                max={140}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="accent-[#26756B]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Contrast ({contrast}%)</span>
              <input
                type="range"
                min={60}
                max={140}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="accent-[#26756B]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Saturation ({saturation}%)</span>
              <input
                type="range"
                min={0}
                max={160}
                value={saturation}
                onChange={(e) => setSaturation(Number(e.target.value))}
                className="accent-[#26756B]"
              />
            </label>
          </div>
        </div>
      )}

      {activeTool === "stickers" && (
        <div className="max-h-36 overflow-y-auto border-b border-[#d5e6dc] bg-white px-5 py-2.5 thin-scroll">
          <div className="flex flex-wrap items-center justify-center gap-2 pb-2">
            {WECHAT_STICKERS.map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                onClick={() => addSvgStickerLayer(sticker)}
                title={sticker.label}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e4f2ec] p-1 transition hover:scale-110 hover:bg-[#e4f2ec]"
              >
                <img
                  src={sticker.svgUrl}
                  alt={sticker.label}
                  className="h-9 w-9 object-contain"
                />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-[#d5e6dc] pt-2">
            {STORY_STICKERS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  const id = crypto.randomUUID();
                  setLayers((prev) => [
                    ...prev,
                    { id, type: "sticker", content: emoji, x: 50, y: 50, scale: 1.4 },
                  ]);
                  setSelectedLayerId(id);
                  setActiveTool("none");
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition hover:scale-125 hover:bg-[#e4f2ec]"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTool === "music" && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d5e6dc] bg-white px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedMusicId(null)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                !selectedMusicId
                  ? "bg-white text-[#1D1D22]"
                  : "bg-[#e4f2ec] text-[#325d55] hover:bg-[#e4f2ec]"
              }`}
            >
              None
            </button>
            {STORY_MUSIC_TRACKS.map((track) => (
              <button
                key={track.id}
                type="button"
                onClick={() => {
                  setSelectedMusicId(track.id);
                  setMusicMuted(false);
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  selectedMusicId === track.id
                    ? "bg-[#26756B] text-white"
                    : "bg-[#e4f2ec] text-[#325d55] hover:bg-[#e4f2ec]"
                }`}
              >
                ♪ {track.title}
              </button>
            ))}
          </div>
          {selectedMusic && (
            <button
              type="button"
              onClick={() => setMusicMuted((m) => !m)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e4f2ec] text-[#325d55]"
            >
              {musicMuted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      )}

      {/* Selected Layer Quick Controls */}
      {selectedLayer && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-b border-[#d5e6dc] bg-white px-4 py-2 text-xs">
          <input type="range" aria-label="Rotate layer" min="-180" max="180" value={selectedLayer.angle ?? 0} onChange={e => updateSelectedLayer({angle:+e.target.value})}/>
          <button title="Duplicate layer" onClick={() => { const id = crypto.randomUUID(); setLayers([...layers,{...selectedLayer,id,y:Math.min(92,selectedLayer.y+8)}]); setSelectedLayerId(id); }}><Copy size={16}/></button>
          {selectedLayer.type === "text" && (
            <>
              <input
                type="text"
                value={selectedLayer.content}
                onChange={(e) =>
                  updateSelectedLayer({ content: e.target.value })
                }
                maxLength={100} placeholder="Edit text..."
                className="h-8 rounded-lg bg-[#e4f2ec] px-2.5 text-[#325d55] focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  updateSelectedLayer({ bgPill: !selectedLayer.bgPill })
                }
                className={`rounded-lg px-2.5 py-1 font-medium ${
                  selectedLayer.bgPill ? "bg-[#26756B] text-white" : "bg-[#e4f2ec]"
                }`}
              >
                Highlight
              </button>
              <div className="flex items-center gap-1">
                {["#FFFFFF", "#8B5CF6", "#FDE047", "#38BDF8", "#FB7185"].map(
                  (c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={"Text color " + c} onClick={() => updateSelectedLayer({ color: c })}
                      style={{ backgroundColor: c }}
                      className={`h-5 w-5 rounded-full border ${
                        selectedLayer.color === c
                          ? "border-white scale-110"
                          : "border-[#d5e6dc]"
                      }`}
                    />
                  )
                )}
              </div>
            </>
          )}
          <input
            type="range"
            min={0.7}
            max={2.4}
            step={0.1}
            value={selectedLayer.scale ?? 1}
            onChange={(e) =>
              updateSelectedLayer({ scale: Number(e.target.value) })
            }
            className="w-20 accent-[#26756B]"
            title="Size"
          />
          <button
            type="button"
            onClick={deleteSelectedLayer}
            className="rounded-lg bg-rose-500/20 p-1.5 text-rose-700 hover:bg-rose-500/30"
            title="Delete layer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Center 9:16 Studio Stage */}
      <div className="studio-stage">
        {editing && mode === "media" && !mediaPreviewUrl ? <p>Opening media…</p> : mode === "media" && !mediaPreviewUrl ? (
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#d5e6dc] bg-white/50 px-6 py-14 text-center transition hover:border-[#26756B] hover:bg-[#e4f2ec]">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#26756B]/20 text-[#26756B]">
              <ImagePlus className="h-8 w-8" />
            </div>
            <p className="mt-4 text-[16px] font-semibold text-[#325d55]">
              Select a photo or video
            </p>
            <p className="mt-1 max-w-xs text-[13px] text-[#325d55]">
              Draw, add draggable text &amp; stickers, apply filters, trim
              video, or add music
            </p>
            <input
              type="file"
              accept="image/*,video/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        ) : (
          <div
            ref={stageRef}
            onClick={() => setSelectedLayerId(null)}
            style={
              mode === "text" || mode === "voice"
                ? { background: STORY_BG_PRESETS[bgIndex].value }
                : undefined
            }
            className="studio-card relative flex text-white items-center justify-center overflow-hidden rounded-3xl border border-white/15 bg-black shadow-2xl"
          >
            {selectedMusic && (
              <div className="pointer-events-none absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                <Music className="h-3 w-3 text-[#A78BFA]" />
                <span className="max-w-[160px] truncate">
                  {selectedMusic.title}
                </span>
              </div>
            )}

            {mode === "media" && mediaPreviewUrl && (
              <>
                {isVideo ? (
                  <video
                    src={mediaPreviewUrl}
                    controls
                    onLoadedMetadata={(e) => {
                      const d = Math.ceil(e.currentTarget.duration || 30);
                      setVideoDuration(d);
                      setTrimEnd(end => Math.min(end, d));
                    }}
                    style={{
                      objectFit: fit, filter: buildFilterCss(
                        filter,
                        brightness,
                        contrast,
                        saturation
                      ),
                    }}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <img
                    src={mediaPreviewUrl}
                    alt="Story canvas"
                    style={{
                      objectFit: fit, filter: buildFilterCss(
                        filter,
                        brightness,
                        contrast,
                        saturation
                      ),
                      transform: `rotate(${rotation}deg)`,
                    }}
                    className="h-full w-full object-contain"
                  />
                )}

                {/* Freehand Drawing Canvas Overlay */}
                <canvas
                  ref={drawCanvasRef}
                  width={360}
                  height={640}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp} onPointerCancel={handleCanvasPointerUp}
                  className={`absolute inset-0 z-10 h-full w-full touch-none ${
                    activeTool === "draw"
                      ? "cursor-crosshair"
                      : "pointer-events-none"
                  }`}
                />
              </>
            )}

            {mode === "text" && (
              <div
                className={`flex w-full flex-col items-center gap-3 px-6 text-center ${STORY_FONT_CLASSES[fontStyle]}`}
              >
                <input
                  type="text"
                  value={heading}
                  onChange={(e) => setHeading(e.target.value)}
                  maxLength={60} placeholder="Heading (optional)"
                  className="w-full bg-transparent text-center text-[22px] font-bold text-white placeholder-white/45 focus:outline-none"
                />
                <textarea
                  rows={4}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={240} placeholder="Share a thought…"
                  className="w-full resize-none bg-transparent text-center text-[18px] leading-relaxed text-white placeholder-white/65 focus:outline-none"
                />
              </div>
            )}

            {mode === "voice" && (
              <div className="flex w-full flex-col items-center justify-center gap-5 px-6 text-center">
                <button
                  type="button"
                  aria-label={isRecording ? "Stop recording" : "Record voice story"} disabled={!!editing}
                  onClick={() =>
                    isRecording
                      ? stopVoiceRecording()
                      : void startVoiceRecording()
                  }
                  className={`flex h-20 w-20 items-center justify-center rounded-full shadow-lg transition ${
                    isRecording
                      ? "animate-pulse bg-rose-500 text-white"
                      : "bg-white text-[#1A655C] hover:scale-105"
                  }`}
                >
                  {isRecording ? (
                    <Square className="h-7 w-7 fill-current" />
                  ) : (
                    <Mic className="h-8 w-8" />
                  )}
                </button>
                <p className="text-sm font-semibold text-white">
                  {isRecording
                    ? `Recording... ${voiceSeconds}s`
                    : voiceUrl
                      ? `Recorded (${voiceSeconds}s)`
                      : "Tap to record"}
                </p>
                {voicePeaks.length > 0 && (
                  <div className="flex h-10 items-center justify-center gap-1">
                    {voicePeaks.map((p, idx) => (
                      <span
                        key={idx}
                        style={{ height: `${Math.max(20, p)}%` }}
                        className="w-1 rounded-full bg-white/85"
                      />
                    ))}
                  </div>
                )}
                {voiceUrl && !isRecording && (
                  <audio src={voiceUrl} controls className="w-full max-w-[240px]" />
                )}
              </div>
            )}

            {/* Draggable Overlay Layers */}
            {layers.map((layer) => (
              <div
                key={layer.id} onClick={e => e.stopPropagation()}
                onPointerDown={(e) => handleLayerPointerDown(e, layer)}
                onPointerMove={handleLayerPointerMove}
                onPointerUp={handleLayerPointerUp} onPointerCancel={handleLayerPointerUp}
                style={{
                  left: `${layer.x}%`,
                  top: `${layer.y}%`,
                  transform: `translate(-50%, -50%) rotate(${layer.angle ?? 0}deg) scale(${layer.scale ?? 1})`,
                  color: layer.color ?? "#FFFFFF",
                }}
                className={`absolute z-20 cursor-grab select-none touch-none active:cursor-grabbing ${
                  selectedLayerId === layer.id
                    ? "ring-2 ring-[#26756B] ring-offset-2 ring-offset-transparent rounded-xl"
                    : ""
                }`}
              >
                {layer.type === "sticker" ? (
                  layer.svgUrl ? (
                    <img
                      src={layer.svgUrl}
                      alt={layer.content}
                      className="h-20 w-20 object-contain drop-shadow-md pointer-events-none"
                    />
                  ) : (
                    <span className="text-4xl drop-shadow-md">{layer.content}</span>
                  )
                ) : (
                  <span
                    className={`inline-block max-w-[240px] break-words px-3 py-1 text-center text-[16px] font-semibold ${
                      layer.bgPill
                        ? "rounded-xl bg-black/60 backdrop-blur-xs"
                        : "drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                    }`}
                  >
                    {layer.content}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Video Trim Controls */}
        {mode === "media" && isVideo && videoDuration > 0 && (
          <div className="mt-3 flex w-full max-w-md items-center gap-3 rounded-2xl bg-white/10 px-4 py-2 text-xs">
            <span className="shrink-0 font-medium text-[#325d55]">
              Trim ({trimStart}s – {trimEnd}s)
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, trimEnd - 1)}
              value={trimStart}
              onChange={(e) => setTrimStart(Number(e.target.value))}
              className="flex-1 accent-[#26756B]"
            />
            <input
              type="range"
              min={trimStart + 1}
              max={videoDuration}
              value={trimEnd}
              onChange={(e) => setTrimEnd(Number(e.target.value))}
              className="flex-1 accent-[#26756B]"
            />
          </div>
        )}
      </div>

      {error && <p role="alert" className="text-center text-sm text-rose-800">{error}</p>}
      {mode === "media" && mediaFile && <small className="px-3 text-center">Viewers receive the original file. Trimming and overlays only change playback.</small>}
      <form className="studio-bottom" onSubmit={handlePublish}>
        {mode === "media" && mediaFile && !editing && <label title="Replace media" className="cursor-pointer"><ImagePlus/>
          <input type="file" accept="image/*,video/*" onChange={handleFileChange} hidden/></label>}
        {mode !== "text" && <input value={caption} maxLength={500} onChange={e => setCaption(e.target.value)} placeholder="Add a caption…"/>}
        {editing ? <small>Same audience and expiry</small> :
          <button type="button" aria-pressed={activeTool === "audience"} onClick={() => toggle("audience")}>
            {restrict ? selectedFriends.length + (selectedFriends.length === 1 ? " friend" : " friends") : audience ? ({everyone:"Everyone",contacts:"My contacts",except:"Custom",nobody:"Only me"})[audience] : "Audience"}
          </button>}
        <button type="submit" disabled={isPreview || publishing || savingAudience || isRecording || (!editing && !audience)}>
          <Send/>{isPreview ? "Demo" : publishing ? "Saving…" : editing ? "Save changes" : "Share"}
        </button>
      </form>
    </div>
  );
}
