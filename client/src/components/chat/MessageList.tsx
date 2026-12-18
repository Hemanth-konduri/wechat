import { Pin } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  DecryptedMessageItem,
  MessageKind,
  MessagePlaintextPayload,
} from "../../types/messaging";
import type { ChatMessageItem } from "./chatTypes";
import { formatDayLabel } from "./chatTypes";
import { MessageListSkeletons } from "./LoadingSkeletons";
import {
  type LightboxMediaItem,
  MediaLightboxModal,
} from "./MediaLightboxModal";
import { MessageBubble } from "./MessageBubble";

interface MessageListProps {
  messages: ChatMessageItem[];
  allMessages: DecryptedMessageItem[];
  currentUserId: string;
  currentUserName: string;
  currentUserAvatarBlobId?: string | null;
  currentUserAvatarUrl?: string | null;
  peerAvatarBlobId?: string | null;
  avatarBlobIdByUserId?: Record<string, string | null | undefined>;
  isGroup: boolean;
  loading: boolean;
  searchQuery: string;
  activeTyping: string[];
  selectedMsgActionsId: string | null;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  onSelectMsgActionsId: (id: string | null) => void;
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

/**
 * Coalesce consecutive single-image messages from the same sender sent within
 * 2 minutes into a compact gallery bubble, matching multi-photo messaging UX.
 */
function groupConsecutiveImageMessages(
  list: ChatMessageItem[]
): ChatMessageItem[] {
  const result: ChatMessageItem[] = [];
  for (const msg of list) {
    const isSingleImage =
      !msg.deletedAt &&
      !msg.previewImages?.length &&
      msg.kind === "image" &&
      Boolean(msg.decryptedMedia?.mimeType.startsWith("image/")) &&
      (!msg.decryptedText ||
        (msg.decryptedText === `[${msg.decryptedMedia?.fileName}]` ||
          msg.decryptedText === "Photo"));

    const prev = result[result.length - 1];
    const prevIsGroupable =
      prev &&
      !prev.deletedAt &&
      prev.senderId === msg.senderId &&
      prev.kind === "image" &&
      Boolean(prev.decryptedMedia?.mimeType.startsWith("image/")) &&
      Math.abs(
        new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime()
      ) <= 120_000;

    if (isSingleImage && prevIsGroupable && prev.decryptedMedia) {
      const existingGroup = prev.groupedImages ?? [
        { messageId: prev.id, media: prev.decryptedMedia },
      ];
      result[result.length - 1] = {
        ...prev,
        groupedImages: [
          ...existingGroup,
          { messageId: msg.id, media: msg.decryptedMedia! },
        ],
      };
      continue;
    }

    result.push(msg);
  }
  return result;
}

export function MessageList({
  messages,
  allMessages,
  currentUserId,
  currentUserName,
  currentUserAvatarBlobId,
  currentUserAvatarUrl,
  peerAvatarBlobId,
  avatarBlobIdByUserId,
  isGroup,
  loading,
  searchQuery,
  activeTyping,
  selectedMsgActionsId,
  messagesEndRef,
  onSelectMsgActionsId,
  onReaction,
  onReply,
  onEdit,
  onDelete,
  onToggleStar,
  onTogglePin,
  onReport,
  onSendRichMessage,
  onUpdateLiveLocation,
}: MessageListProps) {
  const [activeLightboxMediaId, setActiveLightboxMediaId] = useState<
    string | null
  >(null);

  const conversationMediaItems = useMemo<LightboxMediaItem[]>(() => {
    const items: LightboxMediaItem[] = [];
    for (const msg of messages) {
      if (msg.deletedAt) continue;
      const isOwn = msg.senderId === currentUserId;
      const senderName = isOwn ? "You" : msg.senderDisplayName;
      const senderAvatarBlobId = isOwn
        ? currentUserAvatarBlobId
        : (avatarBlobIdByUserId?.[msg.senderId] ?? peerAvatarBlobId);
      const senderAvatarUrl = isOwn
        ? currentUserAvatarUrl
        : msg.senderAvatarUrl;

      if (msg.previewImages?.length) {
        for (const img of msg.previewImages) {
          items.push({
            id: img.id,
            senderId: msg.senderId,
            senderName,
            senderAvatarBlobId,
            senderAvatarUrl,
            createdAt: msg.createdAt,
            fileName: img.fileName,
            mimeType: "image/jpeg",
            previewUrl: img.url,
          });
        }
      } else if (
        msg.decryptedMedia &&
        (msg.decryptedMedia.mimeType.startsWith("image/") ||
          msg.decryptedMedia.mimeType.startsWith("video/"))
      ) {
        items.push({
          id: msg.id,
          senderId: msg.senderId,
          senderName,
          senderAvatarBlobId,
          senderAvatarUrl,
          createdAt: msg.createdAt,
          fileName: msg.decryptedMedia.fileName,
          mimeType: msg.decryptedMedia.mimeType,
          media: msg.decryptedMedia,
        });
      }
    }
    return items;
  }, [
    avatarBlobIdByUserId,
    currentUserAvatarBlobId,
    currentUserAvatarUrl,
    currentUserId,
    messages,
    peerAvatarBlobId,
  ]);
  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.isPinned && !m.deletedAt),
    [messages]
  );

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q
      ? messages.filter((m) => m.decryptedText.toLowerCase().includes(q))
      : messages;
    const cards = new Set(base.filter(m => !m.deletedAt && m.decryptedPayload && (m.kind === "poll" || m.kind === "event")).map(m => m.id));
    return groupConsecutiveImageMessages(base.filter(m => {
      const parent = m.kind === "poll_vote" ? m.decryptedPayload?.pollVote?.pollMessageId
        : m.kind === "event_rsvp" ? m.decryptedPayload?.eventRsvp?.eventMessageId : undefined;
      return !parent || !cards.has(parent);
    }));
  }, [messages, searchQuery]);

  let lastDayKey = "";

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {pinnedMessages.length > 0 && (
        <div className="flex items-center gap-2 border-b border-[#E8EFEB] bg-[#F4F7F4] px-4 py-2 text-xs text-[#203C39] sm:px-7 lg:px-9">
          <Pin className="h-3.5 w-3.5 shrink-0 text-[#26756B]" />
          <span className="font-medium text-[#1A655C]">Pinned:</span>
          <span className="truncate text-[#6D807C]">
            {pinnedMessages[pinnedMessages.length - 1].decryptedText}
          </span>
        </div>
      )}

      <div className="chat-wallpaper flex-1 space-y-4 overflow-y-auto px-4 pb-5 pt-6 thin-scroll sm:px-7 lg:px-9">
        {loading && !filteredMessages.length ? (
          <MessageListSkeletons />
        ) : filteredMessages.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center">
            <img
              src={
                searchQuery.trim()
                  ? "/SVG/No-search-results.svg"
                  : "/SVG/Hello.svg"
              }
              alt=""
              className="mb-3 h-28 w-28 object-contain"
            />
            <p className="text-sm font-medium text-[#496762]">
              {searchQuery.trim()
                ? "No matching messages found."
                : "No messages yet. Say hello!"}
            </p>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const d = new Date(msg.createdAt);
            const dayKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
            const showDateSeparator = dayKey !== lastDayKey;
            lastDayKey = dayKey;

            return (
              <div key={msg.senderId + ":" + (msg.clientMsgId || msg.id)} className="space-y-4">
                {showDateSeparator && (
                  <div className="flex items-center justify-center">
                    <span className="theme-date rounded-full border border-[#E7EDE9] bg-white/90 px-3 py-1 text-[11px] font-medium text-[#526B67] shadow-2xs">
                      {formatDayLabel(msg.createdAt)}
                    </span>
                  </div>
                )}

                <MessageBubble
                  message={msg}
                  allMessages={allMessages}
                  currentUserId={currentUserId}
                  currentUserName={currentUserName}
                  currentUserAvatarBlobId={currentUserAvatarBlobId}
                  currentUserAvatarUrl={currentUserAvatarUrl}
                  senderAvatarBlobId={
                    avatarBlobIdByUserId?.[msg.senderId] ?? peerAvatarBlobId
                  }
                  isGroup={isGroup}
                  showMobileActions={selectedMsgActionsId === msg.id}
                  onToggleMobileActions={() =>
                    onSelectMsgActionsId(
                      selectedMsgActionsId === msg.id ? null : msg.id
                    )
                  }
                  onReaction={onReaction}
                  onReply={onReply}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onToggleStar={onToggleStar}
                  onTogglePin={onTogglePin}
                  onReport={onReport}
                  onSendRichMessage={onSendRichMessage}
                  onUpdateLiveLocation={onUpdateLiveLocation}
                  onOpenMedia={(mediaId) => setActiveLightboxMediaId(mediaId)}
                />
              </div>
            );
          })
        )}

        {activeTyping.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-[#6D807C]">
            <div className="flex items-center gap-1 rounded-full bg-[#F2F6F3] px-3 py-2">
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#26756B]" />
              <span
                className="typing-dot h-1.5 w-1.5 rounded-full bg-[#26756B]"
                style={{ animationDelay: "150ms" }}
              />
              <span
                className="typing-dot h-1.5 w-1.5 rounded-full bg-[#26756B]"
                style={{ animationDelay: "300ms" }}
              />
            </div>
            <span>
              {activeTyping.join(", ")}{" "}
              {activeTyping.length === 1 ? "is" : "are"} typing...
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {activeLightboxMediaId && conversationMediaItems.length > 0 && (
        <MediaLightboxModal
          items={conversationMediaItems}
          initialItemId={activeLightboxMediaId}
          onClose={() => setActiveLightboxMediaId(null)}
        />
      )}
    </div>
  );
}
