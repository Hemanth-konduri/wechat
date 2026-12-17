import { ResponseCard, Results } from "./ResponseCard";
import { LocationMap } from "./LocationMap";
import { useEffect, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cards, CardIcon, type CardType } from "./CardIcon";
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
  onSendRichMessage,
  onUpdateLiveLocation,
}: RichMessageCardProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const payload = message.decryptedPayload;
  const live = payload?.liveLocation;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!live) return;
    const left = Date.parse(live.expiresAt) - Date.now();
    if (left <= 0 || !Number.isFinite(left)) return;
    const timer = window.setTimeout(() => tick(n => n+1), left + 50);
    return () => clearTimeout(timer);
  }, [live]);
  if (!payload || message.deletedAt) return null;

  async function act(action: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setError("");
    try { await action(); }
    catch (err) { setError(err instanceof Error ? err.message : "Couldn’t send your response. Try again."); }
    finally { setPending(false); }
  }

  function card(type: CardType, title: string, children: ReactNode) {
    return <section className="chat-card" aria-busy={pending}>
      <header><CardIcon type={type}/><div><small>{cards[type].label}</small><h4>{title}</h4></div></header>
      {children}
      {error && <p role="alert">{error}</p>}
    </section>;
  }

  if (message.kind === "decision" && payload.result) return <Results result={payload.result}/>;
  if (payload.visibility && (payload.poll || payload.event || payload.decision)) {
    const final = allMessages.some(m => m.senderId === message.senderId && m.decryptedPayload?.result?.id === message.id);
    return <ResponseCard key={message.id} message={message} userId={currentUserId} final={final} send={onSendRichMessage}/>;
  }

  if (message.kind === "poll" && payload.poll) {
    const poll = payload.poll;
    const tally = tallyPollVotes(allMessages, message.id, poll.options.length, currentUserId, poll.allowMultiple);
    return card("poll", poll.question, <>
      <small>{poll.allowMultiple ? "Choose one or more" : "Choose one"} · {tally.totalVoters} {tally.totalVoters === 1 ? "voter" : "voters"}</small>
      {poll.options.map((option,i) => {
        const votes = tally.optionCounts[i];
        const pct = tally.totalVoters ? Math.round(100 * votes / tally.totalVoters) : 0;
        const selected = tally.myVoteIndexes.includes(i);
        const others = poll.allowMultiple ? tally.myVoteIndexes.filter(j => j !== i) : [];
        return <button className="card-vote" key={i} aria-pressed={selected} disabled={pending}
          onClick={() => void act(() => onSendRichMessage("poll_vote", {
            text: "", pollVote: { pollMessageId: message.id, optionIndexes: selected ? others : [...others,i] },
          }))}>
          <i style={{width:pct+"%"}}/><span>{selected && <Check size={15}/>}{option}</span><b>{votes} · {pct}%</b>
        </button>;
      })}
    </>);
  }

  if (message.kind === "event" && payload.event) {
    const event = payload.event;
    const tally = tallyEventRsvps(allMessages, message.id, currentUserId);
    const date = new Date(event.startsAt);
    const place = event.location;
    return card("event", event.title, <>
      <strong>{date.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</strong>
      {place && (/^https:\/\/[^\s]+$/i.test(place) ? <a href={place} target="_blank" rel="noreferrer">{place} ↗</a> : <p>{place}</p>)}
      {event.description && <p>{event.description}</p>}
      <div className="card-rsvp">
        {(["going","maybe","declined"] as const).map(status =>
          <button key={status} disabled={pending || status === tally.myStatus} aria-pressed={status === tally.myStatus}
            onClick={() => void act(() => onSendRichMessage("event_rsvp", {
              text:"", eventRsvp: {eventMessageId: message.id,status},
            }))}>{status === "going" ? "Going" : status === "maybe" ? "Maybe" : "No"} {tally[status]}</button>)}
      </div>
    </>);
  }

  if (message.kind === "decision" && payload.decision) {
    const { title, outcome, rationale } = payload.decision;
    return card("decision",title,<><p className="card-outcome">{outcome}</p>{rationale && <p>{rationale}</p>}</>);
  }

  const pin = live ?? payload.location;
  if (pin && (message.kind === "location" || message.kind === "live_location")) {
    const until = live && new Date(live.expiresAt);
    const active = until && until.getTime() > Date.now();
    return card("location", pin.label || "Shared pin", <>
      <LocationMap pin={pin}/>
      <small>{pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}</small>
      {until && <small>{active ? "Updates until " + until.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : "Updates ended"}</small>}
      <div className="card-line">

        {active && message.senderId === currentUserId && onUpdateLiveLocation &&
          <button disabled={pending} onClick={() => void act(() => onUpdateLiveLocation(message))}>{pending ? "Locating…" : "Refresh pin"}</button>}
      </div>
    </>);
  }
  return <span className="text-xs">{message.decryptedText}</span>;
}
