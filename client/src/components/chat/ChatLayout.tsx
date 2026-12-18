import {
  Mailbox, Sparkles,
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
  letterCount: number;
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
  letterCount,
  hasUnseenStories,
  onSelectSection,
}: ChatLayoutProps) {
  return (
    <div className="app-shell text-[#203C39]">
      {leftRail}

      <div className="main-surface">
        {dynamicPanel}
        {chatWorkspace}
      </div>

      {showMobileBottomNav && (
        <nav
          aria-label="Mobile navigation"
          className="mobile-navigation fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-[#E7EDE9] bg-[#F2F6F3]/95 px-1 backdrop-blur-xs md:hidden"
        >
          <button
            type="button"
            onClick={() => onSelectSection("chats")}
            className={`relative flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10.5px] font-medium ${
              activeNav === "chats" ? "text-[#1A655C]" : "text-[#526B67]"
            }`}
          >
            <MessageSquare className="h-5 w-5" />
            <span>Chats</span>
            {totalUnreadCount > 0 && (
              <span className="absolute right-1 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#26756B] px-1 text-[9px] font-bold text-white">
                {totalUnreadCount > 9 ? "9+" : totalUnreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectSection("contacts")}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10.5px] font-medium ${
              activeNav === "contacts" ? "text-[#1A655C]" : "text-[#526B67]"
            }`}
          >
            <Users className="h-5 w-5" />
            <span>Contacts</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection("groups")}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10.5px] font-medium ${
              activeNav === "groups" ? "text-[#1A655C]" : "text-[#526B67]"
            }`}
          >
            <UsersRound className="h-5 w-5" />
            <span>Groups</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection("channels")}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10.5px] font-medium ${
              activeNav === "channels" ? "text-[#1A655C]" : "text-[#526B67]"
            }`}
          >
            <Radio className="h-5 w-5" />
            <span>Channels</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection("stories")}
            className={`relative flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10.5px] font-medium ${
              activeNav === "stories" ? "text-[#1A655C]" : "text-[#526B67]"
            }`}
          >
            <CircleDot className="h-5 w-5" />
            <span>Stories</span>
            {hasUnseenStories && (
              <span className="absolute right-2 top-1 h-2 w-2 rounded-full bg-[#26756B]" />
            )}
          </button>

          <button type="button" className="flex flex-col items-center text-[10px] text-[#775796]" onClick={()=>onSelectSection("bree")}><Sparkles size={20}/>Bree</button>
          <button type="button" onClick={()=>onSelectSection("letters")} className="relative flex flex-col items-center text-[10px]" aria-label="Little Letters">
            <Mailbox size={20} className={letterCount?"mail-flag":""}/><span>Letters</span>
            {letterCount>0&&<b className="absolute -top-1 right-0 rounded-full bg-[#26756B] px-1 text-white">{letterCount}</b>}
          </button>
          <button
            type="button"
            onClick={() => onSelectSection("settings")}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10.5px] font-medium ${
              activeNav === "settings" ? "text-[#1A655C]" : "text-[#526B67]"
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
