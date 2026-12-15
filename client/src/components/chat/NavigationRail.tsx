import {
  CircleDot,
  MessageSquare,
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
  | "stories"
  | "settings"
  | "profile"
  | "new_chat";

interface NavigationRailProps {
  currentUser: AuthUser;
  currentUserAvatarUrl?: string | null;
  isSocketConnected: boolean;
  activeNav: NavigationSection;
  totalUnreadCount: number;
  hasUnseenStories: boolean;
  onSelectNav: (section: NavigationSection) => void;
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
        className={`relative flex h-11 w-11 items-center justify-center rounded-full transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/50 ${
          active
            ? "bg-[#F1EBFF] text-[#7C4DFF]"
            : "text-[#6E6E78] hover:bg-[#EAEAEE] hover:text-[#1D1D22]"
        }`}
      >
        {children}
        {badgeCount > 0 ? (
          <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#8B5CF6] px-1 text-[10px] font-bold text-white ring-2 ring-[#F5F5F7]">
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        ) : badge ? (
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#8B5CF6] ring-2 ring-[#F5F5F7]" />
        ) : null}
      </button>

      <span className="pointer-events-none absolute left-[58px] z-50 whitespace-nowrap rounded-lg bg-[#1D1D22] px-2.5 py-1 text-[11.5px] font-medium text-white opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100">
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
  hasUnseenStories,
  onSelectNav,
}: NavigationRailProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="navigation-rail hidden w-[76px] justify-between py-3.5 md:flex"
    >
      {/* Top section: logo + primary navigation */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => onSelectNav("chats")}
          aria-label="WeChat"
          title="WeChat"
          className="mb-1.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#8B5CF6] text-white transition duration-150 hover:bg-[#7C4DFF]"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 6.5C4 5.12 5.12 4 6.5 4h11C18.88 4 20 5.12 20 6.5v8c0 1.38-1.12 2.5-2.5 2.5H10l-4.5 3.5V17H6.5C5.12 17 4 15.88 4 14.5v-8Z"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <RailTooltipButton
          label="Chats"
          active={activeNav === "chats"}
          badgeCount={totalUnreadCount}
          onClick={() => onSelectNav("chats")}
        >
          <MessageSquare className="h-[22px] w-[22px]" strokeWidth={1.85} />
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
          <CircleDot className="h-[22px] w-[22px]" strokeWidth={1.85} />
        </RailTooltipButton>

        <div className="my-1.5 h-px w-8 bg-[#E4E4EA]" />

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
            className={`flex h-11 w-11 items-center justify-center rounded-full transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/50 ${
              activeNav === "profile"
                ? "bg-[#F1EBFF] ring-2 ring-[#8B5CF6]"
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
              statusBorderClass="border-[#F5F5F7]"
            />
          </button>

          <span className="pointer-events-none absolute left-[58px] z-50 whitespace-nowrap rounded-lg bg-[#1D1D22] px-2.5 py-1 text-[11.5px] font-medium text-white opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100">
            Profile ({currentUser.displayName})
          </span>
        </div>
      </div>
    </nav>
  );
}
