import { ChevronDown, Download } from "lucide-react";
import { useState } from "react";
import { downloadEncryptedMedia } from "../../lib/api";
import { decryptMediaToBlob, formatFileSize } from "../../lib/mediaCrypto";
import type { SharedFileEntry } from "./chatTypes";
import { formatAttachmentDate } from "./chatTypes";

interface AttachmentListProps {
  attachments: SharedFileEntry[];
}

function getFileExtensionTag(fileName: string, mimeType: string): string {
  const parts = fileName.split(".");
  if (parts.length > 1) {
    return parts[parts.length - 1].slice(0, 4).toLowerCase();
  }
  if (mimeType.includes("pdf")) return "pdf";
  if (mimeType.includes("text")) return "txt";
  return "file";
}

export function AttachmentList({ attachments }: AttachmentListProps) {
  const [expanded, setExpanded] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const visibleItems = showAll ? attachments : attachments.slice(0, 4);

  const handleDownload = async (item: SharedFileEntry) => {
    if (item.previewUrl) {
      const a = document.createElement("a");
      a.href = item.previewUrl;
      a.download = item.fileName;
      a.click();
      return;
    }
    if (!item.media) return;
    setDownloadingId(item.id);
    try {
      const { buffer } = await downloadEncryptedMedia(item.media.blobId);
      const blob = await decryptMediaToBlob(
        buffer,
        item.media.key,
        item.media.sha256,
        item.media.mimeType
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = item.fileName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <section className="space-y-2.5">
      <button
        type="button"
        onClick={() => setExpanded((p) => !p)}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="text-[14px] font-semibold text-[#1D1D22]">
          Attachments
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#85858F] transition-transform duration-150 ${
            expanded ? "rotate-0" : "-rotate-90"
          }`}
        />
      </button>

      {expanded && (
        <>
          {attachments.length === 0 ? (
            <p className="py-1 text-[12.5px] text-[#A1A1AA]">
              No shared documents yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {visibleItems.map((item) => {
                const tag = getFileExtensionTag(item.fileName, item.mimeType);
                const busy = downloadingId === item.id;
                return (
                  <li
                    key={item.id}
                    className="group flex items-center gap-3 rounded-xl px-1 py-1 transition hover:bg-white/70"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F1EBFF] text-[10px] font-semibold uppercase text-[#7C4DFF]">
                      {tag}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-[#1D1D22]">
                        {item.fileName}
                      </p>
                      <p className="truncate text-[11px] text-[#85858F]">
                        {formatFileSize(item.sizeBytes)} ·{" "}
                        {formatAttachmentDate(item.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDownload(item)}
                      aria-label={`Download ${item.fileName}`}
                      title="Download"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#85858F] opacity-0 transition group-hover:opacity-100 hover:bg-white hover:text-[#7C4DFF] focus:opacity-100 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {attachments.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="text-[12px] font-medium text-[#7C4DFF] transition hover:text-[#8B5CF6]"
            >
              {showAll ? "Show less" : "View all"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
