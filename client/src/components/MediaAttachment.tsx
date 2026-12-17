import { useEffect, useState } from "react";
import { ApiError, downloadEncryptedMedia } from "../lib/api";
import { decryptMediaToBlob, formatFileSize } from "../lib/mediaCrypto";
import type { MediaAttachmentMeta } from "../types/messaging";

interface MediaAttachmentProps {
  media: MediaAttachmentMeta;
  isOwn?: boolean;
  autoLoad?: boolean;
  onOpenMedia?: () => void;
}

const decryptedUrlCache = new Map<string, string>();

export function MediaAttachment({
  media,
  isOwn = false,
  autoLoad = true,
  onOpenMedia,
}: MediaAttachmentProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(
    () => decryptedUrlCache.get(media.blobId) ?? null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAndDecrypt = async () => {
    const cached = decryptedUrlCache.get(media.blobId);
    if (cached) {
      setObjectUrl(cached);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { buffer } = await downloadEncryptedMedia(media.blobId);
      const blob = await decryptMediaToBlob(
        buffer,
        media.key,
        media.sha256,
        media.mimeType
      );
      const url = URL.createObjectURL(blob);
      decryptedUrlCache.set(media.blobId, url);
      setObjectUrl(url);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Failed to decrypt media"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (
      autoLoad &&
      (media.mimeType.startsWith("image/") ||
        media.mimeType.startsWith("audio/")) &&
      !decryptedUrlCache.has(media.blobId)
    ) {
      void loadAndDecrypt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media.blobId]);

  if (error) {
    return (
      <div
        className={`mb-1.5 rounded-xl px-3 py-2 text-xs ${
          isOwn
            ? "bg-white/15 text-white"
            : "border border-rose-200 bg-rose-50 text-rose-700"
        }`}
      >
        {error}
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <button
        type="button"
        disabled={loading}
        onClick={() => void loadAndDecrypt()}
        className={`mb-1.5 flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs transition disabled:opacity-60 ${
          isOwn
            ? "bg-white/15 text-white hover:bg-white/25"
            : "border border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50"
        }`}
      >
        <span className="font-semibold">
          {loading ? "Loading..." : "Load attachment"}
        </span>
        <span className="truncate opacity-80">
          {media.fileName} ({formatFileSize(media.sizeBytes)})
        </span>
      </button>
    );
  }

  if (media.mimeType.startsWith("image/")) {
    return (
      <div className="mb-1.5 space-y-1">
        <a href={objectUrl} target="_blank" rel="noreferrer">
          <img
            src={objectUrl}
            alt={media.fileName}
            className="max-h-64 rounded-xl object-cover"
          />
        </a>
        <div className="flex items-center justify-between text-[11px] opacity-80">
          <span className="truncate">{media.fileName}</span>
          <a
            href={objectUrl}
            download={media.fileName}
            className="ml-2 underline"
          >
            Save
          </a>
        </div>
      </div>
    );
  }

  if (media.mimeType.startsWith("video/")) {
    return (
      <div className="mb-1.5 space-y-1">
        <div
          onClick={(e) => {
            if (onOpenMedia) {
              e.stopPropagation();
              onOpenMedia();
            }
          }}
          className={onOpenMedia ? "cursor-pointer" : undefined}
        >
          <video
            src={objectUrl}
            controls={!onOpenMedia}
            className="max-h-64 w-full rounded-xl bg-black"
          />
        </div>
        <div className="flex items-center justify-between text-[11px] opacity-80">
          <span className="truncate">{media.fileName}</span>
          <a
            href={objectUrl}
            download={media.fileName}
            className="ml-2 underline"
          >
            Save
          </a>
        </div>
      </div>
    );
  }

  if (media.mimeType.startsWith("audio/")) {
    return (
      <div className="mb-1.5 space-y-1">
        <audio src={objectUrl} controls className="w-60 max-w-full" />
        <div className="text-[11px] opacity-80">{media.fileName}</div>
      </div>
    );
  }

  return (
    <a
      href={objectUrl}
      download={media.fileName}
      className={`mb-1.5 flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs transition ${
        isOwn
          ? "bg-white/15 text-white hover:bg-white/25"
          : "border border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50"
      }`}
    >
      <span className="truncate font-medium">{media.fileName}</span>
      <span className="shrink-0 opacity-80">
        {formatFileSize(media.sizeBytes)} · Save
      </span>
    </a>
  );
}
