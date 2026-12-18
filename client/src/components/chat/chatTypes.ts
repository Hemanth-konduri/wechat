import type { DecryptedMessageItem, MediaAttachmentMeta } from "../../types/messaging";

export interface ChatMessageItem extends DecryptedMessageItem {
  callRecord?: import("../../types/chat").CallRecord;
  pending?: boolean;
  sendError?: string;
  retry?: () => void;
  dismiss?: () => void;
  /** Optional avatar URL used for direct/preview display when no blob download is needed */
  senderAvatarUrl?: string;
  /** Optional role label such as "Group leader" */
  senderRoleLabel?: string;
  /** Multiple encrypted image attachments grouped into a single gallery bubble */
  groupedImages?: Array<{
    messageId: string;
    media: MediaAttachmentMeta;
  }>;
  /** Dev-only preview image URLs for multi-image gallery testing */
  previewImages?: Array<{
    id: string;
    url: string;
    fileName: string;
  }>;
  /** Dev-only preview voice message metadata */
  previewVoice?: {
    durationSec: number;
    peaks?: number[];
  };
}

export interface StoryRailItem {
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  avatarBlobId?: string | null;
  avatarUrl?: string | null;
  hasUnseen: boolean;
  isOnline?: boolean;
  unreadCount?: number;
  conversationId?: string;
}

export interface SharedFileEntry {
  id: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
  media?: MediaAttachmentMeta;
  previewUrl?: string;
}

export interface SharedMediaEntry {
  id: string;
  fileName: string;
  mimeType: string;
  createdAt: string;
  media?: MediaAttachmentMeta;
  previewUrl?: string;
}

export function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
  }
  return (label.slice(0, 2) || "U").toUpperCase();
}

const AVATAR_TONES = [
  "bg-[#FFE0CA] text-[#924D2F]",
  "bg-[#DCEAF6] text-[#355E82]",
  "bg-[#FFF0BB] text-[#876218]",
  "bg-[#D4EFE6] text-[#216556]",
  "bg-[#F4DFEA] text-[#88466B]",
];

export function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function formatShortTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatAttachmentDate(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString([], {
    month: "numeric",
    day: "numeric",
    year: "2-digit",
  })}, ${d.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

export function formatDayLabel(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfMsgDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
  const diffDays = Math.round((startOfToday - startOfMsgDay) / 86400000);

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}
