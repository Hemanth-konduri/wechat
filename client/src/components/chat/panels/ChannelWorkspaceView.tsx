import {
  BarChart3,
  Bell,
  BellOff,
  ChevronLeft,
  Send,
  Trash2,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  ApiError,
  deleteChannelPost,
  fetchChannelAnalytics,
  fetchChannelPosts,
  followChannel,
  publishChannelPost,
  reactChannelPost,
  toggleChannelMute,
  unfollowChannel,
} from "../../../lib/api";
import type {
  ChannelAnalyticsResponse,
  ChannelPostItem,
  ChannelSummary,
} from "../../../types/community";
import { UserAvatar } from "../UserAvatar";

const CHANNEL_REACTIONS = ["👍", "❤️", "🔥", "🎉"];

interface ChannelWorkspaceViewProps {
  channel: ChannelSummary;
  isPreview?: boolean;
  onBack?: () => void;
  onChannelUpdated?: (updated: ChannelSummary) => void;
}

export function ChannelWorkspaceView({
  channel,
  isPreview = false,
  onBack,
  onChannelUpdated,
}: ChannelWorkspaceViewProps) {
  const [localChannel, setLocalChannel] = useState<ChannelSummary>(channel);
  const [posts, setPosts] = useState<ChannelPostItem[]>([]);
  const [loading, setLoading] = useState(!isPreview);
  const [error, setError] = useState<string | null>(null);
  const [postBody, setPostBody] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [showInsights, setShowInsights] = useState(false);
  const [insights, setInsights] = useState<ChannelAnalyticsResponse | null>(
    null
  );

  useEffect(() => {
    setLocalChannel(channel);
    setShowInsights(false);
    setInsights(null);
  }, [channel]);

  const loadPosts = useCallback(async () => {
    if (isPreview) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchChannelPosts(channel.id);
      setPosts(res.posts);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load posts");
    } finally {
      setLoading(false);
    }
  }, [channel.id, isPreview]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const handleFollowToggle = async () => {
    if (isPreview) return;
    try {
      if (localChannel.isFollowing) {
        await unfollowChannel(localChannel.id);
      } else {
        await followChannel(localChannel.id);
      }
      const next: ChannelSummary = {
        ...localChannel,
        isFollowing: !localChannel.isFollowing,
        followerCount: localChannel.isFollowing
          ? Math.max(0, localChannel.followerCount - 1)
          : localChannel.followerCount + 1,
      };
      setLocalChannel(next);
      onChannelUpdated?.(next);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to update follow state"
      );
    }
  };

  const handleMuteToggle = async () => {
    if (isPreview) return;
    try {
      await toggleChannelMute(localChannel.id, !localChannel.muted);
      const next: ChannelSummary = {
        ...localChannel,
        muted: !localChannel.muted,
      };
      setLocalChannel(next);
      onChannelUpdated?.(next);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to update mute setting"
      );
    }
  };

  const handleToggleInsights = async () => {
    if (showInsights) {
      setShowInsights(false);
      return;
    }
    if (isPreview) return;
    try {
      const res = await fetchChannelAnalytics(localChannel.id, 30);
      setInsights(res);
      setShowInsights(true);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load insights"
      );
    }
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (!postBody.trim() || isPreview) return;
    setPublishing(true);
    setError(null);
    try {
      const res = await publishChannelPost(localChannel.id, {
        body: postBody.trim(),
      });
      setPosts((prev) => [res.post, ...prev]);
      setPostBody("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to publish");
    } finally {
      setPublishing(false);
    }
  };

  const handleReact = async (post: ChannelPostItem, emoji: string) => {
    if (isPreview) return;
    const nextEmoji = post.myReaction === emoji ? null : emoji;
    try {
      await reactChannelPost(localChannel.id, post.id, nextEmoji);
      await loadPosts();
    } catch {
      // ignore
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (isPreview) return;
    try {
      await deleteChannelPost(localChannel.id, postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to delete post");
    }
  };

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header */}
      <header className="flex h-[84px] shrink-0 items-center justify-between gap-3 border-b border-[#ECECEF] px-4 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to channels"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#1D1D22] hover:bg-[#F5F5F7] md:hidden"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          <UserAvatar
            seed={localChannel.id}
            name={localChannel.name}
            avatarBlobId={localChannel.iconBlobId}
            size="md"
            statusBorderClass="border-white"
          />
          <div className="min-w-0">
            <h1 className="truncate text-[17px] font-semibold text-[#1D1D22]">
              {localChannel.name}
            </h1>
            <p className="truncate text-[12.5px] text-[#85858F]">
              @{localChannel.handle} · {localChannel.followerCount} followers
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {(localChannel.isOwner || localChannel.isAdmin) && (
            <button
              type="button"
              onClick={() => void handleToggleInsights()}
              className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition ${
                showInsights
                  ? "bg-[#F1EBFF] text-[#7C4DFF]"
                  : "bg-[#F5F5F7] text-[#60606A] hover:text-[#1D1D22]"
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              <span className="hidden sm:inline">Insights</span>
            </button>
          )}

          {localChannel.isFollowing && (
            <button
              type="button"
              onClick={() => void handleMuteToggle()}
              aria-label={localChannel.muted ? "Unmute" : "Mute"}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F5F7] text-[#60606A] hover:text-[#1D1D22]"
            >
              {localChannel.muted ? (
                <BellOff className="h-4 w-4 text-[#7C4DFF]" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
            </button>
          )}

          {!localChannel.isOwner && (
            <button
              type="button"
              onClick={() => void handleFollowToggle()}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition ${
                localChannel.isFollowing
                  ? "bg-[#F5F5F7] text-[#60606A] hover:bg-[#EAEAEF]"
                  : "bg-[#8B5CF6] text-white hover:bg-[#7C4DFF]"
              }`}
            >
              {localChannel.isFollowing ? "Following" : "Follow"}
            </button>
          )}
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-7 thin-scroll">
        {error && (
          <div className="mb-4 rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}

        {localChannel.description && (
          <div className="mb-5 rounded-2xl bg-[#F5F5F7] px-4 py-3 text-[13px] text-[#60606A]">
            {localChannel.description}
          </div>
        )}

        {showInsights && insights && (
          <div className="mb-5 grid grid-cols-2 gap-3 rounded-2xl border border-[#ECECEF] bg-[#FAFAFC] p-4 sm:grid-cols-4">
            <div>
              <p className="text-[11px] font-medium text-[#85858F]">
                New Followers (30d)
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[#1D1D22]">
                {insights.totals.newFollowers}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#85858F]">
                Unfollows
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[#1D1D22]">
                {insights.totals.unfollows}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#85858F]">
                Post Views
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[#1D1D22]">
                {insights.totals.postViews}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#85858F]">
                Reactions
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[#1D1D22]">
                {insights.totals.reactions}
              </p>
            </div>
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-[13px] text-[#85858F]">
            Loading channel posts...
          </p>
        ) : posts.length === 0 ? (
          <p className="py-12 text-center text-[13.5px] text-[#85858F]">
            No posts in this channel yet.
          </p>
        ) : (
          <div className="mx-auto max-w-2xl space-y-4">
            {posts.map((post) => (
              <article
                key={post.id}
                className="rounded-2xl border border-[#ECECEF] bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-[#1D1D22]">
                      {post.authorDisplayName}
                    </span>
                    <span className="text-[11.5px] text-[#85858F]">
                      {new Date(post.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {(localChannel.isOwner || localChannel.isAdmin) && (
                    <button
                      type="button"
                      onClick={() => void handleDeletePost(post.id)}
                      aria-label="Delete post"
                      className="rounded-full p-1.5 text-[#85858F] hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {post.body && (
                  <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-[#1D1D22]">
                    {post.body}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {CHANNEL_REACTIONS.map((emoji) => {
                    const count = post.reactions[emoji] ?? 0;
                    const active = post.myReaction === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => void handleReact(post, emoji)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] transition ${
                          active
                            ? "bg-[#F1EBFF] text-[#7C4DFF]"
                            : "bg-[#F5F5F7] text-[#60606A] hover:bg-[#EAEAEF]"
                        }`}
                      >
                        <span>{emoji}</span>
                        {count > 0 && <span>{count}</span>}
                      </button>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Composer for admins/owners */}
      {(localChannel.isOwner || localChannel.isAdmin) && (
        <form
          onSubmit={handlePublish}
          className="border-t border-[#ECECEF] bg-white px-4 py-3 sm:px-7"
        >
          <div className="mx-auto flex max-w-2xl items-center gap-2">
            <input
              type="text"
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              placeholder="Broadcast an update to followers..."
              className="h-[44px] flex-1 rounded-full bg-[#F5F5F7] px-4 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] focus:outline-none"
            />
            <button
              type="submit"
              disabled={publishing || !postBody.trim()}
              aria-label="Publish post"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#8B5CF6] text-white transition hover:bg-[#7C4DFF] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
