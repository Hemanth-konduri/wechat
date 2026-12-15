import { ChevronLeft, CircleDot, ImagePlus, Plus } from "lucide-react";
import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from "react";
import {
  ApiError,
  fetchAllowedStoryViewers,
  fetchStories,
  publishEncryptedStory,
  uploadEncryptedMedia,
} from "../../../lib/api";
import {
  decryptMessagePayload,
  encryptMessageForMembers,
} from "../../../lib/e2ee";
import { encryptFileForUpload } from "../../../lib/mediaCrypto";
import type { DecryptedStoryItem, StoryItem } from "../../../types/community";
import type { MediaAttachmentMeta } from "../../../types/messaging";
import { UserAvatar } from "../UserAvatar";

const STORY_TTL_SEC = 24 * 60 * 60;

interface StoriesPanelProps {
  currentUserId: string;
  currentUserName: string;
  currentUserAvatarBlobId?: string | null;
  selectedStoryId: string | null;
  avatarMap?: Record<string, string>;
  isPreview?: boolean;
  onSelectStory: (story: DecryptedStoryItem) => void;
}

export function StoriesPanel({
  currentUserId,
  currentUserName,
  currentUserAvatarBlobId,
  selectedStoryId,
  avatarMap = {},
  isPreview = false,
  onSelectStory,
}: StoriesPanelProps) {
  const [subView, setSubView] = useState<"list" | "create">("list");
  const [stories, setStories] = useState<DecryptedStoryItem[]>([]);
  const [loading, setLoading] = useState(!isPreview);
  const [error, setError] = useState<string | null>(null);

  const [caption, setCaption] = useState("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [publishing, setPublishing] = useState(false);

  const decryptStory = useCallback(
    async (item: StoryItem): Promise<DecryptedStoryItem> => {
      if (!item.captionCt) {
        return {
          ...item,
          decryptedCaption: "",
          decryptionError: false,
        };
      }
      try {
        const payload = await decryptMessagePayload(
          currentUserId,
          `story-${item.id}`,
          item.captionCt,
          item.wrappedKey
        );
        return {
          ...item,
          decryptedCaption: payload.text,
          decryptedMedia: payload.media,
          decryptionError: false,
        };
      } catch {
        return {
          ...item,
          decryptedCaption: "Story unavailable",
          decryptionError: true,
        };
      }
    },
    [currentUserId]
  );

  const loadStories = useCallback(async () => {
    if (isPreview) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStories();
      const decrypted = await Promise.all(res.stories.map(decryptStory));
      setStories(decrypted);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load stories"
      );
    } finally {
      setLoading(false);
    }
  }, [decryptStory, isPreview]);

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if ((!caption.trim() && !mediaFile) || isPreview) return;
    setPublishing(true);
    setError(null);
    try {
      const { viewerIds } = await fetchAllowedStoryViewers();
      const recipients = Array.from(new Set([currentUserId, ...viewerIds]));

      let mediaMeta: MediaAttachmentMeta | undefined;
      if (mediaFile) {
        const encrypted = await encryptFileForUpload(mediaFile);
        const uploaded = await uploadEncryptedMedia(
          encrypted.encryptedBytes,
          encrypted.ciphertextSha256B64,
          STORY_TTL_SEC
        );
        mediaMeta = {
          blobId: uploaded.id,
          key: encrypted.mediaKeyB64,
          sha256: encrypted.ciphertextSha256B64,
          mimeType: encrypted.mimeType,
          fileName: encrypted.fileName,
          sizeBytes: encrypted.originalSize,
        };
      }

      const encryptedStory = await encryptMessageForMembers(
        { text: caption.trim(), media: mediaMeta },
        recipients
      );

      await publishEncryptedStory({
        mediaBlobId: mediaMeta?.blobId ?? null,
        captionCt: encryptedStory.ciphertext,
        viewers: encryptedStory.recipients.map((r) => ({
          viewerId: r.recipientId,
          wrappedKey: r.wrappedKey,
        })),
      });

      setCaption("");
      setMediaFile(null);
      setSubView("list");
      await loadStories();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to publish story"
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setMediaFile(file);
  };

  const myStories = stories.filter((s) => s.authorId === currentUserId);
  const recentStories = stories.filter(
    (s) => s.authorId !== currentUserId && !s.viewedAt
  );
  const viewedStories = stories.filter(
    (s) => s.authorId !== currentUserId && Boolean(s.viewedAt)
  );

  if (subView === "create") {
    return (
      <div className="flex h-full flex-col bg-white">
        <div className="flex items-center gap-2 px-4 pb-3 pt-5">
          <button
            type="button"
            onClick={() => {
              setSubView("list");
              setError(null);
            }}
            aria-label="Back to stories"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#1D1D22]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="text-[20px] font-semibold text-[#1D1D22]">
            Add Story
          </h2>
        </div>

        <form onSubmit={handlePublish} className="flex flex-1 flex-col justify-between p-5">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12.5px] font-medium text-[#60606A]">
                Caption
              </label>
              <textarea
                rows={4}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share a thought or update (expires in 24h)..."
                className="w-full rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] focus:border-[#8B5CF6] focus:bg-white focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-[#D4D4DC] bg-[#FAFAFC] p-4 transition hover:border-[#8B5CF6]">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F1EBFF] text-[#7C4DFF]">
                <ImagePlus className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-medium text-[#1D1D22]">
                  {mediaFile ? mediaFile.name : "Attach image or video"}
                </p>
                <p className="text-[11.5px] text-[#85858F]">
                  Photo or video
                </p>
              </div>
              <input
                type="file"
                accept="image/*,video/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {error && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
                {error}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={publishing || (!caption.trim() && !mediaFile)}
            className="w-full rounded-full bg-[#8B5CF6] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#7C4DFF] disabled:opacity-50"
          >
            {publishing ? "Publishing..." : "Publish Story"}
          </button>
        </form>
      </div>
    );
  }

  const renderStoryRow = (story: DecryptedStoryItem, ring: "unseen" | "viewed") => {
    const selected = story.id === selectedStoryId;
    return (
      <li key={story.id}>
        <button
          type="button"
          onClick={() => onSelectStory(story)}
          className={`mx-2 flex min-h-[72px] w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition ${
            selected ? "bg-[#F1EBFF]" : "hover:bg-[#F5F5F7]"
          }`}
        >
          <UserAvatar
            seed={story.authorId}
            name={story.authorDisplayName}
            avatarUrl={avatarMap[story.authorId]}
            size="lg"
            storyRing={ring}
            ringOffsetClass="ring-offset-white"
            statusBorderClass="border-white"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-[#1D1D22]">
              {story.authorId === currentUserId
                ? "My Story"
                : story.authorDisplayName}
            </p>
            <p className="mt-0.5 truncate text-[12.5px] text-[#85858F]">
              {new Date(story.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
              {story.decryptedCaption ? ` · ${story.decryptedCaption}` : ""}
            </p>
          </div>
        </button>
      </li>
    );
  };

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between gap-2 px-5 pb-3 pt-5">
        <h2 className="text-[23px] font-semibold tracking-tight text-[#1D1D22]">
          Stories
        </h2>
        <button
          type="button"
          onClick={() => setSubView("create")}
          aria-label="Add story"
          title="Add story"
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#7C4DFF]"
        >
          <Plus className="h-[20px] w-[20px]" strokeWidth={2} />
        </button>
      </div>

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
              myStories[0] ? onSelectStory(myStories[0]) : setSubView("create")
            }
            className="mx-2 flex min-h-[72px] w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F5F5F7]"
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
              <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#8B5CF6] text-white ring-2 ring-white">
                <Plus className="h-3 w-3" strokeWidth={2.5} />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-[#1D1D22]">
                My Story
              </p>
              <p className="text-[12.5px] text-[#85858F]">
                {myStories.length > 0
                  ? `${myStories.length} active update${myStories.length === 1 ? "" : "s"}`
                  : "Tap to add a status update"}
              </p>
            </div>
          </button>
        </section>

        {loading ? (
          <p className="px-5 py-8 text-center text-[13px] text-[#85858F]">
            Loading stories...
          </p>
        ) : recentStories.length === 0 &&
          viewedStories.length === 0 &&
          myStories.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F1EBFF] text-[#8B5CF6]">
              <CircleDot className="h-5 w-5" />
            </div>
            <p className="text-[14px] font-medium text-[#60606A]">
              No stories yet
            </p>
            <button
              type="button"
              onClick={() => setSubView("create")}
              className="mt-2 text-[13px] font-medium text-[#7C4DFF] hover:underline"
            >
              Share your first story
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {recentStories.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                  Recent updates
                </h3>
                <ul className="space-y-0.5">
                  {recentStories.map((s) => renderStoryRow(s, "unseen"))}
                </ul>
              </section>
            )}

            {viewedStories.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                  Viewed updates
                </h3>
                <ul className="space-y-0.5">
                  {viewedStories.map((s) => renderStoryRow(s, "viewed"))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
