import { Pin } from "lucide-react";
import { useMemo } from "react";
import type {
  DecryptedMessageItem,
  MessageKind,
  MessagePlaintextPayload,
} from "../../types/messaging";
import type { ChatMessageItem } from "./chatTypes";
import { formatDayLabel } from "./chatTypes";
import { MessageBubble } from "./MessageBubble";

interface MessageListProps {
  messages: ChatMessageItem[];
  allMessages: DecryptedMessageItem[];
  currentUserId: string;
  currentUserName: string;
  currentUserAvatarBlobId?: string | null;
  currentUserAvatarUrl?: string | null;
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
        msg.decryptedText === `[${msg.decryptedMedia?.fileName}]`);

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
  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.isPinned && !m.deletedAt),
    [messages]
  );

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q
      ? messages.filter((m) => m.decryptedText.toLowerCase().includes(q))
      : messages;
    return groupConsecutiveImageMessages(base);
  }, [messages, searchQuery]);

  let lastDayKey = "";

  return (
    <div className="relative flex min-h-0 flex-col bg-white">
      {pinnedMessages.length > 0 && (
        <div className="flex items-center gap-2 border-b border-[#F0F0F3] bg-[#F8F8FA] px-4 py-2 text-xs text-[#1D1D22] sm:px-7 lg:px-9">
          <Pin className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
          <span className="font-medium text-[#7C4DFF]">Pinned:</span>
          <span className="truncate text-[#85858F]">
            {pinnedMessages[pinnedMessages.length - 1].decryptedText}
          </span>
        </div>
      )}

      <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-5 pt-10 thin-scroll sm:px-7 lg:px-9">
        {loading ? (
          <div className="py-12 text-center text-sm text-[#85858F]">
            Loading messages...
          </div>
        ) : filteredMessages.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#85858F]">
            {searchQuery.trim()
              ? "No matching messages found."
              : "No messages yet. Say hello!"}
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const d = new Date(msg.createdAt);
            const dayKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
            const showDateSeparator = dayKey !== lastDayKey;
            lastDayKey = dayKey;

            return (
              <div key={msg.id} className="space-y-4">
                {showDateSeparator && (
                  <div className="flex items-center justify-center">
                    <span className="rounded-full bg-[#F8F8FA] px-3 py-1 text-[11px] font-medium text-[#85858F]">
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
                />
              </div>
            );
          })
        )}

        {activeTyping.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-[#85858F]">
            <div className="flex items-center gap-1 rounded-full bg-[#F5F5F7] px-3 py-2">
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#8B5CF6]" />
              <span
                className="typing-dot h-1.5 w-1.5 rounded-full bg-[#8B5CF6]"
                style={{ animationDelay: "150ms" }}
              />
              <span
                className="typing-dot h-1.5 w-1.5 rounded-full bg-[#8B5CF6]"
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
    </div>
  );
}
