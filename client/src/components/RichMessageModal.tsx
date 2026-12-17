import { LocationMap } from "./LocationMap";
import { FormEvent, useEffect, useRef, useState } from "react";
import type { CardVisibility, MessageKind, MessagePlaintextPayload } from "../types/messaging";

import { ArrowLeft, ChevronRight, LocateFixed, LockKeyhole, Plus, Send, X } from "lucide-react";
import { CardIcon, cards, type CardType } from "./CardIcon";

interface RichMessageModalProps {
  anchor: DOMRect;
  onClose: () => void;
  onSend: (
    kind: MessageKind,
    payload: MessagePlaintextPayload
  ) => Promise<void>;
}


export function RichMessageModal({ anchor, onClose, onSend }: RichMessageModalProps) {
  const [tab, setTab] = useState<CardType | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [settings, setSettings] = useState<Partial<Record<CardType, CardVisibility>>>({});
  const visibility = (tab && settings[tab]) || "private";
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);

  const [eventTitle, setEventTitle] = useState("");
  const [eventStartsAt, setEventStartsAt] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [eventDescription, setEventDescription] = useState("");

  const [decisionTitle, setDecisionTitle] = useState("");
  const [decisionOutcome, setDecisionOutcome] = useState("");
  const [decisionRationale, setDecisionRationale] = useState("");

  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [locLabel, setLocLabel] = useState("");
  const [isLive, setIsLive] = useState(false);
  const [liveMinutes, setLiveMinutes] = useState(15);

  const locationRequest = useRef(0);
  const handleUseBrowserLocation = () => {
    setError(null);
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }
    const request = ++locationRequest.current;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (request !== locationRequest.current) return;
        setLocating(false);
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
      },
      (geoErr) => {
        if (request !== locationRequest.current) return;
        setLocating(false);
        setError(geoErr.message || "Unable to access current location");
      }, { timeout: 12000 }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!tab || submitting || (tab === "location" && locating)) return;
    setError(null);
    setSubmitting(true);

    try {
      if (tab === "poll") {
        const cleanedOptions = options.map((o) => o.trim()).filter(Boolean);
        if (!question.trim() || cleanedOptions.length < 2) {
          throw new Error("Enter a question and at least 2 options.");
        }
        if (cleanedOptions.length !== options.length || new Set(cleanedOptions.map(o => o.toLowerCase())).size !== cleanedOptions.length) {
          throw new Error("Give each option a different name.");
        }
        await onSend("poll", {
          visibility,
          text: "",
          poll: {
            question: question.trim(),
            options: cleanedOptions,
            allowMultiple,
          },
        });
      } else if (tab === "event") {
        if (!eventTitle.trim() || !eventStartsAt) {
          throw new Error("Event title and date/time are required.");
        }
        if (!(Date.parse(eventStartsAt) > Date.now())) throw new Error("Choose a future date and time.");
        await onSend("event", {
          visibility,
          text: "",
          event: {
            title: eventTitle.trim(),
            startsAt: new Date(eventStartsAt).toISOString(),
            location: eventLocation.trim() || undefined,
            description: eventDescription.trim() || undefined,
          },
        });
      } else if (tab === "decision") {
        if (!decisionTitle.trim() || !decisionOutcome.trim()) {
          throw new Error("Decision title and outcome are required.");
        }
        await onSend("decision", {
          visibility,
          text: "",
          decision: {
            title: decisionTitle.trim(),
            outcome: decisionOutcome.trim(),
            rationale: decisionRationale.trim() || undefined,
          },
        });
      } else {
        const parsedLat = Number(lat);
        const parsedLng = Number(lng);
        if (
          !lat.trim() || !lng.trim() ||
          !Number.isFinite(parsedLat) ||
          !Number.isFinite(parsedLng) ||
          parsedLat < -90 ||
          parsedLat > 90 ||
          parsedLng < -180 ||
          parsedLng > 180
        ) {
          throw new Error(
            "Enter valid latitude (-90..90) and longitude (-180..180)."
          );
        }

        if (isLive) {
          const expiresAt = new Date(
            Date.now() + liveMinutes * 60 * 1000
          ).toISOString();
          await onSend("live_location", {
            text: "",
            liveLocation: {
              lat: parsedLat,
              lng: parsedLng,
              label: locLabel.trim() || undefined,
              expiresAt,
            },
          });
        } else {
          await onSend("location", {
            text: "",
            location: {
              lat: parsedLat,
              lng: parsedLng,
              label: locLabel.trim() || undefined,
            },
          });
        }
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send encrypted card"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const dialog = useRef<HTMLDialogElement>(null);
  const [locating, setLocating] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    const el = dialog.current!;
    el.scrollTop = 0;
    el.querySelector<HTMLElement>(tab ? "form input" : ".card-choice")?.focus({preventScroll: true});
  }, [tab]);

  const close = () => { if (!submitting) onClose(); };
  const back = () => {
    locationRequest.current++;
    setLocating(false);
    setError(null);
    setTab(null);
  };
  const config = tab && cards[tab];
  return (
    <dialog ref={dialog} aria-labelledby="card-title" data-kind={tab}
      className={tab ? "chat-dialog card-editor thin-scroll" : "chat-dialog card-picker thin-scroll"}
      style={tab ? undefined : {left: Math.max(12, Math.min(anchor.left - 12, window.innerWidth - 320)), bottom: Math.max(12, Math.min(window.innerHeight - anchor.top + 10,window.innerHeight - 350))}}
      onCancel={e => { e.preventDefault(); if (!submitting) tab ? back() : close(); }}
      onClick={e => {
        if (e.currentTarget !== e.target) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) close();
      }}>
      <header>
        {tab && <button className="card-icon-button" disabled={submitting} onClick={back} aria-label="Back to options"><ArrowLeft/></button>}

        <h2 id="card-title">{config ? config.title : "Add to chat"}</h2>
        <button className="card-icon-button" disabled={submitting} onClick={close} aria-label="Close"><X/></button>
      </header>
      {!tab ? Object.values(cards).map(({type,label,hint}) => (
        <button key={type} className="card-choice" onClick={() => setTab(type)}>
          <CardIcon type={type}/><span><strong>{label}</strong><small>{hint}</small></span><ChevronRight size={16}/>
        </button>
      )) : <form onSubmit={handleSubmit}>
        <aside className="creation-art">
          <CardIcon type={tab}/>
          <strong>{tab === "poll" ? question.trim() || "Ask the group" :
            tab === "event" ? eventTitle.trim() || "Make a plan" :
            tab === "decision" ? decisionTitle.trim() || "Get everyone on board" :
            locLabel.trim() || "Drop a pin"}</strong>
          <span>{tab === "location" ? "Share a place with this chat." : "You can see who responds and share the final tally in one tap."}</span>
        </aside>
        <fieldset disabled={submitting}>
          {tab === "poll" && <>
            <label>Question<input required maxLength={240} value={question} onChange={e => setQuestion(e.target.value)} placeholder="Where should we meet?"/></label>
            <div>
              <div className="card-line"><strong>Options</strong><small>{options.length} of 8</small></div>
              {options.map((value,i) => <div className="card-option" key={i}>
                <span>{i+1}</span>
                <input aria-label={"Option " + (i+1)} placeholder={"Option " + (i+1)} maxLength={100} required
                  value={value} onChange={e => setOptions(options.map((old,j) => i===j ? e.target.value : old))}/>
                {options.length > 2 && <button type="button" className="card-icon-button" aria-label={"Remove option " + (i+1)}
                  onClick={() => setOptions(options.filter((_,j) => i!==j))}><X/></button>}
              </div>)}
              {options.length < 8 && <button type="button" className="card-add" onClick={() => {
                setOptions([...options,""]);
                requestAnimationFrame(() => dialog.current?.querySelectorAll<HTMLInputElement>(".card-option input")[options.length]?.focus());
              }}><Plus size={16}/>Add option</button>}
            </div>
            <label className="card-switch">Allow multiple choices<input type="checkbox" role="switch" checked={allowMultiple} onChange={e => setAllowMultiple(e.target.checked)}/></label>
          </>}
          {tab === "event" && <>
            <label>Event name<input required maxLength={120} placeholder="Saturday picnic" value={eventTitle} onChange={e => setEventTitle(e.target.value)}/></label>
            <label>Starts <small>{Intl.DateTimeFormat().resolvedOptions().timeZone}</small><input type="datetime-local" required value={eventStartsAt} onChange={e => setEventStartsAt(e.target.value)}/></label>
            <label>Place <small>Optional</small><input maxLength={200} placeholder="Park entrance or meeting link" value={eventLocation} onChange={e => setEventLocation(e.target.value)}/></label>
            <label>Details <small>Optional</small><textarea maxLength={1000} placeholder="What should everyone bring?" value={eventDescription} onChange={e => setEventDescription(e.target.value)}/></label>
          </>}
          {tab === "decision" && <>
            <label>Topic<input required maxLength={120} placeholder="Weekend plans" value={decisionTitle} onChange={e => setDecisionTitle(e.target.value)}/></label>
            <label>Proposed decision<textarea required maxLength={800} placeholder="We’ll take the early train." value={decisionOutcome} onChange={e => setDecisionOutcome(e.target.value)}/></label>
            <label>Reason <small>Optional</small><textarea maxLength={800} placeholder="Why this works for everyone" value={decisionRationale} onChange={e => setDecisionRationale(e.target.value)}/></label>
          </>}
          {tab === "location" && <>
            <label>Place name <small>Optional</small><input maxLength={120} placeholder="Meet by the fountain" value={locLabel} onChange={e => setLocLabel(e.target.value)}/></label>
            <button type="button" className="card-add" disabled={locating} onClick={handleUseBrowserLocation}><LocateFixed size={18}/>{locating ? "Finding your location…" : "Use my current location"}</button>
            <div className="card-coordinates">
              <label>Latitude<input required type="number" min="-90" max="90" step="any" placeholder="12.9716" disabled={locating} value={lat} onChange={e => setLat(e.target.value)}/></label>
              <label>Longitude<input required type="number" min="-180" max="180" step="any" placeholder="77.5946" disabled={locating} value={lng} onChange={e => setLng(e.target.value)}/></label>
            </div>
            {lat && lng && Math.abs(+lat) <= 90 && Math.abs(+lng) <= 180 && <LocationMap pin={{lat:+lat,lng:+lng}}/>}
            <label className="card-switch">Let me update this pin<input type="checkbox" role="switch" checked={isLive} onChange={e => setIsLive(e.target.checked)}/></label>
            {isLive && <label>Update window<select value={liveMinutes} onChange={e => setLiveMinutes(+e.target.value)}>
              <option value={15}>15 minutes</option><option value={60}>1 hour</option><option value={480}>8 hours</option>
            </select><small>Tap Refresh pin in chat to share a new position. The last pin stays visible after the window closes.</small></label>}
          </>}
          {tab !== "location" && <div className="card-privacy">
            <strong>What can others see?</strong>
            <div role="group" aria-label="Response visibility">
              {(["private","totals","names"] as const).map(v => <button type="button" key={v}
                aria-pressed={visibility === v} onClick={() => setSettings(prev => ({ ...prev, [tab]: v }))}>
                {v === "private" ? "Own choice" : v === "totals" ? "Totals" : "Names + totals"}
              </button>)}
            </div>
            <small>{visibility === "private" ? "Only you see individual answers. You can share totals later." :
              visibility === "totals" ? "Everyone sees live counts without voter names." : "Everyone can see who chose each option."}</small>
          </div>}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <footer>
          <small><LockKeyhole size={13}/>End-to-end encrypted</small>
          <button type="submit" disabled={submitting || (tab === "location" && locating)}>{submitting ? "Sending…" : cards[tab].action}<Send size={16}/></button>
        </footer>
      </form>}
    </dialog>
  );
}
