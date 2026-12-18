import {
  Archive,
  Heart,
  MoreVertical,
  Search,
  SquarePen,
  Users,
  UsersRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { searchUsers } from "../../lib/api";
import type { ConversationSummary } from "../../types/messaging";
import type { UserSearchResult } from "../../types/social";
import type { ContactListItem } from "./ContactList";
import { ConversationRow } from "./ConversationRow";
import { PanelRowSkeletons } from "./LoadingSkeletons";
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
  loading?: boolean;
  loadFailure: string | null;
  onRetryLoad: () => void;
  contacts: ContactListItem[];
  lastPreviews: Record<string, string>;
  avatarMap?: Record<string, string>;
  activeConvId: string | null;
  searchFilter: string;
  isPreview?: boolean;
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
  loading = false,
  contacts,
  loadFailure,
  onRetryLoad,
  lastPreviews,
  avatarMap = {},
  activeConvId,
  searchFilter,
  isPreview = false,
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
  const [userResults, setUserResults] = useState<UserSearchResult[]>([]);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchingUsers, setSearchingUsers] = useState(false);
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
  const cleanedQuery = query.replace(/^@/, "");

  useEffect(() => {
    setSearchFailed(false);
    if (isPreview || cleanedQuery.length < 2) {
      setUserResults([]);
      setSearchingUsers(false);
      return;
    }

    let cancelled = false;
    setSearchingUsers(true);
    const timer = window.setTimeout(() => {
      searchUsers(cleanedQuery)
        .then((res) => {
          if (!cancelled) setUserResults(res.users);
        })
        .catch(() => {
          if (!cancelled) {
            setUserResults([]);
            setSearchFailed(true);
          }
        })
        .finally(() => {
          if (!cancelled) setSearchingUsers(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cleanedQuery, isPreview]);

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

    if (!cleanedQuery) return true;
    const title = getTitle(conv).toLowerCase();
    const peerUsername = (conv.peer?.username || "").toLowerCase();
    const preview = (lastPreviews[conv.id] || "").toLowerCase();
    return (
      title.includes(cleanedQuery) ||
      peerUsername.includes(cleanedQuery) ||
      preview.includes(cleanedQuery)
    );
  });

  const pinnedConversations = visibleConversations.filter(
    (c) => c.membership.isPinned
  );
  const recentConversations = visibleConversations.filter(
    (c) => !c.membership.isPinned
  );

  const matchingContacts = cleanedQuery
    ? contacts.filter((c) => {
        const label = (
          c.nickname ||
          c.displayName ||
          c.username
        ).toLowerCase();
        return (
          label.includes(cleanedQuery) ||
          c.username.toLowerCase().includes(cleanedQuery)
        );
      })
    : [];

  const existingContactIds = new Set(matchingContacts.map((c) => c.id));
  const extraUsers = userResults.filter((u) => !existingContactIds.has(u.id));

  const filterChips: Array<{ id: ChatFilterTab; label: string; count?: number }> =
    [
      { id: "all", label: "All" },
      { id: "unread", label: "Unread", count: unreadTotalCount },
      { id: "favourites", label: "Favourites" },
      { id: "groups", label: "Groups" },
      { id: "archived", label: "Archived", count: archivedCount },
    ];

  return (
    <div className="inbox flex h-full flex-col bg-white">
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 px-5 pb-3 pt-5">
        <h2 className="text-[23px] font-semibold tracking-tight text-[#203C39]">
          Chats
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ed895e" strokeWidth="3" strokeLinecap="round">
            <path d="M4 10 6 3m4 11 7-7m-3 13 7-2" />
          </svg>
        </h2>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onNewChat}
            aria-label="New conversation"
            title="New conversation"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition duration-150 hover:bg-[#F2F6F3] hover:text-[#1A655C]"
          >
            <SquarePen className="h-[19px] w-[19px]" strokeWidth={1.9} />
          </button>

          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              aria-label="More options"
              title="More options"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition duration-150 hover:bg-[#F2F6F3] hover:text-[#203C39]"
            >
              <MoreVertical className="h-[19px] w-[19px]" strokeWidth={1.9} />
            </button>

            {moreOpen && (
              <div className="menu-pop absolute right-0 top-10 z-30 w-48 rounded-2xl border border-[#E7EDE9] bg-white p-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onNewGroup();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#203C39] hover:bg-[#F2F6F3]"
                >
                  <UsersRound className="h-4 w-4 text-[#1A655C]" />
                  <span>New group</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenContacts();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#203C39] hover:bg-[#F2F6F3]"
                >
                  <Users className="h-4 w-4 text-[#526B67]" />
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
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#203C39] hover:bg-[#F2F6F3]"
                >
                  <Archive className="h-4 w-4 text-[#526B67]" />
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
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D807C]" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search chats and people"
            className="h-[44px] w-full rounded-full border border-transparent bg-[#F2F6F3] pl-10 pr-4 text-[13.5px] text-[#203C39] placeholder-[#6D807C] transition focus:border-[#26756B]/40 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Filter Chips */}
      <div className="chat-filters flex shrink-0 items-center gap-1.5 overflow-x-auto px-5 pb-3">
        {filterChips.map((chip) => {
          const isSelected = filter === chip.id;
          return (
            <button
              key={chip.id}
              aria-pressed={isSelected}
              title={chip.label}
              aria-label={chip.label}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium transition duration-150 ${
                isSelected
                  ? "bg-[#DDF1E9] text-[#1A655C]"
                  : "border border-[#E5E5EA] bg-white text-[#496762] hover:bg-[#F2F6F3]"
              }`}
            >
              {chip.id === "favourites" ? (
                <Heart size={16} fill={isSelected ? "currentColor" : "none"} />
              ) : chip.id === "archived" ? (
                <Archive size={16} />
              ) : (
                <span>{chip.label}</span>
              )}
              {chip.count !== undefined && chip.count > 0 && (
                <span
                  className={`text-[11px] font-semibold ${
                    isSelected ? "text-[#1A655C]" : "text-[#6D807C]"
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
        {loadFailure && !loading && (
          <div role="alert" className="mx-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            {loadFailure} <button className="font-bold underline" onClick={onRetryLoad}>Try again</button>
          </div>
        )}
        {searchFailed && <p role="alert" className="px-5 py-3 text-sm text-amber-900">Could not search people. Check your connection and try again.</p>}
        {loading && conversations.length === 0 ? (
          <PanelRowSkeletons count={6} />
        ) : visibleConversations.length === 0 &&
          matchingContacts.length === 0 &&
          extraUsers.length === 0 &&
          !loadFailure && !searchFailed && !searchingUsers ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <img
              src={
                query
                  ? "/SVG/No-search-results.svg"
                  : filter === "archived"
                    ? "/SVG/Archived-chats.svg"
                    : filter === "favourites"
                      ? "/SVG/No-saved-messages.svg"
                      : "/SVG/No-chats-yet.svg"
              }
              alt=""
              className="mb-3 h-28 w-28 object-contain"
            />
            <p className="text-[14px] font-medium text-[#496762]">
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
                className="mt-2.5 rounded-full bg-[#DDF1E9] px-4 py-1.5 text-[12.5px] font-semibold text-[#1A655C] transition hover:bg-[#CBE9DE]"
              >
                Start a new chat
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {pinnedConversations.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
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
                  <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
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
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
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
                          className="mx-2 flex w-[calc(100%-16px)] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F2F6F3]"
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
                            <p className="truncate text-[14.5px] font-semibold text-[#203C39]">
                              {label}
                            </p>
                            <p className="truncate text-[12.5px] text-[#6D807C]">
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

            {(searchingUsers || extraUsers.length > 0) && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
                  {searchingUsers ? "Searching people..." : "People"}
                </h3>
                <ul className="space-y-0.5">
                  {extraUsers.map((u) => (
                    <li key={u.id}>
                      <button
                        type="button"
                        onClick={() =>
                          onStartDirectChat({
                            id: u.id,
                            username: u.username,
                            displayName: u.displayName,
                            about: null,
                            avatarBlobId: null,
                            isOnline: false,
                            lastSeenAt: null,
                            nickname: null,
                            addedAt: "",
                          })
                        }
                        className="mx-2 flex w-[calc(100%-16px)] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F2F6F3]"
                      >
                        <UserAvatar
                          seed={u.id}
                          name={u.displayName}
                          avatarUrl={avatarMap[u.id]}
                          size="lg"
                          statusBorderClass="border-white"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-semibold text-[#203C39]">
                            {u.displayName}
                          </p>
                          <p className="truncate text-[12.5px] text-[#6D807C]">
                            @{u.username}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
