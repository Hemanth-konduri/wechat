import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from "react";
import {
  ApiError,
  deleteStory,
  fetchAllowedStoryViewers,
  fetchStories,
  markStoryViewed,
  publishEncryptedStory,
  uploadEncryptedMedia,
} from "../lib/api";
import { decryptMessagePayload, encryptMessageForMembers } from "../lib/e2ee";
import { encryptFileForUpload } from "../lib/mediaCrypto";
import type { DecryptedStoryItem, StoryItem } from "../types/community";
import type { MediaAttachmentMeta } from "../types/messaging";
import { MediaAttachment } from "./MediaAttachment";

interface StoriesModalProps {
  currentUserId: string;
  onClose: () => void;
}

const STORY_TTL_SEC = 24 * 60 * 60;

export function StoriesModal({ currentUserId, onClose }: StoriesModalProps) {
  const [stories, setStories] = useState<DecryptedStoryItem[]>([]);
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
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
          decryptedCaption: "[Unable to decrypt story on this device]",
          decryptionError: true,
        };
      }
    },
    [currentUserId]
  );

  const loadStories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStories();
      const decrypted = await Promise.all(res.stories.map(decryptStory));
      setStories(decrypted);
      if (decrypted.length > 0) {
        setSelectedStoryId((prev) =>
          prev && decrypted.some((s) => s.id === prev) ? prev : decrypted[0].id
        );
      } else {
        setSelectedStoryId(null);
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load stories"
      );
    } finally {
      setLoading(false);
    }
  }, [decryptStory]);

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  const selectedStory =
    stories.find((s) => s.id === selectedStoryId) ?? null;

  useEffect(() => {
    if (
      selectedStory &&
      selectedStory.authorId !== currentUserId &&
      !selectedStory.viewedAt
    ) {
      void markStoryViewed(selectedStory.id).then(() => {
        setStories((prev) =>
          prev.map((s) =>
            s.id === selectedStory.id
              ? { ...s, viewedAt: new Date().toISOString() }
              : s
          )
        );
      });
    }
  }, [currentUserId, selectedStory]);

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (!caption.trim() && !mediaFile) return;

    setPublishing(true);
    setError(null);
    try {
      const { viewerIds } = await fetchAllowedStoryViewers();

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
        viewerIds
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
      await loadStories();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unable to publish encrypted story"
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleDelete = async (storyId: string) => {
    setError(null);
    try {
      await deleteStory(storyId);
      await loadStories();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to delete story"
      );
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setMediaFile(e.target.files?.[0] ?? null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-3 backdrop-blur-xs sm:px-4">
      <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-neutral-200/80 bg-white text-neutral-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">
              24h Encrypted Stories
            </h2>
            <p className="text-xs text-neutral-400">
              End-to-end encrypted updates shared only with permitted contacts.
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

        {error && (
          <div className="mx-5 mt-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600 sm:mx-6">
            {error}
          </div>
        )}

        <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
          <aside className="flex max-h-72 flex-col border-b border-neutral-100 bg-[#F9F9FB] md:max-h-none md:w-72 md:border-b-0 md:border-r">
            <form
              onSubmit={handlePublish}
              className="space-y-2.5 border-b border-neutral-100 p-4"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                Post a Story (24h)
              </p>
              <textarea
                rows={2}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share a status update..."
                className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 placeholder-neutral-400 focus:border-[#6E46FF] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="cursor-pointer rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-neutral-700 ring-1 ring-neutral-200 hover:bg-neutral-50">
                  {mediaFile ? mediaFile.name.slice(0, 16) : "+ Photo/Video"}
                  <input
                    type="file"
                    accept="image/*,video/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                <button
                  type="submit"
                  disabled={publishing || (!caption.trim() && !mediaFile)}
                  className="rounded-full bg-[#6E46FF] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
                >
                  {publishing ? "Posting..." : "Post"}
                </button>
              </div>
            </form>

            <div className="flex-1 overflow-y-auto p-3">
              {loading ? (
                <p className="py-6 text-center text-xs text-neutral-400">
                  Decrypting stories...
                </p>
              ) : stories.length === 0 ? (
                <p className="py-6 text-center text-xs text-neutral-400">
                  No active stories right now.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {stories.map((story) => (
                    <li key={story.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedStoryId(story.id)}
                        className={`w-full rounded-2xl px-3 py-2.5 text-left transition ${
                          selectedStoryId === story.id
                            ? "bg-white shadow-xs ring-2 ring-[#6E46FF]/60"
                            : "hover:bg-white/80"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="truncate text-xs font-semibold text-neutral-900">
                            {story.authorId === currentUserId
                              ? "Your Story"
                              : story.authorDisplayName}
                          </span>
                          {!story.viewedAt &&
                            story.authorId !== currentUserId && (
                              <span className="h-2 w-2 rounded-full bg-[#6E46FF]" />
                            )}
                        </div>
                        <p className="mt-1 truncate text-[11px] text-neutral-400">
                          {story.decryptedCaption ||
                            (story.decryptedMedia
                              ? `[${story.decryptedMedia.fileName}]`
                              : "Media story")}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>

          <section className="flex flex-1 flex-col justify-between overflow-y-auto p-5 sm:p-6">
            {!selectedStory ? (
              <div className="flex flex-1 items-center justify-center text-sm text-neutral-400">
                Select a story to view or post your own.
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-neutral-900">
                        {selectedStory.authorDisplayName}{" "}
                        <span className="text-xs font-normal text-neutral-400">
                          @{selectedStory.authorUsername}
                        </span>
                      </h3>
                      <p className="text-xs text-neutral-400">
                        Posted{" "}
                        {new Date(selectedStory.createdAt).toLocaleString()} ·
                        Expires{" "}
                        {new Date(selectedStory.expiresAt).toLocaleTimeString(
                          [],
                          { hour: "2-digit", minute: "2-digit" }
                        )}
                      </p>
                    </div>
                    {selectedStory.authorId === currentUserId && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(selectedStory.id)}
                        className="rounded-full bg-rose-50 px-3.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-100"
                      >
                        Delete Story
                      </button>
                    )}
                  </div>

                  <div className="rounded-2xl bg-[#F6F6F9] p-5">
                    {selectedStory.decryptedMedia && (
                      <MediaAttachment media={selectedStory.decryptedMedia} />
                    )}
                    {selectedStory.decryptedCaption && (
                      <p className="whitespace-pre-wrap text-sm text-neutral-900">
                        {selectedStory.decryptedCaption}
                      </p>
                    )}
                  </div>
                </div>

                {selectedStory.authorId === currentUserId &&
                  selectedStory.viewReceipts && (
                    <div className="mt-6 border-t border-neutral-100 pt-4">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                        Viewed By ({selectedStory.viewReceipts.length})
                      </p>
                      {selectedStory.viewReceipts.length === 0 ? (
                        <p className="text-xs text-neutral-400">
                          No views yet.
                        </p>
                      ) : (
                        <ul className="space-y-1">
                          {selectedStory.viewReceipts.map((v) => (
                            <li
                              key={v.viewerId}
                              className="flex justify-between text-xs text-neutral-700"
                            >
                              <span>
                                {v.displayName} (@{v.username})
                              </span>
                              <span className="text-neutral-400">
                                {new Date(v.viewedAt).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
