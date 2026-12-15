import {
  Check,
  CheckCheck,
  Clock,
  Flag,
  Pencil,
  Pin,
  Reply,
  Star,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import type {
  DecryptedMessageItem,
  MessageKind,
  MessagePlaintextPayload,
} from "../../types/messaging";
import { MediaAttachment } from "../MediaAttachment";
import { RichMessageCard } from "../RichMessageCard";
import type { ChatMessageItem } from "./chatTypes";
import { formatShortTime } from "./chatTypes";
import { MessageGallery } from "./MessageGallery";
import { UserAvatar } from "./UserAvatar";
import { VoiceMessage } from "./VoiceMessage";

const REACTION_PALETTE = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

interface MessageBubbleProps {
  message: ChatMessageItem;
  allMessages: DecryptedMessageItem[];
  currentUserId: string;
  currentUserName: string;
  currentUserAvatarBlobId?: string | null;
  currentUserAvatarUrl?: string | null;
  isGroup: boolean;
  showMobileActions: boolean;
  onToggleMobileActions: () => void;
  onReaction: (msg: ChatMessageItem, emoji: string) => void;
  onReply: (msg: ChatMessageItem) => void;
  onEdit: (msg: ChatMessageItem) => void;
  onDelete: (msg: ChatMessageItem) => void;
  onToggleStar: (msg: ChatMessageItem) => void;
  onTogglePin: (msg: ChatMessageItem) => void;
  onReport: (msg: ChatMessageItem) => void;
  onSendRichMessage: (
    kind: MessageKind,
    payload: MessagePlaintextPayload
  ) => Promise<void>;
  onUpdateLiveLocation: (msg: DecryptedMessageItem) => Promise<void>;
}

function renderFormattedText(text: string, isOwn: boolean): ReactNode {
  const parts = text.split(/(@[A-Za-z0-9_.]+(?:\s[A-Z][a-z]+)?)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("@") && part.length > 1) {
      return (
        <span
          key={idx}
          className={
            isOwn
              ? "font-medium text-white underline decoration-white/40 underline-offset-2"
              : "font-medium text-[#7C4DFF]"
          }
        >
          {part}
        </span>
      );
    }
    return part;
  });
}

