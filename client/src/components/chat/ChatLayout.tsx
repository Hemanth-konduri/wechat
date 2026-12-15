import {
  CircleDot,
  MessageSquare,
  Radio,
  Settings,
  Users,
  UsersRound,
} from "lucide-react";
import type { ReactNode } from "react";
import type { NavigationSection } from "./NavigationRail";

interface ChatLayoutProps {
  leftRail: ReactNode;
  dynamicPanel: ReactNode;
  chatWorkspace: ReactNode;
  showMobileBottomNav: boolean;
  activeNav: NavigationSection;
  totalUnreadCount: number;
  hasUnseenStories: boolean;
  onSelectSection: (section: NavigationSection) => void;
}

export function ChatLayout({
  leftRail,
  dynamicPanel,
  chatWorkspace,
  showMobileBottomNav,
  activeNav,
  totalUnreadCount,
  hasUnseenStories,
  onSelectSection,
}: ChatLayoutProps) {
  return (
    <div className="app-shell text-[#1D1D22]">
      {leftRail}

      <div className="main-surface">
        {dynamicPanel}
        {chatWorkspace}
      </div>

      {showMobileBottomNav && (
        <nav
          aria-label="Mobile navigation"
          className="fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-[#ECECEF] bg-[#F5F5F7]/95 px-1 backdrop-blur-xs md:hidden"
        >
          <button
            type="button"
            onClick={() => onSelectSection("chats")}
            className={`relative flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-medium ${
              activeNav === "chats" ? "text-[#7C4DFF]" : "text-[#6E6E78]"
            }`}
          >
            <MessageSquare className="h-5 w-5" />
            <span>Chats</span>
            {totalUnreadCount > 0 && (
              <span className="absolute right-1 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#8B5CF6] px-1 text-[9px] font-bold text-white">
                {totalUnreadCount > 9 ? "9+" : totalUnreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectSection("contacts")}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-medium ${
              activeNav === "contacts" ? "text-[#7C4DFF]" : "text-[#6E6E78]"
            }`}
          >
            <Users className="h-5 w-5" />
            <span>Contacts</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection("groups")}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-medium ${
              activeNav === "groups" ? "text-[#7C4DFF]" : "text-[#6E6E78]"
            }`}
          >
            <UsersRound className="h-5 w-5" />
            <span>Groups</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection("channels")}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-medium ${
              activeNav === "channels" ? "text-[#7C4DFF]" : "text-[#6E6E78]"
            }`}
          >
            <Radio className="h-5 w-5" />
            <span>Channels</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection("stories")}
            className={`relative flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-medium ${
              activeNav === "stories" ? "text-[#7C4DFF]" : "text-[#6E6E78]"
            }`}
          >
            <CircleDot className="h-5 w-5" />
            <span>Stories</span>
            {hasUnseenStories && (
              <span className="absolute right-2 top-1 h-2 w-2 rounded-full bg-[#8B5CF6]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectSection("settings")}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-medium ${
              activeNav === "settings" ? "text-[#7C4DFF]" : "text-[#6E6E78]"
            }`}
          >
            <Settings className="h-5 w-5" />
            <span>Settings</span>
          </button>
        </nav>
      )}
    </div>
  );
}
