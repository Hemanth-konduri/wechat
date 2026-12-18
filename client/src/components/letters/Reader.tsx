import { useRef, useState } from "react";
import { Bookmark, Download, Reply, X } from "lucide-react";
import { Sheet } from "./Art";
import { full, reactions, type Letter, type Paper } from "./model";
import { exportPaper } from "./media";
import type { Office } from "./post";

export function Reader({
  opening,
  l,
  paper,
  office,
  close,
  reply,
  refresh,
}: {
  opening: boolean;
  l: Letter;
  paper: Paper;
  office: Office;
  close: () => void;
  reply: () => void;
  refresh: () => Promise<void>;
}) {
  const openedWithEnvelope = useRef(opening);
  const [index, go] = useState(0),
    [error, warn] = useState(""),
    [busy, working] = useState(false);
  const [saving, saveMenu] = useState(false);
  const all = useRef<HTMLDivElement>(null);
  async function run(task: () => Promise<unknown>) {
    working(true);
    warn("");
    try {
      await task();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      working(false);
    }
  }
  function save(name: string) {
    void run(async () => {
      await office.action(l.id, "save", { collection: name.trim() });
      await refresh();
      saveMenu(false);
    });
  }
  return (
    <section
      inert={opening}
      role="dialog"
      aria-modal="true"
      aria-label="Read letter"
      className="ll-overlay ll-reader"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <header>
        <button aria-label="Close letter" onClick={close}>
          <X size={20} />
        </button>
        <div>
          <strong>
            {l.fromName} → {l.toName}
          </strong>
          <small>
            {l.cover.city && l.cover.city + " · "}
            {full(l.created)}
          </small>
        </div>
        <button onClick={() => saveMenu(!saving)} disabled={busy}>
          <Bookmark size={18} fill={l.collection ? "currentColor" : "none"} />
          {l.collection || "Keep"}
        </button>
      </header>
      {saving && (
        <form
          className="ll-note-form ll-save-menu"
          onSubmit={(e) => {
            e.preventDefault();
            save(String(new FormData(e.currentTarget).get("name")));
          }}
        >
          <label>
            Keep in collection
            <input
              autoFocus
              name="name"
              maxLength={40}
              required
              defaultValue={l.collection || "Favourites"}
            />
          </label>
          <div className="ll-row">
            <button disabled={busy}>Keep letter</button>
            {l.collection && (
              <button type="button" disabled={busy} onClick={() => save("")}>
                Remove
              </button>
            )}
            <button type="button" onClick={() => saveMenu(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="ll-reading">
        <div key={index} className="ll-turn" style={{ animation: openedWithEnvelope.current && !index ? "none" : undefined }}>
          <Sheet paper={paper} index={index} />
        </div>
        <div className="ll-pager">
          <button disabled={!index} onClick={() => go(index - 1)}>
            ‹
          </button>
          {index + 1} / {paper.pages.length}
          <button disabled={index + 1 === paper.pages.length} onClick={() => go(index + 1)}>
            ›
          </button>
        </div>
        <div className="ll-row">
          <button disabled={busy} onClick={() => run(() => exportPaper(all.current!, true, index))}>
            <Download size={16} />
            PDF
          </button>
          <button disabled={busy} onClick={() => run(() => exportPaper(all.current!, false, index))}>
            PNG · this page
          </button>
        </div>
        <small>Static copies omit playable media. Anyone with the file can read it.</small>
        <span role="alert">{error}</span>
      </div>
      <footer>
        {office.me.id === l.recipient ? (
          <>
            <div className="ll-row">
              {reactions.map((r) => (
                <button
                  disabled={busy}
                  key={r}
                  aria-pressed={r === l.reaction}
                  onClick={() =>
                    run(async () => {
                      await office.action(l.id, "react", { reaction: r });
                      await refresh();
                    })
                  }
                >
                  {r}
                </button>
              ))}
            </div>
            <button className="ll-primary" onClick={reply}>
              <Reply size={16} />
              Reply
            </button>
          </>
        ) : (
          <span>{l.reaction ? "Wax reaction " + l.reaction : "Sent to " + l.toName}</span>
        )}
      </footer>
      <div className="ll-check" ref={all} inert aria-hidden="true">
        {paper.pages.map((_, i) => (
          <Sheet key={i} paper={paper} index={i} />
        ))}
      </div>
    </section>
  );
}
