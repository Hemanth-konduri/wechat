import { ChevronDown, Plus } from "lucide-react";
import { useState } from "react";
import type { ConversationMember } from "../../types/messaging";
import { UserAvatar } from "./UserAvatar";

interface GroupMembersProps {
  members: ConversationMember[];
  canAddMember: boolean;
  avatarMap?: Record<string, string>;
  presenceMap?: Record<string, { isOnline: boolean; subtitle?: string }>;
  onAddMember: () => void;
}

export function GroupMembers({
  members,
  canAddMember,
  avatarMap = {},
  presenceMap = {},
  onAddMember,
}: GroupMembersProps) {
  const [expanded, setExpanded] = useState(true);

  return (
    <section className="space-y-3">
      <button
        type="button"
        onClick={() => setExpanded((p) => !p)}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="text-[14px] font-semibold text-[#203C39]">
          Members{" "}
          <span className="ml-1 text-[12px] font-normal text-[#6D807C]">
            ({members.length})
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#6D807C] transition-transform duration-150 ${
            expanded ? "rotate-0" : "-rotate-90"
          }`}
        />
      </button>

      {expanded && (
        <div className="space-y-3">
          {canAddMember && (
            <button
              type="button"
              onClick={onAddMember}
              className="flex w-full items-center gap-3 rounded-xl px-1 py-1 text-left transition hover:bg-white/70"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#DDF1E9] text-[#1A655C]">
                <Plus className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <span className="text-[13.5px] font-medium text-[#1A655C]">
                Add member
              </span>
            </button>
          )}

          <ul className="space-y-2.5">
            {members.map((member) => {
              const presence = presenceMap[member.userId];
              const roleLabel =
                member.role === "owner"
                  ? "Group leader"
                  : member.role === "admin"
                    ? "Admin"
                    : null;

              return (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-2.5 px-1"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      seed={member.userId}
                      name={member.displayName}
                      avatarBlobId={member.avatarBlobId}
                      avatarUrl={avatarMap[member.userId]}
                      size="sm"
                      isOnline={Boolean(presence?.isOnline)}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium text-[#203C39]">
                        {member.displayName}
                      </p>
                      <p className="truncate text-[11.5px] text-[#6D807C]">
                        {presence?.subtitle ||
                          (presence?.isOnline
                            ? "Online"
                            : "last seen recently")}
                      </p>
                    </div>
                  </div>

                  {roleLabel && (
                    <span className="shrink-0 text-[11px] font-medium text-[#A1A1AA]">
                      {roleLabel}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
