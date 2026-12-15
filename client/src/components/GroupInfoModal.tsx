import { FormEvent, useEffect, useState } from "react";
import {
  addGroupMembers,
  ApiError,
  fetchContactsOverview,
  generateGroupInvite,
  removeGroupMember,
  updateConversationMembership,
  updateGroupInfo,
} from "../lib/api";
import type { ConversationSummary } from "../types/messaging";
import type { ContactEntry } from "../types/social";

interface GroupInfoModalProps {
  conversation: ConversationSummary;
  currentUserId: string;
  onClose: () => void;
  onUpdated: (conversation: ConversationSummary) => void;
  onLeftGroup: (conversationId: string) => void;
}

export function GroupInfoModal({
  conversation,
  currentUserId,
  onClose,
  onUpdated,
  onLeftGroup,
}: GroupInfoModalProps) {
  const isAdmin =
    conversation.membership.role === "owner" ||
    conversation.membership.role === "admin";
  const canEdit =
    conversation.type === "group" &&
    (!conversation.group?.onlyAdminsEdit || isAdmin);

  const [name, setName] = useState(conversation.group?.name || "");
  const [description, setDescription] = useState(
    conversation.group?.description || ""
  );
  const [onlyAdminsPost, setOnlyAdminsPost] = useState(
    conversation.group?.onlyAdminsPost || false
  );
  const [onlyAdminsEdit, setOnlyAdminsEdit] = useState(
    conversation.group?.onlyAdminsEdit ?? true
  );
  const [disappearSec, setDisappearSec] = useState<string>(
    conversation.membership.disappearSec
      ? String(conversation.membership.disappearSec)
      : ""
  );

  const [contacts, setContacts] = useState<ContactEntry[]>([]);
  const [selectedAddId, setSelectedAddId] = useState("");
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isAdmin || conversation.type !== "group") return;
    fetchContactsOverview()
      .then((res) => {
        const memberSet = new Set(conversation.members.map((m) => m.userId));
        const available = res.contacts.filter((c) => !memberSet.has(c.id));
        setContacts(available);
        if (available[0]) {
          setSelectedAddId(available[0].id);
        }
      })
      .catch(() => undefined);
  }, [conversation.members, conversation.type, isAdmin]);

  const handleSaveGroup = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await updateGroupInfo(conversation.id, {
        name: name.trim(),
        description: description.trim() || null,
        onlyAdminsPost,
        onlyAdminsEdit,
      });
      onUpdated(res.conversation);
      setStatusMsg("Group details updated.");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to update group"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDisappear = async (nextValue: string) => {
    setDisappearSec(nextValue);
    setError(null);
    try {
      const res = await updateConversationMembership(conversation.id, {
        disappearSec: nextValue ? Number(nextValue) : null,
      });
      onUpdated(res.conversation);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to update timer"
      );
    }
  };

  const handleAddMember = async () => {
    if (!selectedAddId) return;
    setError(null);
    try {
      const res = await addGroupMembers(conversation.id, [selectedAddId]);
      onUpdated(res.conversation);
      if (res.skippedMemberIds.length > 0) {
        setError(
          "User's privacy settings prevented adding them to this group."
        );
      } else {
        setContacts((prev) => prev.filter((c) => c.id !== selectedAddId));
        setSelectedAddId("");
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to add member"
      );
    }
  };

  const handleRemoveOrLeave = async (targetUserId: string) => {
    setError(null);
    try {
      await removeGroupMember(conversation.id, targetUserId);
      if (targetUserId === currentUserId) {
        onLeftGroup(conversation.id);
        onClose();
      } else {
        onUpdated({
          ...conversation,
          members: conversation.members.filter(
            (m) => m.userId !== targetUserId
          ),
          group: conversation.group
            ? {
                ...conversation.group,
                keyEpoch: conversation.group.keyEpoch + 1,
              }
            : null,
        });
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to remove member"
      );
    }
  };

  const handleCreateInvite = async () => {
    setError(null);
    try {
      const res = await generateGroupInvite(conversation.id);
      setInviteToken(res.inviteToken);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to generate invite"
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-3xl border border-neutral-200/80 bg-white p-6 text-neutral-900 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">
              {conversation.type === "group"
                ? conversation.group?.name || "Group Info"
                : "Conversation Settings"}
            </h2>
            {conversation.type === "group" && conversation.group && (
              <p className="text-xs text-neutral-400">
                Key Epoch #{conversation.group.keyEpoch} ·{" "}
                {conversation.members.length} members
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-medium text-neutral-600 hover:bg-[#EBEBF0] hover:text-neutral-900"
          >
            Close
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="mb-3 rounded-2xl bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-700">
            {statusMsg}
          </div>
        )}

        <div className="max-h-96 space-y-5 overflow-y-auto pr-1">
          <div className="flex items-center justify-between rounded-2xl bg-[#F5F5F7] px-4 py-3">
            <span className="text-xs font-medium text-neutral-700">
              Disappearing Messages (your sent messages)
            </span>
            <select
              value={disappearSec}
              onChange={(e) => void handleSaveDisappear(e.target.value)}
              className="rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 focus:outline-none"
            >
              <option value="">Off</option>
              <option value="60">1 minute</option>
              <option value="3600">1 hour</option>
              <option value="86400">24 hours</option>
              <option value="604800">7 days</option>
            </select>
          </div>

          {conversation.type === "group" && (
            <>
              <form onSubmit={handleSaveGroup} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-600">
                    Group Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={!canEdit}
                    maxLength={60}
                    className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-600">
                    Description
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    disabled={!canEdit}
                    maxLength={500}
                    className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900 disabled:opacity-60"
                  />
                </div>

                {isAdmin && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5 text-xs font-medium text-neutral-700">
                      <span>Only admins post</span>
                      <input
                        type="checkbox"
                        checked={onlyAdminsPost}
                        onChange={(e) => setOnlyAdminsPost(e.target.checked)}
                        className="h-4 w-4 accent-[#6E46FF]"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5 text-xs font-medium text-neutral-700">
                      <span>Only admins edit info</span>
                      <input
                        type="checkbox"
                        checked={onlyAdminsEdit}
                        onChange={(e) => setOnlyAdminsEdit(e.target.checked)}
                        className="h-4 w-4 accent-[#6E46FF]"
                      />
                    </label>
                  </div>
                )}

                {canEdit && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-full bg-[#6E46FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save Group Info"}
                  </button>
                )}
              </form>

              {isAdmin && (
                <div className="space-y-3 border-t border-neutral-100 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                      Invite Token
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCreateInvite()}
                      className="rounded-full bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-[#EBEBF0]"
                    >
                      Generate Invite Token
                    </button>
                  </div>
                  {inviteToken && (
                    <div className="rounded-2xl bg-[#F2EEFF] p-3 font-mono text-xs break-all text-[#4B2CE0]">
                      {inviteToken}
                    </div>
                  )}

                  {contacts.length > 0 && (
                    <div className="flex gap-2">
                      <select
                        value={selectedAddId}
                        onChange={(e) => setSelectedAddId(e.target.value)}
                        className="flex-1 rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3 py-1.5 text-xs text-neutral-900"
                      >
                        {contacts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nickname || c.displayName} (@{c.username})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleAddMember()}
                        className="rounded-full bg-[#6E46FF] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#5E35F0]"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2 border-t border-neutral-100 pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Members
                </p>
                <ul className="space-y-1.5">
                  {conversation.members.map((m) => (
                    <li
                      key={m.userId}
                      className="flex items-center justify-between rounded-2xl bg-[#FAFAFC] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-neutral-900">
                          {m.displayName}
                        </span>{" "}
                        <span className="text-neutral-400">@{m.username}</span>{" "}
                        <span className="ml-1 rounded-full bg-[#F2EEFF] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#6E46FF]">
                          {m.role}
                        </span>
                      </div>

                      {m.userId === currentUserId ? (
                        <button
                          type="button"
                          onClick={() => void handleRemoveOrLeave(m.userId)}
                          className="font-medium text-rose-600 hover:text-rose-700"
                        >
                          Leave
                        </button>
                      ) : isAdmin && m.role !== "owner" ? (
                        <button
                          type="button"
                          onClick={() => void handleRemoveOrLeave(m.userId)}
                          className="font-medium text-rose-600 hover:text-rose-700"
                        >
                          Remove
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
