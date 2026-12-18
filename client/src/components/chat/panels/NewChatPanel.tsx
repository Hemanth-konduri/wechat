import { ArrowRight, ChevronLeft, Search, UsersRound } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import {
  ApiError,
  createOrOpenDirectConversation,
  searchUsers,
} from "../../../lib/api";
import type { ConversationSummary } from "../../../types/messaging";
import type { UserSearchResult } from "../../../types/social";
import type { ContactListItem } from "../ContactList";
import { UserAvatar } from "../UserAvatar";

interface NewChatPanelProps {
  contacts: ContactListItem[];
  conversations: ConversationSummary[];
  avatarMap?: Record<string, string>;
  isPreview?: boolean;
  onBack: () => void;
  onNewGroup: () => void;
  onSelectContact: (contact: ContactListItem) => void;
  onCreatedConversation: (conv: ConversationSummary) => void;
}

export function NewChatPanel({
  contacts,
  conversations,
  avatarMap = {},
  isPreview = false,
  onBack,
  onNewGroup,
  onSelectContact,
  onCreatedConversation,
}: NewChatPanelProps) {
  const [query, setQuery] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [userResults, setUserResults] = useState<UserSearchResult[]>([]);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanedQuery = query.trim().toLowerCase().replace(/^@/, "");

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

  const filteredContacts = contacts.filter((c) => {
    if (!cleanedQuery) return true;
    const label = (c.nickname || c.displayName || c.username).toLowerCase();
    return (
      label.includes(cleanedQuery) ||
      c.username.toLowerCase().includes(cleanedQuery)
    );
  });

  const existingContactIds = new Set(filteredContacts.map((c) => c.id));
  const extraUsers = userResults.filter((u) => !existingContactIds.has(u.id));

  const recentDirectContacts = conversations
    .filter((c) => c.type === "direct" && c.peer)
    .slice(0, 5)
    .map((c) => c.peer!);

  const handleStartByUsername = async (e: FormEvent) => {
    e.preventDefault();
    if (!cleanedQuery || isPreview) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await createOrOpenDirectConversation({
        username: cleanedQuery,
      });
      onCreatedConversation(res.conversation);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to start chat"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 pb-3 pt-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to chats"
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h2 className="text-[20px] font-semibold text-[#203C39]">New Chat</h2>
      </div>

      {/* Search by username */}
      <form onSubmit={handleStartByUsername} className="px-5 pb-3">
        <div className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D807C]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or @username"
              className="h-[44px] w-full rounded-full border border-transparent bg-[#F2F6F3] pl-10 pr-4 text-[13.5px] text-[#203C39] placeholder-[#6D807C] transition focus:border-[#26756B]/40 focus:bg-white focus:outline-none"
            />
          </div>
          {cleanedQuery.length >= 2 && (
            <button
              type="submit"
              disabled={submitting}
              title={`Message @${cleanedQuery}`}
              aria-label={`Message @${cleanedQuery}`}
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#26756B] text-white transition hover:bg-[#1A655C] disabled:opacity-50"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </form>

      {error && (
        <div className="mx-5 mb-3 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
          {error}
        </div>
      )}

      {searchFailed && <p role="alert" className="px-5 py-3 text-sm text-amber-900">Could not search people. Check your connection and try again.</p>}
      {/* Actions & Contacts */}
      <div className="flex-1 overflow-y-auto pb-4 thin-scroll">
        <div className="px-2 pb-2">
          <button
            type="button"
            onClick={onNewGroup}
            className="flex w-full items-center gap-3.5 rounded-xl px-3 py-3 text-left transition hover:bg-[#F2F6F3]"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#DDF1E9] text-[#1A655C]">
              <UsersRound className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[15px] font-semibold text-[#203C39]">
                New group
              </p>
              <p className="text-[12.5px] text-[#6D807C]">
                Create a group with your contacts
              </p>
            </div>
          </button>
        </div>

        {!cleanedQuery && recentDirectContacts.length > 0 && (
          <section className="mb-3">
            <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
              Recent Contacts
            </h3>
            <ul className="space-y-0.5">
              {recentDirectContacts.map((peer) => {
                const contactMatch = contacts.find((c) => c.id === peer.id);
                return (
                  <li key={peer.id}>
                    <button
                      type="button"
                      onClick={() =>
                        onSelectContact(
                          contactMatch ?? {
                            id: peer.id,
                            username: peer.username,
                            displayName: peer.displayName,
                            about: null,
                            avatarBlobId: peer.avatarBlobId,
                            isOnline: peer.isOnline,
                            lastSeenAt: peer.lastSeenAt,
                            nickname: null,
                            addedAt: "",
                          }
                        )
                      }
                      className="mx-2 flex w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F2F6F3]"
                    >
                      <UserAvatar
                        seed={peer.id}
                        name={peer.displayName}
                        avatarBlobId={peer.avatarBlobId}
                        avatarUrl={avatarMap[peer.id]}
                        size="lg"
                        isOnline={peer.isOnline}
                        statusBorderClass="border-white"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14.5px] font-semibold text-[#203C39]">
                          {peer.displayName}
                        </p>
                        <p className="truncate text-[12.5px] text-[#6D807C]">
                          @{peer.username}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section>
          <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
            All Contacts
          </h3>
          {filteredContacts.length === 0 ? (
            <p className="px-5 py-6 text-center text-[13px] text-[#6D807C]">
              No matching contacts.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {filteredContacts.map((contact) => {
                const label =
                  contact.nickname || contact.displayName || contact.username;
                return (
                  <li key={contact.id}>
                    <button
                      type="button"
                      onClick={() => onSelectContact(contact)}
                      className="mx-2 flex w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F2F6F3]"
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
          )}
        </section>

        {(searchingUsers || extraUsers.length > 0) && (
          <section className="mt-3">
            <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
              {searchingUsers ? "Searching people..." : "People"}
            </h3>
            <ul className="space-y-0.5">
              {extraUsers.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectContact({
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
                    className="mx-2 flex w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F2F6F3]"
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
    </div>
  );
}
