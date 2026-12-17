import {
  Ban,
  BarChart2,
  BellOff,
  Calendar,
  CheckCheck,
  FileText,
  Folder,
  Image as ImageIcon,
  MapPin,
  Mic,
  Pin,
  Sticker,
  Video,
} from "lucide-react";
import type { ConversationSummary, MessageKind } from "../../types/messaging";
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

function PreviewKindIcon({
  kind,
  deleted,
}: {
  kind?: MessageKind;
  deleted?: boolean;
}) {
  const cls = "h-3.5 w-3.5 shrink-0 text-[#6D807C]";
  if (deleted) return <Ban className={cls} />;
  switch (kind) {
    case "image":
      return <ImageIcon className={cls} />;
    case "video":
      return <Video className={cls} />;
    case "voice":
      return <Mic className={cls} />;
    case "file":
      return <FileText className={cls} />;
    case "folder":
      return <Folder className={cls} />;
    case "location":
    case "live_location":
      return <MapPin className={cls} />;
    case "poll":
    case "poll_vote":
      return <BarChart2 className={cls} />;
    case "event":
    case "event_rsvp":
      return <Calendar className={cls} />;
    case "sticker":
      return <Sticker className={cls} />;
    default:
      return null;
  }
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
  const isDeletedLastMessage = Boolean(conversation.lastMessage?.deletedAt);

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        className={`chat-row mx-3 flex min-h-[76px] w-[calc(100%-24px)] items-center gap-3 rounded-[20px] px-3 py-3 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#26756B]/40 ${
          selected ? "bg-[#DDF1E9]" : "hover:bg-[#F2F6F3]"
        }`}
      >
        <UserAvatar
          seed={conversation.id}
          name={title}
          avatarBlobId={
            conversation.type === "group"
              ? conversation.group?.iconBlobId
              : conversation.peer?.avatarBlobId
          }
          avatarUrl={avatarUrl}
          size="xl"
          isOnline={
            conversation.type === "direct" &&
            Boolean(conversation.peer?.isOnline)
          }
          statusBorderClass={selected ? "border-[#DDF1E9]" : "border-white"}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[15.5px] font-extrabold text-[#203C39]">
              {title}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              {timeStr && (
                <span
                  className={`text-[12px] ${
                    conversation.unreadCount > 0
                      ? "font-semibold text-[#1A655C]"
                      : "text-[#6D807C]"
                  }`}
                >
                  {timeStr}
                </span>
              )}
            </div>
          </div>

          <div className="mt-1 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              {isOwnLastMessage && !isDeletedLastMessage && (
                <CheckCheck className="h-3.5 w-3.5 shrink-0 text-[#26756B]" />
              )}
              <PreviewKindIcon
                kind={conversation.lastMessage?.kind}
                deleted={isDeletedLastMessage}
              />
              <p
                className={`truncate text-[13.5px] ${
                  isDeletedLastMessage
                    ? "italic text-[#6D807C]"
                    : conversation.unreadCount > 0
                      ? "font-medium text-[#203C39]"
                      : "text-[#526B67]"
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
                <Pin className="h-3.5 w-3.5 text-[#26756B]" />
              )}
              {conversation.unreadCount > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FFD5B8] px-1.5 text-[11px] font-extrabold text-[#80391E]">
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
