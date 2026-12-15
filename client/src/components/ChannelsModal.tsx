import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  ApiError,
  createChannel,
  deleteChannelPost,
  fetchChannelAnalytics,
  fetchChannelPosts,
  fetchChannels,
  followChannel,
  publishChannelPost,
  reactChannelPost,
  toggleChannelMute,
  unfollowChannel,
} from "../lib/api";
import type {
  ChannelAnalyticsResponse,
  ChannelPostItem,
  ChannelSummary,
} from "../types/community";

interface ChannelsModalProps {
  onClose: () => void;
}

const CHANNEL_REACTIONS = ["👍", "❤️", "🔥", "🎉"];

export function ChannelsModal({ onClose }: ChannelsModalProps) {
  const [channels, setChannels] = useState<ChannelSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [posts, setPosts] = useState<ChannelPostItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [handle, setHandle] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);

  const [postBody, setPostBody] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [showInsights, setShowInsights] = useState(false);
  const [insights, setInsights] = useState<ChannelAnalyticsResponse | null>(
    null
  );

  const loadChannels = useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const res = await fetchChannels(q);
      setChannels(res.channels);
      setSelectedId((prev) =>
        prev && res.channels.some((c) => c.id === prev)
          ? prev
          : res.channels[0]?.id ?? null
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load channels"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  const selectedChannel =
    channels.find((c) => c.id === selectedId) ?? null;

  const loadPosts = useCallback(async (channelId: string) => {
    setLoadingPosts(true);
    try {
      const res = await fetchChannelPosts(channelId);
      setPosts(res.posts);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load posts"
      );
    } finally {
      setLoadingPosts(false);
    }
  }, []);

  useEffect(() => {
    setShowInsights(false);
    setInsights(null);
    if (selectedId) {
      void loadPosts(selectedId);
    } else {
      setPosts([]);
    }
  }, [selectedId, loadPosts]);

  const handleToggleInsights = async () => {
    if (!selectedChannel) return;
    if (showInsights) {
      setShowInsights(false);
      return;
    }
    try {
      const res = await fetchChannelAnalytics(selectedChannel.id, 30);
      setInsights(res);
      setShowInsights(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to load channel insights"
      );
    }
  };

  const handleCreateChannel = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await createChannel({
        handle: handle.trim().toLowerCase().replace(/^@/, ""),
        name: name.trim(),
        description: description.trim() || null,
        isPublic,
      });
      setChannels((prev) => [res.channel, ...prev]);
      setSelectedId(res.channel.id);
      setShowCreate(false);
      setHandle("");
      setName("");
      setDescription("");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to create channel"
      );
    }
  };

  const handleToggleFollow = async (ch: ChannelSummary) => {
    setError(null);
    try {
      if (ch.isFollowing) {
        await unfollowChannel(ch.id);
      } else {
        await followChannel(ch.id);
      }
      setChannels((prev) =>
        prev.map((item) =>
          item.id === ch.id
            ? {
                ...item,
                isFollowing: !ch.isFollowing,
                followerCount: item.followerCount + (ch.isFollowing ? -1 : 1),
              }
            : item
        )
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to update follow state"
      );
    }
  };

  const handleToggleMute = async (ch: ChannelSummary) => {
    try {
      await toggleChannelMute(ch.id, !ch.muted);
      setChannels((prev) =>
        prev.map((item) =>
          item.id === ch.id ? { ...item, muted: !ch.muted } : item
        )
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to mute");
    }
  };

  const handlePublishPost = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedChannel || !postBody.trim()) return;
    setPublishing(true);
    setError(null);
    try {
      const res = await publishChannelPost(selectedChannel.id, {
        body: postBody.trim(),
      });
      setPosts((prev) => [...prev, res.post]);
      setPostBody("");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to publish post"
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!selectedChannel) return;
    try {
      await deleteChannelPost(selectedChannel.id, postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to delete post");
    }
  };

  const handleReact = async (post: ChannelPostItem, emoji: string) => {
    if (!selectedChannel) return;
    const nextEmoji = post.myReaction === emoji ? null : emoji;
    try {
      await reactChannelPost(selectedChannel.id, post.id, nextEmoji);
      await loadPosts(selectedChannel.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to react");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-3 backdrop-blur-xs sm:px-4">
      <div className="flex h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-neutral-200/80 bg-white text-neutral-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">
              Broadcast Channels
            </h2>
            <p className="text-xs text-neutral-400">
              Public &amp; followed broadcast feeds (intentionally non-E2EE).
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowCreate((prev) => !prev)}
              className="rounded-full bg-[#6E46FF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5E35F0]"
            >
              {showCreate ? "Cancel" : "+ New Channel"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-medium text-neutral-600 hover:bg-[#EBEBF0] hover:text-neutral-900"
            >
              Close
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600 sm:mx-6">
            {error}
          </div>
        )}

        {showCreate && (
          <form
            onSubmit={handleCreateChannel}
            className="grid grid-cols-1 gap-3 border-b border-neutral-100 bg-[#F9F9FB] px-5 py-4 sm:grid-cols-4 sm:px-6"
          >
            <input
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@handle (e.g. tech_news)"
              required
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
            />
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Channel name"
              required
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
            />
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-neutral-700">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="accent-[#6E46FF]"
                />
                Public
              </label>
              <button
                type="submit"
                className="ml-auto rounded-full bg-[#161618] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272a]"
              >
                Create
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
          <aside className="flex max-h-56 flex-col border-b border-neutral-100 bg-[#F9F9FB] md:max-h-none md:w-72 md:border-b-0 md:border-r">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadChannels(searchQuery.trim());
              }}
              className="flex gap-1.5 border-b border-neutral-100 p-3"
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search @handle or name"
                className="flex-1 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-900"
              />
              <button
                type="submit"
                className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 ring-1 ring-neutral-200 hover:bg-neutral-50"
              >
                Go
              </button>
            </form>

            <div className="flex-1 overflow-y-auto p-2">
              {loading ? (
                <p className="py-8 text-center text-xs text-neutral-400">
                  Loading channels...
                </p>
              ) : channels.length === 0 ? (
                <p className="py-8 text-center text-xs text-neutral-400">
                  No channels found.
                </p>
              ) : (
                <ul className="space-y-1">
                  {channels.map((ch) => (
                    <li key={ch.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(ch.id)}
                        className={`w-full rounded-2xl px-3 py-2.5 text-left transition ${
                          selectedId === ch.id
                            ? "bg-white shadow-xs ring-2 ring-[#6E46FF]/60"
                            : "hover:bg-white/80"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="truncate text-xs font-bold text-neutral-900">
                            {ch.name}
                          </span>
                          <span className="text-[10px] text-neutral-400">
                            {ch.followerCount}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-neutral-400">
                          @{ch.handle} {ch.isFollowing ? "· Following" : ""}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>

          <section className="flex flex-1 flex-col overflow-hidden">
            {!selectedChannel ? (
              <div className="flex flex-1 items-center justify-center text-sm text-neutral-400">
                Select or create a channel to view posts.
              </div>
            ) : (
              <>
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 px-5 py-3.5 sm:px-6">
                  <div>
                    <h3 className="text-base font-bold text-neutral-900">
                      {selectedChannel.name}{" "}
                      <span className="text-xs font-normal text-neutral-400">
                        @{selectedChannel.handle}
                      </span>
                    </h3>
                    {selectedChannel.description && (
                      <p className="text-xs text-neutral-400">
                        {selectedChannel.description}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {selectedChannel.isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleToggleInsights()}
                        className="rounded-full bg-[#F2EEFF] px-3 py-1.5 text-xs font-semibold text-[#6E46FF] hover:bg-[#E4DCFF]"
                      >
                        {showInsights ? "Hide Insights" : "Insights"}
                      </button>
                    )}
                    {selectedChannel.isFollowing && (
                      <button
                        type="button"
                        onClick={() => void handleToggleMute(selectedChannel)}
                        className="rounded-full bg-[#F5F5F7] px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-[#EBEBF0]"
                      >
                        {selectedChannel.muted ? "Unmute" : "Mute"}
                      </button>
                    )}
                    {!selectedChannel.isOwner && (
                      <button
                        type="button"
                        onClick={() => void handleToggleFollow(selectedChannel)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                          selectedChannel.isFollowing
                            ? "bg-[#F5F5F7] text-neutral-700 hover:bg-[#EBEBF0]"
                            : "bg-[#6E46FF] text-white hover:bg-[#5E35F0]"
                        }`}
                      >
                        {selectedChannel.isFollowing ? "Following" : "Follow"}
                      </button>
                    )}
                  </div>
                </header>

                {showInsights && insights && (
                  <div className="grid grid-cols-2 gap-2 border-b border-neutral-100 bg-[#F9F9FB] px-5 py-3 sm:grid-cols-4 sm:px-6">
                    {[
                      ["New Followers", insights.totals.newFollowers],
                      ["Unfollows", insights.totals.unfollows],
                      ["Post Views", insights.totals.postViews],
                      ["Reactions", insights.totals.reactions],
                    ].map(([label, val]) => (
                      <div
                        key={String(label)}
                        className="rounded-2xl bg-white px-3 py-2 shadow-xs"
                      >
                        <p className="text-[10px] text-neutral-400">{label}</p>
                        <p className="text-sm font-bold text-neutral-900">
                          {val}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex-1 space-y-3 overflow-y-auto p-5 sm:p-6">
                  {loadingPosts ? (
                    <p className="py-8 text-center text-xs text-neutral-400">
                      Loading posts...
                    </p>
                  ) : posts.length === 0 ? (
                    <p className="py-8 text-center text-xs text-neutral-400">
                      No posts yet in this channel.
                    </p>
                  ) : (
                    posts.map((post) => (
                      <article
                        key={post.id}
                        className="rounded-2xl bg-[#F6F6F9] p-4"
                      >
                        <div className="mb-2 flex items-center justify-between text-xs text-neutral-400">
                          <span>
                            <strong className="text-neutral-900">
                              {post.authorDisplayName}
                            </strong>{" "}
                            · {new Date(post.createdAt).toLocaleString()}
                          </span>
                          {selectedChannel.isAdmin && (
                            <button
                              type="button"
                              onClick={() => void handleDeletePost(post.id)}
                              className="font-medium text-rose-600 hover:text-rose-700"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                        {post.body && (
                          <p className="whitespace-pre-wrap text-sm text-neutral-900">
                            {post.body}
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          {CHANNEL_REACTIONS.map((emoji) => {
                            const count = post.reactions[emoji] || 0;
                            const active = post.myReaction === emoji;
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void handleReact(post, emoji)}
                                className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                                  active
                                    ? "border-[#6E46FF]/40 bg-[#F2EEFF] text-[#4B2CE0]"
                                    : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                                }`}
                              >
                                {emoji} {count > 0 ? count : ""}
                              </button>
                            );
                          })}
                        </div>
                      </article>
                    ))
                  )}
                </div>

                {selectedChannel.isAdmin && (
                  <form
                    onSubmit={handlePublishPost}
                    className="flex gap-2.5 border-t border-neutral-100 bg-white p-4"
                  >
                    <input
                      type="text"
                      value={postBody}
                      onChange={(e) => setPostBody(e.target.value)}
                      placeholder={`Broadcast to @${selectedChannel.handle}...`}
                      className="flex-1 rounded-full border border-neutral-200 bg-[#F8F8FA] px-4 py-2 text-sm text-neutral-900 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={publishing || !postBody.trim()}
                      className="rounded-full bg-[#6E46FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
                    >
                      {publishing ? "Posting..." : "Broadcast"}
                    </button>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
