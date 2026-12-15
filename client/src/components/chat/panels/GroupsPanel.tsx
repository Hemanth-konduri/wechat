import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Link2,
  Plus,
  Search,
  UsersRound,
} from "lucide-react";
import { ChangeEvent, FormEvent, useState } from "react";
import {
  ApiError,
  createGroupConversation,
  joinGroupByInvite,
} from "../../../lib/api";
import type { ConversationSummary } from "../../../types/messaging";
import type { ContactListItem } from "../ContactList";
import { ConversationRow } from "../ConversationRow";
import { UserAvatar } from "../UserAvatar";

interface GroupsPanelProps {
  currentUserId: string;
  conversations: ConversationSummary[];
  contacts: ContactListItem[];
  lastPreviews: Record<string, string>;
  avatarMap?: Record<string, string>;
  activeConvId: string | null;
  isPreview?: boolean;
  initialMode?: "list" | "create";
  onSelectConversation: (convId: string) => void;
  onGroupCreated: (conv: ConversationSummary) => void;
}

export function GroupsPanel({
  currentUserId,
  conversations,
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
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Create group state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [participantSearch, setParticipantSearch] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [onlyAdminsPost, setOnlyAdminsPost] = useState(false);
  const [groupImagePreview, setGroupImagePreview] = useState<string | null>(
    null
  );

  // Invite token state
  const [inviteToken, setInviteToken] = useState("");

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
    setGroupImagePreview(null);
    setError(null);
  };

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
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
      });
      onGroupCreated(res.conversation);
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
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#1D1D22]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="text-[20px] font-semibold text-[#1D1D22]">
            Join via Invite
          </h2>
        </div>

        <form onSubmit={handleJoinInvite} className="space-y-4 px-5 pt-2">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#60606A]">
              Group invite token or link
            </label>
            <input
              type="text"
              value={inviteToken}
              onChange={(e) => setInviteToken(e.target.value)}
              placeholder="Paste invite token..."
              className="h-[44px] w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] focus:border-[#8B5CF6] focus:bg-white focus:outline-none"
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
            className="w-full rounded-full bg-[#8B5CF6] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#7C4DFF] disabled:opacity-50"
          >
            {submitting ? "Joining..." : "Join Group"}
          </button>
        </form>
      </div>
    );
  }

  if (mode === "create") {
    const filteredContacts = contacts.filter((c) => {
      const q = participantSearch.trim().toLowerCase();
      if (!q) return true;
      const label = (c.nickname || c.displayName || c.username).toLowerCase();
      return label.includes(q) || c.username.toLowerCase().includes(q);
    });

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
                  setStep((prev) => (prev - 1) as 1 | 2 | 3 | 4);
                }
              }}
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#1D1D22]"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-[19px] font-semibold text-[#1D1D22]">
                {step === 1
                  ? "Select Participants"
                  : step === 2
                    ? "Group Details"
                    : step === 3
                      ? "Group Image"
                      : "Create Group"}
              </h2>
              <p className="text-[11.5px] text-[#85858F]">Step {step} of 4</p>
            </div>
          </div>
        </div>

        {/* Step progress bar */}
        <div className="mx-5 mb-3 flex gap-1.5">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              className={`h-1 flex-1 rounded-full transition ${
                s <= step ? "bg-[#8B5CF6]" : "bg-[#ECECEF]"
              }`}
            />
          ))}
        </div>

        {error && (
          <div className="mx-5 mb-3 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}

        {/* Step 1: Select Participants */}
        {step === 1 && (
          <>
            <div className="px-5 pb-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85858F]" />
                <input
                  type="text"
                  value={participantSearch}
                  onChange={(e) => setParticipantSearch(e.target.value)}
                  placeholder="Search contacts..."
                  className="h-[42px] w-full rounded-full bg-[#F5F5F7] pl-10 pr-4 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] focus:outline-none"
                />
              </div>
              {selectedIds.length > 0 && (
                <p className="mt-2 text-[12px] font-medium text-[#7C4DFF]">
                  {selectedIds.length} selected
                </p>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-2 pb-4 thin-scroll">
              {filteredContacts.length === 0 ? (
                <p className="px-4 py-8 text-center text-[13px] text-[#85858F]">
                  No contacts available.
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {filteredContacts.map((contact) => {
                    const isSelected = selectedIds.includes(contact.id);
                    const label =
                      contact.nickname ||
                      contact.displayName ||
                      contact.username;
                    return (
                      <li key={contact.id}>
                        <button
                          type="button"
                          onClick={() => toggleMember(contact.id)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                            isSelected ? "bg-[#F1EBFF]" : "hover:bg-[#F5F5F7]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <UserAvatar
                              seed={contact.id}
                              name={label}
                              avatarBlobId={contact.avatarBlobId}
                              avatarUrl={avatarMap[contact.id]}
                              size="lg"
                              statusBorderClass="border-white"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-[14.5px] font-semibold text-[#1D1D22]">
                                {label}
                              </p>
                              <p className="truncate text-[12px] text-[#85858F]">
                                @{contact.username}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-full border transition ${
                              isSelected
                                ? "border-[#8B5CF6] bg-[#8B5CF6] text-white"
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

            <div className="border-t border-[#ECECEF] p-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#8B5CF6] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#7C4DFF]"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </>
        )}

        {/* Step 2: Group Name & Description */}
        {step === 2 && (
          <div className="flex flex-1 flex-col justify-between p-5">
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-[#60606A]">
                  Group name *
                </label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Enter group name..."
                  className="h-[44px] w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 text-[14px] text-[#1D1D22] placeholder-[#85858F] focus:border-[#8B5CF6] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-[#60606A]">
                  Description (optional)
                </label>
                <textarea
                  rows={3}
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="What is this group about?"
                  className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] focus:border-[#8B5CF6] focus:bg-white focus:outline-none"
                />
              </div>

              <label className="flex items-center justify-between rounded-xl border border-[#ECECEF] px-3.5 py-3">
                <span className="text-[13px] font-medium text-[#1D1D22]">
                  Only admins can post
                </span>
                <input
                  type="checkbox"
                  checked={onlyAdminsPost}
                  onChange={(e) => setOnlyAdminsPost(e.target.checked)}
                  className="h-4 w-4 accent-[#8B5CF6]"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={!groupName.trim()}
              onClick={() => setStep(3)}
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#8B5CF6] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#7C4DFF] disabled:opacity-50"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Step 3: Upload Group Image */}
        {step === 3 && (
          <div className="flex flex-1 flex-col justify-between p-5">
            <div className="flex flex-col items-center py-6 text-center">
              <label className="group relative flex h-28 w-28 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-[#F1EBFF] text-[#7C4DFF] transition hover:bg-[#E7DCFF]">
                {groupImagePreview ? (
                  <img
                    src={groupImagePreview}
                    alt="Group preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Camera className="h-8 w-8" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>
              <p className="mt-3 text-[13.5px] font-medium text-[#1D1D22]">
                {groupImagePreview
                  ? "Tap to change group photo"
                  : "Upload a group image (optional)"}
              </p>
              <p className="mt-1 text-[12px] text-[#85858F]">
                You can skip this step and set it later.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setStep(4)}
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#8B5CF6] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#7C4DFF]"
            >
              <span>Review &amp; Create</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Step 4: Confirm & Create */}
        {step === 4 && (
          <div className="flex flex-1 flex-col justify-between p-5">
            <div className="space-y-4">
              <div className="flex items-center gap-3.5 rounded-2xl bg-[#F5F5F7] p-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F1EBFF] text-[#7C4DFF]">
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
                  <p className="truncate text-[16px] font-semibold text-[#1D1D22]">
                    {groupName}
                  </p>
                  <p className="text-[12.5px] text-[#85858F]">
                    {selectedIds.length} participant
                    {selectedIds.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              {groupDesc.trim() && (
                <div className="rounded-xl border border-[#ECECEF] p-3.5">
                  <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                    Description
                  </p>
                  <p className="mt-1 text-[13px] text-[#1D1D22]">{groupDesc}</p>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCreateGroup()}
              className="w-full rounded-full bg-[#8B5CF6] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#7C4DFF] disabled:opacity-50"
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
        <h2 className="text-[23px] font-semibold tracking-tight text-[#1D1D22]">
          Groups
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMode("invite")}
            aria-label="Join group via invite"
            title="Join via invite"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#7C4DFF]"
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
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#7C4DFF]"
          >
            <Plus className="h-[20px] w-[20px]" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-5 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85858F]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search groups"
            className="h-[44px] w-full rounded-full border border-transparent bg-[#F5F5F7] pl-10 pr-4 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] transition focus:border-[#8B5CF6]/40 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Groups List */}
      <div className="flex-1 overflow-y-auto pb-4 thin-scroll">
        {groups.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-[14px] font-medium text-[#60606A]">
              No groups yet
            </p>
            <button
              type="button"
              onClick={() => {
                setMode("create");
                setStep(1);
              }}
              className="mt-2 text-[13px] font-medium text-[#7C4DFF] hover:underline"
            >
              Create a new group
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {administeredGroups.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                  Administered by you
                </h3>
                <ul className="space-y-0.5">
                  {administeredGroups.map((conv) => (
                    <ConversationRow
                      key={conv.id}
                      conversation={conv}
                      currentUserId={currentUserId}
                      title={conv.group?.name || "Untitled Group"}
                      preview={lastPreviews[conv.id] || `${conv.members.length} members`}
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
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                  Joined Groups
                </h3>
                <ul className="space-y-0.5">
                  {joinedGroups.map((conv) => (
                    <ConversationRow
                      key={conv.id}
                      conversation={conv}
                      currentUserId={currentUserId}
                      title={conv.group?.name || "Untitled Group"}
                      preview={lastPreviews[conv.id] || `${conv.members.length} members`}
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
