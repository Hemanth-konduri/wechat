import {
  Bell,
  BellOff,
  ChevronLeft,
  MoreVertical,
  Pin,
  ShieldCheck,
} from "lucide-react";
import type { ConversationSummary } from "../../types/messaging";
import { AttachmentList } from "./AttachmentList";
import type { SharedFileEntry, SharedMediaEntry } from "./chatTypes";
import { GroupMembers } from "./GroupMembers";
import { SharedMedia } from "./SharedMedia";
import { UserAvatar } from "./UserAvatar";

interface ConversationInfoProps {
  conversation: ConversationSummary;
  title: string;
  avatarUrl?: string | null;
  attachments: SharedFileEntry[];
  sharedMedia: SharedMediaEntry[];
  avatarMap?: Record<string, string>;
  presenceMap?: Record<string, { isOnline: boolean; subtitle?: string }>;
  onBackToContacts: () => void;
  onToggleMute: () => void;
  onTogglePin: () => void;
  onOpenGroupModal: () => void;
  onOpenKeys: () => void;
}

export function ConversationInfo({
  conversation,
  title,
  avatarUrl,
  attachments,
  sharedMedia,
  avatarMap = {},
  presenceMap = {},
  onBackToContacts,
  onToggleMute,
  onTogglePin,
  onOpenGroupModal,
  onOpenKeys,
}: ConversationInfoProps) {
  const isMuted = Boolean(
    conversation.membership.mutedUntil &&
      new Date(conversation.membership.mutedUntil).getTime() > Date.now()
  );
  const isAdmin =
    conversation.membership.role === "owner" ||
    conversation.membership.role === "admin";

  return (
    <div className="flex h-full flex-col">
      {/* Top Info Header */}
      <div className="mb-5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToContacts}
            aria-label="Back to contacts"
            title="Back to contacts"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6D807C] transition hover:bg-white hover:text-[#203C39]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <UserAvatar
            seed={conversation.id}
            name={title}
            avatarBlobId={
              conversation.type === "group"
                ? conversation.group?.iconBlobId
                : conversation.peer?.avatarBlobId
            }
            avatarUrl={avatarUrl}
            size="md"
            isOnline={
              conversation.type === "direct" &&
              Boolean(conversation.peer?.isOnline)
            }
          />

          <div className="min-w-0">
            <h2 className="truncate text-[14.5px] font-semibold text-[#203C39]">
              {title}
            </h2>
            <p className="truncate text-[11.5px] text-[#6D807C]">
              {conversation.type === "group"
                ? `${conversation.members.length} members`
                : conversation.peer?.username
                  ? `@${conversation.peer.username}`
                  : "Direct chat"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? "Unmute notifications" : "Mute notifications"}
            title={isMuted ? "Unmute notifications" : "Mute notifications"}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
              isMuted
                ? "bg-[#DDF1E9] text-[#1A655C]"
                : "text-[#6D807C] hover:bg-white hover:text-[#203C39]"
            }`}
          >
            {isMuted ? (
              <BellOff className="h-4 w-4" strokeWidth={1.9} />
            ) : (
              <Bell className="h-4 w-4" strokeWidth={1.9} />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenGroupModal}
            aria-label="More settings"
            title="Conversation settings"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#6D807C] transition hover:bg-white hover:text-[#203C39]"
          >
            <MoreVertical className="h-4 w-4" strokeWidth={1.9} />
          </button>
        </div>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 space-y-6 overflow-y-auto pr-0.5 thin-scroll">
        <AttachmentList attachments={attachments} />

        <SharedMedia mediaItems={sharedMedia} />

        {conversation.type === "group" ? (
          <GroupMembers
            members={conversation.members}
            canAddMember={isAdmin}
            avatarMap={avatarMap}
            presenceMap={presenceMap}
            onAddMember={onOpenGroupModal}
          />
        ) : (
          <section className="space-y-3">
            <h3 className="text-[14px] font-semibold text-[#203C39]">
              Contact & Privacy
            </h3>

            {conversation.peer?.about && (
              <div className="rounded-xl bg-white px-3.5 py-2.5 text-[13px] text-[#203C39]">
                <p className="text-[11px] font-medium text-[#6D807C]">About</p>
                <p className="mt-0.5">{conversation.peer.about}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={onTogglePin}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#203C39] transition hover:bg-white"
              >
                <span className="flex items-center gap-2.5">
                  <Pin className="h-4 w-4 text-[#6D807C]" />
                  {conversation.membership.isPinned
                    ? "Unpin conversation"
                    : "Pin conversation"}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenKeys}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#203C39] transition hover:bg-white"
              >
                <span className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#6D807C]" />
                  Security info
                </span>
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
