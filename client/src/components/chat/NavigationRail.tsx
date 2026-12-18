import {
  Mailbox, Sparkles,
  Orbit,
  MessageCircleMore,
  Radio,
  Settings,
  SquarePen,
  Users,
  UsersRound,
} from "lucide-react";
import type { AuthUser } from "../../types/auth";
import { UserAvatar } from "./UserAvatar";

export type NavigationSection =
  | "chats"
  | "contacts"
  | "groups"
  | "channels"
  | "letters"
  | "bree"
  | "stories"
  | "settings"
  | "profile"
  | "new_chat";

export interface RailContactStory {
  authorId: string;
  authorDisplayName: string;
  avatarBlobId?: string | null;
  avatarUrl?: string | null;
  hasUnseen: boolean;
}

interface NavigationRailProps {
  currentUser: AuthUser;
  currentUserAvatarUrl?: string | null;
  isSocketConnected: boolean;
  activeNav: NavigationSection;
  totalUnreadCount: number;
  letterCount: number;
  hasUnseenStories: boolean;
  contactStories?: RailContactStory[];
  activeStoryAuthorId?: string | null;
  onSelectNav: (section: NavigationSection) => void;
  onSelectContactStory?: (authorId: string) => void;
}

function RailTooltipButton({
  label,
  active = false,
  badge = false,
  badgeCount = 0,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  badge?: boolean;
  badgeCount?: number;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="group relative flex items-center justify-center">
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        title={label}
        className={`rail-action relative flex h-11 w-11 items-center justify-center rounded-full transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#26756B]/50 ${
          active
            ? "bg-[#DDF1E9] text-[#1A655C]"
            : "text-[#526B67] hover:bg-[#EAEAEE] hover:text-[#203C39]"
        }`}
      >
        {children}
        {badgeCount > 0 ? (
          <span className="rail-count absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#26756B] px-1 text-[10px] font-bold text-white ring-2 ring-[#F2F6F3]">
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        ) : badge ? (
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#26756B] ring-2 ring-[#F2F6F3]" />
        ) : null}
      </button>

      <span className="pointer-events-none absolute left-[58px] z-50 whitespace-nowrap rounded-lg bg-[#203C39] px-2.5 py-1 text-[11.5px] font-medium text-white opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100">
        {label}
      </span>
    </div>
  );
}

