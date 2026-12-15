import {
  Check,
  ChevronLeft,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  acceptContactRequest,
  ApiError,
  fetchContactsOverview,
  rejectContactRequest,
  searchUsers,
  sendContactRequest,
} from "../../../lib/api";
import type {
  ContactsOverviewResponse,
  UserSearchResult,
} from "../../../types/social";
import type { ContactListItem } from "../ContactList";
import { UserAvatar } from "../UserAvatar";

interface ContactsPanelProps {
  contacts: ContactListItem[];
  avatarMap?: Record<string, string>;
  isPreview?: boolean;
  onSelectContact: (contact: ContactListItem) => void;
  onContactsUpdated?: (contacts: ContactListItem[]) => void;
}

export function ContactsPanel({
  contacts,
  avatarMap = {},
  isPreview = false,
  onSelectContact,
  onContactsUpdated,
}: ContactsPanelProps) {
  const [subView, setSubView] = useState<"list" | "add">("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [overview, setOverview] = useState<ContactsOverviewResponse>({
    contacts: [],
    incomingRequests: [],
    outgoingRequests: [],
    blocked: [],
  });
  const [loading, setLoading] = useState(!isPreview);
  const [error, setError] = useState<string | null>(null);

  // Add contact state
  const [addQuery, setAddQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const loadOverview = useCallback(async () => {
    if (isPreview) return;
    try {
      const data = await fetchContactsOverview();
      setOverview(data);
      onContactsUpdated?.(data.contacts);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load contacts"
      );
    } finally {
      setLoading(false);
    }
  }, [isPreview, onContactsUpdated]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const effectiveContacts =
    overview.contacts.length > 0 ? overview.contacts : contacts;

  const groupedContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = effectiveContacts.filter((c) => {
      if (!q) return true;
      const label = (c.nickname || c.displayName || c.username).toLowerCase();
      return label.includes(q) || c.username.toLowerCase().includes(q);
    });

    const sorted = [...filtered].sort((a, b) => {
      const nameA = (a.nickname || a.displayName || a.username).toLowerCase();
      const nameB = (b.nickname || b.displayName || b.username).toLowerCase();
      return nameA.localeCompare(nameB);
    });

    const groups: Array<{ letter: string; items: ContactListItem[] }> = [];
    for (const item of sorted) {
      const label = (
        item.nickname ||
        item.displayName ||
        item.username
      ).trim();
      const first = label.charAt(0).toUpperCase();
      const letter = /[A-Z]/.test(first) ? first : "#";
      const last = groups[groups.length - 1];
      if (last && last.letter === letter) {
        last.items.push(item);
      } else {
        groups.push({ letter, items: [item] });
      }
    }
    return groups;
  }, [effectiveContacts, searchQuery]);

  const handleSearchUsers = async (e: FormEvent) => {
    e.preventDefault();
    if (addQuery.trim().length < 2 || isPreview) return;
    setSearching(true);
    setError(null);
    try {
      const res = await searchUsers(addQuery.trim());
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

  const handleAccept = async (userId: string) => {
    try {
      await acceptContactRequest(userId);
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to accept");
    }
  };

  const handleReject = async (userId: string) => {
    try {
      await rejectContactRequest(userId);
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to decline");
    }
  };

  if (subView === "add") {
    return (
      <div className="flex h-full flex-col bg-white">
        <div className="flex items-center gap-2 px-4 pb-3 pt-5">
          <button
            type="button"
            onClick={() => {
              setSubView("list");
              setError(null);
            }}
            aria-label="Back to contacts"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#1D1D22]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="text-[20px] font-semibold text-[#1D1D22]">
            Add Contact
          </h2>
        </div>

        <form onSubmit={handleSearchUsers} className="px-5 pb-3">
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85858F]" />
              <input
                type="text"
                value={addQuery}
                onChange={(e) => setAddQuery(e.target.value)}
                placeholder="Search by username or name..."
                className="h-[44px] w-full rounded-full border border-transparent bg-[#F5F5F7] pl-10 pr-4 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] transition focus:border-[#8B5CF6]/40 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching || addQuery.trim().length < 2}
              className="h-[44px] shrink-0 rounded-full bg-[#8B5CF6] px-4 text-[13px] font-medium text-white transition hover:bg-[#7C4DFF] disabled:opacity-50"
            >
              {searching ? "..." : "Find"}
            </button>
          </div>
        </form>

        {error && (
          <div className="mx-5 mb-3 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-3 pb-4 thin-scroll">
          {searchResults.length === 0 ? (
            <p className="px-4 py-10 text-center text-[13px] text-[#85858F]">
              Enter at least 2 characters to search for users.
            </p>
          ) : (
            <ul className="space-y-1">
              {searchResults.map((u) => (
                <li
                  key={u.id}
                  className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 hover:bg-[#F5F5F7]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      seed={u.id}
                      name={u.displayName}
                      size="lg"
                      statusBorderClass="border-white"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#1D1D22]">
                        {u.displayName}
                      </p>
                      <p className="truncate text-[12.5px] text-[#85858F]">
                        @{u.username}
                      </p>
                    </div>
                  </div>

                  {u.relation === "accepted" ? (
                    <span className="rounded-full bg-[#F1EBFF] px-3 py-1 text-[11.5px] font-medium text-[#7C4DFF]">
                      Contact
                    </span>
                  ) : u.relation === "pending_outgoing" ? (
                    <span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-[11.5px] font-medium text-[#85858F]">
                      Sent
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSendRequest(u.id)}
                      className="rounded-full bg-[#8B5CF6] px-3.5 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#7C4DFF]"
                    >
                      Add
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between gap-2 px-5 pb-3 pt-5">
        <h2 className="text-[23px] font-semibold tracking-tight text-[#1D1D22]">
          Contacts
        </h2>
        <button
          type="button"
          onClick={() => setSubView("add")}
          aria-label="Add contact"
          title="Add contact"
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#7C4DFF]"
        >
          <UserPlus className="h-[19px] w-[19px]" strokeWidth={1.9} />
        </button>
      </div>

      <div className="px-5 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85858F]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search contacts"
            className="h-[44px] w-full rounded-full border border-transparent bg-[#F5F5F7] pl-10 pr-4 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] transition focus:border-[#8B5CF6]/40 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="mx-5 mb-2 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto pb-4 thin-scroll">
        {/* Incoming Requests */}
        {overview.incomingRequests.length > 0 && (
          <section className="mb-3">
            <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#7C4DFF]">
              Contact Requests ({overview.incomingRequests.length})
            </h3>
            <ul className="space-y-0.5 px-2">
              {overview.incomingRequests.map((req) => (
                <li
                  key={req.userId}
                  className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 hover:bg-[#F5F5F7]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      seed={req.userId}
                      name={req.displayName}
                      size="lg"
                      statusBorderClass="border-white"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#1D1D22]">
                        {req.displayName}
                      </p>
                      <p className="truncate text-[12px] text-[#85858F]">
                        @{req.username}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleAccept(req.userId)}
                      aria-label="Accept request"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F1EBFF] text-[#7C4DFF] hover:bg-[#8B5CF6] hover:text-white"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReject(req.userId)}
                      aria-label="Decline request"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F5F7] text-[#60606A] hover:bg-rose-50 hover:text-rose-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {loading && effectiveContacts.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] text-[#85858F]">
            Loading contacts...
          </p>
        ) : groupedContacts.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-[14px] font-medium text-[#60606A]">
              No contacts found
            </p>
            <button
              type="button"
              onClick={() => setSubView("add")}
              className="mt-2 text-[13px] font-medium text-[#7C4DFF] hover:underline"
            >
              Add a contact
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {groupedContacts.map((group) => (
              <section key={group.letter}>
                <h3 className="px-5 py-1 text-[12px] font-semibold text-[#7C4DFF]">
                  {group.letter}
                </h3>
                <ul className="space-y-0.5">
                  {group.items.map((contact) => {
                    const label =
                      contact.nickname ||
                      contact.displayName ||
                      contact.username;
                    return (
                      <li key={contact.id}>
                        <button
                          type="button"
                          onClick={() => onSelectContact(contact)}
                          className="mx-2 flex min-h-[68px] w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F5F5F7]"
                        >
                          <UserAvatar
                            seed={contact.id}
                            name={label}
                            avatarBlobId={contact.avatarBlobId}
                            avatarUrl={avatarMap[contact.id]}
                            size="xl"
                            isOnline={contact.isOnline}
                            statusBorderClass="border-white"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[15px] font-semibold text-[#1D1D22]">
                              {label}
                            </p>
                            <p className="truncate text-[13px] text-[#85858F]">
                              {contact.isOnline
                                ? "Online"
                                : contact.about || `@${contact.username}`}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
