import {
  Archive,
  MoreVertical,
  Search,
  SquarePen,
  Users,
  UsersRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ConversationSummary } from "../../types/messaging";
import type { ContactListItem } from "./ContactList";
import { ConversationRow } from "./ConversationRow";
import { UserAvatar } from "./UserAvatar";

export type ChatFilterTab =
  | "all"
  | "unread"
  | "favourites"
  | "groups"
  | "archived";

interface ConversationListProps {
  currentUserId: string;
  conversations: ConversationSummary[];
  contacts: ContactListItem[];
  lastPreviews: Record<string, string>;
  avatarMap?: Record<string, string>;
  activeConvId: string | null;
  searchFilter: string;
  onChangeSearch: (value: string) => void;
  onSelectConversation: (convId: string) => void;
  onStartDirectChat: (contact: ContactListItem) => void;
  onNewChat: () => void;
  onNewGroup: () => void;
  onOpenContacts: () => void;
  getTitle: (conv: ConversationSummary) => string;
}

export function ConversationList({
  currentUserId,
  conversations,
  contacts,
  lastPreviews,
  avatarMap = {},
  activeConvId,
  searchFilter,
  onChangeSearch,
  onSelectConversation,
  onStartDirectChat,
  onNewChat,
  onNewGroup,
  onOpenContacts,
  getTitle,
}: ConversationListProps) {
  const [filter, setFilter] = useState<ChatFilterTab>("all");
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, []);

  const query = searchFilter.trim().toLowerCase();

  const unreadTotalCount = conversations.filter(
    (c) => !c.membership.isArchived && c.unreadCount > 0
  ).length;
  const archivedCount = conversations.filter(
    (c) => c.membership.isArchived
  ).length;

  const visibleConversations = conversations.filter((conv) => {
    if (filter === "archived") {
      if (!conv.membership.isArchived) return false;
    } else {
      if (conv.membership.isArchived) return false;
      if (filter === "unread" && conv.unreadCount === 0) return false;
      if (filter === "favourites" && !conv.membership.isPinned) return false;
      if (filter === "groups" && conv.type !== "group") return false;
    }

    if (!query) return true;
    const title = getTitle(conv).toLowerCase();
    const preview = (lastPreviews[conv.id] || "").toLowerCase();
    return title.includes(query) || preview.includes(query);
  });

  const pinnedConversations = visibleConversations.filter(
    (c) => c.membership.isPinned
  );
  const recentConversations = visibleConversations.filter(
    (c) => !c.membership.isPinned
  );

  const matchingContacts = query
    ? contacts.filter((c) => {
        const label = (
          c.nickname ||
          c.displayName ||
          c.username
        ).toLowerCase();
        return (
          label.includes(query) || c.username.toLowerCase().includes(query)
        );
      })
    : [];

  const filterChips: Array<{ id: ChatFilterTab; label: string; count?: number }> =
    [
      { id: "all", label: "All" },
      { id: "unread", label: "Unread", count: unreadTotalCount },
      { id: "favourites", label: "Favourites" },
      { id: "groups", label: "Groups" },
      { id: "archived", label: "Archived", count: archivedCount },
    ];

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 px-5 pb-3 pt-5">
        <h2 className="text-[23px] font-semibold tracking-tight text-[#1D1D22]">
          Chats
        </h2>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onNewChat}
            aria-label="New conversation"
            title="New conversation"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition duration-150 hover:bg-[#F5F5F7] hover:text-[#7C4DFF]"
          >
            <SquarePen className="h-[19px] w-[19px]" strokeWidth={1.9} />
          </button>

          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              aria-label="More options"
              title="More options"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition duration-150 hover:bg-[#F5F5F7] hover:text-[#1D1D22]"
            >
              <MoreVertical className="h-[19px] w-[19px]" strokeWidth={1.9} />
            </button>

            {moreOpen && (
              <div className="menu-pop absolute right-0 top-10 z-30 w-48 rounded-2xl border border-[#ECECEF] bg-white p-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onNewGroup();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#1D1D22] hover:bg-[#F5F5F7]"
                >
                  <UsersRound className="h-4 w-4 text-[#7C4DFF]" />
                  <span>New group</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenContacts();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#1D1D22] hover:bg-[#F5F5F7]"
                >
                  <Users className="h-4 w-4 text-[#6E6E78]" />
                  <span>Contacts directory</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setFilter((prev) =>
                      prev === "archived" ? "all" : "archived"
                    );
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#1D1D22] hover:bg-[#F5F5F7]"
                >
                  <Archive className="h-4 w-4 text-[#6E6E78]" />
                  <span>
                    {filter === "archived"
                      ? "Back to all chats"
                      : "Archived chats"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="px-5 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85858F]" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search or start a new chat"
            className="h-[44px] w-full rounded-full border border-transparent bg-[#F5F5F7] pl-10 pr-4 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] transition focus:border-[#8B5CF6]/40 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto px-5 pb-3 thin-scroll">
        {filterChips.map((chip) => {
          const isSelected = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium transition duration-150 ${
                isSelected
                  ? "bg-[#F1EBFF] text-[#7C4DFF]"
                  : "border border-[#E5E5EA] bg-white text-[#60606A] hover:bg-[#F5F5F7]"
              }`}
            >
              <span>{chip.label}</span>
              {chip.count !== undefined && chip.count > 0 && (
                <span
                  className={`text-[11px] font-semibold ${
                    isSelected ? "text-[#7C4DFF]" : "text-[#85858F]"
                  }`}
                >
                  {chip.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Conversations */}
      <div className="flex-1 overflow-y-auto pb-4 thin-scroll">
        {visibleConversations.length === 0 && matchingContacts.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-[14px] font-medium text-[#60606A]">
              {query
                ? "No matching conversations"
                : filter === "archived"
                  ? "No archived conversations"
                  : filter === "unread"
                    ? "No unread conversations"
                    : filter === "favourites"
                      ? "No pinned conversations"
                      : filter === "groups"
                        ? "No group conversations"
                        : "No conversations yet"}
            </p>
            {!query && filter === "all" && (
              <button
                type="button"
                onClick={onNewChat}
                className="mt-2 text-[13px] font-medium text-[#7C4DFF] hover:underline"
              >
                Start a new chat
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {pinnedConversations.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                  Pinned
                </h3>
                <ul className="space-y-0.5">
                  {pinnedConversations.map((conv) => (
                    <ConversationRow
                      key={conv.id}
                      conversation={conv}
                      currentUserId={currentUserId}
                      title={getTitle(conv)}
                      preview={lastPreviews[conv.id] || ""}
                      avatarUrl={
                        conv.peer
                          ? avatarMap[conv.peer.id]
                          : avatarMap[conv.id]
                      }
                      selected={conv.id === activeConvId}
                      onSelect={() => onSelectConversation(conv.id)}
                    />
                  ))}
                </ul>
              </section>
            )}

            {recentConversations.length > 0 && (
              <section>
                {pinnedConversations.length > 0 && (
                  <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                    Recent
                  </h3>
                )}
                <ul className="space-y-0.5">
                  {recentConversations.map((conv) => (
                    <ConversationRow
                      key={conv.id}
                      conversation={conv}
                      currentUserId={currentUserId}
                      title={getTitle(conv)}
                      preview={lastPreviews[conv.id] || ""}
                      avatarUrl={
                        conv.peer
                          ? avatarMap[conv.peer.id]
                          : avatarMap[conv.id]
                      }
                      selected={conv.id === activeConvId}
                      onSelect={() => onSelectConversation(conv.id)}
                    />
                  ))}
                </ul>
              </section>
            )}

            {matchingContacts.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                  Contacts
                </h3>
                <ul className="space-y-0.5">
                  {matchingContacts.map((contact) => {
                    const label =
                      contact.nickname ||
                      contact.displayName ||
                      contact.username;
                    return (
                      <li key={contact.id}>
                        <button
                          type="button"
                          onClick={() => onStartDirectChat(contact)}
                          className="mx-2 flex w-[calc(100%-16px)] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F5F5F7]"
                        >
                          <UserAvatar
                            seed={contact.id}
                            name={label}
                            avatarBlobId={contact.avatarBlobId}
                            avatarUrl={avatarMap[contact.id]}
                            size="lg"
                            isOnline={contact.isOnline}
                            statusBorderClass="border-white"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[14.5px] font-semibold text-[#1D1D22]">
                              {label}
                            </p>
                            <p className="truncate text-[12.5px] text-[#85858F]">
                              @{contact.username}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
