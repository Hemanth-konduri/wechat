import { tallyEventRsvps, tallyPollVotes } from "../lib/richAggregators";
import type {
  DecryptedMessageItem,
  MessageKind,
  MessagePlaintextPayload,
} from "../types/messaging";

interface RichMessageCardProps {
  message: DecryptedMessageItem;
  allMessages: DecryptedMessageItem[];
  currentUserId: string;
  isOwn?: boolean;
  onSendRichMessage: (
    kind: MessageKind,
    payload: MessagePlaintextPayload
  ) => Promise<void>;
  onUpdateLiveLocation?: (message: DecryptedMessageItem) => Promise<void>;
}

export function RichMessageCard({
  message,
  allMessages,
  currentUserId,
  isOwn = false,
  onSendRichMessage,
  onUpdateLiveLocation,
}: RichMessageCardProps) {
  const payload = message.decryptedPayload;
  if (!payload || message.deletedAt) return null;

  if (message.kind === "poll" && payload.poll) {
    const poll = payload.poll;
    const tally = tallyPollVotes(
      allMessages,
      message.id,
      poll.options.length,
      currentUserId
    );

    const handleToggleOption = (optionIndex: number) => {
      let nextIndexes: number[];
      if (poll.allowMultiple) {
        nextIndexes = tally.myVoteIndexes.includes(optionIndex)
          ? tally.myVoteIndexes.filter((i) => i !== optionIndex)
          : [...tally.myVoteIndexes, optionIndex];
      } else {
        nextIndexes = tally.myVoteIndexes.includes(optionIndex)
          ? []
          : [optionIndex];
      }
      void onSendRichMessage("poll_vote", {
        text: "",
        pollVote: {
          pollMessageId: message.id,
          optionIndexes: nextIndexes,
        },
      });
    };

    return (
      <div className="min-w-60 space-y-2.5">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
            Encrypted Poll {poll.allowMultiple ? "· Multi-select" : ""}
          </span>
          <h4 className="mt-0.5 text-sm font-bold">{poll.question}</h4>
        </div>

        <div className="space-y-1.5">
          {poll.options.map((opt, idx) => {
            const votes = tally.optionCounts[idx] || 0;
            const pct =
              tally.totalVoters > 0
                ? Math.round((votes / tally.totalVoters) * 100)
                : 0;
            const selected = tally.myVoteIndexes.includes(idx);

            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleToggleOption(idx)}
                className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition ${
                  isOwn
                    ? selected
                      ? "border-white/60 bg-white/25 font-semibold"
                      : "border-white/20 bg-white/10 hover:bg-white/20"
                    : selected
                      ? "border-[#6E46FF]/50 bg-[#F2EEFF] font-semibold text-[#4B2CE0]"
                      : "border-neutral-200 bg-white hover:bg-neutral-50"
                }`}
              >
                <div
                  className={`absolute inset-y-0 left-0 transition-all ${
                    isOwn ? "bg-white/20" : "bg-[#6E46FF]/10"
                  }`}
                  style={{ width: `${pct}%` }}
                />
                <div className="relative flex items-center justify-between gap-2">
                  <span>
                    {selected ? "✓ " : ""}
                    {opt}
                  </span>
                  <span className="shrink-0 opacity-85">
                    {votes} ({pct}%)
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] opacity-75">
          {tally.totalVoters} {tally.totalVoters === 1 ? "voter" : "voters"} ·
          Tallied locally
        </p>
      </div>
    );
  }

  if (message.kind === "poll_vote" && payload.pollVote) {
    return (
      <p className="text-xs italic opacity-80">
        Voted in poll ({payload.pollVote.optionIndexes.length} selected)
      </p>
    );
  }

  if (message.kind === "event" && payload.event) {
    const evt = payload.event;
    const tally = tallyEventRsvps(allMessages, message.id, currentUserId);

    const handleRsvp = (status: "going" | "maybe" | "declined") => {
      void onSendRichMessage("event_rsvp", {
        text: "",
        eventRsvp: {
          eventMessageId: message.id,
          status,
        },
      });
    };

    return (
      <div className="min-w-60 space-y-2.5">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
            Encrypted Event
          </span>
          <h4 className="mt-0.5 text-sm font-bold">{evt.title}</h4>
          <p className="mt-1 text-xs opacity-90">
            {new Date(evt.startsAt).toLocaleString()}
          </p>
          {evt.location && (
            <p className="text-xs opacity-80">Location: {evt.location}</p>
          )}
          {evt.description && (
            <p className="mt-1 text-xs opacity-85">{evt.description}</p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ["going", `Going (${tally.going})`],
              ["maybe", `Maybe (${tally.maybe})`],
              ["declined", `No (${tally.declined})`],
            ] as const
          ).map(([status, label]) => (
            <button
              key={status}
              type="button"
              onClick={() => handleRsvp(status)}
              className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                isOwn
                  ? tally.myStatus === status
                    ? "border-white/70 bg-white/25"
                    : "border-white/20 bg-white/10 hover:bg-white/20"
                  : tally.myStatus === status
                    ? "border-[#6E46FF]/50 bg-[#F2EEFF] text-[#4B2CE0]"
                    : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (message.kind === "event_rsvp" && payload.eventRsvp) {
    return (
      <p className="text-xs italic opacity-80">
        RSVP updated: {payload.eventRsvp.status}
      </p>
    );
  }

  if (message.kind === "decision" && payload.decision) {
    const dec = payload.decision;
    return (
      <div className="min-w-56 space-y-1.5">
        <span
          className={`text-[10px] font-semibold uppercase tracking-wider ${
            isOwn ? "text-white/85" : "text-[#6E46FF]"
          }`}
        >
          Decision Recorded
        </span>
        <h4 className="text-sm font-bold">{dec.title}</h4>
        <p
          className={`rounded-xl px-2.5 py-1.5 text-xs font-medium ${
            isOwn ? "bg-white/15" : "bg-white text-neutral-800"
          }`}
        >
          {dec.outcome}
        </p>
        {dec.rationale && (
          <p className="text-xs opacity-80">{dec.rationale}</p>
        )}
      </div>
    );
  }

  if (message.kind === "location" && payload.location) {
    const loc = payload.location;
    const mapUrl = `https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=15/${loc.lat}/${loc.lng}`;
    return (
      <div className="space-y-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
          Shared Location
        </span>
        {loc.label && <p className="text-sm font-semibold">{loc.label}</p>}
        <p className="font-mono text-xs opacity-85">
          {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}
        </p>
        <a
          href={mapUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-block text-xs font-medium underline opacity-90 hover:opacity-100"
        >
          Open in Map ↗
        </a>
      </div>
    );
  }

  if (message.kind === "live_location" && payload.liveLocation) {
    const live = payload.liveLocation;
    const isExpired = new Date(live.expiresAt).getTime() <= Date.now();
    const mapUrl = `https://www.openstreetmap.org/?mlat=${live.lat}&mlon=${live.lng}#map=15/${live.lat}/${live.lng}`;

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-[10px] font-semibold uppercase tracking-wider ${
              isOwn ? "text-white/90" : "text-emerald-600"
            }`}
          >
            {isExpired ? "Live Location Ended" : "Live Location Active"}
          </span>
          <span className="text-[10px] opacity-75">
            Until{" "}
            {new Date(live.expiresAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </div>
        {live.label && <p className="text-sm font-semibold">{live.label}</p>}
        <p className="font-mono text-xs opacity-85">
          {live.lat.toFixed(5)}, {live.lng.toFixed(5)}
        </p>
        <div className="flex items-center gap-3">
          <a
            href={mapUrl}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-medium underline opacity-90 hover:opacity-100"
          >
            Open in Map ↗
          </a>
          {!isExpired &&
            message.senderId === currentUserId &&
            onUpdateLiveLocation && (
              <button
                type="button"
                onClick={() => void onUpdateLiveLocation(message)}
                className={`rounded-lg border px-2 py-0.5 text-[11px] ${
                  isOwn
                    ? "border-white/30 hover:bg-white/15"
                    : "border-neutral-300 bg-white hover:bg-neutral-50"
                }`}
              >
                Refresh Pin
              </button>
            )}
        </div>
      </div>
    );
  }

  return null;
}
