import { FormEvent, useEffect, useState } from "react";
import {
  ApiError,
  createGroupConversation,
  createOrOpenDirectConversation,
  fetchContactsOverview,
  joinGroupByInvite,
} from "../lib/api";
import type { ConversationSummary } from "../types/messaging";
import type { ContactEntry } from "../types/social";

interface NewChatModalProps {
  onClose: () => void;
  onCreated: (conversation: ConversationSummary) => void;
}

type NewChatTab = "direct" | "group" | "invite";

export function NewChatModal({ onClose, onCreated }: NewChatModalProps) {
  const [tab, setTab] = useState<NewChatTab>("direct");
  const [contacts, setContacts] = useState<ContactEntry[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [directUsername, setDirectUsername] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [onlyAdminsPost, setOnlyAdminsPost] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inviteToken, setInviteToken] = useState("");

  useEffect(() => {
    let active = true;
    fetchContactsOverview()
      .then((res) => {
        if (active) setContacts(res.contacts);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingContacts(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleStartDirect = async (target: {
    targetUserId?: string;
    username?: string;
  }) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await createOrOpenDirectConversation(target);
      onCreated(res.conversation);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to start direct chat"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await createGroupConversation({
        name: groupName.trim(),
        description: groupDesc.trim() || null,
        memberIds: selectedIds,
        onlyAdminsPost,
      });
      onCreated(res.conversation);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to create group"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteToken.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await joinGroupByInvite(inviteToken.trim());
      onCreated(res.conversation);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to join group"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-3xl border border-neutral-200/80 bg-white p-6 text-neutral-900 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-neutral-900">
            New Conversation
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-medium text-neutral-600 hover:bg-[#EBEBF0] hover:text-neutral-900"
          >
            Close
          </button>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-1 rounded-full bg-[#F5F5F7] p-1">
          {(
            [
              ["direct", "Direct Chat"],
              ["group", "New Group"],
              ["invite", "Join Invite"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setError(null);
              }}
              className={`rounded-full py-2 text-xs font-semibold transition ${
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

        {tab === "direct" ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!directUsername.trim()) return;
                void handleStartDirect({
                  username: directUsername
                    .trim()
                    .toLowerCase()
                    .replace(/^@/, ""),
                });
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={directUsername}
                onChange={(e) => setDirectUsername(e.target.value)}
                placeholder="Start by username (e.g. alex.99)"
                className="flex-1 rounded-full border border-neutral-200 bg-[#F8F8FA] px-4 py-2 text-sm text-neutral-900 placeholder-neutral-400 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting || !directUsername.trim()}
                className="rounded-full bg-[#6E46FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
              >
                Chat
              </button>
            </form>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                Or Pick a Contact
              </p>
              {loadingContacts ? (
                <p className="text-xs text-neutral-400">Loading contacts...</p>
              ) : contacts.length === 0 ? (
                <p className="text-xs text-neutral-400">
                  No contacts yet. You can still start a chat by username above.
                </p>
              ) : (
                <ul className="max-h-56 space-y-1.5 overflow-y-auto">
                  {contacts.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void handleStartDirect({ targetUserId: c.id })
                        }
                        className="flex w-full items-center justify-between rounded-2xl border border-neutral-200/70 bg-[#FAFAFC] px-3.5 py-2.5 text-left transition hover:border-[#6E46FF]/40 hover:bg-[#F7F5FF]"
                      >
                        <div>
                          <p className="text-sm font-semibold text-neutral-900">
                            {c.nickname || c.displayName}
                          </p>
                          <p className="text-xs text-neutral-400">
                            @{c.username}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#6E46FF]">
                          Open →
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : tab === "group" ? (
          <form onSubmit={handleCreateGroup} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-600">
                Group Name
              </label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                maxLength={60}
                required
                placeholder="e.g. Project Team"
                className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-600">
                Description (optional)
              </label>
              <input
                type="text"
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                maxLength={500}
                placeholder="What is this group about?"
                className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[#F5F5F7] px-4 py-2.5 text-xs font-medium text-neutral-700">
              <span>Only admins can send messages</span>
              <input
                type="checkbox"
                checked={onlyAdminsPost}
                onChange={(e) => setOnlyAdminsPost(e.target.checked)}
                className="h-4 w-4 accent-[#6E46FF]"
              />
            </label>

            <div>
              <p className="mb-1.5 text-xs font-medium text-neutral-600">
                Add Members ({selectedIds.length} selected)
              </p>
              {contacts.length === 0 ? (
                <p className="text-xs text-neutral-400">
                  No contacts available to add yet.
                </p>
              ) : (
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-2xl border border-neutral-200 bg-[#FAFAFC] p-2">
                  {contacts.map((c) => (
                    <li key={c.id}>
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-xs text-neutral-800 hover:bg-white">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(c.id)}
                          onChange={() => toggleMember(c.id)}
                          className="h-3.5 w-3.5 accent-[#6E46FF]"
                        />
                        <span>
                          {c.nickname || c.displayName}{" "}
                          <span className="text-neutral-400">
                            @{c.username}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !groupName.trim()}
              className="w-full rounded-full bg-[#6E46FF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Create Group"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoinInvite} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                Group Invite Token
              </label>
              <input
                type="text"
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                required
                placeholder="Paste invite token"
                className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !inviteToken.trim()}
              className="w-full rounded-full bg-[#6E46FF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
            >
              {submitting ? "Joining..." : "Join Group"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
