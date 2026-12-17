import {
  ChevronLeft,
  ChevronRight,
  Download,
  Play,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { downloadEncryptedMedia } from "../../lib/api";
import { decryptMediaToBlob } from "../../lib/mediaCrypto";
import type { MediaAttachmentMeta } from "../../types/messaging";
import { UserAvatar } from "./UserAvatar";

export interface LightboxMediaItem {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatarBlobId?: string | null;
  senderAvatarUrl?: string | null;
  createdAt: string;
  fileName: string;
  mimeType: string;
  media?: MediaAttachmentMeta;
  previewUrl?: string;
}

interface MediaLightboxModalProps {
  items: LightboxMediaItem[];
  initialItemId: string;
  onClose: () => void;
}

const lightboxUrlCache = new Map<string, string>();

function useResolvedMediaUrl(item: LightboxMediaItem | undefined) {
  const [url, setUrl] = useState<string | null>(() => {
    if (!item) return null;
    if (item.previewUrl) return item.previewUrl;
    if (item.media) return lightboxUrlCache.get(item.media.blobId) ?? null;
    return null;
  });

  useEffect(() => {
    if (!item) {
      setUrl(null);
      return;
    }
    if (item.previewUrl) {
      setUrl(item.previewUrl);
      return;
    }
    if (!item.media) {
      setUrl(null);
      return;
    }

    const cached = lightboxUrlCache.get(item.media.blobId);
    if (cached) {
      setUrl(cached);
      return;
    }

    let cancelled = false;
    setUrl(null);
    downloadEncryptedMedia(item.media.blobId)
      .then(({ buffer }) =>
        decryptMediaToBlob(
          buffer,
          item.media!.key,
          item.media!.sha256,
          item.media!.mimeType
        )
      )
      .then((blob) => {
        if (cancelled) return;
        const objectUrl = URL.createObjectURL(blob);
        lightboxUrlCache.set(item.media!.blobId, objectUrl);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [item]);

  return url;
}

function ThumbnailTile({
  item,
  active,
  onClick,
}: {
  item: LightboxMediaItem;
  active: boolean;
  onClick: () => void;
}) {
  const src = useResolvedMediaUrl(item);
  const isVideo = item.mimeType.startsWith("video/");

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={item.fileName}
      className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#F2F6F3] transition focus:outline-none ${
        active
          ? "ring-2 ring-[#26756B] ring-offset-2 ring-offset-white"
          : "opacity-70 hover:opacity-100"
      }`}
    >
      {src ? (
        isVideo ? (
          <div className="relative flex h-full w-full items-center justify-center bg-[#203C39]">
            <video src={src} className="h-full w-full object-cover opacity-80" />
            <Play className="absolute h-4 w-4 fill-white text-white" />
          </div>
        ) : (
          <img
            src={src}
            alt={item.fileName}
            className="h-full w-full object-cover"
          />
        )
      ) : (
        <div className="h-full w-full animate-pulse bg-[#E7EDE9]" />
      )}
    </button>
  );
}

export function MediaLightboxModal({
  items,
  initialItemId,
  onClose,
}: MediaLightboxModalProps) {
  const [activeIndex, setActiveIndex] = useState(() => {
    const idx = items.findIndex((i) => i.id === initialItemId);
    return idx >= 0 ? idx : 0;
  });
  const [zoom, setZoom] = useState(1);

  const currentItem = items[activeIndex];
  const currentUrl = useResolvedMediaUrl(currentItem);
  const isVideo = Boolean(currentItem?.mimeType.startsWith("video/"));

  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex < items.length - 1;

  useEffect(() => {
    setZoom(1);
  }, [activeIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && activeIndex > 0) {
        setActiveIndex((i) => i - 1);
      }
      if (e.key === "ArrowRight" && activeIndex < items.length - 1) {
        setActiveIndex((i) => i + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, items.length, onClose]);

  if (!currentItem) return null;

  const formattedTime = new Date(currentItem.createdAt).toLocaleString([], {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={currentItem.fileName}
      className="fixed inset-0 z-[100] flex flex-col bg-white text-[#203C39]"
    >
      {/* Top Header */}
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#E7EDE9] bg-white px-5">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar
            seed={currentItem.senderId}
            name={currentItem.senderName}
            avatarBlobId={currentItem.senderAvatarBlobId}
            avatarUrl={currentItem.senderAvatarUrl}
            size="md"
            statusBorderClass="border-white"
          />
          <div className="min-w-0">
            <p className="truncate text-[14.5px] font-semibold text-[#203C39]">
              {currentItem.senderName}
            </p>
            <p className="truncate text-[12px] text-[#6D807C]">
              {formattedTime}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {!isVideo && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                title="Zoom out"
                aria-label="Zoom out"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
              >
                <ZoomOut className="h-[18px] w-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                title="Zoom in"
                aria-label="Zoom in"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
              >
                <ZoomIn className="h-[18px] w-[18px]" />
              </button>
            </>
          )}

          {currentUrl && (
            <a
              href={currentUrl}
              download={currentItem.fileName}
              title="Download"
              aria-label="Download"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
            >
              <Download className="h-[18px] w-[18px]" />
            </a>
          )}

          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Center Stage */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#FAFAFC] p-6 sm:p-10">
        {hasPrev && (
          <button
            type="button"
            onClick={() => setActiveIndex((i) => i - 1)}
            aria-label="Previous media"
            className="absolute left-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E5EA] bg-white/95 text-[#203C39] shadow-sm transition hover:bg-[#DDF1E9] hover:text-[#1A655C]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {!currentUrl ? (
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#E2D9FF] border-t-[#26756B]" />
        ) : isVideo ? (
          <video
            key={currentItem.id}
            src={currentUrl}
            controls
            autoPlay
            className="max-h-full max-w-full rounded-xl bg-black shadow-sm"
          />
        ) : (
          <img
            src={currentUrl}
            alt={currentItem.fileName}
            style={{ transform: `scale(${zoom})` }}
            className="max-h-full max-w-full rounded-lg object-contain shadow-xs transition-transform duration-150"
          />
        )}

        {hasNext && (
          <button
            type="button"
            onClick={() => setActiveIndex((i) => i + 1)}
            aria-label="Next media"
            className="absolute right-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E5EA] bg-white/95 text-[#203C39] shadow-sm transition hover:bg-[#DDF1E9] hover:text-[#1A655C]"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Bottom Thumbnail Strip */}
      {items.length > 1 && (
        <footer className="flex shrink-0 items-center justify-center gap-2.5 overflow-x-auto border-t border-[#E7EDE9] bg-white px-4 py-3 thin-scroll">
          {items.map((item, idx) => (
            <ThumbnailTile
              key={item.id}
              item={item}
              active={idx === activeIndex}
              onClick={() => setActiveIndex(idx)}
            />
          ))}
        </footer>
      )}
    </div>,
    document.body
  );
}