export function MessageBubble({
  message,
  allMessages,
  currentUserId,
  currentUserName,
  currentUserAvatarBlobId,
  currentUserAvatarUrl,
  isGroup,
  showMobileActions,
  onToggleMobileActions,
  onReaction,
  onReply,
  onEdit,
  onDelete,
  onToggleStar,
  onTogglePin,
  onReport,
  onSendRichMessage,
  onUpdateLiveLocation,
}: MessageBubbleProps) {
  const isOwn = message.senderId === currentUserId;
  const repliedTarget = message.replyToId
    ? allMessages.find((m) => m.id === message.replyToId)
    : null;

  const reactionCounts = message.decryptedReactions.reduce<
    Record<string, { count: number; byMe: boolean }>
  >((acc, item) => {
    const entry = acc[item.emoji] || { count: 0, byMe: false };
    entry.count += 1;
    if (item.userId === currentUserId) entry.byMe = true;
    acc[item.emoji] = entry;
    return acc;
  }, {});

  const isVoiceMessage =
    !message.deletedAt &&
    (Boolean(message.previewVoice) ||
      message.kind === "voice" ||
      Boolean(message.decryptedMedia?.mimeType.startsWith("audio/")));

  const galleryItems =
    !message.deletedAt && message.previewImages?.length
      ? message.previewImages.map((img) => ({
          id: img.id,
          fileName: img.fileName,
          previewUrl: img.url,
        }))
      : !message.deletedAt && message.groupedImages?.length
        ? message.groupedImages.map((entry) => ({
            id: entry.messageId,
            fileName: entry.media.fileName,
            media: entry.media,
          }))
        : !message.deletedAt &&
            message.decryptedMedia?.mimeType.startsWith("image/")
          ? [
              {
                id: message.id,
                fileName: message.decryptedMedia.fileName,
                media: message.decryptedMedia,
              },
            ]
          : null;

  const isRichCard =
    !message.deletedAt &&
    message.kind !== "text" &&
    message.kind !== "image" &&
    message.kind !== "video" &&
    message.kind !== "voice" &&
    message.kind !== "file";

  const showOtherMedia =
    !message.deletedAt &&
    message.decryptedMedia &&
    !isVoiceMessage &&
    !galleryItems;

  return (
    <div
      className={`msg-enter flex flex-col ${
        isOwn ? "items-end" : "items-start"
      }`}
    >
      <div
        className={`flex max-w-[85%] items-end gap-2.5 md:max-w-[min(65%,560px)] ${
          isOwn ? "flex-row-reverse" : "flex-row"
        }`}
      >
        <UserAvatar
          seed={message.senderId}
          name={isOwn ? currentUserName : message.senderDisplayName}
          avatarBlobId={isOwn ? currentUserAvatarBlobId : undefined}
          avatarUrl={isOwn ? currentUserAvatarUrl : message.senderAvatarUrl}
          size="sm"
          className="mb-0.5"
        />

        <div
          className={`group/bubble relative flex min-w-0 flex-col ${
            isOwn ? "items-end" : "items-start"
          }`}
        >
          {isGroup && (
            <div className="mb-1 flex items-center gap-1.5 px-1 text-[11.5px] font-medium">
              <span className={isOwn ? "text-[#85858F]" : "text-[#8B5CF6]"}>
                {isOwn ? currentUserName : message.senderDisplayName}
              </span>
              {message.senderRoleLabel && (
                <span className="text-[11px] font-normal text-[#A1A1AA]">
                  · {message.senderRoleLabel}
                </span>
              )}
              {message.editedAt && !message.deletedAt && (
                <span className="text-[10px] font-normal text-[#A1A1AA]">
                  (edited)
                </span>
              )}
              {message.isStarred && (
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              )}
              {message.expiresAt && !message.deletedAt && (
                <Clock className="h-3 w-3 text-[#A1A1AA]" />
              )}
            </div>
          )}

          <div
            onClick={onToggleMobileActions}
            tabIndex={0}
            className={`cursor-pointer transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/40 ${
              message.deletedAt
                ? "rounded-[18px] border border-[#EEEEF2] bg-[#F8F8FA] px-4 py-3 text-[14px] italic text-[#A1A1AA]"
                : isOwn
                  ? "rounded-[18px] rounded-br-[6px] bg-[#8B5CF6] px-4 py-3 text-white"
                  : "rounded-[18px] rounded-bl-[6px] bg-[#F5F5F7] px-4 py-3 text-[#202024]"
            }`}
          >
            {repliedTarget && !message.deletedAt && (
              <div
                className={`mb-2 rounded-xl border-l-2 px-2.5 py-1.5 text-xs ${
                  isOwn
                    ? "border-white/60 bg-white/15 text-white/95"
                    : "border-[#8B5CF6] bg-white text-[#85858F]"
                }`}
              >
                <span className="font-semibold">
                  {repliedTarget.senderDisplayName}:
                </span>{" "}
                <span className="line-clamp-1">
                  {repliedTarget.decryptedText}
                </span>
              </div>
            )}

            {galleryItems && (
              <MessageGallery items={galleryItems} isOwn={isOwn} />
            )}

            {isVoiceMessage && (
              <VoiceMessage
                media={message.decryptedMedia}
                previewDurationSec={message.previewVoice?.durationSec}
                peaks={message.previewVoice?.peaks}
                isOwn={isOwn}
              />
            )}

            {showOtherMedia && message.decryptedMedia && (
              <MediaAttachment media={message.decryptedMedia} isOwn={isOwn} />
            )}

            {isRichCard ? (
              <RichMessageCard
                message={message}
                allMessages={allMessages}
                currentUserId={currentUserId}
                isOwn={isOwn}
                onSendRichMessage={onSendRichMessage}
                onUpdateLiveLocation={onUpdateLiveLocation}
              />
            ) : (
              message.decryptedText &&
              !isVoiceMessage &&
              !(
                galleryItems &&
                message.decryptedText === `[${galleryItems[0]?.fileName}]`
              ) && (
                <p className="whitespace-pre-wrap break-words text-[14.5px] leading-[1.5]">
                  {renderFormattedText(message.decryptedText, isOwn)}
                </p>
              )
            )}

            <div
              className={`mt-1.5 flex items-center gap-1.5 text-[11px] ${
                isOwn ? "justify-between text-white/75" : "text-[#A1A1AA]"
              }`}
            >
              <span>{formatShortTime(message.createdAt)}</span>
              {!isGroup && message.editedAt && !message.deletedAt && (
                <span>(edited)</span>
              )}
              {isOwn && !message.deletedAt && (
                <span className="inline-flex items-center gap-0.5">
                  {message.readCount > 0 ? (
                    <CheckCheck className="h-3.5 w-3.5 text-white" />
                  ) : message.deliveredCount > 0 ? (
                    <CheckCheck className="h-3.5 w-3.5 text-white/75" />
                  ) : (
                    <Check className="h-3.5 w-3.5 text-white/75" />
                  )}
                </span>
              )}
            </div>
          </div>

          {Object.keys(reactionCounts).length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1 px-1">
              {Object.entries(reactionCounts).map(([emoji, info]) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReaction(message, emoji)}
                  className={`rounded-full border px-2 py-0.5 text-xs transition duration-150 ${
                    info.byMe
                      ? "border-[#8B5CF6]/40 bg-[#F1EBFF] text-[#7C4DFF]"
                      : "border-[#EEEEF2] bg-white text-[#1D1D22] hover:bg-[#F8F8FA]"
                  }`}
                >
                  {emoji} {info.count}
                </button>
              ))}
            </div>
          )}

          {!message.deletedAt && (
            <div
              className={`absolute -top-9 z-20 flex items-center gap-0.5 rounded-full border border-[#E6E6EB] bg-white/95 px-2 py-1 text-[#6E6E78] shadow-[0_8px_24px_rgba(29,29,34,0.1)] backdrop-blur-xs transition duration-150 ${
                isOwn ? "right-0" : "left-0"
              } ${
                showMobileActions
                  ? "pointer-events-auto scale-100 opacity-100"
                  : "pointer-events-none scale-95 opacity-0 group-hover/bubble:pointer-events-auto group-hover/bubble:scale-100 group-hover/bubble:opacity-100 group-focus-within/bubble:pointer-events-auto group-focus-within/bubble:scale-100 group-focus-within/bubble:opacity-100"
              }`}
            >
              {REACTION_PALETTE.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReaction(message, emoji)}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[15px] transition-transform duration-150 hover:scale-125 hover:bg-[#F5F5F7]"
                >
                  {emoji}
                </button>
              ))}
              <span className="mx-1 h-4 w-px bg-[#ECECEF]" />
              <button
                type="button"
                onClick={() => onReply(message)}
                title="Reply"
                aria-label="Reply"
                className="flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-[#F1EBFF] hover:text-[#7C4DFF]"
              >
                <Reply className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onToggleStar(message)}
                title={message.isStarred ? "Unstar" : "Star"}
                aria-label={message.isStarred ? "Unstar" : "Star"}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-[#F5F5F7] ${
                  message.isStarred ? "text-amber-500" : "hover:text-[#1D1D22]"
                }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    message.isStarred ? "fill-amber-400" : ""
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => onTogglePin(message)}
                title={message.isPinned ? "Unpin" : "Pin"}
                aria-label={message.isPinned ? "Unpin" : "Pin"}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-[#F5F5F7] ${
                  message.isPinned ? "text-[#7C4DFF]" : "hover:text-[#1D1D22]"
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
              </button>
              {isOwn ? (
                <>
                  <button
                    type="button"
                    onClick={() => onEdit(message)}
                    title="Edit"
                    aria-label="Edit"
                    className="flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-[#F5F5F7] hover:text-[#1D1D22]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(message)}
                    title="Delete"
                    aria-label="Delete"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-rose-500 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onReport(message)}
                  title="Report"
                  aria-label="Report"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-rose-500 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Flag className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
