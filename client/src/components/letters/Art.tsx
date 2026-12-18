import { Decoration, Emblem, Motif, Postage } from "./Prints";
import { useRef, useState, type ReactNode, type CSSProperties, type PointerEvent } from "react";
import { FileText, MapPin } from "lucide-react";
import { fonts, papers, short, type Cover, type Paper, type Piece, type Page } from "./model";

export function Envelope({
  cover: c,
  broken = false,
  date,
  title,
  paper,
  children,
}: {
  cover: Cover;
  broken?: boolean;
  date?: string;
  title?: string;
  paper?: Paper;
  children?: ReactNode;
}) {
  return (
    <div
      className={"ll-env ll-pattern" + c.pattern + (broken ? " broken" : "")}
      style={{ "--env": c.color, "--wax": c.wax } as CSSProperties}
      aria-hidden="true"
    >
      <i className="ll-back" />
      {children ??
        (paper ? (
          <div className="ll-opening-page" inert>
            <Sheet paper={paper} index={0} />
          </div>
        ) : (
          <div className="ll-insert">
            <span>Dear friend,</span>
            <i />
            <i />
            <i />
            <i />
          </div>
        ))}
      <i className="ll-face" />
      <i className="ll-flap" />
      <div className="ll-postage">
        <Postage index={c.stamp} />
      </div>
      <div className="ll-seal">
        <b style={{ fontSize: c.seal.length > 3 ? "4cqw" : undefined }}>
          <Emblem seal={c.seal} />
        </b>
      </div>
      {title && <div className="ll-env-name">To {title}</div>}
      {date && (
        <div className="ll-mark">
          {c.city}
          <br />
          {short(date)}
        </div>
      )}
    </div>
  );
}
export function Postbox() {
  return (
    <svg className="ll-box-art" viewBox="0 0 420 295" aria-hidden="true">
      <ellipse cx="209" cy="277" rx="151" ry="11" fill="#3d866422" />
      <path d="M196 177h32v98h-32z" fill="#bc8154" />
      <path d="M196 177h16v98h-16z" fill="#e6ac79" />
      <path d="M161 45h96a69 69 0 0 1 69 69v79H156Z" fill="#328678" />
      <path d="M153 45a73 73 0 0 0-73 73v75h146v-75a73 73 0 0 0-73-73" fill="#68b6a6" />
      <path d="M153 57a60 60 0 0 0-60 60v65h120v-65a60 60 0 0 0-60-60" fill="#194e4a" />
      <g transform="rotate(-16 118 149)">
        <rect x="35" y="111" width="158" height="96" rx="8" fill="#ffd2b9" />
        <path d="m36 116 80 57 74-58" fill="#fff1d6" stroke="#ebb293" strokeWidth="3" />
        <path d="M116 158c-20-17-32 7 0 23 31-17 19-39 0-23" fill="#e5755c" />
      </g>
      <path d="M78 193h150l-33 33H41Q34 222 78 193" fill="#70bda7" />
      <path d="M40 226h156l30-30v9l-30 29H46Z" fill="#378572" />
      <g className="ll-flag">
        <rect x="260" y="13" width="13" height="122" rx="6" fill="#ffd787" />
        <path d="M261 12h75l-16 22 16 23h-75z" fill="#ec795d" />
      </g>
      <circle cx="266" cy="128" r="14" fill="#ffdf91" />
      <circle cx="266" cy="128" r="6" fill="#d79849" />
      {[58, 100, 305, 358].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i % 2 ? 243 : 256}) scale(${i % 2 ? 1 : 0.63})`}>
          <path
            d="M0 36V0M0 31q-20-1-20-16Q-5 14 0 31M0 31q20-1 20-16Q5 14 0 31"
            fill="#4e9b76"
            stroke="#4e9b76"
            strokeWidth="3"
          />
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse
              key={a}
              ry="10"
              rx="6"
              cy="-8"
              transform={"rotate(" + a + ")"}
              fill={i % 2 ? "#fff" : "#ffa27e"}
            />
          ))}
          <circle r="6" fill="#fdbe51" />
        </g>
      ))}
    </svg>
  );
}

export function Scratch({ onReveal }: { onReveal: () => void }) {
  const [done, setDone] = useState(false);
  const hits = useRef(new Set<number>());
  function rub(e: PointerEvent<HTMLCanvasElement>) {
    const el = e.currentTarget;
    if (!el.hasPointerCapture(e.pointerId)) return;
    const r = el.getBoundingClientRect(),
      x = ((e.clientX - r.left) * 240) / r.width,
      y = ((e.clientY - r.top) * 90) / r.height;
    if (x < 0 || y < 0 || x > 240 || y > 90) return;
    const ctx = el.getContext("2d")!;
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();
    hits.current.add(Math.floor(x / 24) + 10 * Math.floor(y / 18));
    if (!done && hits.current.size >= 17) {
      setDone(true);
      onReveal();
    }
  }
  return (
    <canvas
      width={240}
      height={90}
      className="ll-scratch"
      tabIndex={0}
      role="button"
      aria-label="Scratch or press Enter to reveal"
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onReveal();
      }}
      ref={(el) => {
        if (!el || hits.current.size) return;
        const ctx = el.getContext("2d")!;
        ctx.fillStyle = "#ecc277";
        ctx.fillRect(0, 0, 240, 90);
        ctx.fillStyle = "#664e2b";
        ctx.font = "bold 18px sans-serif";
        ctx.fillText("✧ Scratch to reveal ✧", 24, 51);
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        rub(e);
      }}
      onPointerMove={rub}
    />
  );
}
function ObjectView({ item: i, edit }: { item: Piece; edit: boolean }) {
  const [show, setShow] = useState(false);
  if (i.kind === "photo") return <img alt={i.label} draggable={false} src={i.data} />;
  if (i.kind === "video") return <video controls={!edit} playsInline preload="metadata" src={i.data} />;
  if (i.kind === "audio")
    return (
      <>
        <strong>{i.label === "Voice note" ? "◉ ━━━━ ◉" : "♫ " + i.label.slice(0, 15)}</strong>
        <audio controls src={i.data} />
      </>
    );
  if (i.kind === "file")
    return (
      <a download={i.label} href={edit ? undefined : i.data}>
        <FileText size={20} />
        {i.label}
      </a>
    );
  if (i.kind === "map")
    return (
      <a
        href={
          edit
            ? undefined
            : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(i.label)
        }
        target="_blank"
        rel="noreferrer"
      >
        <MapPin size={20} />
        {i.label}
      </a>
    );
  if (i.kind === "secret" && !edit && !show) return <Scratch onReveal={() => setShow(true)} />;
  if (i.kind === "sticker") return <Decoration label={i.label} />;
  return <>{i.label}</>;
}
type Edit = {
  change: (p: Partial<Page>, coalesce?: boolean) => void;
  selected: string;
  select: (id: string) => void;
  brush: number;
  color: string;
};
export function Sheet({
  paper,
  index,
  edit,
  textOnly,
}: {
  paper: Paper;
  index: number;
  edit?: Edit;
  textOnly?: boolean;
}) {
  const page = paper.pages[index];
  const info = papers[paper.theme] || papers[0];
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; path: string } | null>(null);
  const textStyle: CSSProperties = {
    fontFamily: '"' + (fonts[page.font] || fonts[0]) + '", cursive',
    fontSize: page.size / 6 + "cqw",
    fontWeight: page.bold ? 700 : 400,
    color: page.ink,
    textAlign: page.align,
    fontStyle: page.italic ? "italic" : "normal",
    textDecoration: page.underline ? "underline" : "none",
  };
  function place(e: PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  }
  function pen(e: PointerEvent, start = false) {
    if (!edit?.brush) return;
    const { x, y } = place(e),
      p = Math.round(x * 6) + " " + Math.round(y * 8);
    if (start) {
      drag.current = { id: "draw", dx: 0, dy: 0, path: "M" + p + "l.1 .1" };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const cur = drag.current;
    if (!cur) return;
    if (edit.brush < 0) {
      const target = document
        .elementsFromPoint(e.clientX, e.clientY)
        .find((a) => a.hasAttribute("data-stroke"));
      if (target)
        edit.change({
          lines: page.lines.filter((_, k) => k !== Number(target.getAttribute("data-stroke"))),
        });
      return;
    }
    if (!start) cur.path += "L" + p;
    edit.change(
      {
        lines: [
          ...(start ? page.lines : page.lines.slice(0, -1)),
          { path: cur.path, color: edit.color, width: edit.brush },
        ],
      },
      !start,
    );
  }
  return (
    <div
      className="ll-page"
      ref={ref}
      data-paper={info[0]}
      style={{ backgroundColor: paper.theme === 17 ? paper.custom : info[1] }}
      data-theme={paper.theme}
    >
      <div className="ll-decoration">
        {[0, 1, 2, 3].map((k) => (
          <i key={k}>
            {paper.theme === 17 && paper.motif ? paper.motif : <Motif theme={paper.theme} />}
          </i>
        ))}
      </div>
      {edit ? (
        <textarea
          className="ll-copy"
          aria-label="Letter text"
          placeholder="Dear friend…"
          maxLength={3000}
          style={textStyle}
          value={page.text}
          onFocus={() => edit.select("")}
          onChange={(e) => edit.change({ text: e.target.value })}
        />
      ) : (
        <div className="ll-copy" style={textStyle}>
          {page.text}
        </div>
      )}
      {!textOnly &&
        page.items.map((i) => (
          <div
            key={i.id}
            className={
              "ll-piece " +
              i.kind +
              (i.kind === "audio" && i.label !== "Voice note" ? " vinyl" : "") +
              (edit?.selected === i.id ? " chosen" : "")
            }
            style={{
              left: i.x + "%",
              top: i.y + "%",
              width: i.w + "%",
              rotate: i.angle + "deg",
              fontSize: i.kind === "sticker" ? i.w * 0.76 + "cqw" : undefined,
            }}
            onPointerDown={(e) => {
              if (!edit || edit.brush) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              const a = place(e);
              edit.select(i.id);
              drag.current = { id: i.id, dx: a.x - i.x, dy: a.y - i.y, path: "" };
            }}
            onPointerMove={(e) => {
              const m = drag.current;
              if (!edit || m?.id !== i.id || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const a = place(e);
              edit.change(
                {
                  items: page.items.map((x) =>
                    x.id === i.id
                      ? {
                          ...i,
                          x: Math.max(0, Math.min(100 - i.w, a.x - m.dx)),
                          y: Math.max(
                            0,
                            Math.min(
                              100 - (e.currentTarget.offsetHeight / ref.current!.offsetHeight) * 100,
                              a.y - m.dy,
                            ),
                          ),
                        }
                      : x,
                  ),
                },
                !!m.path,
              );
              m.path = "moved";
            }}
            onLostPointerCapture={() => (drag.current = null)}
          >
            <ObjectView item={i} edit={!!edit} />
          </div>
        ))}
      <svg
        className="ll-lines"
        viewBox="0 0 600 800"
        style={{ pointerEvents: edit?.brush ? "auto" : "none", touchAction: "none" }}
        onPointerDown={(e) => pen(e, true)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) pen(e);
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        {!textOnly &&
          page.lines.map((l, i) => (
            <path
              data-stroke={i}
              key={i}
              d={l.path}
              stroke={/^#[0-9a-f]{6,8}$/i.test(l.color) ? l.color : "#25695f"}
              strokeWidth={l.width}
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="none"
            />
          ))}
      </svg>
      <small>
        {index + 1} / {paper.pages.length}
      </small>
    </div>
  );
}
