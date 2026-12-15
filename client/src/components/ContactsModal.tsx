import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  acceptContactRequest,
  ApiError,
  blockUser,
  fetchContactsOverview,
  rejectContactRequest,
  removeContact,
  searchUsers,
  sendContactRequest,
  unblockUser,
  updateContactNickname,
} from "../lib/api";
import { socket } from "../lib/socket";
import type {
  ContactsOverviewResponse,
  UserSearchResult,
} from "../types/social";

interface ContactsModalProps {
  onClose: () => void;
}

type ContactsTab = "contacts" | "requests" | "find" | "blocked";

export function ContactsModal({ onClose }: ContactsModalProps) {
  const [tab, setTab] = useState<ContactsTab>("contacts");
  const [overview, setOverview] = useState<ContactsOverviewResponse>({
    contacts: [],
    incomingRequests: [],
    outgoingRequests: [],
    blocked: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [editingNicknameId, setEditingNicknameId] = useState<string | null>(
    null
  );
  const [nicknameDraft, setNicknameDraft] = useState("");

  const loadOverview = useCallback(async () => {
    try {
      const data = await fetchContactsOverview();
      setOverview(data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load contacts"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const onPresenceUpdate = ({
      userId,
      isOnline,
      lastSeenAt,
    }: {
      userId: string;
      isOnline: boolean;
      lastSeenAt: string | null;
    }) => {
      setOverview((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) =>
          c.id === userId ? { ...c, isOnline, lastSeenAt } : c
        ),
      }));
    };

    socket.on("presence_update", onPresenceUpdate);
    return () => {
      socket.off("presence_update", onPresenceUpdate);
    };
  }, []);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setError(null);
    try {
      const res = await searchUsers(query.trim());
      setSearchResults(res.users);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const handleSendRequest = async (targetId: string) => {
    setError(null);
    try {
      const res = await sendContactRequest({ userId: targetId });
      setSearchResults((prev) =>
        prev.map((u) =>
          u.id === targetId
            ? {
                ...u,
                relation:
                  res.status === "accepted" ? "accepted" : "pending_outgoing",
              }
            : u
        )
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Request failed");
    }
  };

  const handleSaveNickname = async (contactId: string) => {
    setError(null);
    try {
      await updateContactNickname(contactId, nicknameDraft.trim() || null);
      setEditingNicknameId(null);
      await loadOverview();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to update nickname"
      );
    }
  };

  const runAction = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed");
    }
  };

  const pendingBadge = overview.incomingRequests.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-3xl border border-neutral-200/80 bg-white p-6 text-neutral-900 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">
              Contacts &amp; People
            </h2>
            <p className="text-xs text-neutral-400">
              Manage contacts, requests, nicknames, and blocked users.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-medium text-neutral-600 hover:bg-[#EBEBF0] hover:text-neutral-900"
          >
            Close
          </button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-[#F5F5F7] p-1 sm:grid-cols-4 sm:rounded-full">
          {(
            [
              ["contacts", `Contacts (${overview.contacts.length})`],
              [
                "requests",
                pendingBadge > 0 ? `Requests (${pendingBadge})` : "Requests",
              ],
              ["find", "Find People"],
              ["blocked", `Blocked (${overview.blocked.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-xl py-2 text-xs font-semibold transition sm:rounded-full ${
                tab === key
                  ? "bg-white text-neutral-900 shadow-xs"
                  : "text-neutral-500 hover:text-neutral-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}

        <div className="max-h-96 overflow-y-auto">
          {loading ? (
            <p className="py-10 text-center text-sm text-neutral-400">
              Loading...
            </p>
          ) : tab === "contacts" ? (
            overview.contacts.length === 0 ? (
              <p className="py-10 text-center text-sm text-neutral-400">
                No contacts yet. Use Find People to add someone.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {overview.contacts.map((contact) => (
                  <li
                    key={contact.id}
                    className="rounded-2xl border border-neutral-200/70 bg-[#FAFAFC] p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              contact.isOnline
                                ? "bg-emerald-500"
                                : "bg-neutral-300"
                            }`}
                          />
                          <span className="truncate text-sm font-semibold text-neutral-900">
                            {contact.nickname || contact.displayName}
                          </span>
                          <span className="text-xs text-neutral-400">
                            @{contact.username}
                          </span>
                        </div>
                        {contact.about && (
                          <p className="mt-1 text-xs text-neutral-500">
                            {contact.about}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-neutral-400">
                          {contact.isOnline
                            ? "Online"
                            : contact.lastSeenAt
                              ? `Last seen ${new Date(
                                  contact.lastSeenAt
                                ).toLocaleString()}`
                              : "Last seen hidden"}
                        </p>
                      </div>

                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNicknameId(contact.id);
                            setNicknameDraft(contact.nickname || "");
                          }}
                          className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 ring-1 ring-neutral-200 hover:bg-neutral-50"
                        >
                          Nickname
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(() => removeContact(contact.id))
                          }
                          className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 ring-1 ring-neutral-200 hover:bg-neutral-50"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(() => blockUser(contact.id))
                          }
                          className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-100"
                        >
                          Block
                        </button>
                      </div>
                    </div>

                    {editingNicknameId === contact.id && (
                      <div className="mt-3 flex gap-2">
                        <input
                          type="text"
                          value={nicknameDraft}
                          onChange={(e) => setNicknameDraft(e.target.value)}
                          placeholder="Custom nickname (leave blank to clear)"
                          maxLength={50}
                          className="flex-1 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-900 focus:border-[#6E46FF] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveNickname(contact.id)}
                          className="rounded-full bg-[#6E46FF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5E35F0]"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingNicknameId(null)}
                          className="rounded-full bg-[#F5F5F7] px-3 py-1.5 text-xs text-neutral-600 hover:bg-[#EBEBF0]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )
          ) : tab === "requests" ? (
            <div className="space-y-4">
              <div>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Incoming Requests
                </h3>
                {overview.incomingRequests.length === 0 ? (
                  <p className="text-xs text-neutral-400">
                    No incoming requests.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {overview.incomingRequests.map((reqItem) => (
                      <li
                        key={reqItem.userId}
                        className="flex items-center justify-between rounded-2xl border border-neutral-200/70 bg-[#FAFAFC] p-3"
                      >
                        <p className="text-sm font-medium text-neutral-900">
                          {reqItem.displayName}{" "}
                          <span className="text-xs text-neutral-400">
                            @{reqItem.username}
                          </span>
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(() =>
                                acceptContactRequest(reqItem.userId)
                              )
                            }
                            className="rounded-full bg-[#6E46FF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5E35F0]"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(() =>
                                rejectContactRequest(reqItem.userId)
                              )
                            }
                            className="rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-600 ring-1 ring-neutral-200 hover:bg-neutral-50"
                          >
                            Reject
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Sent Requests
                </h3>
                {overview.outgoingRequests.length === 0 ? (
                  <p className="text-xs text-neutral-400">No sent requests.</p>
                ) : (
                  <ul className="space-y-2">
                    {overview.outgoingRequests.map((reqItem) => (
                      <li
                        key={reqItem.userId}
                        className="flex items-center justify-between rounded-2xl border border-neutral-200/70 bg-[#FAFAFC] p-3"
                      >
                        <p className="text-sm font-medium text-neutral-900">
                          {reqItem.displayName}{" "}
                          <span className="text-xs text-neutral-400">
                            @{reqItem.username}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(() => removeContact(reqItem.userId))
                          }
                          className="rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-600 ring-1 ring-neutral-200 hover:bg-neutral-50"
                        >
                          Cancel
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : tab === "find" ? (
            <div className="space-y-4">
              <form onSubmit={handleSearch} className="flex gap-2">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by username or display name (min 2 chars)"
                  className="flex-1 rounded-full border border-neutral-200 bg-[#F8F8FA] px-4 py-2 text-sm text-neutral-900 placeholder-neutral-400 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={searching || query.trim().length < 2}
                  className="rounded-full bg-[#6E46FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
                >
                  {searching ? "Searching..." : "Search"}
                </button>
              </form>

              {searchResults.length > 0 && (
                <ul className="space-y-2">
                  {searchResults.map((person) => (
                    <li
                      key={person.id}
                      className="flex items-center justify-between rounded-2xl border border-neutral-200/70 bg-[#FAFAFC] p-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-neutral-900">
                          {person.displayName}
                        </p>
                        <p className="text-xs text-neutral-400">
                          @{person.username}
                        </p>
                      </div>
                      {person.relation === "accepted" ? (
                        <span className="text-xs font-medium text-emerald-600">
                          Contact
                        </span>
                      ) : person.relation === "pending_outgoing" ? (
                        <span className="text-xs text-neutral-400">
                          Requested
                        </span>
                      ) : person.relation === "pending_incoming" ? (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(() =>
                              acceptContactRequest(person.id)
                            )
                          }
                          className="rounded-full bg-[#6E46FF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5E35F0]"
                        >
                          Accept
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSendRequest(person.id)}
                          className="rounded-full bg-[#6E46FF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5E35F0]"
                        >
                          Add Contact
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : overview.blocked.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-400">
              No blocked users.
            </p>
          ) : (
            <ul className="space-y-2">
              {overview.blocked.map((b) => (
                <li
                  key={b.userId}
                  className="flex items-center justify-between rounded-2xl border border-neutral-200/70 bg-[#FAFAFC] p-3"
                >
                  <p className="text-sm font-medium text-neutral-900">
                    {b.displayName}{" "}
                    <span className="text-xs text-neutral-400">
                      @{b.username}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => void runAction(() => unblockUser(b.userId))}
                    className="rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-700 ring-1 ring-neutral-200 hover:bg-neutral-50"
                  >
                    Unblock
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
