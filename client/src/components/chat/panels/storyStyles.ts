import type { StoryMetadata } from "../../../types/messaging";

export const STORY_BG_PRESETS = [
  { id: "grove", label: "Grove", value: "linear-gradient(150deg, #479c87, #20554f)" },
  { id: "clay", label: "Clay", value: "linear-gradient(150deg, #e28a60, #a04749)" },
  { id: "sky", label: "Sky", value: "linear-gradient(150deg, #7ca7cb, #355778)" },
  { id: "purple", label: "Breev Purple", value: "linear-gradient(135deg, #7C4DFF 0%, #A855F7 100%)" },
  { id: "midnight", label: "Midnight", value: "linear-gradient(135deg, #0F172A 0%, #312E81 100%)" },
  { id: "sunset", label: "Sunset", value: "linear-gradient(135deg, #EC4899 0%, #F97316 100%)" },
  { id: "ocean", label: "Ocean", value: "linear-gradient(135deg, #0284C7 0%, #06B6D4 100%)" },
  { id: "emerald", label: "Emerald", value: "linear-gradient(135deg, #059669 0%, #10B981 100%)" },
  { id: "rose", label: "Berry", value: "linear-gradient(135deg, #BE123C 0%, #9333EA 100%)" },
  { id: "gold", label: "Warm Gold", value: "linear-gradient(135deg, #D97706 0%, #F59E0B 100%)" },
  { id: "slate", label: "Obsidian", value: "linear-gradient(135deg, #18181B 0%, #27272A 100%)" },
];

export const STORY_FONT_CLASSES: Record<
  NonNullable<StoryMetadata["fontStyle"]>,
  string
> = {
  sans: "font-sans",
  serif: "font-serif",
  display: "font-sans tracking-tight font-bold",
  mono: "font-mono",
};

export const STORY_FILTERS: Array<{
  id: NonNullable<StoryMetadata["filter"]>;
  label: string;
  css: string;
}> = [
  { id: "none", label: "Original", css: "" },
  { id: "warm", label: "Warm", css: "sepia(0.28) saturate(1.25) brightness(1.04)" },
  { id: "cool", label: "Cool", css: "hue-rotate(14deg) saturate(1.12) contrast(1.05)" },
  { id: "bw", label: "B&W", css: "grayscale(1) contrast(1.14)" },
  { id: "vivid", label: "Vivid", css: "saturate(1.48) contrast(1.08)" },
  { id: "vintage", label: "Vintage", css: "sepia(0.42) contrast(0.95) brightness(0.96)" },
];

export const STORY_BRUSH_COLORS = [
  "#FFFFFF",
  "#8B5CF6",
  "#EC4899",
  "#F59E0B",
  "#10B981",
  "#38BDF8",
  "#18181B",
];

export const STORY_STICKERS = [
  "🔥",
  "❤️",
  "😂",
  "🎉",
  "✨",
  "🥳",
  "😍",
  "🙌",
  "💯",
  "🚀",
  "🌟",
  "🎵",
  "☕",
  "📍",
  "💜",
  "👀",
];

export function buildFilterCss(
  filter: StoryMetadata["filter"] = "none",
  brightness = 100,
  contrast = 100,
  saturation = 100
): string {
  const preset = STORY_FILTERS.find((f) => f.id === filter)?.css || "";
  const adj: string[] = [];
  if (brightness !== 100) adj.push(`brightness(${brightness}%)`);
  if (contrast !== 100) adj.push(`contrast(${contrast}%)`);
  if (saturation !== 100) adj.push(`saturate(${saturation}%)`);
  const combined = [preset, ...adj].filter(Boolean).join(" ");
  return combined || "none";
}

export const STORY_MUSIC_TRACKS = [
  { id: "chill_lofi", title: "Chill Lo-Fi", artist: "Ambient Synth", notes: [261.63, 329.63, 392.0, 493.88] },
  { id: "purple_dreams", title: "Purple Dreams", artist: "Soft Pad", notes: [293.66, 349.23, 440.0, 523.25] },
  { id: "sunny_vibes", title: "Sunny Vibes", artist: "Acoustic Chime", notes: [329.63, 415.3, 493.88, 659.25] },
  { id: "night_drive", title: "Night Drive", artist: "Deep Pulse", notes: [220.0, 261.63, 329.63, 392.0] },
];

export function startAmbientTrack(trackId: string): () => void {
  const track = STORY_MUSIC_TRACKS.find((t) => t.id === trackId);
  if (!track || typeof window === "undefined") return () => {};

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return () => {};

  let ctx: AudioContext | null = null;
  let timer: number | null = null;
  try {
    ctx = new AudioCtx();
    let step = 0;

    const playNote = () => {
      if (!ctx || ctx.state === "closed") return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = track.notes[step % track.notes.length];
      step += 1;

      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.15);
    };

    playNote();
    timer = window.setInterval(playNote, 900);
  } catch {
    // ignore audio autoplay restrictions
  }

  return () => {
    if (timer !== null) window.clearInterval(timer);
    if (ctx && ctx.state !== "closed") {
      void ctx.close().catch(() => undefined);
    }
  };
}
