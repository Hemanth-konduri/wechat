import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import { downloadEncryptedMedia } from "../../lib/api";
import { decryptMediaToBlob } from "../../lib/mediaCrypto";
import type { MediaAttachmentMeta } from "../../types/messaging";

export interface GalleryItemInput {
  id: string;
  fileName: string;
  media?: MediaAttachmentMeta;
  previewUrl?: string;
}

interface MessageGalleryProps {
  items: GalleryItemInput[];
  isOwn?: boolean;
}

const imageUrlCache = new Map<string, string>();

function GalleryImageTile({
  item,
  className,
  onOpen,
}: {
  item: GalleryItemInput;
  className: string;
  onOpen: (src: string, fileName: string) => void;
}) {
  const [src, setSrc] = useState<string | null>(
    () =>
      item.previewUrl ??
      (item.media ? (imageUrlCache.get(item.media.blobId) ?? null) : null)
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (item.previewUrl) {
      setSrc(item.previewUrl);
      return;
    }
    if (!item.media) return;
    const cached = imageUrlCache.get(item.media.blobId);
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
        imageUrlCache.set(item.media!.blobId, url);
        setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [item]);

  if (failed) {
    return (
      <div
        className={`${className} flex items-center justify-center rounded-[10px] bg-neutral-200/70 text-[11px] text-[#85858F]`}
      >
        Unavailable
      </div>
    );
  }

  if (!src) {
    return (
      <div
        className={`${className} animate-pulse rounded-[10px] bg-neutral-200/70`}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen(src, item.fileName);
      }}
      className={`${className} group/img relative overflow-hidden rounded-[10px] bg-neutral-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]`}
    >
      <img
        src={src}
        alt={item.fileName}
        className="h-full w-full object-cover transition duration-200 group-hover/img:scale-[1.03]"
      />
    </button>
  );
}

export function MessageGallery({ items, isOwn = false }: MessageGalleryProps) {
  const [lightbox, setLightbox] = useState<{
    src: string;
    fileName: string;
  } | null>(null);

  if (items.length === 0) return null;

  const count = items.length;

  const renderGrid = () => {
    if (count === 1) {
      return (
        <GalleryImageTile
          item={items[0]}
          className="h-52 w-full max-w-[300px]"
          onOpen={(src, fileName) => setLightbox({ src, fileName })}
        />
      );
    }

    if (count === 2) {
      return (
        <div className="grid w-full max-w-[340px] grid-cols-2 gap-1.5">
          {items.map((item) => (
            <GalleryImageTile
              key={item.id}
              item={item}
              className="h-32 w-full"
              onOpen={(src, fileName) => setLightbox({ src, fileName })}
            />
          ))}
        </div>
      );
    }

    if (count === 3) {
      return (
        <div className="grid w-full max-w-[360px] grid-cols-3 gap-1.5">
          {items.map((item) => (
            <GalleryImageTile
              key={item.id}
              item={item}
              className="h-28 w-full"
              onOpen={(src, fileName) => setLightbox({ src, fileName })}
            />
          ))}
        </div>
      );
    }

    if (count === 4) {
      return (
        <div className="grid w-full max-w-[340px] grid-cols-2 gap-1.5">
          {items.map((item) => (
            <GalleryImageTile
              key={item.id}
              item={item}
              className="h-28 w-full"
              onOpen={(src, fileName) => setLightbox({ src, fileName })}
            />
          ))}
        </div>
      );
    }

    if (count === 5) {
      // Exact reference layout: 2-image row followed by 3-image row
      return (
        <div className="grid w-full max-w-[372px] grid-cols-6 gap-1.5">
          {items.slice(0, 2).map((item) => (
            <GalleryImageTile
              key={item.id}
              item={item}
              className="col-span-3 h-28 w-full sm:h-32"
              onOpen={(src, fileName) => setLightbox({ src, fileName })}
            />
          ))}
          {items.slice(2, 5).map((item) => (
            <GalleryImageTile
              key={item.id}
              item={item}
              className="col-span-2 h-24 w-full sm:h-28"
              onOpen={(src, fileName) => setLightbox({ src, fileName })}
            />
          ))}
        </div>
      );
    }

    return (
      <div className="grid w-full max-w-[372px] grid-cols-3 gap-1.5">
        {items.map((item) => (
          <GalleryImageTile
            key={item.id}
            item={item}
            className="h-24 w-full"
            onOpen={(src, fileName) => setLightbox({ src, fileName })}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="mb-1">
      {renderGrid()}
      {isOwn ? null : null}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            e.stopPropagation();
            setLightbox(null);
          }}
        >
          <div
            className="relative max-h-[90vh] max-w-[90vw]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute -top-11 right-0 flex items-center gap-2">
              <a
                href={lightbox.src}
                download={lightbox.fileName}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/25"
              >
                <Download className="h-3.5 w-3.5" />
                Save
              </a>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Close image preview"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={lightbox.src}
              alt={lightbox.fileName}
              className="max-h-[85vh] max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
