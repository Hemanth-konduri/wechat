import { Postage, stampNames } from "./Prints";
import { Shelf, Reminders, ComingUp } from "./Memories";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookHeart,
  ChevronDown,
  Clock3,
  Flag,
  Inbox,
  LockKeyhole,
  Mailbox as MailIcon,
  PenLine,
  Sparkles,
  Send,
  Settings2,
  Stamp,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { blockUser, submitReport } from "../../lib/api";
import {
  asleep,
  blank,
  eligible,
  full,
  prizes,
  remaining,
  short,
  status,
  type Draft,
  type Letter,
  type Paper,
} from "./model";
import { draftChange, drafts } from "./post";
import { rustle } from "./media";
import { Envelope, Postbox, Scratch } from "./Art";
import { Desk } from "./Desk";
import { Opening } from "./Opening";
import { Reader } from "./Reader";
import type { useLetters } from "./useLetters";
import "./letters.css";
import "./studio.css";

const folders = [
  ["Inbox", Inbox],
  ["Sent", Send],
  ["Travelling", MailIcon],
  ["Scheduled", Clock3],
  ["Drafts", PenLine],
  ["Keepsakes", BookHeart],
  ["Stamps", Stamp],
  ["Settings", Settings2],
] as const;
type Folder = (typeof folders)[number][0];
export default function Mailbox({
  state,
  leave,
  startWithBree: _startWithBree,
}: {
  startWithBree: boolean;
  state: ReturnType<typeof useLetters>;
  leave: () => void;
}) {
  const { box, office, refresh, offset, unread } = state,
    me = office.me.id;
  const [folder, folderTo] = useState<Folder>("Inbox"),
    [id, focus] = useState(""),
    [query, find] = useState("");
  const [now, clock] = useState(() => Date.now() + offset.current),
    [sort, order] = useState("Newest");
  const [aiDraft, setAiDraft] = useState(false);
  const [draft, write] = useState<Draft | undefined>(undefined),
    [saved, load] = useState<Draft[]>([]);
  const [reader, read] = useState<Paper>(),
    [busy, working] = useState(false),
    [error, warn] = useState("");
  const [answer, enter] = useState(""),
    [scratched, scratch] = useState(false),
    [anim, animate] = useState(false);
  const [reporting, report] = useState(false);
  const [sound, soundOn] = useState(() => localStorage.getItem("letters.sound") !== "off");
  const hold = useRef(0);
  const envelope = useRef<HTMLDivElement>(null);
  const row = box.letters.find((l) => l.id === id);
  const isInbox = folder === "Inbox",
    shelf = folder === "Keepsakes",
    special = folder === "Stamps" || folder === "Settings";
  const incoming = box.letters.filter((l) => l.recipient === me && l.delivered);
  const outgoing = box.letters.filter((l) => l.sender === me);
  const route = outgoing.filter((l) => !l.delivered && Date.parse(l.arrive) - now <= 3600000);
  const scheduled = outgoing.filter(
    (l) =>
      (!l.delivered && Date.parse(l.arrive) - now > 3600000) ||
      (Date.parse(l.unlock) > now && l.cover.capsule),
  );
  const all = isInbox
    ? incoming
    : folder === "Sent"
      ? outgoing
      : folder === "Scheduled"
        ? scheduled
        : folder === "Travelling"
          ? route
          : shelf
            ? box.letters.filter((l) => l.collection)
            : [];
  const person = (l: Letter) => (l.sender === me ? l.toName : l.fromName);
  const group = (l: Letter) =>
    sort === "Person"
      ? person(l)
      : sort === "Collection"
        ? l.collection || ""
        : sort === "Year"
          ? l.created.slice(0, 4)
          : "";
  const list = all
    .filter((l) =>
      [person(l), l.cover.occasion, l.collection, l.created.slice(0, 4)]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        group(a).localeCompare(group(b)) ||
        Date.parse(isInbox ? b.arrive : b.created) - Date.parse(isInbox ? a.arrive : a.created),
    );
  const today = new Date(now);
  const memory = incoming.find((l) => {
    const date = new Date(l.arrive);
    return (
      !!l.opened &&
      date.getFullYear() < today.getFullYear() &&
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth()
    );
  });
  const locked = row && asleep(row, me, now);
  const fresh = row && eligible(row, me);
  const needsSecret = fresh && ["pin", "question"].includes(row.cover.lock);
  const needsScratch = fresh && row.cover.lock === "scratch" && !scratched;
  const chain = row && box.letters.filter((x) => x.parent === row.id || x.id === row.parent);
  useEffect(() => {
    const t = setInterval(() => clock(Date.now() + offset.current), 1000);
    return () => {
      clearInterval(t);
      clearTimeout(hold.current);
    };
  }, [offset]);
  useEffect(() => {
    if (!draft)
      void drafts(office.owner)
        .then(load)
        .catch(() => warn("Device drafts unavailable."));
  }, [draft, office.owner]);
  function select(next: string) {
    clearTimeout(hold.current);
    report(false);
    focus(next);
    enter("");
    scratch(false);
    warn("");
    read(undefined);
  }
  function openFolder(f: Folder) {
    folderTo(f);
    find("");
    order("Newest");
    select("");
  }
  function writeTo(to = "", parent: string | null = null) {
    if (saved.length >= 20) {
      openFolder("Drafts");
      warn("Remove a draft first. You can keep 20 on this device.");
      return;
    }
    const next = blank(to, parent);
    if (parent) next.cover.occasion = "A reply";
    read(undefined);
    write(next);
  }
  async function run(fn: () => Promise<void>) {
    warn("");
    working(true);
    try {
      await fn();
    } catch (e) {
      warn((e as Error).message || "Unable to complete that action.");
    } finally {
      working(false);
    }
  }
  function open() {
    if (!row || busy || locked || needsScratch) return;
    const l = row;
    if (needsSecret && row.cover.lock === "pin" && !/^\d{4,12}$/.test(answer.trim())) {
      warn("Enter the 4–12 digit PIN, including any leading zeros.");
      return;
    }
    if (sound && fresh) rustle();
    void run(async () => {
      const paper = await office.read(l, answer);
      if (fresh) {
        await office.action(l.id, "open", { answer: answer.trim() });
        enter("");
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
          animate(true);
        }
        void refresh();
      }
      read(paper);
    });
  }
  function start() {
    clearTimeout(hold.current);
    hold.current = window.setTimeout(open, 550);
  }
  function stop() {
    clearTimeout(hold.current);
  }
  function stampList() {
    return (
      <div className="ll-album">
        {stampNames.map((s, i) => {
          const free = i < 22 || box.awards[i - 22];
          return (
            <div className={free ? "" : "faded"} key={s}>
              <b>
                <Postage index={i} />
              </b>
              <small>
                {!free && <LockKeyhole size={13} />}
                {prizes[i - 22] || s}
              </small>
            </div>
          );
        })}
      </div>
    );
  }
  const navigation = (
    <>
      <div className="ll-heading">
        <button onClick={leave} aria-label="Back to chats" title="Back to chats">
          <ArrowLeft size={19} />
        </button>
        <h1>Little Letters</h1>
        <button aria-label="Letter settings" onClick={() => openFolder("Settings")}>
          <Settings2 size={20} />
        </button>
      </div>
      <button className="ll-primary ll-write" onClick={() => writeTo()}>
        <PenLine size={18} />
        Write a letter
      </button>
      <button
        className="bree-create"
        onClick={() => {
          state.toast("Create with Bree is coming soon!");
        }}
      >
        <Sparkles size={17} /> Create with Bree
      </button>
      <div className="ll-row ll-folder-select">
        <ChevronDown size={17} />
        <select
          aria-label="Mailbox folder"
          value={folder}
          onChange={(e) => openFolder(e.target.value as Folder)}
        >
          {folders.map(([name]) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <small>{folder === "Drafts" ? saved.length : special ? "" : all.length}</small>
      </div>
      <div className="ll-quick">
        {folders
          .filter(([name]) => name !== "Settings")
          .map(([name, Icon]) => (
            <button
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={name === folder}
              onClick={() => openFolder(name)}
            >
              <Icon size={18} />
              {name === "Inbox" && !!unread && <i />}
            </button>
          ))}
      </div>
    </>
  );
  const prefs = (
    <div className="ll-prefs">
      <h2>Your post office</h2>
      <p>
        Up to 3 letters in 24 hours and 15 in 7 days. Leave 30 minutes between letters to one person. Up
        to 10 can travel at once. Cancelled letters still count.
      </p>
      <label>
        Who can send letters
        <select
          value={box.audience}
          disabled={busy}
          onChange={(e) => {
            const audience = e.target.value;
            void run(async () => {
              await office.action("", "preferences", { audience });
              await refresh();
            });
          }}
        >
          <option value="friends">Contacts and direct chats</option>
          <option value="contacts">Contacts only</option>
          <option value="nobody">Only myself</option>
        </select>
      </label>
      <button
        aria-pressed={sound}
        onClick={() => {
          soundOn(!sound);
          localStorage.setItem("letters.sound", sound ? "off" : "on");
        }}
      >
        {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}Paper sounds & haptics{" "}
        {sound ? "on" : "off"}
      </button>
      <button aria-pressed={state.alerts} onClick={() => void state.toggleAlerts()}>
        Browser alerts {state.alerts ? "on" : "off"}
      </button>
      <small>
        Receive a private alert when this browser tab is in the background. Sender names stay inside
        Breev.
      </small>
      <Reminders office={office} write={writeTo} />
      <p>
        Opening dates follow your read receipt settings. Replies and reactions are visible to the sender.
        Drafts stay on this device. Keep your encryption keys for future letters.
      </p>
    </div>
  );
  return (
    <>
      <aside
        className={"ll ll-list" + (row || draft ? " ll-hide-mobile" : "")}
        inert={!!draft || !!reader || busy}
      >
        {navigation}
        {!special && folder !== "Drafts" && (
          <input
            type="search"
            placeholder="Search by name, occasion or year"
            aria-label="Search letters"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
        )}
        {shelf && (
          <label>
            Sort by
            <select value={sort} onChange={(e) => order(e.target.value)}>
              {["Newest", "Person", "Year", "Collection"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        <div className="ll-stack">
          {isInbox && !query && <ComingUp office={office} write={writeTo} />}
          {memory && isInbox && !query && (
            <button className="ll-memory" onClick={() => select(memory.id)}>
              🌷 On this day · {short(memory.arrive)}
              <b>A letter from {memory.fromName}</b>
            </button>
          )}
          {special && (
            <div className="ll-only-mobile">{folder === "Settings" ? prefs : stampList()}</div>
          )}
          {special && (
            <p className="ll-only-desktop">
              {folder === "Settings"
                ? "Make your mailbox feel like home."
                : "Collect 30 stamps. Send letters to earn the last eight."}
            </p>
          )}
          {folder === "Drafts" && (
            <>
              <p>Encrypted on this device · {saved.length} / 20</p>
              {saved.map((d) => (
                <div className="ll-row" key={d.id}>
                  <button onClick={() => write(d)}>
                    {office.people.find((p) => p.id === d.recipient)?.displayName || "Unaddressed"} ·{" "}
                    {short(d.changed)}
                  </button>
                  <button
                    aria-label="Delete draft"
                    onClick={() => {
                      if (confirm("Delete this draft?"))
                        void run(async () => {
                          await draftChange(office.owner, d.id);
                          load(await drafts(office.owner));
                        });
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
            </>
          )}
          {shelf && (
            <div className="ll-only-mobile">
              <Shelf me={me} list={list} open={select} />
            </div>
          )}
          {list.map((l, i) => (
            <div className={shelf ? "ll-only-desktop" : ""} key={l.id}>
              {group(l) && (!i || group(list[i - 1]) !== group(l)) && (
                <b className="ll-group">{group(l)}</b>
              )}
              <button className="ll-row-letter" aria-current={l.id === id} onClick={() => select(l.id)}>
                <span>
                  <Envelope cover={l.cover} broken={!!l.opened} />
                </span>
                <div>
                  <b>
                    {person(l)} {l.reaction}
                  </b>
                  <small>
                    {asleep(l, me, now) ? "🔒 " : l.parent ? "↪ " : ""}
                    {l.collection && shelf ? l.collection : l.cover.occasion}
                  </small>
                  <small>
                    {status(l, now)} · {short(isInbox ? l.arrive : l.created)}
                  </small>
                </div>
                {eligible(l, me) && <i />}
              </button>
            </div>
          ))}
          {!list.length && !special && !shelf && folder !== "Drafts" && (
            <div className="ll-empty">
              <Postbox />
              <p>
                {query
                  ? "No matching letters."
                  : shelf
                    ? "Tap Keep while reading to save a memory."
                    : "No letters here yet."}
              </p>
            </div>
          )}
        </div>
        {(state.error || (!row && error)) && (
          <button role="alert" onClick={() => void refresh()}>
            {state.error || error} · Retry
          </button>
        )}
        <small className="ll-quota">
          {Math.max(0, 3 - box.daily)} stamps left today · {Math.max(0, 15 - box.weekly)} this week
        </small>
      </aside>
      <main className={"ll ll-main" + (!row && !draft ? " ll-hide-mobile" : "")}>
        {row ? (
          <div className="ll-detail" key={row.id} inert={!!draft || !!reader}>
            <div className="ll-top">
              <button aria-label="Back to mailbox" disabled={busy} onClick={() => select("")}>
                <ArrowLeft size={18} />
                Mailbox
              </button>
              <span>{row.cover.occasion}</span>
            </div>
            <h2>{row.sender === me ? "To " + row.toName : "From " + row.fromName}</h2>
            <p>
              {row.cover.when
                ? "Open when " + row.cover.when
                : row.parent
                  ? "A reply letter"
                  : short(row.created)}
            </p>
            <div
              ref={envelope}
              className="ll-big"
              {...(fresh && !locked && !needsScratch && !busy && (!needsSecret || answer)
                ? {
                    onPointerDown: (e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      start();
                    },
                    onLostPointerCapture: stop,
                    onPointerUp: stop,
                    onPointerCancel: stop,
                    title: "Hold to break the seal",
                  }
                : {})}
            >
              <Envelope cover={row.cover} title={row.toName} date={row.created} broken={!!row.opened} />
            </div>
            {!row.delivered && (
              <div className="ll-trip">
                <b>
                  {row.cover.city || "Post office"} → {row.cover.destination || row.toName}
                </b>
                <div>
                  <span
                    style={{
                      left:
                        Math.max(
                          0,
                          Math.min(
                            96,
                            (100 * (now - Date.parse(row.created))) /
                              (Date.parse(row.arrive) - Date.parse(row.created)),
                          ),
                        ) + "%",
                    }}
                  >
                    🚚
                  </span>
                </div>
                Arriving {full(row.arrive)} · {remaining(row.arrive, now)}
              </div>
            )}
            {Date.parse(row.unlock) > now && row.cover.capsule && (
              <p>
                <LockKeyhole size={17} /> Opens {full(row.unlock)} · {remaining(row.unlock, now)}
              </p>
            )}
            {row.opened && (
              <p>
                Broken seal · {full(row.opened)} {row.reaction}
              </p>
            )}
            {!locked && (
              <>
                {needsSecret && (
                  <label>
                    {row.cover.lock === "pin" ? "Secret PIN" : row.cover.question}
                    <input
                      type="password"
                      autoComplete="off"
                      inputMode={row.cover.lock === "pin" ? "numeric" : "text"}
                      maxLength={row.cover.lock === "pin" ? 12 : 120}
                      disabled={busy}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.repeat && answer.trim()) open();
                      }}
                      value={answer}
                      onChange={(e) => {
                        warn("");
                        enter(e.target.value);
                      }}
                    />
                  </label>
                )}
                {needsScratch ? (
                  <Scratch onReveal={() => scratch(true)} />
                ) : needsSecret ? (
                  <button className="ll-primary" disabled={busy || !answer.trim()} onClick={open}>
                    {busy ? "Opening…" : "Unlock letter"}
                  </button>
                ) : fresh ? (
                  <button
                    className="ll-primary ll-hold"
                    disabled={busy || (needsSecret && !answer)}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      start();
                    }}
                    onPointerUp={stop}
                    onPointerCancel={stop}
                    onLostPointerCapture={stop}
                    onKeyDown={(e) => {
                      if ((e.key === " " || e.key === "Enter") && !e.repeat) start();
                    }}
                    onKeyUp={stop}
                    onBlur={stop}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    {busy ? "Opening…" : "Hold to break the seal"}
                  </button>
                ) : (
                  <button className="ll-primary" disabled={busy} onClick={open}>
                    Read letter
                  </button>
                )}
              </>
            )}
            <span role="alert">{error}</span>
            {!row.delivered && row.sender === me && (
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm("Cancel this delivery? The sending credit stays used."))
                    void run(async () => {
                      await office.action(id, "cancel");
                      select("");
                      await refresh();
                    });
                }}
              >
                Cancel delivery
              </button>
            )}
            {row.sender !== me && (
              <div className="ll-row">
                <button onClick={() => report(!reporting)}>
                  <Flag size={14} />
                  Report
                </button>
                <button
                  onClick={() => {
                    if (confirm("Block this sender across Breev?"))
                      void run(async () => {
                        if (!office.demo) await blockUser(row.sender);
                        select("");
                        await refresh();
                        state.toast(office.demo ? "Preview only" : "Sender blocked");
                      });
                  }}
                >
                  Block
                </button>
              </div>
            )}
            {reporting && (
              <form
                className="ll-note-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const reason = String(new FormData(e.currentTarget).get("message")).trim();
                  if (!reason) return;
                  void run(async () => {
                    if (!office.demo)
                      await submitReport({
                        reportedUserId: row.sender,
                        reason: "Letter " + row.id + " · " + reason,
                      });
                    state.toast(office.demo ? "Preview only" : "Report received");
                    report(false);
                  });
                }}
              >
                <label>
                  Why are you reporting this letter?
                  <input name="message" maxLength={800} required />
                </label>
                <small>Only the reference and reason are sent to moderation.</small>
                <button disabled={busy}>Send report</button>
              </form>
            )}
            {chain?.map((x) => (
              <button disabled={busy} key={x.id} onClick={() => select(x.id)}>
                ↪ {row.parent === x.id ? "Original" : "Reply"} · {short(x.created)}
              </button>
            ))}
          </div>
        ) : shelf ? (
          <Shelf me={me} list={list} open={select} />
        ) : folder === "Settings" ? (
          prefs
        ) : folder === "Stamps" ? (
          <div className="ll-stamps">
            <h2>Stamp album</h2>
            <p>{22 + box.awards.filter(Boolean).length} of 30 collected · reuse them any time</p>
            {stampList()}
          </div>
        ) : (
          <div className="ll-welcome">
            <div className="ll-post-office">Little Letters</div>
            <Postbox />
            <h2>{unread ? "You’ve got mail!" : "A moment on paper"}</h2>
            <p>
              {unread
                ? unread +
                  " sealed " +
                  (unread === 1 ? "letter is" : "letters are") +
                  " waiting for you."
                : "Write to someone special, or to your future self."}
            </p>
            <button
              className="ll-primary"
              onClick={() => (unread ? select(incoming.find((l) => eligible(l, me))!.id) : writeTo())}
            >
              {unread ? "See newest letter" : "Write a letter"}
              <Send size={17} />
            </button>
          </div>
        )}
        {anim && row && reader && (
          <Opening letter={row} paper={reader} source={envelope} animate={animate} />
        )}
        {reader && row && (
          <Reader
            opening={anim}
            office={office}
            l={row}
            paper={reader}
            close={() => read(undefined)}
            reply={() => writeTo(row.sender, row.id)}
            refresh={refresh}
          />
        )}
        {draft && (
          <Desk
            office={office}
            initial={draft}
            startWithBree={aiDraft}
            box={box}
            close={(sent) => {
              setAiDraft(false);
              write(undefined);
              if (sent) {
                openFolder("Sent");
                focus(sent);
                state.toast("Your letter is on its way!");
                void refresh();
              } else {
                openFolder("Drafts");
              }
            }}
          />
        )}
      </main>
    </>
  );
}
