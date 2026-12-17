import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { downloadEncryptedMedia } from "../../lib/api";
import { decryptMediaToBlob } from "../../lib/mediaCrypto";
import type { MediaAttachmentMeta } from "../../types/messaging";

interface VoiceMessageProps {
  media?: MediaAttachmentMeta;
  previewDurationSec?: number;
  peaks?: number[];
  isOwn?: boolean;
}

const DEFAULT_PEAKS = [
  0.24, 0.42, 0.35, 0.72, 0.94, 0.56, 0.84, 0.62, 0.36, 0.48, 0.78, 0.9, 0.54,
  0.34, 0.6, 0.74, 0.44, 0.3, 0.52, 0.66, 0.38, 0.28, 0.46, 0.3,
];

const voiceBlobCache = new Map<string, string>();

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function VoiceMessage({
  media,
  previewDurationSec,
  peaks = DEFAULT_PEAKS,
  isOwn = false,
}: VoiceMessageProps) {
  const [audioUrl, setAudioUrl] = useState<string | null>(() =>
    media ? (voiceBlobCache.get(media.blobId) ?? null) : null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState<number>(previewDurationSec ?? 0);
  const [currentTime, setCurrentTime] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!media || voiceBlobCache.has(media.blobId)) return;
    let cancelled = false;
    setLoading(true);
    downloadEncryptedMedia(media.blobId)
      .then(({ buffer }) =>
        decryptMediaToBlob(buffer, media.key, media.sha256, media.mimeType)
      )
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        voiceBlobCache.set(media.blobId, url);
        setAudioUrl(url);
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load voice message");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [media]);

  useEffect(() => {
    return () => {
      if (previewTimerRef.current !== null) {
        window.clearInterval(previewTimerRef.current);
      }
    };
  }, []);

  const togglePlay = async () => {
    if (error || loading) return;

    if (audioUrl && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        await audioRef.current.play().catch(() => undefined);
        setPlaying(true);
      }
      return;
    }

    // Preview-only playback timer when no real audio blob is attached
    if (previewDurationSec) {
      if (playing) {
        if (previewTimerRef.current !== null) {
          window.clearInterval(previewTimerRef.current);
          previewTimerRef.current = null;
        }
        setPlaying(false);
      } else {
        setPlaying(true);
        previewTimerRef.current = window.setInterval(() => {
          setCurrentTime((prev) => {
            if (prev + 0.25 >= previewDurationSec) {
              if (previewTimerRef.current !== null) {
                window.clearInterval(previewTimerRef.current);
                previewTimerRef.current = null;
              }
              setPlaying(false);
              return 0;
            }
            return prev + 0.25;
          });
        }, 250);
      }
    }
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  const handleSeek = (ratio: number) => {
    if (duration <= 0) return;
    const nextTime = ratio * duration;
    setCurrentTime(nextTime);
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
    }
  };

  return (
    <div className="flex min-w-[210px] max-w-[280px] items-center gap-3 py-0.5">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => {
            setCurrentTime(e.currentTarget.currentTime);
          }}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
          className="hidden"
        />
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void togglePlay();
        }}
        disabled={loading}
        aria-label={playing ? "Pause voice message" : "Play voice message"}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition duration-150 ${
          isOwn
            ? "bg-white text-[#26756B] hover:bg-white/90"
            : "bg-[#26756B] text-white hover:bg-[#1A655C]"
        } disabled:opacity-50`}
      >
        {loading ? (
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : playing ? (
          <Pause className="h-3.5 w-3.5 fill-current" />
        ) : (
          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
        )}
      </button>

      <div
        className="flex flex-1 cursor-pointer items-center gap-[3px] py-1"
        onClick={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(
            0,
            Math.min(1, (e.clientX - rect.left) / rect.width)
          );
          handleSeek(ratio);
        }}
        role="slider"
        aria-label="Voice message playback position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        tabIndex={0}
      >
        {peaks.map((peak, idx) => {
          const barRatio = (idx + 1) / peaks.length;
          const active = barRatio <= progress || (progress === 0 && idx < 4 && !isOwn);
          const heightPx = Math.max(5, Math.round(peak * 22));
          return (
            <span
              key={idx} data-played={active}
              style={{ height: `${heightPx}px` }}
              className={`w-[3px] rounded-full transition-colors duration-150 ${
                isOwn
                  ? active
                    ? "bg-white"
                    : "bg-white/35"
                  : active
                    ? "bg-[#26756B]"
                    : "bg-[#26756B]/28"
              }`}
            />
          );
        })}
      </div>

      <span
        className={`shrink-0 text-[11px] font-medium tabular-nums ${
          isOwn ? "text-white/85" : "text-[#6D807C]"
        }`}
      >
        {error
          ? "Error"
          : playing || currentTime > 0
            ? formatSeconds(currentTime)
            : duration > 0
              ? formatSeconds(duration)
              : "0:00"}
      </span>
    </div>
  );
}
