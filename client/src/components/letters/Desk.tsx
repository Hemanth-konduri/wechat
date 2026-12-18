import { BreeLetter } from "./BreeLetter";
import { decorations, Decoration, Emblem, Motif, Postage, stampNames } from "./Prints";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Sparkles,
  Check,
  Eye,
  Mic,
  Paperclip,
  Redo2,
  Undo2,
  X,
  UserRound,
  Layers,
  Type,
  Pencil,
  Flower2,
  Move,
  Mail,
  Send,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignRight,
  AlignCenter,
  Plus,
  Minus,
  ChevronDown,
  PenLine,
  CloudCheck,
} from "lucide-react";
import { Sending } from "./Sending";
import { Envelope, Sheet } from "./Art";
import {
  colors,
  fonts,
  fresh,
  limits,
  papers,
  patterns,
  seals,
  prizes,
  times,
  uid,
  waxes,
  type Box,
  type Draft,
  type Page,
  type Piece,
  type Cover,
} from "./model";
import { draftChange, type Office } from "./post";
import { attachment, sizeOf } from "./media";

const tools = [
  ["To", UserRound, "Recipient"],
  ["Paper", Layers, "Stationery"],
  ["Ink", Type, "Text & ink"],
  ["Draw", Pencil, "Drawing"],
  ["Decorate", Flower2, "Decorations"],
  ["Attach", Paperclip, "Attachments"],
  ["Arrange", Move, "Arrange"],
  ["Envelope", Mail, "Envelope"],
  ["Delivery", Send, "Delivery"],
] as const;
type Tool = (typeof tools)[number][0];
const inks = ["#294943", "#162235", "#765340", "#995069", "#8547ae", "#365fa0", "#fff8dc"];
type Props = {
  startWithBree: boolean;
  office: Office;
  box: Box;
  initial: Draft;
  close: (sent?: string) => void;
};
export function Desk({ office, box, initial, close, startWithBree }: Props) {
  const [withBree, openBree] = useState(startWithBree);
  const [d, set] = useState(initial);
  const [panel, showPanel] = useState(false);
  const [zoom, magnify] = useState(100);
  const [customItem, itemType] = useState<Piece["kind"]>();
  const [index, pageAt] = useState(0),
    [selected, select] = useState(""),
    [tool, tab] = useState<Tool>("Ink"),
    [brush, pen] = useState(0),
    [ink, tint] = useState("#ce6457");
  const [busy, working] = useState(""),
    [error, warn] = useState(""),
    [saved, note] = useState("Saving…"),
    [query, find] = useState(""),
    [preview, peek] = useState(false);
  const [recording, record] = useState(false),
    recorder = useRef<MediaRecorder | null>(null);
  const history = useRef<{ undo: Page[]; redo: Page[] }>({ undo: [], redo: [] });
  const alive = useRef(false),
    sent = useRef(false),
    latest = useRef(d),
    upload = useRef<HTMLInputElement>(null);
  const paper = d.paper,
    c = d.cover,
    p = paper.pages[index],
    person = office.people.find((x) => x.id === d.recipient);
  const chosen = p.items.find((i) => i.id === selected);
  function patch(change: Partial<Draft>) {
    set((old) => ({ ...old, ...change }));
  }
  function cover(change: Partial<Cover>) {
    patch({ cover: { ...c, ...change } });
  }
  function update(change: Partial<Page>, merge = false) {
    if (!merge) {
      history.current.undo.push(p);
      if (history.current.undo.length > 50) history.current.undo.shift();
    }
    history.current.redo = [];
    replace({ ...p, ...change });
  }
  function replace(next: Page) {
    patch({ paper: { ...paper, pages: paper.pages.map((pg, k) => (k === index ? next : pg)) } });
  }
  function rewind(back: boolean) {
    const h = history.current,
      prev = (back ? h.undo : h.redo).pop();
    if (prev) {
      (back ? h.redo : h.undo).push(p);
      replace(prev);
      select("");
    }
  }
  function switchPage(i: number) {
    pageAt(i);
    select("");
    history.current = { undo: [], redo: [] };
  }
  function move(part: Partial<Piece>) {
    update({ items: p.items.map((i) => (i.id === selected ? { ...i, ...part } : i)) });
  }
  function add(items: Pick<Piece, "kind" | "label" | "data">[]) {
    if (!items.length) return;
    if (items.length > 32) throw Error("Choose fewer attachments.");
    const all = paper.pages.flatMap((pg) => pg.items);
    if (
      p.items.length + items.length > 80 ||
      all.filter((i) => i.data).length + items.filter((i) => i.data).length > 32
    )
      throw Error("Attachment limit reached.");
    const made = items.map((item, k) => ({
      ...item,
      id: uid(),
      x: 10 + (k % 4) * 8,
      y: 39 + (k % 5) * 6,
      w: item.kind === "sticker" ? 22 : item.kind === "audio" ? 65 : 37,
      angle: item.kind === "photo" ? -6 : 0,
    }));
    if (sizeOf([...all, ...made]) > limits.files)
      throw Error("Use up to 25 MB of attachments per letter.");
    update({ items: [...p.items, ...made] });
    select(made.at(-1)!.id);
    pen(0);
    tab("Arrange");
    showPanel(false);
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const rec = recorder.current;
      if (rec) {
        rec.onstop = null;
        rec.stream.getTracks().forEach((t) => t.stop());
      }
      if (!sent.current) void draftChange(office.owner, initial.id, latest.current).catch(() => {});
    };
  }, [initial.id, office.owner]);
  useEffect(() => {
    latest.current = d;
    note("Saving…");
    const timer = setTimeout(() => {
      if (!sent.current)
        void draftChange(office.owner, d.id, d)
          .then(() => note("Saved on this device"))
          .catch(() => note("Draft not saved — check device storage"));
    }, 500);
    return () => clearTimeout(timer);
  }, [d, office.owner]);
  async function saveExit() {
    if (busy || recording) return;
    try {
      await draftChange(office.owner, d.id, d);
      close();
    } catch {
      warn("Could not save this draft. Free up device storage or send it now.");
    }
  }
  async function attach(list: File[]) {
    if (!list.length || busy) return;
    if (list.length > 32 || list.reduce((n, f) => n + f.size, 0) > 100 * 1024 * 1024) {
      warn("Select up to 32 files, under 100 MB before compression.");
      return;
    }
    working("Preparing media…");
    warn("");
    try {
      const items = [];
      for (const f of list) items.push(await attachment(f));
      if (alive.current) add(items);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      working("");
    }
  }
  async function voice() {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    let mic: MediaStream | undefined;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      const rec = new MediaRecorder(mic),
        parts: Blob[] = [];
      recorder.current = rec;
      rec.ondataavailable = (e) => parts.push(e.data);
      const stop = setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 120000);
      rec.onstop = () => {
        clearTimeout(stop);
        rec.stream.getTracks().forEach((t) => t.stop());
        record(false);
        void attach([new File(parts, "Voice note", { type: rec.mimeType.split(";")[0] })]);
      };
      rec.start();
      record(true);
    } catch {
      mic?.getTracks().forEach((t) => t.stop());
      warn("Microphone unavailable. You can attach an audio file instead.");
    }
  }
  function custom(kind: Piece["kind"]) {
    itemType(kind);
  }
  function choose(t: Tool) {
    itemType(undefined);
    document.querySelector(".ll-desk-body")?.scrollTo(0, 0);
    document.querySelector(".ll-desk aside")?.scrollTo(0, 0);
    warn("");
    peek(false);
    if (t !== "Arrange") select("");
    pen(t === "Draw" ? 4 : 0);
    tab(t);
    showPanel(true);
  }
  async function send() {
    try {
      if (!person) {
        choose("To");
        return;
      }
      if (!paper.pages.some((q) => q.text.trim() || q.lines.length || q.items.length))
        throw Error("Add some words, a drawing or an attachment first.");
      const over = Array.from(document.querySelectorAll<HTMLElement>(".ll-check .ll-copy")).findIndex(
        (el) => el.scrollHeight > el.clientHeight + 2,
      );
      if (over >= 0)
        throw Error(
          "Page " + (over + 1) + " is too full. Use a smaller font or move some words to another page.",
        );
      if (tool !== "Delivery" || preview) {
        choose("Delivery");
        return;
      }
      if (c.lock === "pin" && !/^\d{4,12}$/.test(d.answer)) throw Error("Enter a 4–12 digit PIN.");
      if (c.lock === "question" && (!c.question.trim() || !d.answer.trim()))
        throw Error("Enter a question and an answer.");
      times(d);
      working("Sealing…");
      warn("");
      await office.send(d);
      sent.current = true;
      await draftChange(office.owner, d.id).catch(() => {});
      if (!alive.current) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) close(d.id);
      else working("Posted!");
    } catch (e) {
      working("");
      warn((e as Error).message);
    }
  }
  const picker = (list: string[], value: string, choose: (v: string) => void) => (
    <div className="ll-swatches">
      {list.map((color, i) => (
        <button
          key={color}
          title={"Color " + (i + 1)}
          style={{ background: color }}
          aria-pressed={color === value}
          onClick={() => choose(color)}
        >
          {color === value && <Check size={16} />}
        </button>
      ))}
    </div>
  );
  const style =
    !preview && !["Envelope", "Delivery"].includes(tool)
      ? {
          change: update,
          brush,
          color: brush === 24 ? ink + "65" : ink,
          selected,
          select: (id: string) => {
            select(id);
            if (id) tab("Arrange");
          },
        }
      : undefined;
  const inspector = tools.find(([name]) => name === tool)!;
  const isEnvelope = !preview && (tool === "Envelope" || tool === "Delivery");
  const review = tool === "Delivery" && !preview;
  return (
    <div
      className="ll-overlay ll-desk"
      role="dialog"
      aria-label="Write a letter"
      aria-modal="true"
      onKeyDown={(e) => {
        if (e.key === "Escape" && customItem) {
          itemType(undefined);
          return;
        }
        if (e.key === "Escape" && !busy) {
          if (preview) peek(false);
          else if (panel && matchMedia("(max-width: 767px)").matches) showPanel(false);
          else void saveExit();
        }
      }}
    >
      <header>
        <button
          onClick={saveExit}
          disabled={!!busy || recording}
          aria-label="Save draft and close"
          title="Save and return to mailbox"
        >
          <ArrowLeft size={19} />
        </button>
        <strong>Little Letters</strong>
        <button className="studio-to" disabled={!!busy || recording} onClick={() => choose("To")}>
          <span>To</span>
          <b>
            {person
              ? person.id === office.me.id
                ? "My future self"
                : person.displayName
              : "Choose recipient"}
          </b>
          <ChevronDown size={15} />
        </button>
        <button
          className="studio-bree"
          aria-label="Create with Bree"
          title="Create with Bree"
          disabled={!!busy || recording}
          onClick={() => openBree(true)}
        >
          <Sparkles size={18} />
          <span>Bree</span>
        </button>
        <small className="studio-save">
          <CloudCheck size={16} />
          {saved}
        </small>
        <button
          aria-label="Undo"
          title="Undo"
          disabled={!!busy || recording || !history.current.undo.length}
          onClick={() => rewind(true)}
        >
          <Undo2 size={18} />
        </button>
        <button
          aria-label="Redo"
          title="Redo"
          disabled={!!busy || recording || !history.current.redo.length}
          onClick={() => rewind(false)}
        >
          <Redo2 size={18} />
        </button>
        <button
          title={preview ? "Edit" : "Preview"}
          aria-label="Preview"
          aria-pressed={preview}
          disabled={!!busy || recording}
          onClick={() => {
            peek(!preview);
            showPanel(false);
          }}
        >
          <Eye size={19} />
        </button>
        <button disabled={!!busy || recording} className="ll-primary" onClick={send}>
          {busy || (review ? "Send letter" : "Review")} <Send size={16} />
        </button>
      </header>
      <div data-panel={panel} className={"ll-desk-body" + (preview ? " preview" : "")}>
        <section
          className="ll-stage"
          data-envelope={isEnvelope}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (style && !busy && !recording) void attach([...e.dataTransfer.files]);
          }}
        >
          {isEnvelope ? (
            <Envelope
              cover={c}
              title={person?.displayName ?? "someone special"}
              date={new Date().toISOString()}
            />
          ) : (
            <>
              <div
                className={"studio-page" + (style ? " ll-editing" : "")}
                style={{ "--zoom": zoom / 100 } as React.CSSProperties}
                inert={!!busy || recording}
              >
                <Sheet paper={paper} index={index} edit={style} />
              </div>
              <div className="ll-pager">
                <button
                  title="Previous page"
                  aria-label="Previous page"
                  disabled={!index || !!busy || recording}
                  onClick={() => switchPage(index - 1)}
                >
                  ‹
                </button>
                <span>
                  Page {index + 1} / {paper.pages.length}
                </span>
                <button
                  title="Next page"
                  aria-label="Next page"
                  disabled={index === paper.pages.length - 1 || !!busy || recording}
                  onClick={() => switchPage(index + 1)}
                >
                  ›
                </button>
                {style && (
                  <>
                    <button
                      disabled={paper.pages.length >= 10 || !!busy || recording}
                      onClick={() => {
                        patch({
                          paper: {
                            ...paper,
                            pages: [...paper.pages, { ...fresh(p.ink), font: p.font, size: p.size }],
                          },
                        });
                        switchPage(paper.pages.length);
                      }}
                    >
                      + Page
                    </button>
                    {paper.pages.length > 1 && (
                      <button
                        disabled={!!busy || recording}
                        onClick={() => {
                          if (confirm("Remove this page?")) {
                            patch({
                              paper: { ...paper, pages: paper.pages.filter((_, i) => index !== i) },
                            });
                            switchPage(0);
                          }
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </>
                )}
                <div className="studio-zoom">
                  <button aria-label="Zoom out" disabled={zoom <= 60} onClick={() => magnify(zoom - 10)}>
                    <Minus size={14} />
                  </button>
                  <button title="Reset zoom" onClick={() => magnify(100)}>
                    {zoom}%
                  </button>
                  <button aria-label="Zoom in" disabled={zoom >= 160} onClick={() => magnify(zoom + 10)}>
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </>
          )}
          {!preview && <div className="studio-still-life" aria-hidden="true" />}
        </section>
        {!preview && (
          <>
            <nav className="studio-tools" aria-label="Letter tools">
              {tools.map(([name, Icon, title]) => (
                <button
                  key={name}
                  disabled={!!busy || recording}
                  title={title}
                  aria-label={name}
                  aria-pressed={tool === name}
                  onClick={() => {
                    if (panel && tool === name && matchMedia("(max-width: 767px)").matches)
                      showPanel(false);
                    else choose(name);
                  }}
                >
                  <Icon size={19} />
                  <span>{name}</span>
                </button>
              ))}
            </nav>
            <aside inert={!!busy}>
              <div className="studio-panel-title">
                <h2>{inspector[2]}</h2>
                <button disabled={recording} aria-label="Close tools" onClick={() => showPanel(false)}>
                  <X size={18} />
                </button>
              </div>
              {tool === "To" && (
                <>
                  <input
                    placeholder="Find a friend or yourself"
                    value={query}
                    onChange={(e) => find(e.target.value)}
                  />
                  {office.people
                    .filter((a) =>
                      (a.displayName + a.username + (a.id === office.me.id ? "myself" : ""))
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                    )
                    .map((a) => (
                      <button
                        className="ll-person"
                        key={a.id}
                        aria-pressed={a.id === d.recipient}
                        onClick={() => {
                          patch({ recipient: a.id, parent: a.id === d.recipient ? d.parent : null });
                          choose("Ink");
                          showPanel(false);
                        }}
                      >
                        <b>{a.displayName[0]}</b>
                        {a.id === office.me.id ? "My future self" : a.displayName}
                        <small>@{a.username}</small>
                      </button>
                    ))}
                </>
              )}
              {tool === "Paper" && (
                <>
                  {paper.theme === 17 && (
                    <div className="ll-row">
                      <input
                        aria-label="Custom paper color"
                        type="color"
                        value={paper.custom}
                        onChange={(e) => patch({ paper: { ...paper, custom: e.target.value } })}
                      />
                      <input
                        placeholder="Corner motif"
                        maxLength={5}
                        value={paper.motif}
                        onChange={(e) => patch({ paper: { ...paper, motif: e.target.value } })}
                      />
                    </div>
                  )}
                  <div className="ll-papers">
                    {papers.map(([name, bg], i) => (
                      <button
                        key={name}
                        style={{ background: bg, color: i === 2 || i === 15 ? "white" : "#244840" }}
                        aria-pressed={paper.theme === i}
                        onClick={() =>
                          patch({
                            paper: {
                              ...paper,
                              theme: i,
                              pages: paper.pages.map((pg) => ({
                                ...pg,
                                ink: i === 2 || i === 15 ? "#fff8dc" : "#294943",
                              })),
                            },
                          })
                        }
                      >
                        <span>{i === 16 ? "Aa" : <Motif theme={i} />}</span>
                        {name}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {customItem && (
                <form
                  className="ll-note-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const label = String(new FormData(e.currentTarget).get("label")).trim();
                    if (!label) return;
                    try {
                      add([{ kind: customItem, label }]);
                      itemType(undefined);
                    } catch (err) {
                      warn((err as Error).message);
                    }
                  }}
                >
                  <label>
                    {customItem === "map"
                      ? "Place or address"
                      : customItem === "secret"
                        ? "Scratch-off message"
                        : customItem === "text"
                          ? "Handwritten signature"
                          : "Custom emoji"}
                    <input
                      autoFocus
                      name="label"
                      required
                      maxLength={customItem === "sticker" ? 5 : 120}
                    />
                  </label>
                  <div className="ll-row">
                    <button type="button" onClick={() => itemType(undefined)}>
                      Cancel
                    </button>
                    <button className="ll-primary">Place on paper</button>
                  </div>
                </form>
              )}
              {tool === "Ink" && (
                <>
                  <label>
                    Handwriting
                    <select
                      style={{ fontFamily: fonts[p.font], fontSize: 21 }}
                      value={p.font}
                      onChange={(e) => update({ font: +e.target.value })}
                    >
                      {fonts.map((f, i) => (
                        <option style={{ fontFamily: f }} key={f} value={i}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Size · {p.size}
                    <input
                      type="range"
                      min="17"
                      max="48"
                      value={p.size}
                      onChange={(e) => update({ size: +e.target.value })}
                    />
                  </label>
                  <strong>Ink color</strong>
                  <div className="studio-ink">
                    {picker(inks, p.ink, (ink) => update({ ink }))}
                    <input
                      aria-label="Ink color"
                      type="color"
                      value={p.ink}
                      onChange={(e) => update({ ink: e.target.value })}
                    />
                  </div>
                  <strong>Page formatting</strong>
                  <div className="studio-format">
                    {(["bold", "italic", "underline"] as const).map((t) => (
                      <button
                        key={t}
                        aria-label={t}
                        title={t}
                        aria-pressed={p[t]}
                        onClick={() => update({ [t]: !p[t] })}
                      >
                        {t === "bold" ? (
                          <Bold size={17} />
                        ) : t === "italic" ? (
                          <Italic size={17} />
                        ) : (
                          <Underline size={17} />
                        )}
                      </button>
                    ))}
                    {(["left", "center", "right"] as const).map((a) => (
                      <button
                        key={a}
                        aria-label={"Align " + a}
                        title={"Align " + a}
                        aria-pressed={p.align === a}
                        onClick={() => update({ align: a })}
                      >
                        {a === "left" ? (
                          <AlignLeft size={17} />
                        ) : a === "right" ? (
                          <AlignRight size={17} />
                        ) : (
                          <AlignCenter size={17} />
                        )}
                      </button>
                    ))}
                  </div>
                  <button onClick={() => custom("text")}>
                    <PenLine size={17} />
                    Add signature
                  </button>
                  <small>
                    {p.text.trim() ? p.text.trim().split(/\s+/).length : 0} words · {p.text.length} /
                    3000 characters
                  </small>
                </>
              )}
              {tool === "Draw" && (
                <>
                  <p>Draw a doodle or sign with your finger. The eraser removes a stroke.</p>
                  <div className="ll-tabs">
                    {["Pencil", "Pen", "Marker", "Highlight", "Eraser"].map((a, i) => (
                      <button
                        key={a}
                        aria-pressed={brush === [2, 4, 10, 24, -1][i]}
                        onClick={() => {
                          pen([2, 4, 10, 24, -1][i]);
                          showPanel(false);
                        }}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                  <input
                    type="color"
                    aria-label="Drawing color"
                    value={ink}
                    onChange={(e) => tint(e.target.value)}
                  />
                  <button onClick={() => update({ lines: [] })}>Clear drawing</button>
                </>
              )}
              {tool === "Decorate" && (
                <>
                  <div className="press-picker">
                    {decorations.map((a) => (
                      <button
                        key={a}
                        title={a}
                        onClick={() => {
                          try {
                            add([{ kind: "sticker", label: a }]);
                          } catch (e) {
                            warn((e as Error).message);
                          }
                        }}
                      >
                        <Decoration label={a} />
                      </button>
                    ))}
                  </div>
                  <button onClick={() => custom("sticker")}>+ Custom sticker</button>
                  <button onClick={() => custom("secret")}>+ Scratch-off note</button>
                </>
              )}
              {tool === "Attach" && (
                <>
                  <p>Drop photos, video, music or PDFs on the paper. Up to 25 MB total.</p>
                  <input
                    ref={upload}
                    hidden
                    type="file"
                    multiple
                    accept="image/jpeg,image/webp,image/png,image/gif,video/mp4,video/webm,audio/*,application/pdf"
                    onChange={(e) => {
                      void attach([...(e.target.files ?? [])]);
                      e.target.value = "";
                    }}
                  />
                  <button disabled={recording} onClick={() => upload.current?.click()}>
                    <Paperclip size={17} />
                    Choose files
                  </button>
                  <button onClick={voice}>
                    <Mic size={17} />
                    {recording ? "Stop and attach" : "Record voice note"}
                  </button>
                  <button disabled={recording} onClick={() => custom("map")}>
                    + Location postcard
                  </button>
                </>
              )}
              {tool === "Arrange" && (
                <>
                  {p.items.length ? (
                    <div className="studio-layers">
                      {p.items
                        .slice()
                        .reverse()
                        .map((piece, i) => (
                          <button
                            key={piece.id}
                            aria-pressed={selected === piece.id}
                            onClick={() => select(piece.id)}
                          >
                            <Layers size={14} />
                            <span>{piece.label || piece.kind}</span>
                            <small>{p.items.length - i}</small>
                          </button>
                        ))}
                    </div>
                  ) : (
                    <p>Add a decoration or attachment to arrange it here.</p>
                  )}
                  {chosen && (
                    <>
                      <label>
                        Size
                        <input
                          type="range"
                          value={chosen.w}
                          min="9"
                          max="85"
                          onChange={(e) =>
                            move({
                              w: +e.target.value,
                              x: Math.min(chosen.x, 100 - Number(e.target.value)),
                            })
                          }
                        />
                      </label>
                      <label>
                        Rotate
                        <input
                          type="range"
                          min="-180"
                          max="180"
                          value={chosen.angle}
                          onChange={(e) => move({ angle: +e.target.value })}
                        />
                      </label>
                      <button
                        onClick={() =>
                          update({ items: [...p.items.filter((i) => i !== chosen), chosen] })
                        }
                      >
                        Bring to front
                      </button>
                      <button onClick={() => update({ items: p.items.filter((i) => i !== chosen) })}>
                        Remove object
                      </button>
                    </>
                  )}
                </>
              )}
              {tool === "Envelope" && (
                <>
                  <label>
                    Occasion
                    <select value={c.occasion} onChange={(e) => cover({ occasion: e.target.value })}>
                      {[
                        "Just because",
                        "Birthday",
                        "Anniversary",
                        "Thank you",
                        "Thinking of you",
                        "Congratulations",
                        "A little sunshine",
                        "A reply",
                      ].map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </label>
                  <strong>Envelope color</strong>
                  {picker(colors, c.color, (color) => cover({ color }))}
                  <label>
                    Pattern
                    <select value={c.pattern} onChange={(e) => cover({ pattern: +e.target.value })}>
                      {patterns.map((n, i) => (
                        <option key={n} value={i}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <strong>Wax seal</strong>
                  {picker(waxes, c.wax, (wax) => cover({ wax }))}
                  <div className="ll-icons">
                    {seals.map((s) => (
                      <button
                        key={s}
                        aria-label={"Seal " + s}
                        aria-pressed={c.seal === s}
                        onClick={() => cover({ seal: s })}
                      >
                        <Emblem seal={s} />
                      </button>
                    ))}
                  </div>
                  <input
                    value={c.seal}
                    maxLength={4}
                    placeholder="Initials or custom emoji"
                    onChange={(e) => cover({ seal: e.target.value })}
                  />
                  <strong>Postage stamp</strong>
                  <div className="press-picker stamps">
                    {stampNames.map((s, i) => (
                      <button
                        key={s}
                        title={prizes[i - 22] ?? s}
                        disabled={i >= 22 && !box.awards[i - 22]}
                        aria-pressed={c.stamp === i}
                        onClick={() => cover({ stamp: i })}
                      >
                        <Postage index={i} />
                      </button>
                    ))}
                  </div>
                  <label>
                    Written from (optional)
                    <input
                      maxLength={60}
                      placeholder="City"
                      value={c.city}
                      onChange={(e) => cover({ city: e.target.value })}
                    />
                  </label>
                  <label>
                    Journey destination (optional)
                    <input
                      placeholder="City"
                      maxLength={60}
                      value={c.destination ?? ""}
                      onChange={(e) => cover({ destination: e.target.value })}
                    />
                  </label>
                </>
              )}
              {tool === "Delivery" && (
                <>
                  <div className="ll-tabs">
                    {["Now", "1 minute", "1 hour", "Tomorrow", "Schedule", "Capsule"].map((t) => (
                      <button key={t} aria-pressed={d.timing === t} onClick={() => patch({ timing: t })}>
                        {t}
                      </button>
                    ))}
                  </div>
                  {d.timing === "Tomorrow" && <p>Tomorrow at 8 AM in your local time.</p>}
                  {["Schedule", "Capsule"].includes(d.timing) && (
                    <>
                      <label>
                        {d.timing === "Capsule" ? "Deliver now, unlock on" : "Deliver on"}
                        <input
                          type="datetime-local"
                          value={d.date}
                          onChange={(e) => patch({ date: e.target.value })}
                        />
                      </label>
                      <div className="ll-row">
                        {[1, 5].map((y) => (
                          <button
                            key={y}
                            onClick={() => {
                              const a = new Date();
                              a.setFullYear(a.getFullYear() + y);
                              patch({
                                date: new Date(+a - a.getTimezoneOffset() * 60000)
                                  .toISOString()
                                  .slice(0, 16),
                              });
                            }}
                          >
                            + {y} year{y > 1 ? "s" : ""}
                          </button>
                        ))}
                      </div>
                      <p>
                        Times use {Intl.DateTimeFormat().resolvedOptions().timeZone}. Keep your device
                        keys to read this later.
                      </p>
                    </>
                  )}
                  <label>
                    Open when… (optional)
                    <input
                      list="ll-moods"
                      maxLength={90}
                      value={c.when}
                      placeholder="You need a smile"
                      onChange={(e) => cover({ when: e.target.value })}
                    />
                  </label>
                  <datalist id="ll-moods">
                    {[
                      "You miss me",
                      "You feel sad",
                      "You need motivation",
                      "You achieve your dream",
                      "You can’t sleep",
                    ].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </datalist>
                  <label>
                    Opening ritual
                    <select
                      value={c.lock}
                      onChange={(e) => {
                        patch({ answer: "", cover: { ...c, lock: e.target.value as Cover["lock"] } });
                      }}
                    >
                      <option value="none">Break the seal</option>
                      <option value="scratch">Scratch to reveal</option>
                      <option value="pin">Secret PIN</option>
                      <option value="question">Memory question</option>
                    </select>
                  </label>
                  {c.lock === "question" && (
                    <input
                      maxLength={120}
                      placeholder="Where did we meet?"
                      value={c.question}
                      onChange={(e) => cover({ question: e.target.value })}
                    />
                  )}
                  {["pin", "question"].includes(c.lock) && (
                    <input
                      type="password"
                      autoComplete="new-password"
                      inputMode={c.lock === "pin" ? "numeric" : "text"}
                      maxLength={c.lock === "pin" ? 12 : 120}
                      placeholder={c.lock === "pin" ? "4–12 digit PIN" : "Answer"}
                      value={d.answer}
                      onChange={(e) => patch({ answer: e.target.value })}
                    />
                  )}
                  <p>
                    End-to-end encrypted pages and attachments. Envelope details and the question are
                    visible to the service. Use a unique secret.
                  </p>
                  <small>
                    {Math.max(0, 3 - box.daily)} of 3 left today · {Math.max(0, 15 - box.weekly)} of 15
                    this week · 30 minutes between letters to the same person.
                  </small>
                </>
              )}
            </aside>
          </>
        )}
      </div>
      {error && (
        <button className="studio-error" role="alert" onClick={() => warn("")}>
          {error}
          <X size={15} />
        </button>
      )}
      {busy === "Posted!" && (
        <Sending draft={d} recipient={person?.displayName ?? ""} onFinish={() => close(d.id)} />
      )}
      {withBree && (
        <BreeLetter
          draft={d}
          index={index}
          preview={office.demo}
          close={() => openBree(false)}
          accept={(candidate) => {
            set(candidate);
            history.current = { undo: [], redo: [] };
            choose("Ink");
            showPanel(false);
            openBree(false);
          }}
        />
      )}
      <div className="ll-check" inert aria-hidden="true">
        {paper.pages.map((_, i) => (
          <Sheet key={i} paper={paper} index={i} textOnly />
        ))}
      </div>
    </div>
  );
}
