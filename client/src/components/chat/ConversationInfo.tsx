import {
  Bell,
  BellOff,
  Pin,
  PinOff,
  Settings2,
  ShieldCheck,
  X,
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
  const isPinned = Boolean(conversation.membership.isPinned);
  const isAdmin =
    conversation.membership.role === "owner" ||
    conversation.membership.role === "admin";
  const isGroup = conversation.type === "group";

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Top Bar */}
      <div className="mb-4 flex items-center justify-between border-b border-[#EEF3F0] pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToContacts}
            aria-label="Close info"
            title="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#526B67] transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
          >
            <X className="h-4 w-4" />
          </button>
          <h2 className="text-[15px] font-bold text-[#203C39]">
            {isGroup ? "Group info" : "Contact info"}
          </h2>
        </div>

        {isGroup && (
          <button
            type="button"
            onClick={onOpenGroupModal}
            aria-label="Group settings"
            title="Group settings"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#526B67] transition hover:bg-[#F2F6F3] hover:text-[#1A655C]"
          >
            <Settings2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto pr-0.5 thin-scroll">
        {/* Hero Profile Card */}
        <section className="flex flex-col items-center rounded-2xl border border-[#E7EFEA] bg-[#F7FAF8] px-4 py-5 text-center">
          <UserAvatar
            seed={conversation.id}
            name={title}
            avatarBlobId={
              isGroup
                ? conversation.group?.iconBlobId
                : conversation.peer?.avatarBlobId
            }
            avatarUrl={avatarUrl}
            size="xl"
            isOnline={!isGroup && Boolean(conversation.peer?.isOnline)}
            statusBorderClass="border-[#F7FAF8]"
          />

          <h3 className="mt-3 max-w-full truncate text-[17px] font-bold text-[#203C39]">
            {title}
          </h3>
          <p className="mt-0.5 text-[12.5px] font-medium text-[#59736C]">
            {isGroup
              ? `Group · ${conversation.members.length} members`
              : conversation.peer?.username
                ? `@${conversation.peer.username}`
                : "Direct chat"}
          </p>

          {/* Quick Actions */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                isMuted
                  ? "bg-[#DDF1E9] text-[#1A655C]"
                  : "border border-[#DCE6DF] bg-white text-[#35554F] hover:bg-[#EEF5F1]"
              }`}
            >
              {isMuted ? (
                <BellOff className="h-3.5 w-3.5" />
              ) : (
                <Bell className="h-3.5 w-3.5" />
              )}
              {isMuted ? "Muted" : "Mute"}
            </button>

            <button
              type="button"
              onClick={onTogglePin}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                isPinned
                  ? "bg-[#DDF1E9] text-[#1A655C]"
                  : "border border-[#DCE6DF] bg-white text-[#35554F] hover:bg-[#EEF5F1]"
              }`}
            >
              {isPinned ? (
                <PinOff className="h-3.5 w-3.5" />
              ) : (
                <Pin className="h-3.5 w-3.5" />
              )}
              {isPinned ? "Pinned" : "Pin"}
            </button>
          </div>
        </section>

        {/* About / Description */}
        {!isGroup && conversation.peer?.about && (
          <section className="rounded-2xl border border-[#E7EFEA] bg-[#F7FAF8] px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D807C]">
              About
            </p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-[#203C39]">
              {conversation.peer.about}
            </p>
          </section>
        )}

        {isGroup && conversation.group?.description && (
          <section className="rounded-2xl border border-[#E7EFEA] bg-[#F7FAF8] px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D807C]">
              Description
            </p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-[#203C39]">
              {conversation.group.description}
            </p>
          </section>
        )}

        {/* Media & Files */}
        <SharedMedia mediaItems={sharedMedia} />
        <AttachmentList attachments={attachments} />

        {/* Members or Security */}
        {isGroup ? (
          <GroupMembers
            members={conversation.members}
            canAddMember={isAdmin}
            avatarMap={avatarMap}
            presenceMap={presenceMap}
            onAddMember={onOpenGroupModal}
          />
        ) : (
          <section className="rounded-2xl border border-[#E7EFEA] bg-[#F7FAF8] p-2">
            <button
              type="button"
              onClick={onOpenKeys}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-[#203C39] transition hover:bg-white"
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[#236F65]" />
                Safety &amp; Verification
              </span>
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
