import { useState } from "react";
import { BarChart3, Check, ChevronDown, LockKeyhole, Send, Trophy } from "lucide-react";
import { useCardResponses } from "../lib/useCardResponses";
import type { CardResult, DecryptedMessageItem, MessagePlaintextPayload } from "../types/messaging";
import { CardIcon, cards } from "./CardIcon";

export function Results({result}: { result:CardResult }) {
  return <section className="chat-card final-card">
    <div className="response-top"><Trophy size={18}/> Final results · {cards[result.type].label}</div>
    <h4>{result.title}</h4>
    <Breakdown {...result}/>
    <small>{result.total} {result.total === 1 ? "response" : "responses"} · Closed</small>
  </section>;
}

function Breakdown({options,counts,total}:Pick<CardResult,"options"|"counts"|"total">) {
  return <div className="breakdown">
    {options.map((label,i) => {
      const count = counts[i];
      const pct = total ? Math.round(count / total * 100) : 0;
      return <div key={i}>
        <div className="card-line"><span>{label}</span><b>{count} · {pct}%</b></div>
        <div className="meter"><div style={{width:pct+"%"}}/></div>
      </div>;
    })}
  </div>;
}

export function ResponseCard({message, userId, final, send}:{
  message:DecryptedMessageItem; userId:string; final:boolean;
  send:(kind:"decision", payload:MessagePlaintextPayload) => Promise<void>;
}) {
  const {poll,event,decision,visibility} = message.decryptedPayload!;
  const type = poll ? "poll" : event ? "event" : "decision";
  const title = poll?.question ?? event?.title ?? decision?.title ?? "";
  const options = poll?.options ?? (event ? ["Going","Maybe","Can’t go"] : ["Agree","Discuss","Disagree"]);
  const owner = userId === message.senderId;
  const totals = owner || visibility !== "private";
  const showNames = owner || visibility === "names";
  const {state,failed,respond,refresh,saving} = useCardResponses(message,userId,options.length);
  const [pending,setPending] = useState(false);
  const [published,setPublished] = useState(false);
  const [error,setError] = useState("");
  const entries = state?.entries.filter(e => e.indexes.length) ?? [];
  const counts = options.map((_,i) => entries.filter(e => e.indexes.includes(i)).length);
  const mine = entries.find(e => e.mine)?.indexes ?? [];
  const closed = final || state?.closed || published;
  const total = entries.length;

  async function perform(fn:()=>Promise<void>) {
    if (pending || closed) return;
    setPending(true);
    setError("");
    try { await fn(); }
    catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
      void refresh();
    } finally { setPending(false); }
  }
  function publish() {
    if (!state) return;
    const result:CardResult = {id:message.id,revision:state.revision,type,title,options,counts,total};
    void perform(async () => {
      await send("decision", {
        text:"",result,
        decision:{title:"Final results · "+title,outcome:options.map((opt,i) => opt+" · "+counts[i]).join("\n")},
      });
      setPublished(true);
    });
  }
  return <section className={"chat-card response-card kind-"+type} aria-busy={pending || saving}>
    <header>
      <CardIcon type={type}/>
      <div><small>{cards[type].label} · {closed ? "Closed" : owner ? "Your results" : "Your response"}</small>
        <h4>{title}</h4></div>
    </header>
    {event && <div className="card-context">
      <strong>{new Date(event.startsAt).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</strong>
      {event.location && (/^https:\/\/\S+$/i.test(event.location)
        ? <a href={event.location} target="_blank" rel="noreferrer">{event.location} ↗</a> : <p>{event.location}</p>)}
      {event.description && <p>{event.description}</p>}
    </div>}
    {decision && <div className="card-context"><strong>{decision.outcome}</strong>{decision.rationale && <p>{decision.rationale}</p>}</div>}
    {failed ? <button onClick={() => void refresh()}>Retry loading responses</button> : !state ? <small>Loading responses…</small> : <>
      {!owner && <>
        <small>{closed ? "Your selection" : poll?.allowMultiple ? "Choose one or more" : "Choose one"}</small>
        <div className="response-options">
          {options.map((opt,i) => {
            const selected = mine.includes(i);
            const others = poll?.allowMultiple ? mine.filter(j => j !== i) : [];
            return <button key={i} aria-pressed={selected} disabled={closed || pending}
              onClick={() => {
                setError("");
                void respond(selected ? others : [...others,i]).catch(err => {
                  setError(err instanceof Error ? err.message : "Response not saved. Please try again.");
                  void refresh();
                });
              }}>
              <span>{selected && <Check size={14}/>}</span>{opt}
            </button>;
          })}
        </div>
        <small className="response-note"><LockKeyhole size={13}/>{visibility === "private" ? "Only you and the creator see your choice." :
          visibility === "totals" ? "The creator sees names. Others see totals." : "Everyone can see your choice."}</small>
      </>}
      {totals && <>
        <div className="response-top"><BarChart3 size={16}/>{total} {total === 1 ? "response" : "responses"}{poll?.allowMultiple && " · Multiple choice"}</div>
        <Breakdown options={options} counts={counts} total={total}/>
        {showNames && !!total && <details>
          <summary>Who responded <ChevronDown size={15}/></summary>
          {entries.map((entry,i) => <div key={i} className="person-answer">
            <b>{entry.mine ? "You" : entry.name}</b>
            <span>{entry.indexes.map(idx => options[idx]).join(", ")}</span>
          </div>)}
        </details>}
      </>}
      {!!state.unreadable && <small role="alert">Some responses could not be decrypted.</small>}
      {owner && !closed && <>
        <small>{visibility === "private" ? "Private responses" : visibility === "totals" ? "Shared totals" : "Shared names and totals"} · Final results include counts only.</small>
        <button className="publish-results" disabled={pending || !!state.unreadable} onClick={publish}>
          <Send size={15}/>{pending ? "Sharing…" : "Close & share results"}
        </button>
      </>}
      {closed && <small>Responses closed · Results shared in chat</small>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
