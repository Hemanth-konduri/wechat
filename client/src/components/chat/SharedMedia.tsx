import { ChevronDown, Film } from "lucide-react";
import { useEffect, useState } from "react";
import { downloadEncryptedMedia } from "../../lib/api";
import { decryptMediaToBlob } from "../../lib/mediaCrypto";
import type { SharedMediaEntry } from "./chatTypes";

interface SharedMediaProps {
  mediaItems: SharedMediaEntry[];
}

const sharedThumbCache = new Map<string, string>();

function SharedMediaThumb({ item }: { item: SharedMediaEntry }) {
  const [src, setSrc] = useState<string | null>(
    () =>
      item.previewUrl ??
      (item.media ? (sharedThumbCache.get(item.media.blobId) ?? null) : null)
  );

  useEffect(() => {
    if (item.previewUrl || !item.media) return;
    const cached = sharedThumbCache.get(item.media.blobId);
    if (cached) {
      setSrc(cached);
      return;
    }
    let cancelled = false;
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
        const url = URL.createObjectURL(blob);
        sharedThumbCache.set(item.media!.blobId, url);
        setSrc(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [item]);

  const isVideo = item.mimeType.startsWith("video/");

  return (
    <a
      href={src || undefined}
      target="_blank"
      rel="noreferrer"
      className="relative aspect-square overflow-hidden rounded-[10px] bg-white"
    >
      {isVideo ? (
        <div className="flex h-full w-full items-center justify-center bg-[#EEEEF2] text-[#6D807C]">
          <Film className="h-5 w-5" />
        </div>
      ) : src ? (
        <img
          src={src}
          alt={item.fileName}
          className="h-full w-full object-cover transition duration-150 hover:scale-105"
        />
      ) : (
        <div className="h-full w-full animate-pulse bg-[#EEEEF2]" />
      )}
    </a>
  );
}

export function SharedMedia({ mediaItems }: SharedMediaProps) {
  const [expanded, setExpanded] = useState(true);
  const [showAll, setShowAll] = useState(false);

  const visibleItems = showAll ? mediaItems : mediaItems.slice(0, 6);

  return (
    <section className="space-y-2.5">
      <button
        type="button"
        onClick={() => setExpanded((p) => !p)}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="text-[14px] font-semibold text-[#203C39]">
          Shared media
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#6D807C] transition-transform duration-150 ${
            expanded ? "rotate-0" : "-rotate-90"
          }`}
        />
      </button>

      {expanded && (
        <>
          {mediaItems.length === 0 ? (
            <p className="py-1 text-[12.5px] text-[#A1A1AA]">
              No photos or videos shared yet.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {visibleItems.map((item) => (
                <SharedMediaThumb key={item.id} item={item} />
              ))}
            </div>
          )}

          {mediaItems.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="text-[12px] font-medium text-[#1A655C] transition hover:text-[#26756B]"
            >
              {showAll ? "Show less" : "View all media"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
