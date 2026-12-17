import { ImagePlus, Mic, Plus, Type } from "lucide-react";
import { useMemo } from "react";
import type { DecryptedStoryItem } from "../../../types/community";
import type { ContactListItem } from "../ContactList";
import { PanelRowSkeletons } from "../LoadingSkeletons";
import { UserAvatar } from "../UserAvatar";

interface StoriesPanelProps {
  currentUserId: string;
  currentUserName: string;
  currentUserAvatarBlobId?: string | null;
  contacts: ContactListItem[];
  selectedStoryId: string | null;
  avatarMap?: Record<string, string>;
  stories: DecryptedStoryItem[];
  loading: boolean;
  error: string | null;
  onSelectStory: (
    story: DecryptedStoryItem,
    authorStories: DecryptedStoryItem[]
  ) => void;
  onManageStories: () => void;
  onCreateStory: (mode: "media" | "text" | "voice") => void;
}

export function StoriesPanel({
  currentUserId,
  currentUserName,
  currentUserAvatarBlobId,
  contacts,
  selectedStoryId,
  avatarMap = {},
  stories,
  loading,
  error,
  onSelectStory,
  onManageStories,
  onCreateStory,
}: StoriesPanelProps) {
  const contactById = useMemo(
    () => new Map(contacts.map((c) => [c.id, c])),
    [contacts]
  );

  const myStories = stories.filter((s) => s.authorId === currentUserId);

  const contactGroups = useMemo(() => {
    const map = new Map<string, DecryptedStoryItem[]>();
    for (const s of stories) {
      if (s.authorId === currentUserId) continue;
      const list = map.get(s.authorId) ?? [];
      list.push(s);
      map.set(s.authorId, list);
    }
    return Array.from(map.entries()).map(([authorId, items]) => ({
      authorId,
      items: [...items].reverse(),
      latest: items[0],
      hasUnseen: items.some((i) => !i.viewedAt),
    }));
  }, [currentUserId, stories]);

  const recentGroups = contactGroups.filter((g) => g.hasUnseen);
  const viewedGroups = contactGroups.filter((g) => !g.hasUnseen);

  const renderGroupRow = (
    group: (typeof contactGroups)[number],
    ring: "unseen" | "viewed"
  ) => {
    const contact = contactById.get(group.authorId);
    const story = group.latest;
    const selected = group.items.some((s) => s.id === selectedStoryId);
    const displayName =
      contact?.nickname || contact?.displayName || story.authorDisplayName;

    return (
      <li key={group.authorId}>
        <button
          type="button"
          onClick={() => onSelectStory(group.items.find((item) => !item.viewedAt) ?? group.items[0], group.items)}
          className={`mx-2 flex min-h-[72px] w-[calc(100%-16px)] items-center gap-3.5 rounded-[18px] px-3 py-2.5 text-left transition ${
            selected ? "bg-[#DDF1E9]" : "hover:bg-[#F2F6F3]"
          }`}
        >
          <UserAvatar
            seed={group.authorId}
            name={displayName}
            avatarBlobId={contact?.avatarBlobId}
            avatarUrl={avatarMap[group.authorId]}
            size="lg"
            storyRing={ring}
            ringOffsetClass="ring-offset-white"
            statusBorderClass="border-white"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-[#203C39]">
              {displayName}
            </p>
            <p className="mt-0.5 truncate text-[12.5px] text-[#6D807C]">
              {new Date(story.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
              {group.items.length > 1
                ? ` · ${group.items.length} updates`
                : story.storyMeta?.reveal ? " · Tap to reveal" : story.storyMeta?.heading
                  ? ` · ${story.storyMeta.heading}`
                  : story.decryptedCaption
                    ? ` · ${story.decryptedCaption}`
                    : ""}
            </p>
          </div>
        </button>
      </li>
    );
  };

  return (
    <div className="story-panel flex h-full flex-col bg-white">
      <div className="flex items-center justify-between gap-2 px-5 pb-3 pt-5">
        <h2 className="text-[28px] font-semibold tracking-tight text-[#203C39]">
          Stories
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onCreateStory("voice")}
            aria-label="New voice status"
            title="New voice status"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#1A655C]"
          >
            <Mic className="h-[18px] w-[18px]" strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={() => onCreateStory("text")}
            aria-label="New text status"
            title="New text status"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#1A655C]"
          >
            <Type className="h-[18px] w-[18px]" strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={() => onCreateStory("media")}
            aria-label="New photo or video story"
            title="New photo or video story"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#1A655C]"
          >
            <ImagePlus className="h-[19px] w-[19px]" strokeWidth={1.9} />
          </button>
        </div>
      </div>

      <button className="studio-link" onClick={onManageStories}>
        <img src="/sunny.svg" width="35" alt="" />
        <span><strong>Story studio</strong><small>Create, edit and manage</small></span>
        <Plus size={18} />
      </button>
      {error && (
        <div className="mx-5 mb-2 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto pb-4 thin-scroll">
        {/* My Story */}
        <section className="mb-3">
          <button
            type="button"
            onClick={() =>
              myStories[0]
                ? onSelectStory(myStories[myStories.length - 1], [...myStories].reverse())
                : onManageStories()
            }
            className="mx-2 flex min-h-[72px] w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F2F6F3]"
          >
            <div className="relative">
              <UserAvatar
                seed={currentUserId}
                name={currentUserName}
                avatarBlobId={currentUserAvatarBlobId}
                avatarUrl={avatarMap[currentUserId]}
                size="lg"
                storyRing={myStories.length > 0 ? "unseen" : "none"}
                ringOffsetClass="ring-offset-white"
                statusBorderClass="border-white"
              />
              <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#26756B] text-white ring-2 ring-white">
                <Plus className="h-3 w-3" strokeWidth={2.5} />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-[#203C39]">
                My Story
              </p>
              <p className="text-[12.5px] text-[#6D807C]">
                {myStories.length > 0
                  ? `${myStories.length} active update${myStories.length === 1 ? "" : "s"}`
                  : "Add a photo, video, text or voice story"}
              </p>
            </div>
          </button>
        </section>

        {loading ? (
          <PanelRowSkeletons count={4} />
        ) : recentGroups.length === 0 &&
          viewedGroups.length === 0 &&
          myStories.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <img
              src="/sunny.svg"
              alt="Share a story"
              className="mb-3 h-28 w-28 object-contain"
            />
            <p className="text-[14px] font-medium text-[#496762]">
              No stories yet
            </p>
            <button
              type="button"
              onClick={() => onCreateStory("media")}
              className="mt-2.5 rounded-full bg-[#DDF1E9] px-4 py-1.5 text-[12.5px] font-semibold text-[#1A655C] transition hover:bg-[#CBE9DE]"
            >
              Share your first story
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {recentGroups.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
                  Recent updates
                </h3>
                <ul className="space-y-0.5">
                  {recentGroups.map((g) => renderGroupRow(g, "unseen"))}
                </ul>
              </section>
            )}

            {viewedGroups.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
                  Viewed updates
                </h3>
                <ul className="space-y-0.5">
                  {viewedGroups.map((g) => renderGroupRow(g, "viewed"))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
