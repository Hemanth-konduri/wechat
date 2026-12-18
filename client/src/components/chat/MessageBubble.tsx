import { CallHistory } from "./CallHistory";
import { ThemeInvitation } from "../themes/ThemeProvider";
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
  senderAvatarBlobId?: string | null;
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
  onOpenMedia?: (mediaId: string) => void;
}

function renderFormattedText(text: string, isOwn: boolean): ReactNode {
  const parts = text.split(/(@[A-Za-z0-9_.]+(?:\s[A-Z][a-z]+)?)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("@") && part.length > 1) {
      return (
        <span
          key={idx}
          className={"chat-mention " + (
            isOwn
              ? "font-medium text-white underline decoration-white/40 underline-offset-2"
              : "font-medium text-[#1A655C]"
          )}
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
  senderAvatarBlobId,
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
  onOpenMedia,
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

  const stickerPayload =
    !message.deletedAt && message.kind === "sticker"
      ? message.decryptedPayload?.sticker
      : undefined;

  const isRichCard =
    !message.deletedAt &&
    !stickerPayload && !!message.decryptedPayload &&
    message.kind !== "text" &&
    message.kind !== "image" &&
    message.kind !== "video" &&
    message.kind !== "voice" &&
    message.kind !== "file";

  const cardSurface = isRichCard && ["poll","event","decision","location","live_location"].includes(message.kind);
  const showOtherMedia =
    !message.deletedAt &&
    message.decryptedMedia &&
    !isVoiceMessage &&
    !galleryItems;

  if (message.callRecord) {
    return <CallHistory row={message.callRecord} own={isOwn} title={message.decryptedText}
      time={formatShortTime(message.createdAt)} />;
  }

  if (message.pending || message.retry) {
    return <div className="flex flex-col items-end gap-1">
      <div className="bubble-out max-w-[85%] rounded-[22px] rounded-br-[9px] bg-[#28766D] px-4 py-2.5 text-white">
        {repliedTarget && <div className="theme-quote mb-2 line-clamp-1 border-l-2 pl-2 text-xs opacity-80">{repliedTarget.decryptedText}</div>}
        {stickerPayload ? <img src={stickerPayload.svgUrl} alt={stickerPayload.label} className="h-28 w-28" /> :
          <p className="whitespace-pre-wrap break-words text-[15px]">{message.decryptedText}</p>}
        <div role="status" className="mt-1 flex items-center gap-2 text-[11px] opacity-85">
          {formatShortTime(message.createdAt)}
          {message.pending ? <Clock size={14} aria-label="Sending"/> : "Not sent"}
        </div>
      </div>
      {message.retry && <div role="alert" className="flex max-w-[90%] items-center gap-3 rounded-xl bg-white px-3 py-2 text-xs text-rose-800">
        <span>{message.sendError}</span>
        <button className="font-bold" onClick={message.retry}>Retry</button>
        <button onClick={message.dismiss}>Dismiss</button>
      </div>}
    </div>;
  }

  return (
    <div
      className={`msg-enter flex flex-col ${
        isOwn ? "items-end" : "items-start"
      }`}
    >
      <div
        className={`flex items-end gap-2.5 ${cardSurface ? "w-full max-w-[368px]" : "max-w-[85%] md:max-w-[min(65%,560px)]"} ${
          isOwn ? "flex-row-reverse" : "flex-row"
        }`}
      >
        <UserAvatar
          seed={message.senderId}
          name={isOwn ? currentUserName : message.senderDisplayName}
          avatarBlobId={isOwn ? currentUserAvatarBlobId : senderAvatarBlobId}
          avatarUrl={isOwn ? currentUserAvatarUrl : message.senderAvatarUrl}
          size="sm"
          className="mb-0.5"
        />

        <div
          className={`group/bubble relative flex min-w-0 flex-col ${cardSurface ? "flex-1" : ""} ${
            isOwn ? "items-end" : "items-start"
          }`}
        >
          {isGroup && (
            <div className="mb-1 flex items-center gap-1.5 px-1 text-[11.5px] font-medium">
              <span className={isOwn ? "text-[#6D807C]" : "text-[#26756B]"}>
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
            onClick={e => { if (!(e.target as Element).closest("button,a,summary")) onToggleMobileActions(); }}
            tabIndex={0}
            className={`max-w-full cursor-pointer transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#26756B]/40 ${
              message.deletedAt
                ? "rounded-[18px] border border-[#EEEEF2] bg-[#F4F7F4] px-4 py-3 text-[14px] italic text-[#A1A1AA]"
                : cardSurface ? "card-surface " + (isOwn ? "card-out" : "card-in")
                : stickerPayload
                  ? "rounded-2xl bg-transparent px-1 py-1"
                  : isOwn
                    ? "bubble-out rounded-[22px] rounded-br-[9px] bg-[#28766D] px-4 py-2.5 text-white"
                    : "bubble-in rounded-[22px] rounded-bl-[9px] bg-white px-4 py-2.5 text-[#243C39]"
            }`}
          >
            {repliedTarget && !message.deletedAt && (
              <div
                className={`theme-quote mb-2 rounded-xl border-l-2 px-2.5 py-1.5 text-xs ${
                  isOwn
                    ? "border-white/60 bg-white/15 text-white/95"
                    : "border-[#26756B] bg-white text-[#6D807C]"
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
              <MessageGallery
                items={galleryItems}
                isOwn={isOwn}
                onOpenMedia={onOpenMedia}
              />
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
              <MediaAttachment
                media={message.decryptedMedia}
                isOwn={isOwn}
                onOpenMedia={
                  message.decryptedMedia.mimeType.startsWith("video/") &&
                  onOpenMedia
                    ? () => onOpenMedia(message.id)
                    : undefined
                }
              />
            )}

            {!message.deletedAt && message.decryptedPayload?.themeInvite ? <ThemeInvitation theme={message.decryptedPayload.themeInvite} own={isOwn}/> : stickerPayload ? (
              <img
                src={stickerPayload.svgUrl}
                alt={stickerPayload.label}
                className="h-32 w-32 object-contain drop-shadow-xs"
              />
            ) : isRichCard ? (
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
                (message.decryptedText === `[${galleryItems[0]?.fileName}]` ||
                  message.decryptedText === "Photo")
              ) && (
                <p className="whitespace-pre-wrap break-words text-[15px] font-medium leading-[1.5]">
                  {renderFormattedText(message.decryptedText, isOwn)}
                </p>
              )
            )}

            <div
              className={`card-time mt-1 flex items-center gap-1.5 text-[11px] ${
                stickerPayload
                  ? isOwn
                    ? "justify-end text-[#6D807C]"
                    : "text-[#6D807C]"
                  : isOwn
                    ? "justify-between text-white/75"
                    : "text-[#677D78]"
              }`}
            >
              <span>{formatShortTime(message.createdAt)}</span>
              {!isGroup && message.editedAt && !message.deletedAt && (
                <span>(edited)</span>
              )}
              {isOwn && !message.deletedAt && (
                <span className="inline-flex items-center gap-0.5">
                  {message.readCount > 0 ? (
                    <CheckCheck
                      className={`h-3.5 w-3.5 ${
                        stickerPayload ? "text-[#26756B]" : "text-white"
                      }`}
                    />
                  ) : message.deliveredCount > 0 ? (
                    <CheckCheck
                      className={`h-3.5 w-3.5 ${
                        stickerPayload ? "text-[#A1A1AA]" : "text-white/75"
                      }`}
                    />
                  ) : (
                    <Check
                      className={`h-3.5 w-3.5 ${
                        stickerPayload ? "text-[#A1A1AA]" : "text-white/75"
                      }`}
                    />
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
                  className={`theme-reaction rounded-full border px-2 py-0.5 text-xs transition duration-150 ${
                    info.byMe
                      ? "border-[#26756B]/40 bg-[#DDF1E9] text-[#1A655C]"
                      : "border-[#EEEEF2] bg-white text-[#203C39] hover:bg-[#F4F7F4]"
                  }`}
                >
                  {emoji} {info.count}
                </button>
              ))}
            </div>
          )}

          {!message.deletedAt && (
            <div
              className={`message-actions ${cardSurface ? "card-actions" : ""} absolute -top-9 z-20 flex items-center gap-0.5 rounded-full border border-[#E6E6EB] bg-white/95 px-2 py-1 text-[#526B67] shadow-[0_8px_24px_rgba(29,29,34,0.1)] backdrop-blur-xs transition duration-150 ${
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
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[15px] transition-transform duration-150 hover:scale-125 hover:bg-[#F2F6F3]"
                >
                  {emoji}
                </button>
              ))}
              <span className="mx-1 h-4 w-px bg-[#E7EDE9]" />
              <button
                type="button"
                onClick={() => onReply(message)}
                title="Reply"
                aria-label="Reply"
                className="flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-[#DDF1E9] hover:text-[#1A655C]"
              >
                <Reply className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onToggleStar(message)}
                title={message.isStarred ? "Unstar" : "Star"}
                aria-label={message.isStarred ? "Unstar" : "Star"}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-[#F2F6F3] ${
                  message.isStarred ? "text-amber-500" : "hover:text-[#203C39]"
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
                className={`flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-[#F2F6F3] ${
                  message.isPinned ? "text-[#1A655C]" : "hover:text-[#203C39]"
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
              </button>
              {isOwn ? (
                <>
                  {message.kind === "text" && !message.decryptedPayload?.themeInvite && <button
                    type="button"
                    onClick={() => onEdit(message)}
                    title="Edit"
                    aria-label="Edit"
                    className="flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>}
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
