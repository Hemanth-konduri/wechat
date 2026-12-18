import { useChatTheme } from "../themes/ThemeProvider";
import { Palette } from "lucide-react";
import {
  Archive,
  ChevronLeft,
  Flag,
  MoreVertical,
  Phone,
  Pin,
  Search,
  Settings2,
  ShieldCheck,
  Video,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CallMediaType } from "../../types/chat";
import type { ConversationSummary } from "../../types/messaging";
import { UserAvatar } from "./UserAvatar";

interface ConversationHeaderProps {
  conversation: ConversationSummary;
  title: string;
  avatarUrl?: string | null;
  activeTyping: string[];
  showInfoPanel: boolean;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onBack: () => void;
  onToggleInfoPanel: () => void;
  onTogglePin: () => void;
  onToggleArchive: () => void;
  onOpenGroupModal: () => void;
  onOpenKeys: () => void;
  onStartCall?: (mediaType: CallMediaType) => Promise<string | null> | string | null;
  onReportPeer?: () => void;
}

export function ConversationHeader({
  conversation,
  title,
  avatarUrl,
  activeTyping,
  showInfoPanel,
  searchQuery,
  onSearchQueryChange,
  onBack,
  onToggleInfoPanel,
  onTogglePin,
  onToggleArchive,
  onOpenGroupModal,
  onOpenKeys,
  onStartCall,
  onReportPeer,
}: ConversationHeaderProps) {
  const themes=useChatTheme();
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [callNotice, setCallNotice] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => {
    if (!callNotice) return;
    const t = window.setTimeout(() => setCallNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [callNotice]);

  const subtitle =
    activeTyping.length > 0
      ? `${activeTyping.join(", ")} ${
          activeTyping.length === 1 ? "is" : "are"
        } typing...`
      : conversation.type === "group"
        ? `${conversation.members.length} members`
        : conversation.peer?.isOnline
          ? "Online"
          : conversation.peer?.lastSeenAt
            ? `Last seen ${new Date(
                conversation.peer.lastSeenAt
              ).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}`
            : "Direct message";

  return (
    <header className="relative border-b border-[#E8EFEB] bg-white">
      <div className="flex h-[58px] items-center justify-between gap-2 px-3 sm:h-[64px] sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#203C39] transition hover:bg-[#F4F7F4] md:hidden"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onToggleInfoPanel}
            aria-label="Conversation info"
            aria-expanded={showInfoPanel}
            title="View info"
            className="flex min-w-0 items-center gap-2.5 rounded-xl py-1 pr-2 text-left transition hover:bg-[#F6FAF7]"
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
              size="md"
              isOnline={
                conversation.type === "direct" &&
                Boolean(conversation.peer?.isOnline)
              }
              statusBorderClass="border-white"
            />

            <div className="min-w-0">
              <h1 className="truncate text-[15.5px] font-semibold leading-tight text-[#203C39] sm:text-[16.5px]">
                {title}
              </h1>
              <p
                className={`mt-0.5 truncate text-[11.5px] sm:text-[12px] ${
                  activeTyping.length > 0 ? "text-[#26756B]" : "text-[#6D807C]"
                }`}
              >
                {subtitle}
              </p>
            </div>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={async () => {
              if (!onStartCall) {
                setCallNotice("Video calls are unavailable right now.");
                return;
              }
              const err = await onStartCall("video");
              if (err) setCallNotice(err);
            }}
            aria-label="Video call"
            title="Video call"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#526B67] transition duration-150 hover:bg-[#F2F6F3] hover:text-[#1A655C]"
          >
            <Video className="h-[19px] w-[19px]" strokeWidth={1.85} />
          </button>

          <button
            type="button"
            onClick={async () => {
              if (!onStartCall) {
                setCallNotice("Audio calls are unavailable right now.");
                return;
              }
              const err = await onStartCall("audio");
              if (err) setCallNotice(err);
            }}
            aria-label="Audio call"
            title="Audio call"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#526B67] transition duration-150 hover:bg-[#F2F6F3] hover:text-[#1A655C]"
          >
            <Phone className="h-[18px] w-[18px]" strokeWidth={1.85} />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSearchBar((prev) => {
                if (prev) onSearchQueryChange("");
                return !prev;
              });
            }}
            aria-label="Search messages"
            title="Search messages"
            className={`flex h-9 w-9 items-center justify-center rounded-full transition duration-150 ${
              showSearchBar
                ? "bg-[#E7F4EE] text-[#1A655C]"
                : "text-[#526B67] hover:bg-[#F2F6F3] hover:text-[#1A655C]"
            }`}
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={1.85} />
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowMoreMenu((prev) => !prev)}
              aria-label="More conversation options"
              title="More options"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#6D807C] transition duration-150 hover:bg-[#F4F7F4] hover:text-[#203C39]"
            >
              <MoreVertical className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </button>

            {showMoreMenu && (
              <div
                role="menu"
                className="menu-pop absolute right-0 top-11 z-40 w-52 rounded-2xl border border-[#EEEEF2] bg-white p-1.5 shadow-[0_12px_30px_rgba(17,17,24,0.1)]"
              >
                <button type="button" className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#254b44] hover:bg-[#eff6f1]"
                  onClick={()=>{setShowMoreMenu(false);themes.open(true);}}><Palette size={16}/>Change theme</button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onTogglePin();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[#203C39] hover:bg-[#F4F7F4]"
                >
                  <Pin className="h-4 w-4 text-[#6D807C]" />
                  {conversation.membership.isPinned
                    ? "Unpin conversation"
                    : "Pin conversation"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onToggleArchive();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[#203C39] hover:bg-[#F4F7F4]"
                >
                  <Archive className="h-4 w-4 text-[#6D807C]" />
                  {conversation.membership.isArchived
                    ? "Unarchive chat"
                    : "Archive chat"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onOpenGroupModal();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[#203C39] hover:bg-[#F4F7F4]"
                >
                  <Settings2 className="h-4 w-4 text-[#6D807C]" />
                  {conversation.type === "group"
                    ? "Group settings"
                    : "Chat settings"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onOpenKeys();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[#203C39] hover:bg-[#F4F7F4]"
                >
                  <ShieldCheck className="h-4 w-4 text-[#6D807C]" />
                  Security info
                </button>

                {onReportPeer && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onReportPeer();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-rose-600 hover:bg-rose-50"
                  >
                    <Flag className="h-4 w-4" />
                    Report user
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {showSearchBar && (
        <div className="flex items-center gap-2 border-t border-[#E8EFEB] bg-[#F4F7F4]/70 px-4 py-2 sm:px-7 lg:px-9">
          <Search className="h-4 w-4 text-[#6D807C]" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search decrypted messages in this conversation..."
            className="flex-1 bg-transparent text-[13px] text-[#203C39] placeholder-[#A1A1AA] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              onSearchQueryChange("");
              setShowSearchBar(false);
            }}
            aria-label="Close message search"
            className="rounded-full p-1 text-[#6D807C] hover:bg-white hover:text-[#203C39]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {callNotice && (
        <div className="menu-pop absolute right-6 top-[76px] z-30 rounded-xl border border-[#EEEEF2] bg-white px-3.5 py-2 text-xs font-medium text-[#203C39] shadow-md">
          {callNotice}
        </div>
      )}
    </header>
  );
}
