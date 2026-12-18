import { iconBytes } from "../../../lib/iconUpload";
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Link2,
  Plus,
  Search,
  UsersRound,
  X,
} from "lucide-react";
import { ChangeEvent, FormEvent, useMemo, useState } from "react";
import {
  ApiError,
  createGroupConversation,
  joinGroupByInvite,
  updateGroupInfo,
  uploadEncryptedMedia,
} from "../../../lib/api";
import { toBase64 } from "../../../lib/encoding";
import type { ConversationSummary } from "../../../types/messaging";
import type { ContactListItem } from "../ContactList";
import { ConversationRow } from "../ConversationRow";
import { PanelRowSkeletons } from "../LoadingSkeletons";
import { UserAvatar } from "../UserAvatar";

interface GroupsPanelProps {
  currentUserId: string;
  conversations: ConversationSummary[];
  loading?: boolean;
  contacts: ContactListItem[];
  lastPreviews: Record<string, string>;
  avatarMap?: Record<string, string>;
  activeConvId: string | null;
  isPreview?: boolean;
  initialMode?: "list" | "create";
  onSelectConversation: (convId: string) => void;
  onGroupCreated: (conv: ConversationSummary) => void;
}

interface SelectablePerson {
  id: string;
  username: string;
  displayName: string;
  avatarBlobId: string | null;
}

