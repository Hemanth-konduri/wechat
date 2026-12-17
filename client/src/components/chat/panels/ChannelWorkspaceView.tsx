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
import { ChannelPostSkeletons } from "../LoadingSkeletons";
import { followerLabel } from "./ChannelsPanel";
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
    if (isPreview) {
      if (import.meta.env.DEV) {
        const { posts } = await import("../../../dev/previewChannels");
        setPosts(posts.filter((item) => item.channelId === channel.id));
      }
      return;
    }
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
    if (publishing || !postBody.trim() || isPreview) return;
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
    <div className="channel-feed channel-scene flex h-full flex-col">
      {/* Header */}
      <header className="channel-head">
        <div className="flex min-w-0 items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to channels"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#203C39] hover:bg-[#F2F6F3]"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          <UserAvatar
            seed={localChannel.id}
            name={localChannel.name}
            avatarBlobId={localChannel.iconBlobId}
            size="lg"
            statusBorderClass="border-white"
          />
          <div className="min-w-0">
            <h1 className="truncate text-[19px] font-extrabold text-[#203C39]">
              {localChannel.name}
            </h1>
            <p className="truncate text-[12.5px] text-[#6D807C]">
              @{localChannel.handle} · {followerLabel(localChannel.followerCount)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {(localChannel.isOwner || localChannel.isAdmin) && (
            <button
              type="button"
              aria-label="Insights"
              aria-expanded={showInsights}
              onClick={() => void handleToggleInsights()}
              className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition ${
                showInsights
                  ? "bg-[#DDF1E9] text-[#1A655C]"
                  : "bg-[#F2F6F3] text-[#496762] hover:text-[#203C39]"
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
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F2F6F3] text-[#496762] hover:text-[#203C39]"
            >
              {localChannel.muted ? (
                <BellOff className="h-4 w-4 text-[#1A655C]" />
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
                  ? "bg-[#F2F6F3] text-[#496762] hover:bg-[#EAEAEF]"
                  : "bg-[#26756B] text-white hover:bg-[#1A655C]"
              }`}
            >
              {localChannel.isFollowing ? "Following" : "Follow"}
            </button>
          )}
        </div>
      </header>

      {/* Body */}
      <div className="channel-body thin-scroll">
        {error && (
          <div className="mb-4 rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}

        {localChannel.description && (
          <div className="mb-5 text-[14px] text-[#496762] [overflow-wrap:anywhere]">
            {localChannel.description}
          </div>
        )}

        {showInsights && insights && (
          <div className="mb-5 grid grid-cols-2 gap-3 rounded-2xl bg-[#DDF1E9] p-4 xl:grid-cols-4">
            <div>
              <p className="text-[11px] font-medium text-[#6D807C]">
                New Followers (30d)
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[#203C39]">
                {insights.totals.newFollowers}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#6D807C]">
                Unfollows
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[#203C39]">
                {insights.totals.unfollows}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#6D807C]">
                Post Views
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[#203C39]">
                {insights.totals.postViews}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#6D807C]">
                Reactions
              </p>
              <p className="mt-1 text-[18px] font-semibold text-[#203C39]">
                {insights.totals.reactions}
              </p>
            </div>
          </div>
        )}

        {loading ? (
          <ChannelPostSkeletons count={3} />
        ) : posts.length === 0 ? (
          <div className="channel-notice">
            <img src="/channel-radio.svg" alt="" width="130" />
            <strong>No updates yet</strong>
            <p>{localChannel.isAdmin || localChannel.isOwner
              ? "Write your first post below."
              : "New posts will appear here."}</p>
          </div>
        ) : (
          <div className="mx-auto max-w-2xl space-y-4">
            {posts.map((post) => (
              <article
                key={post.id}
                className="channel-post"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar seed={post.authorId} name={post.authorDisplayName} size="sm" />
                    <div className="min-w-0">
                      <strong className="block truncate text-sm">{post.authorDisplayName}</strong>
                      <time dateTime={post.createdAt} className="block text-xs text-[#59736c]">
                        {new Date(post.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                      </time>
                    </div>
                  </div>
                  {(localChannel.isOwner || localChannel.isAdmin) && (
                    <button
                      type="button"
                      onClick={() => void handleDeletePost(post.id)}
                      aria-label="Delete post"
                      className="rounded-full p-1.5 text-[#6D807C] hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {post.body && (
                  <p className="mt-3 whitespace-pre-wrap [overflow-wrap:anywhere] text-[15px] leading-relaxed text-[#203C39]">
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
                        aria-pressed={active}
                        type="button"
                        onClick={() => void handleReact(post, emoji)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[13px] transition ${
                          active
                            ? "bg-[#DDF1E9] text-[#1A655C]"
                            : "bg-[#F2F6F3] text-[#496762] hover:bg-[#EAEAEF]"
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
          className="channel-publish"
        >
          <div className="mx-auto flex max-w-2xl items-center gap-2">
            <input
              type="text"
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              aria-label="Channel post"
              maxLength={4000}
              placeholder="Share an update…"
              className="h-[44px] min-w-0 flex-1 bg-transparent px-3 text-[15px] text-[#203C39] placeholder-[#6D807C] focus:outline-none"
            />
            <button
              type="submit"
              disabled={publishing || !postBody.trim() || isPreview}
              aria-label="Publish post"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-2xl bg-[#26756B] text-white transition hover:bg-[#1A655C] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
