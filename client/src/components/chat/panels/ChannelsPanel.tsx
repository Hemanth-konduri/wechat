import { BellOff, ChevronRight, LockKeyhole, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiError, fetchChannels } from "../../../lib/api";
import type { ChannelSummary } from "../../../types/community";
import { PanelRowSkeletons } from "../LoadingSkeletons";
import { UserAvatar } from "../UserAvatar";
import "./channels.css";

interface ChannelsPanelProps {
  selectedChannel: ChannelSummary | null;
  isPreview?: boolean;
  onCreate: () => void;
  onSelectChannel: (channel: ChannelSummary) => void;
}

export function followerLabel(count: number) {
  return count.toLocaleString() + (count === 1 ? " follower" : " followers");
}

export function ChannelsPanel({
  selectedChannel,
  isPreview = false,
  onCreate,
  onSelectChannel,
}: ChannelsPanelProps) {
  const [channels, setChannels] = useState<ChannelSummary[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let stale = false;
    setLoading(true);
    setError("");
    const request = isPreview && import.meta.env.DEV
      ? import("../../../dev/previewChannels").then((mod) => ({ channels: mod.channels }))
      : fetchChannels();
    request.then(({ channels }) => {
      if (!stale) setChannels(channels);
    }).catch((err) => {
      if (!stale) setError(err instanceof ApiError ? err.message : "Unable to load channels");
    }).finally(() => {
      if (!stale) setLoading(false);
    });
    return () => { stale = true; };
  }, [isPreview, retry]);

  useEffect(() => {
    if (!selectedChannel || loading) return;
    setChannels((items) => items.some((item) => item.id === selectedChannel.id)
      ? items.map((item) => item.id === selectedChannel.id ? selectedChannel : item)
      : [selectedChannel, ...items]);
  }, [selectedChannel, loading]);

  const search = query.trim().toLowerCase().replace(/^@/, "");
  const results = channels.filter((c) =>
    c.name.toLowerCase().includes(search) || c.handle.toLowerCase().includes(search)
  );
  const groups = [
    { label: "Your channels", items: results.filter((c) => c.isOwner || c.isAdmin) },
    { label: "Following", items: results.filter((c) => !c.isAdmin && !c.isOwner && c.isFollowing) },
    { label: "Discover", items: results.filter((c) => !c.isAdmin && !c.isOwner && !c.isFollowing) },
  ];

  return (
    <div className="channel-list flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-5 pb-3 pt-5">
        <h2 className="text-[28px]">Channels</h2>
        <button className="channel-add" aria-label="Create channel" title="Create channel" onClick={onCreate}>
          <Plus size={21} />
        </button>
      </div>
      <label className="channel-search">
        <Search size={17} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          aria-label="Search channels" placeholder="Search channels" />
      </label>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto pb-5">
        {loading ? <PanelRowSkeletons count={5} /> : error ? (
          <div className="channel-notice" role="alert">
            {error}
            <button onClick={() => setRetry((n) => n + 1)}>Try again</button>
          </div>
        ) : !results.length ? (
          <div className="channel-notice">
            <img src="/channel-radio.svg" alt="" width="104" />
            <strong>{search ? "No channels found" : "No channels yet"}</strong>
            <button onClick={search ? () => setQuery("") : onCreate}>
              {search ? "Clear search" : "Create a channel"}
            </button>
          </div>
        ) : groups.map(({ label, items }) => items.length > 0 && (
          <section key={label}>
            <h3>{label} <span>{items.length}</span></h3>
            <ul>
              {items.map((channel) => (
                <li key={channel.id}>
                  <button className="channel-row" aria-current={selectedChannel?.id === channel.id}
                    onClick={() => onSelectChannel(channel)}>
                    <UserAvatar seed={channel.id} name={channel.name} avatarBlobId={channel.iconBlobId} size="lg" />
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate">{channel.name}</strong>
                      <span className="block truncate text-[13px] text-[#59736c]">
                        @{channel.handle} · {followerLabel(channel.followerCount)}
                      </span>
                    </span>
                    {!channel.isPublic ? <LockKeyhole size={15} aria-label="Private" /> :
                      channel.muted ? <BellOff size={15} aria-label="Muted" /> : <ChevronRight size={16} />}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
