import {
  ChevronLeft,
  Plus,
  Radio,
  Search,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiError, createChannel, fetchChannels } from "../../../lib/api";
import type { ChannelSummary } from "../../../types/community";
import { UserAvatar } from "../UserAvatar";

interface ChannelsPanelProps {
  selectedChannelId: string | null;
  isPreview?: boolean;
  onSelectChannel: (channel: ChannelSummary) => void;
}

export function ChannelsPanel({
  selectedChannelId,
  isPreview = false,
  onSelectChannel,
}: ChannelsPanelProps) {
  const [subView, setSubView] = useState<"list" | "create">("list");
  const [channels, setChannels] = useState<ChannelSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(!isPreview);
  const [error, setError] = useState<string | null>(null);

  // Create channel form
  const [handle, setHandle] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [creating, setCreating] = useState(false);

  const loadChannels = useCallback(
    async (q?: string) => {
      if (isPreview) return;
      setLoading(true);
      try {
        const res = await fetchChannels(q);
        setChannels(res.channels);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Unable to load channels"
        );
      } finally {
        setLoading(false);
      }
    },
    [isPreview]
  );

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!handle.trim() || !name.trim() || isPreview) return;
    setCreating(true);
    setError(null);
    try {
      const res = await createChannel({
        handle: handle.trim().toLowerCase().replace(/^@/, ""),
        name: name.trim(),
        description: description.trim() || null,
        isPublic,
      });
      setChannels((prev) => [res.channel, ...prev]);
      onSelectChannel(res.channel);
      setHandle("");
      setName("");
      setDescription("");
      setSubView("list");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to create channel"
      );
    } finally {
      setCreating(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filtered = channels.filter((c) => {
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q)
    );
  });

  const myChannels = filtered.filter((c) => c.isOwner || c.isAdmin);
  const followedChannels = filtered.filter(
    (c) => !c.isOwner && !c.isAdmin && c.isFollowing
  );
  const discoverChannels = filtered.filter(
    (c) => !c.isOwner && !c.isAdmin && !c.isFollowing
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
            aria-label="Back to channels"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#1D1D22]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="text-[20px] font-semibold text-[#1D1D22]">
            Create Channel
          </h2>
        </div>

        <form onSubmit={handleCreate} className="flex-1 space-y-4 overflow-y-auto px-5 py-2 thin-scroll">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#60606A]">
              Channel name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Product Updates"
              className="h-[44px] w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] focus:border-[#8B5CF6] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#60606A]">
              Handle *
            </label>
            <input
              type="text"
              required
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="e.g. product_updates"
              className="h-[44px] w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] focus:border-[#8B5CF6] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#60606A]">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this channel about?"
              className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] focus:border-[#8B5CF6] focus:bg-white focus:outline-none"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[#ECECEF] px-3.5 py-3">
            <span className="text-[13px] font-medium text-[#1D1D22]">
              Public channel
            </span>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-4 w-4 accent-[#8B5CF6]"
            />
          </label>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={creating || !name.trim() || !handle.trim()}
            className="w-full rounded-full bg-[#8B5CF6] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#7C4DFF] disabled:opacity-50"
          >
            {creating ? "Creating..." : "Create Channel"}
          </button>
        </form>
      </div>
    );
  }

  const renderChannelItem = (channel: ChannelSummary) => {
    const selected = channel.id === selectedChannelId;
    return (
      <li key={channel.id}>
        <button
          type="button"
          onClick={() => onSelectChannel(channel)}
          className={`mx-2 flex min-h-[72px] w-[calc(100%-16px)] items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition ${
            selected ? "bg-[#F1EBFF]" : "hover:bg-[#F5F5F7]"
          }`}
        >
          <UserAvatar
            seed={channel.id}
            name={channel.name}
            avatarBlobId={channel.iconBlobId}
            size="xl"
            statusBorderClass="border-white"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[15px] font-semibold text-[#1D1D22]">
                {channel.name}
              </p>
              {channel.isFollowing && (
                <span className="shrink-0 rounded-full bg-[#F1EBFF] px-2 py-0.5 text-[10.5px] font-medium text-[#7C4DFF]">
                  Following
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-[13px] text-[#85858F]">
              @{channel.handle} · {channel.followerCount} followers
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
          Channels
        </h2>
        <button
          type="button"
          onClick={() => setSubView("create")}
          aria-label="Create channel"
          title="Create channel"
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#60606A] transition hover:bg-[#F5F5F7] hover:text-[#7C4DFF]"
        >
          <Plus className="h-[20px] w-[20px]" strokeWidth={2} />
        </button>
      </div>

      <div className="px-5 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85858F]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search channels"
            className="h-[44px] w-full rounded-full border border-transparent bg-[#F5F5F7] pl-10 pr-4 text-[13.5px] text-[#1D1D22] placeholder-[#85858F] transition focus:border-[#8B5CF6]/40 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="mx-5 mb-2 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto pb-4 thin-scroll">
        {loading ? (
          <p className="px-5 py-10 text-center text-[13px] text-[#85858F]">
            Loading channels...
          </p>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F1EBFF] text-[#8B5CF6]">
              <Radio className="h-5 w-5" />
            </div>
            <p className="text-[14px] font-medium text-[#60606A]">
              No channels yet
            </p>
            <button
              type="button"
              onClick={() => setSubView("create")}
              className="mt-2 text-[13px] font-medium text-[#7C4DFF] hover:underline"
            >
              Create a channel
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {myChannels.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                  My Channels
                </h3>
                <ul className="space-y-0.5">
                  {myChannels.map(renderChannelItem)}
                </ul>
              </section>
            )}

            {followedChannels.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                  Followed
                </h3>
                <ul className="space-y-0.5">
                  {followedChannels.map(renderChannelItem)}
                </ul>
              </section>
            )}

            {discoverChannels.length > 0 && (
              <section>
                <h3 className="px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#85858F]">
                  Discover
                </h3>
                <ul className="space-y-0.5">
                  {discoverChannels.map(renderChannelItem)}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
