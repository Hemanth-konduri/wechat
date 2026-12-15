import { ChevronLeft, Eye, Trash2, X } from "lucide-react";
import { useEffect } from "react";
import { deleteStory, markStoryViewed } from "../../../lib/api";
import type { DecryptedStoryItem } from "../../../types/community";
import { MediaAttachment } from "../../MediaAttachment";
import { UserAvatar } from "../UserAvatar";

interface StoryWorkspaceViewProps {
  story: DecryptedStoryItem;
  currentUserId: string;
  avatarUrl?: string | null;
  isPreview?: boolean;
  onClose: () => void;
  onDeleted?: (storyId: string) => void;
}

export function StoryWorkspaceView({
  story,
  currentUserId,
  avatarUrl,
  isPreview = false,
  onClose,
  onDeleted,
}: StoryWorkspaceViewProps) {
  useEffect(() => {
    if (!isPreview && story.authorId !== currentUserId && !story.viewedAt) {
      void markStoryViewed(story.id).catch(() => undefined);
    }
  }, [currentUserId, isPreview, story.authorId, story.id, story.viewedAt]);

  const handleDelete = async () => {
    if (isPreview) return;
    await deleteStory(story.id).catch(() => undefined);
    onDeleted?.(story.id);
    onClose();
  };

  return (
    <div className="flex h-full flex-col bg-[#16161B] text-white">
      {/* Header */}
      <header className="flex h-[84px] shrink-0 items-center justify-between gap-3 border-b border-white/10 px-5 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:bg-white/10 md:hidden"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <UserAvatar
            seed={story.authorId}
            name={story.authorDisplayName}
            avatarUrl={avatarUrl}
            size="md"
            statusBorderClass="border-[#16161B]"
          />
          <div className="min-w-0">
            <h2 className="truncate text-[15.5px] font-semibold">
              {story.authorId === currentUserId
                ? "My Story"
                : story.authorDisplayName}
            </h2>
            <p className="text-[12px] text-white/60">
              {new Date(story.createdAt).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {story.authorId === currentUserId && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              aria-label="Delete story"
              title="Delete story"
              className="flex h-9 w-9 items-center justify-center rounded-full text-white/75 hover:bg-rose-500/20 hover:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close story viewer"
            title="Close story viewer"
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Story content */}
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-6 text-center thin-scroll">
        {story.decryptedMedia && (
          <div className="mb-5 max-h-[60vh] max-w-lg overflow-hidden rounded-2xl">
            <MediaAttachment media={story.decryptedMedia} />
          </div>
        )}

        {story.decryptedCaption && (
          <p className="max-w-xl whitespace-pre-wrap text-[18px] font-medium leading-relaxed text-white">
            {story.decryptedCaption}
          </p>
        )}

        {!story.decryptedMedia && !story.decryptedCaption && (
          <p className="text-sm text-white/50">Empty story</p>
        )}
      </div>

      {/* View receipts for author */}
      {story.authorId === currentUserId && story.viewReceipts && (
        <footer className="border-t border-white/10 px-6 py-3.5 text-[12.5px] text-white/75">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-[#A78BFA]" />
            <span>
              Viewed by {story.viewReceipts.length}{" "}
              {story.viewReceipts.length === 1 ? "person" : "people"}
            </span>
          </div>
        </footer>
      )}
    </div>
  );
}
