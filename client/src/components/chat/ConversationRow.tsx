import { BellOff, CheckCheck, Pin } from "lucide-react";
import type { ConversationSummary } from "../../types/messaging";
import { formatShortTime } from "./chatTypes";
import { UserAvatar } from "./UserAvatar";

interface ConversationRowProps {
  conversation: ConversationSummary;
  currentUserId: string;
  title: string;
  preview: string;
  avatarUrl?: string | null;
  selected: boolean;
  onSelect: () => void;
}

export function ConversationRow({
  conversation,
  currentUserId,
  title,
  preview,
  avatarUrl,
  selected,
  onSelect,
}: ConversationRowProps) {
  const timeStr = conversation.lastMessage?.createdAt
    ? formatShortTime(conversation.lastMessage.createdAt)
    : "";

  const isMuted = Boolean(
    conversation.membership.mutedUntil &&
      new Date(conversation.membership.mutedUntil).getTime() > Date.now()
  );

  const isOwnLastMessage =
    conversation.lastMessage?.senderId === currentUserId;

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={`mx-2 flex min-h-[76px] w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-3 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/40 ${
          selected ? "bg-[#F1EBFF]" : "hover:bg-[#F5F5F7]"
        }`}
      >
        <UserAvatar
          seed={conversation.id}
          name={title}
          avatarBlobId={conversation.peer?.avatarBlobId}
          avatarUrl={avatarUrl}
          size="xl"
          isOnline={
            conversation.type === "direct" &&
            Boolean(conversation.peer?.isOnline)
          }
          statusBorderClass={selected ? "border-[#F1EBFF]" : "border-white"}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[15.5px] font-semibold text-[#1D1D22]">
              {title}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              {timeStr && (
                <span
                  className={`text-[12px] ${
                    conversation.unreadCount > 0
                      ? "font-semibold text-[#7C4DFF]"
                      : "text-[#85858F]"
                  }`}
                >
                  {timeStr}
                </span>
              )}
            </div>
          </div>

          <div className="mt-1 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1">
              {isOwnLastMessage && (
                <CheckCheck className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
              )}
              <p
                className={`truncate text-[13.5px] ${
                  conversation.unreadCount > 0
                    ? "font-medium text-[#1D1D22]"
                    : "text-[#6E6E78]"
                }`}
              >
                {preview || "No messages yet"}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isMuted && (
                <BellOff className="h-3.5 w-3.5 text-[#A1A1AA]" />
              )}
              {conversation.membership.isPinned && (
                <Pin className="h-3.5 w-3.5 text-[#8B5CF6]" />
              )}
              {conversation.unreadCount > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#8B5CF6] px-1.5 text-[11px] font-semibold text-white">
                  {conversation.unreadCount > 99
                    ? "99+"
                    : conversation.unreadCount}
                </span>
              )}
            </div>
          </div>
        </div>
      </button>
    </li>
  );
}