export function NavigationRail({
  currentUser,
  currentUserAvatarUrl,
  isSocketConnected,
  activeNav,
  totalUnreadCount,
  letterCount,
  hasUnseenStories,
  contactStories = [],
  activeStoryAuthorId = null,
  onSelectNav,
  onSelectContactStory,
}: NavigationRailProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="navigation-rail justify-between py-5"
    >
      {/* Top section: logo + primary navigation */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => onSelectNav("chats")}
          aria-label="Breev"
          title="Breev"
          className="brand-sun mb-3 grid h-12 w-12 place-items-center"
        >
          <img src="/sunny.svg" alt="" width="48" height="48" />
        </button>

        <RailTooltipButton
          label="Chats"
          active={activeNav === "chats"}
          badgeCount={totalUnreadCount}
          onClick={() => onSelectNav("chats")}
        >
          <MessageCircleMore className="h-[22px] w-[22px]" strokeWidth={1.85} />
        </RailTooltipButton>

        <RailTooltipButton
          label="Contacts"
          active={activeNav === "contacts"}
          onClick={() => onSelectNav("contacts")}
        >
          <Users className="h-[22px] w-[22px]" strokeWidth={1.85} />
        </RailTooltipButton>

        <RailTooltipButton
          label="Groups"
          active={activeNav === "groups"}
          onClick={() => onSelectNav("groups")}
        >
          <UsersRound className="h-[22px] w-[22px]" strokeWidth={1.85} />
        </RailTooltipButton>

        <RailTooltipButton
          label="Channels"
          active={activeNav === "channels"}
          onClick={() => onSelectNav("channels")}
        >
          <Radio className="h-[22px] w-[22px]" strokeWidth={1.85} />
        </RailTooltipButton>

        <RailTooltipButton
          label="Stories"
          active={activeNav === "stories"}
          badge={hasUnseenStories}
          onClick={() => onSelectNav("stories")}
        >
          <Orbit className="h-[22px] w-[22px]" strokeWidth={1.85} />
        </RailTooltipButton>
        <RailTooltipButton label="Bree" active={activeNav==="bree"} onClick={()=>onSelectNav("bree")}>
          <Sparkles size={21} className="text-[#8a65ad]" />
        </RailTooltipButton>
        <RailTooltipButton label="Little Letters" active={activeNav==="letters"} badgeCount={letterCount} onClick={()=>onSelectNav("letters")}>
          <Mailbox className={letterCount?"mail-flag":""} size={22}/>
        </RailTooltipButton>
      </div>

      {/* Contact Stories directly below Stories icon */}
      <div className="my-2 flex w-full flex-1 flex-col items-center gap-3 overflow-y-auto overflow-x-hidden py-1 thin-scroll">
        {contactStories.length > 0 && (
          <>
            <div className="h-px w-8 shrink-0 bg-[#E4E4EA]" />
            {contactStories.map((cs) => {
              const label = cs.authorId === currentUser.id ? "My Story" : `${cs.authorDisplayName}'s story`;
              const isSelected = activeStoryAuthorId === cs.authorId;
              return (
                <div
                  key={cs.authorId}
                  className="group relative flex items-center justify-center"
                >
                  <button
                    type="button"
                    onClick={() => onSelectContactStory?.(cs.authorId)}
                    aria-label={label}
                    title={label}
                    className="rounded-full transition duration-150 hover:scale-105 focus:outline-none"
                  >
                    <UserAvatar
                      seed={cs.authorId}
                      name={cs.authorDisplayName}
                      avatarBlobId={cs.avatarBlobId}
                      avatarUrl={cs.avatarUrl}
                      size="md"
                      storyRing={
                        isSelected
                          ? "active"
                          : cs.hasUnseen
                            ? "unseen"
                            : "viewed"
                      }
                      ringOffsetClass="ring-offset-[#F2F6F3]"
                      statusBorderClass="border-[#F2F6F3]"
                    />
                  </button>
                  <span className="pointer-events-none absolute left-[58px] z-50 whitespace-nowrap rounded-lg bg-[#203C39] px-2.5 py-1 text-[11.5px] font-medium text-white opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100">
                    {cs.authorDisplayName}
                  </span>
                </div>
              );
            })}
          </>
        )}

        <div className="my-1 h-px w-8 shrink-0 bg-[#E4E4EA]" />

        <RailTooltipButton
          label="New chat"
          active={activeNav === "new_chat"}
          onClick={() => onSelectNav("new_chat")}
        >
          <SquarePen className="h-[21px] w-[21px]" strokeWidth={1.85} />
        </RailTooltipButton>
      </div>

      {/* Bottom section: settings + current user avatar */}
      <div className="flex flex-col items-center gap-2.5 pt-2">
        <RailTooltipButton
          label="Settings"
          active={activeNav === "settings"}
          onClick={() => onSelectNav("settings")}
        >
          <Settings className="h-[22px] w-[22px]" strokeWidth={1.85} />
        </RailTooltipButton>

        <div className="group relative flex items-center justify-center">
          <button
            type="button"
            onClick={() => onSelectNav("profile")}
            aria-label="Profile"
            aria-current={activeNav === "profile" ? "page" : undefined}
            title={currentUser.displayName}
            className={`flex h-11 w-11 items-center justify-center rounded-full transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#26756B]/50 ${
              activeNav === "profile"
                ? "bg-[#DDF1E9] ring-2 ring-[#26756B]"
                : "hover:bg-[#EAEAEE]"
            }`}
          >
            <UserAvatar
              seed={currentUser.id}
              name={currentUser.displayName}
              avatarBlobId={currentUser.avatarBlobId}
              avatarUrl={currentUserAvatarUrl}
              size="md"
              isOnline={isSocketConnected}
              statusBorderClass="border-[#F2F6F3]"
            />
          </button>

          <span className="pointer-events-none absolute left-[58px] z-50 whitespace-nowrap rounded-lg bg-[#203C39] px-2.5 py-1 text-[11.5px] font-medium text-white opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100">
            Profile ({currentUser.displayName})
          </span>
        </div>
      </div>
    </nav>
  );
}