export function GroupsPanel({
  currentUserId,
  conversations,
  loading = false,
  contacts,
  lastPreviews,
  avatarMap = {},
  activeConvId,
  isPreview = false,
  initialMode = "list",
  onSelectConversation,
  onGroupCreated,
}: GroupsPanelProps) {
  const [mode, setMode] = useState<"list" | "create" | "invite">(initialMode);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Create group state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [participantSearch, setParticipantSearch] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [onlyAdminsPost, setOnlyAdminsPost] = useState(false);
  const [onlyAdminsEdit, setOnlyAdminsEdit] = useState(true);
  const [groupImageFile, setGroupImageFile] = useState<File | null>(null);
  const [groupImagePreview, setGroupImagePreview] = useState<string | null>(
    null
  );

  // Invite token state
  const [inviteToken, setInviteToken] = useState("");

  // Alphabetically sorted list of contacts + people you are already chatting with
  const availablePeople = useMemo<SelectablePerson[]>(() => {
    const byId = new Map<string, SelectablePerson>();

    for (const c of contacts) {
      if (c.id === currentUserId) continue;
      byId.set(c.id, {
        id: c.id,
        username: c.username,
        displayName: c.nickname || c.displayName || c.username,
        avatarBlobId: c.avatarBlobId,
      });
    }

    for (const conv of conversations) {
      if (conv.type !== "direct" || !conv.peer) continue;
      if (conv.peer.id === currentUserId) continue;
      if (!byId.has(conv.peer.id)) {
        byId.set(conv.peer.id, {
          id: conv.peer.id,
          username: conv.peer.username,
          displayName:
            conv.peer.nickname || conv.peer.displayName || conv.peer.username,
          avatarBlobId: conv.peer.avatarBlobId,
        });
      }
    }

    return Array.from(byId.values()).sort((a, b) =>
      a.displayName.toLowerCase().localeCompare(b.displayName.toLowerCase())
    );
  }, [contacts, conversations, currentUserId]);

  const groups = conversations.filter((c) => {
    if (c.type !== "group") return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const title = (c.group?.name || "Untitled Group").toLowerCase();
    return title.includes(q);
  });

  const administeredGroups = groups.filter(
    (g) => g.membership.role === "owner" || g.membership.role === "admin"
  );
  const joinedGroups = groups.filter(
    (g) => g.membership.role !== "owner" && g.membership.role !== "admin"
  );

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const resetCreateFlow = () => {
    setMode("list");
    setStep(1);
    setSelectedIds([]);
    setParticipantSearch("");
    setGroupName("");
    setGroupDesc("");
    setOnlyAdminsPost(false);
    setOnlyAdminsEdit(true);
    setGroupImageFile(null);
    setGroupImagePreview(null);
    setError(null);
  };

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    setGroupImageFile(file);
    setGroupImagePreview(URL.createObjectURL(file));
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim() || isPreview) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await createGroupConversation({
        name: groupName.trim(),
        description: groupDesc.trim() || null,
        memberIds: selectedIds,
        onlyAdminsPost,
        onlyAdminsEdit,
      });

      let finalConv = res.conversation;
      if (groupImageFile) {
        try {
          const bytes = await iconBytes(groupImageFile);
          const digest = await crypto.subtle.digest("SHA-256", bytes);
          const uploaded = await uploadEncryptedMedia(bytes, toBase64(digest));
          const updated = await updateGroupInfo(res.conversation.id, {
            iconBlobId: uploaded.id,
          });
          finalConv = updated.conversation;
        } catch {
          // Group was created; continue even if optional icon upload fails
        }
      }

      onGroupCreated(finalConv);
      resetCreateFlow();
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
    if (!inviteToken.trim() || isPreview) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await joinGroupByInvite(inviteToken.trim());
      onGroupCreated(res.conversation);
      setInviteToken("");
      setMode("list");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to join group");
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === "invite") {
    return (
      <div className="flex h-full flex-col bg-white">
        <div className="flex items-center gap-2 px-4 pb-3 pt-5">
          <button
            type="button"
            onClick={() => {
              setMode("list");
              setError(null);
            }}
            aria-label="Back to groups"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="text-[20px] font-semibold text-[#203C39]">
            Join via Invite
          </h2>
        </div>

        <form onSubmit={handleJoinInvite} className="space-y-4 px-5 pt-2">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#496762]">
              Group invite token or link
            </label>
            <input
              type="text"
              value={inviteToken}
              onChange={(e) => setInviteToken(e.target.value)}
              placeholder="Paste invite token..."
              className="h-[44px] w-full rounded-xl border border-[#E5E5EA] bg-[#F2F6F3] px-3.5 text-[13.5px] text-[#203C39] placeholder-[#6D807C] focus:border-[#26756B] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !inviteToken.trim()}
            className="w-full rounded-full bg-[#26756B] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#1A655C] disabled:opacity-50"
          >
            {submitting ? "Joining..." : "Join Group"}
          </button>
        </form>
      </div>
    );
  }

  if (mode === "create") {
    const q = participantSearch.trim().toLowerCase().replace(/^@/, "");
    const filteredPeople = availablePeople.filter((p) => {
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q)
      );
    });
    const selectedPeople = availablePeople.filter((p) =>
      selectedIds.includes(p.id)
    );

    return (
      <div className="flex h-full flex-col bg-white">
        {/* Step Header */}
        <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                if (step === 1) {
                  resetCreateFlow();
                } else {
                  setStep((prev) => (prev - 1) as 1 | 2 | 3);
                }
              }}
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h2 className="text-[19px] font-semibold text-[#203C39]">
              {step === 1
                ? "Add Group Members"
                : step === 2
                  ? "Group Info & Settings"
                  : "Review & Create"}
            </h2>
          </div>
        </div>

        {error && (
          <div className="mx-5 mb-3 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}

        {/* Step 1: Select Participants (Contacts + Chat Peers, alphabetical, local search only) */}
        {step === 1 && (
          <>
            <div className="px-5 pb-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D807C]" />
                <input
                  type="text"
                  value={participantSearch}
                  onChange={(e) => setParticipantSearch(e.target.value)}
                  placeholder="Search your contacts..."
                  className="h-[42px] w-full rounded-full bg-[#F2F6F3] pl-10 pr-4 text-[13.5px] text-[#203C39] placeholder-[#6D807C] focus:outline-none"
                />
              </div>

              {selectedPeople.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {selectedPeople.map((person) => (
                    <span
                      key={person.id}
                      className="inline-flex items-center gap-1 rounded-full bg-[#DDF1E9] py-1 pl-2.5 pr-1.5 text-[12px] font-medium text-[#1A655C]"
                    >
                      <span className="max-w-[110px] truncate">
                        {person.displayName}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleMember(person.id)}
                        aria-label={`Remove ${person.displayName}`}
                        className="rounded-full p-0.5 hover:bg-[#E2D6FF]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-2 pb-4 thin-scroll">
              {filteredPeople.length === 0 ? (
                <p className="px-4 py-10 text-center text-[13px] text-[#6D807C]">
                  No one found.
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {filteredPeople.map((person) => {
                    const isSelected = selectedIds.includes(person.id);
                    return (
                      <li key={person.id}>
                        <button
                          type="button"
                          onClick={() => toggleMember(person.id)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                            isSelected ? "bg-[#DDF1E9]" : "hover:bg-[#F2F6F3]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <UserAvatar
                              seed={person.id}
                              name={person.displayName}
                              avatarBlobId={person.avatarBlobId}
                              avatarUrl={avatarMap[person.id]}
                              size="lg"
                              statusBorderClass="border-white"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-[14.5px] font-semibold text-[#203C39]">
                                {person.displayName}
                              </p>
                              <p className="truncate text-[12px] text-[#6D807C]">
                                @{person.username}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-full border transition ${
                              isSelected
                                ? "border-[#26756B] bg-[#26756B] text-white"
                                : "border-[#D4D4DC] bg-white"
                            }`}
                          >
                            {isSelected && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="border-t border-[#E7EDE9] p-4">
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => setStep(2)}
                className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#26756B] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#1A655C] disabled:opacity-50"
              >
                <span>
                  Next ({selectedIds.length} selected)
                </span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </>
        )}

        {/* Step 2: Group Image, Name, Bio & Admin Settings */}
        {step === 2 && (
          <div className="flex flex-1 flex-col justify-between overflow-y-auto p-5 thin-scroll">
            <div className="space-y-4">
              <div className="flex flex-col items-center py-2 text-center">
                <label className="group relative flex h-24 w-24 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-[#DDF1E9] text-[#1A655C] transition hover:bg-[#CBE9DE]">
                  {groupImagePreview ? (
                    <img
                      src={groupImagePreview}
                      alt="Group preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Camera className="h-7 w-7" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </label>
                <p className="mt-2 text-[12px] text-[#6D807C]">
                  {groupImagePreview
                    ? "Tap to change group photo"
                    : "Add group photo (optional)"}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-[#496762]">
                  Group name *
                </label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Enter group name..."
                  className="h-[44px] w-full rounded-xl border border-[#E5E5EA] bg-[#F2F6F3] px-3.5 text-[14px] text-[#203C39] placeholder-[#6D807C] focus:border-[#26756B] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-[#496762]">
                  Bio / Description (optional)
                </label>
                <textarea
                  rows={2}
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="Add a short bio for this group..."
                  className="w-full rounded-xl border border-[#E5E5EA] bg-[#F2F6F3] p-3 text-[13.5px] text-[#203C39] placeholder-[#6D807C] focus:border-[#26756B] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
                  Admin Settings
                </p>
                <label className="flex items-center justify-between rounded-xl border border-[#E7EDE9] px-3.5 py-2.5">
                  <span className="text-[13px] font-medium text-[#203C39]">
                    Only admins can send messages
                  </span>
                  <input
                    type="checkbox"
                    checked={onlyAdminsPost}
                    onChange={(e) => setOnlyAdminsPost(e.target.checked)}
                    className="h-4 w-4 accent-[#26756B]"
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-[#E7EDE9] px-3.5 py-2.5">
                  <span className="text-[13px] font-medium text-[#203C39]">
                    Only admins can edit group info
                  </span>
                  <input
                    type="checkbox"
                    checked={onlyAdminsEdit}
                    onChange={(e) => setOnlyAdminsEdit(e.target.checked)}
                    className="h-4 w-4 accent-[#26756B]"
                  />
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={!groupName.trim()}
              onClick={() => setStep(3)}
              className="mt-4 flex w-full shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#26756B] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#1A655C] disabled:opacity-50"
            >
              <span>Review</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Step 3: Review & Create */}
        {step === 3 && (
          <div className="flex flex-1 flex-col justify-between overflow-y-auto p-5 thin-scroll">
            <div className="space-y-4">
              <div className="flex items-center gap-3.5 rounded-2xl bg-[#F2F6F3] p-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#DDF1E9] text-[#1A655C]">
                  {groupImagePreview ? (
                    <img
                      src={groupImagePreview}
                      alt={groupName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <UsersRound className="h-6 w-6" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[16px] font-semibold text-[#203C39]">
                    {groupName}
                  </p>
                  <p className="text-[12.5px] text-[#6D807C]">
                    {selectedPeople.length + 1} members (including you)
                  </p>
                </div>
              </div>

              {groupDesc.trim() && (
                <div className="rounded-xl border border-[#E7EDE9] p-3.5">
                  <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
                    Bio
                  </p>
                  <p className="mt-1 text-[13px] text-[#203C39]">{groupDesc}</p>
                </div>
              )}

              <div className="rounded-xl border border-[#E7EDE9] p-3.5 space-y-1.5 text-[12.5px]">
                <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
                  Admin Settings
                </p>
                <p className="text-[#203C39]">
                  • Send messages:{" "}
                  <span className="font-medium text-[#1A655C]">
                    {onlyAdminsPost ? "Admins only" : "All members"}
                  </span>
                </p>
                <p className="text-[#203C39]">
                  • Edit group info:{" "}
                  <span className="font-medium text-[#1A655C]">
                    {onlyAdminsEdit ? "Admins only" : "All members"}
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-[#E7EDE9] p-3.5">
                <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
                  Members ({selectedPeople.length})
                </p>
                <ul className="space-y-2 max-h-40 overflow-y-auto thin-scroll">
                  {selectedPeople.map((person) => (
                    <li
                      key={person.id}
                      className="flex items-center gap-2.5 text-[13px] text-[#203C39]"
                    >
                      <UserAvatar
                        seed={person.id}
                        name={person.displayName}
                        avatarBlobId={person.avatarBlobId}
                        avatarUrl={avatarMap[person.id]}
                        size="xs"
                        statusBorderClass="border-white"
                      />
                      <span className="truncate font-medium">
                        {person.displayName}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCreateGroup()}
              className="mt-4 w-full shrink-0 rounded-full bg-[#26756B] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#1A655C] disabled:opacity-50"
            >
              {submitting ? "Creating Group..." : "Create Group"}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-5 pb-3 pt-5">
        <h2 className="text-[23px] font-semibold tracking-tight text-[#203C39]">
          Groups
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMode("invite")}
            aria-label="Join group via invite"
            title="Join via invite"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#1A655C]"
          >
            <Link2 className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("create");
              setStep(1);
            }}
            aria-label="Create new group"
            title="Create new group"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#1A655C]"
          >
            <Plus className="h-[20px] w-[20px]" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-5 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D807C]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search groups"
            className="h-[44px] w-full rounded-full border border-transparent bg-[#F2F6F3] pl-10 pr-4 text-[13.5px] text-[#203C39] placeholder-[#6D807C] transition focus:border-[#26756B]/40 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Groups List */}
      <div className="flex-1 overflow-y-auto pb-4 thin-scroll">
        {loading && groups.length === 0 ? (
          <PanelRowSkeletons count={5} />
        ) : groups.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-[14px] font-medium text-[#496762]">
              No groups yet
            </p>
            <button
              type="button"
              onClick={() => {
                setMode("create");
                setStep(1);
              }}
              className="mt-2 text-[13px] font-medium text-[#1A655C] hover:underline"
            >
              Create a new group
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {administeredGroups.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
                  Administered by you
                </h3>
                <ul className="space-y-0.5">
                  {administeredGroups.map((conv) => (
                    <ConversationRow
                      key={conv.id}
                      conversation={conv}
                      currentUserId={currentUserId}
                      title={conv.group?.name || "Untitled Group"}
                      preview={
                        lastPreviews[conv.id] ||
                        `${conv.members.length} members`
                      }
                      avatarUrl={avatarMap[conv.id]}
                      selected={conv.id === activeConvId}
                      onSelect={() => onSelectConversation(conv.id)}
                    />
                  ))}
                </ul>
              </section>
            )}

            {joinedGroups.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
                  Joined Groups
                </h3>
                <ul className="space-y-0.5">
                  {joinedGroups.map((conv) => (
                    <ConversationRow
                      key={conv.id}
                      conversation={conv}
                      currentUserId={currentUserId}
                      title={conv.group?.name || "Untitled Group"}
                      preview={
                        lastPreviews[conv.id] ||
                        `${conv.members.length} members`
                      }
                      avatarUrl={avatarMap[conv.id]}
                      selected={conv.id === activeConvId}
                      onSelect={() => onSelectConversation(conv.id)}
                    />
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
