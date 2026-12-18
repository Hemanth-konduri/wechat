import {
  CircleDot,
  LayoutGrid,
  Mailbox,
  MessageSquare,
  Radio,
  Settings,
  Sparkles,
  User,
  Users,
  UsersRound,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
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
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  const isMoreSection =
    activeNav === "groups" ||
    activeNav === "channels" ||
    activeNav === "letters" ||
    activeNav === "settings" ||
    activeNav === "profile";

  useEffect(() => {
    if (!moreOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [moreOpen]);

  const selectMobileSection = (section: NavigationSection) => {
    setMoreOpen(false);
    onSelectSection(section);
  };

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
          className="mobile-navigation fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-[#E7EDE9] bg-[#F2F6F3]/95 px-2 backdrop-blur-xs md:hidden"
        >
          <button
            type="button"
            onClick={() => selectMobileSection("chats")}
            className={`relative flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium ${
              activeNav === "chats" ? "text-[#1A655C]" : "text-[#526B67]"
            }`}
          >
            <MessageSquare className="h-5 w-5" />
            <span>Chats</span>
            {totalUnreadCount > 0 && (
              <span className="absolute right-2 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#26756B] px-1 text-[9px] font-bold text-white">
                {totalUnreadCount > 9 ? "9+" : totalUnreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => selectMobileSection("contacts")}
            className={`flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium ${
              activeNav === "contacts" ? "text-[#1A655C]" : "text-[#526B67]"
            }`}
          >
            <Users className="h-5 w-5" />
            <span>Contacts</span>
          </button>

          <button
            type="button"
            onClick={() => selectMobileSection("stories")}
            className={`relative flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium ${
              activeNav === "stories" ? "text-[#1A655C]" : "text-[#526B67]"
            }`}
          >
            <CircleDot className="h-5 w-5" />
            <span>Stories</span>
            {hasUnseenStories && (
              <span className="absolute right-3 top-1 h-2 w-2 rounded-full bg-[#26756B]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => selectMobileSection("bree")}
            className={`flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium ${
              activeNav === "bree" ? "text-[#6D479B]" : "text-[#775796]"
            }`}
          >
            <Sparkles className="h-5 w-5" />
            <span>Bree</span>
          </button>

          <div ref={moreRef} className="relative">
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              onClick={() => setMoreOpen((prev) => !prev)}
              className={`relative flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium ${
                moreOpen || isMoreSection ? "text-[#1A655C]" : "text-[#526B67]"
              }`}
            >
              <LayoutGrid className="h-5 w-5" />
              <span>More</span>
              {letterCount > 0 && (
                <span className="absolute right-2.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#26756B] px-1 text-[9px] font-bold text-white">
                  {letterCount > 9 ? "9+" : letterCount}
                </span>
              )}
            </button>

            {moreOpen && (
              <div
                role="menu"
                aria-label="More sections"
                className="absolute bottom-[62px] right-0 z-40 w-48 rounded-2xl border border-[#E2ECE6] bg-white p-1.5 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => selectMobileSection("groups")}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition ${
                    activeNav === "groups"
                      ? "bg-[#E7F4EE] text-[#1A655C]"
                      : "text-[#203C39] hover:bg-[#F4F8F6]"
                  }`}
                >
                  <UsersRound className="h-4 w-4" />
                  <span>Groups</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => selectMobileSection("channels")}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition ${
                    activeNav === "channels"
                      ? "bg-[#E7F4EE] text-[#1A655C]"
                      : "text-[#203C39] hover:bg-[#F4F8F6]"
                  }`}
                >
                  <Radio className="h-4 w-4" />
                  <span>Channels</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => selectMobileSection("letters")}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition ${
                    activeNav === "letters"
                      ? "bg-[#E7F4EE] text-[#1A655C]"
                      : "text-[#203C39] hover:bg-[#F4F8F6]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Mailbox className={`h-4 w-4 ${letterCount ? "mail-flag" : ""}`} />
                    <span>Little Letters</span>
                  </span>
                  {letterCount > 0 && (
                    <span className="rounded-full bg-[#26756B] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {letterCount > 99 ? "99+" : letterCount}
                    </span>
                  )}
                </button>

                <div className="my-1 h-px bg-[#EDF2EF]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => selectMobileSection("settings")}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition ${
                    activeNav === "settings"
                      ? "bg-[#E7F4EE] text-[#1A655C]"
                      : "text-[#203C39] hover:bg-[#F4F8F6]"
                  }`}
                >
                  <Settings className="h-4 w-4" />
                  <span>Settings</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => selectMobileSection("profile")}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition ${
                    activeNav === "profile"
                      ? "bg-[#E7F4EE] text-[#1A655C]"
                      : "text-[#203C39] hover:bg-[#F4F8F6]"
                  }`}
                >
                  <User className="h-4 w-4" />
                  <span>Profile</span>
                </button>
              </div>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
