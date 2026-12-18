import { useEffect, useState } from "react";
import { Envelope } from "./Art";
import { short, type Letter } from "./model";
import { vault, type Office } from "./post";

export function Shelf({ list, open, me }: { list: Letter[]; open: (id: string) => void; me: string }) {
  return (
    <section className="ll-shelf">
      <h2>My keepsake box</h2>
      <p>
        {list.length
          ? "Pick a letter to read it again."
          : "Use Keep inside a letter to start your collection."}
      </p>
      <div className="ll-wood">
        {list.map((l, i) => (
          <button key={l.id} onClick={() => open(l.id)} style={{ rotate: (i % 2 ? 4 : -4) + "deg" }}>
            <Envelope cover={l.cover} broken={!!l.opened} />
            <strong>{l.sender === me ? l.toName : l.fromName}</strong>
            <small>
              {l.collection} · {short(l.created)}
            </small>
          </button>
        ))}
      </div>
    </section>
  );
}

type Reminder = { to: string; day: string; title: string };
export function Reminders({ office, write }: { office: Office; write: (id: string) => void }) {
  const [list, setList] = useState<Reminder[]>([]),
    [show, toggle] = useState(false),
    [error, warn] = useState("");
  useEffect(() => {
    void vault<Reminder[]>(office.owner, "dates")
      .then((data) => setList(data ?? []))
      .catch(() => warn("Unable to read reminders."));
  }, [office.owner]);
  async function save(items: Reminder[]) {
    try {
      await vault(office.owner, "dates", items);
      setList(items);
      toggle(false);
      warn("");
    } catch {
      warn("Could not save the reminder.");
    }
  }
  function name(to: string) {
    return office.people.find((p) => p.id === to)?.displayName ?? "Friend";
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const events = list
    .map((item, i) => ({
      ...item,
      i,
      days: Math.round((Date.parse(item.day + "T00:00:00") - today.valueOf()) / 86400000),
    }))
    .sort((a, b) => a.days - b.days);
  return (
    <details className="ll-dates">
      <summary>Occasion reminders · {list.length}</summary>
      <p>Shown in Little Letters on this device, starting 7 days before the date.</p>
      {events.map((r) => (
        <div className="ll-row" key={r.i}>
          <button onClick={() => write(r.to)}>
            {r.title} · {name(r.to)} · {r.day}
          </button>
          <button
            aria-label="Remove reminder"
            onClick={() => void save(list.filter((_, k) => k !== r.i))}
          >
            ×
          </button>
        </div>
      ))}
      {show ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void save([
              ...list,
              { title: String(f.get("title")), to: String(f.get("to")), day: String(f.get("day")) },
            ]);
          }}
        >
          <select name="to" aria-label="Remind me to write to">
            {office.people.map((p) => (
              <option value={p.id} key={p.id}>
                {p.displayName}
              </option>
            ))}
          </select>
          <input name="title" placeholder="Birthday, anniversary…" maxLength={36} required />
          <input name="day" type="date" aria-label="Occasion date" required />
          <button>Save reminder</button>
        </form>
      ) : (
        <button onClick={() => toggle(true)}>+ Add a reminder</button>
      )}
      {error && <span role="alert">{error}</span>}
    </details>
  );
}

export function ComingUp({ office, write }: { office: Office; write: (id: string) => void }) {
  const [list, setList] = useState<Reminder[]>([]);
  useEffect(() => {
    void vault<Reminder[]>(office.owner, "dates")
      .then((data) => setList(data ?? []))
      .catch(() => {});
  }, [office.owner]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return (
    <>
      {list.map((r, i) => {
        const days = Math.round((Date.parse(r.day + "T00:00:00") - today.valueOf()) / 86400000);
        const name = office.people.find((p) => p.id === r.to)?.displayName;
        return days >= 0 && days <= 7 && name ? (
          <button key={i} className="ll-memory" onClick={() => write(r.to)}>
            📅 {r.title} · {days === 0 ? "Today" : r.day}
            <b>Write to {name}</b>
          </button>
        ) : null;
      })}
    </>
  );
}
