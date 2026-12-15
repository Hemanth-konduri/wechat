import { ArrowRight, ChevronLeft, Search, UsersRound } from "lucide-react";
import { FormEvent, useState } from "react";
import { ApiError, createOrOpenDirectConversation } from "../../../lib/api";
import type { ConversationSummary } from "../../../types/messaging";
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
  const [error, setError] = useState<string | null>(null);

  const cleanedQuery = query.trim().toLowerCase().replace(/^@/, "");

  const filteredContacts = contacts.filter((c) => {
    if (!cleanedQuery) return true;
    const label = (c.nickname || c.displayName || c.username).toLowerCase();
    return (
      label.includes(cleanedQuery) ||
      c.username.toLowerCase().includes(cleanedQuery)
    );
  });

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
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#1D1D22]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h2 className="text-[20px] font-semibold text-[#1D1D22]">New Chat</h2>
      </div>

      {/* Search by username */}
      <form onSubmit={handleStartByUsername} className="px-5 pb-3">
        <div className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85858F]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or @username"
              className="h-[44px] w-full rounded-full border border-transparent bg-[#F5F5F7] pl-10 pr-4 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] transition focus:border-[#8B5CF6]/40 focus:bg-white focus:outline-none"
            />
          </div>
          {cleanedQuery.length >= 2 && (
            <button
              type="submit"
              disabled={submitting}
              title={`Message @${cleanedQuery}`}
              aria-label={`Message @${cleanedQuery}`}
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#8B5CF6] text-white transition hover:bg-[#7C4DFF] disabled:opacity-50"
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

      {/* Actions & Contacts */}
      <div className="flex-1 overflow-y-auto pb-4 thin-scroll">
        <div className="px-2 pb-2">
          <button
            type="button"
            onClick={onNewGroup}
            className="flex w-full items-center gap-3.5 rounded-xl px-3 py-3 text-left transition hover:bg-[#F5F5F7]"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F1EBFF] text-[#7C4DFF]">
              <UsersRound className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[15px] font-semibold text-[#1D1D22]">
                New group
              </p>
              <p className="text-[12.5px] text-[#85858F]">
                Create a group with your contacts
              </p>
            </div>
          </button>
        </div>

        {!cleanedQuery && recentDirectContacts.length > 0 && (
          <section className="mb-3">
            <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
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
                      className="mx-2 flex w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F5F5F7]"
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
                        <p className="truncate text-[14.5px] font-semibold text-[#1D1D22]">
                          {peer.displayName}
                        </p>
                        <p className="truncate text-[12.5px] text-[#85858F]">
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
          <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
            All Contacts
          </h3>
          {filteredContacts.length === 0 ? (
            <p className="px-5 py-6 text-center text-[13px] text-[#85858F]">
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
                      className="mx-2 flex w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F5F5F7]"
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
          )}
        </section>
      </div>
    </div>
  );
}
