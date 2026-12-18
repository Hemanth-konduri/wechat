import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, Copy, Check, Mail, Sparkles, Trash2, Square } from "lucide-react";
import { apiFetch } from "../../lib/api";
import "./bree.css";

type Turn = { role: "user" | "model"; text: string };
export function askBree<T>(request: object, signal: AbortSignal) {
  return apiFetch<T>("/api/bree", { method: "POST", body: JSON.stringify(request), signal });
}
export function Bree({
  back,
  letters,
  preview,
}: {
  back: () => void;
  letters: () => void;
  preview: boolean;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, type] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, warn] = useState("");
  const [copied, copy] = useState(-1);
  const task = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => task.current?.abort(), []);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [turns, busy, error]);
  async function submit() {
    const prompt = input.trim();
    if (!prompt || task.current) return;
    const ctrl = new AbortController();
    task.current = ctrl;
    const user: Turn = { role: "user", text: prompt };
    warn("");
    setBusy(true);
    type("");
    setTurns([...turns, user]);
    let complete = false;
    try {
      if (preview) throw Error("Sign in to use Bree. This preview doesn’t send data to Gemini.");
      const history = turns.slice(-8).map((m) => ({ ...m, text: m.text.slice(0, 4000) }));
      const reply = await askBree<{ text: string }>({ mode: "chat", prompt, history }, ctrl.signal);
      if (!ctrl.signal.aborted) {
        complete = true;
        setTurns([...turns, user, { role: "model", text: reply.text }]);
      }
    } catch (e) {
      if (!ctrl.signal.aborted) warn((e as Error).message);
    } finally {
      if (!complete) {
        setTurns(turns);
        type(prompt);
      }
      task.current = null;
      setBusy(false);
    }
  }
  return (
    <main className="bree-room">
      <header>
        <button onClick={back} aria-label="Back to chats">
          <ArrowLeft />
        </button>
        <img src="/sunny.svg" alt="" />
        <strong>Bree</strong>
        <button
          disabled={busy || !turns.length}
          onClick={() => {
            setTurns([]);
            warn("");
            copy(-1);
          }}
        >
          <Trash2 size={16} />
          Clear chat
        </button>
      </header>
      <section aria-label="Bree conversation">
        {!turns.length ? (
          <div className="bree-welcome">
            <img src="/sunny.svg" alt="" />
            <h1>Hi, I’m Bree.</h1>
            <p>What’s on your mind?</p>
            <div>
              {["Help me reply to…", "Translate this into…", "Plan a picnic for…"].map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    type(t.slice(0, -1) + " ");
                    field.current?.focus();
                  }}
                >
                  {t}
                </button>
              ))}
              <button onClick={letters}>
                <Mail size={17} />
                Create a little letter
              </button>
            </div>
          </div>
        ) : (
          turns.map((m, i) => (
            <article key={i} className={m.role}>
              {m.role === "model" && <Sparkles size={18} />}
              <div>{m.text}</div>
              {m.role === "model" && (
                <button
                  aria-label="Copy reply"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(m.text);
                      copy(i);
                    } catch {
                      warn("Select the reply to copy it.");
                    }
                  }}
                >
                  {copied === i ? <Check size={15} /> : <Copy size={15} />}
                </button>
              )}
            </article>
          ))
        )}
        {busy && <p role="status">Bree is thinking…</p>}
        {error && <p role="alert">{error}</p>}
        <div ref={end} />
      </section>
      <footer>
        <div>
          <textarea
            ref={field}
            placeholder="Ask Bree anything…"
            aria-label="Message Bree"
            value={input}
            readOnly={busy}
            maxLength={2000}
            rows={2}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <button
            aria-label={busy ? "Stop" : "Send to Bree"}
            disabled={!busy && !input.trim()}
            onClick={() => (busy ? task.current?.abort() : void submit())}
          >
            {busy ? <Square size={17} /> : <ArrowUp />}
          </button>
        </div>
        <small>
          Your prompt and up to eight previous messages in this chat go to Google Gemini. Avoid sensitive
          details. Leaving clears this chat.
        </small>
      </footer>
    </main>
  );
}
