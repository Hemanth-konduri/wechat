import { useEffect, useState } from "react";
import { downloadEncryptedMedia } from "../../lib/api";
import { getAvatarTone, getInitials } from "./chatTypes";

const avatarBlobUrlCache = new Map<string, string>();
const avatarPendingCache = new Map<string, Promise<string | null>>();

async function loadAvatarBlobUrl(blobId: string): Promise<string | null> {
  const cached = avatarBlobUrlCache.get(blobId);
  if (cached) return cached;

  const existing = avatarPendingCache.get(blobId);
  if (existing) return existing;

  const promise = downloadEncryptedMedia(blobId)
    .then(({ buffer }) => {
      const url = URL.createObjectURL(new Blob([buffer]));
      avatarBlobUrlCache.set(blobId, url);
      return url;
    })
    .catch(() => null)
    .finally(() => {
      avatarPendingCache.delete(blobId);
    });

  avatarPendingCache.set(blobId, promise);
  return promise;
}

export interface UserAvatarProps {
  seed: string;
  name: string;
  avatarBlobId?: string | null;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  isOnline?: boolean;
  storyRing?: "none" | "unseen" | "viewed" | "active";
  ringOffsetClass?: string;
  unreadCount?: number;
  statusBorderClass?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  xs: "h-7 w-7 text-[10px]",
  sm: "h-8 w-8 text-[11px]",
  md: "h-10 w-10 text-xs",
  lg: "h-11 w-11 text-sm",
  xl: "h-12 w-12 text-sm",
};

export function UserAvatar({
  seed,
  name,
  avatarBlobId,
  avatarUrl,
  size = "md",
  isOnline = false,
  storyRing = "none",
  ringOffsetClass = "ring-offset-[#F4F7F4]",
  unreadCount = 0,
  statusBorderClass = "border-[#F4F7F4]",
  className = "",
}: UserAvatarProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(() =>
    avatarBlobId ? (avatarBlobUrlCache.get(avatarBlobId) ?? null) : null
  );

  useEffect(() => {
    if (!avatarBlobId || avatarUrl) {
      setBlobUrl(null);
      return;
    }
    const cached = avatarBlobUrlCache.get(avatarBlobId);
    if (cached) {
      setBlobUrl(cached);
      return;
    }
    setBlobUrl(null);
    let active = true;
    void loadAvatarBlobUrl(avatarBlobId).then((url) => {
      if (active && url) setBlobUrl(url);
    });
    return () => {
      active = false;
    };
  }, [avatarBlobId, avatarUrl]);

  const resolvedSrc = avatarUrl || blobUrl;
  const ringClass =
    storyRing === "active"
      ? `ring-2 ring-[#1A655C] ring-offset-2 ${ringOffsetClass}`
      : storyRing === "unseen"
        ? `ring-2 ring-[#26756B] ring-offset-2 ${ringOffsetClass}`
        : storyRing === "viewed"
          ? `ring-2 ring-[#D4D4DC] ring-offset-2 ${ringOffsetClass}`
          : "";

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={name}
          className={`${SIZE_CLASSES[size]} ${ringClass} rounded-full object-cover select-none`}
        />
      ) : (
        <div
          className={`${SIZE_CLASSES[size]} ${ringClass} ${getAvatarTone(
            seed
          )} flex items-center justify-center rounded-full font-semibold select-none`}
        >
          {getInitials(name)}
        </div>
      )}

      {isOnline && (
        <span
          aria-label="Online"
          className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 bg-[#22C58B] ${statusBorderClass}`}
        />
      )}

      {unreadCount > 0 && (
        <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#26756B] px-1 text-[9px] font-bold text-white ring-2 ring-[#F4F7F4]">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </div>
  );
}
