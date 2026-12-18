import { useEffect, useRef } from "react";
import { Sparkles, X } from "lucide-react";
import type { Draft } from "./model";

export function BreeLetter({
  close,
}: {
  draft: Draft;
  index: number;
  preview: boolean;
  close: () => void;
  accept: (d: Draft) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => {
      el.close();
    };
  }, []);

  return (
    <dialog
      className="bree-letter"
      aria-label="Create with Bree"
      ref={dialog}
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <Sparkles size={20} />
        <strong>Create with Bree</strong>
        <button aria-label="Close Bree" onClick={close}>
          <X size={18} />
        </button>
      </header>
      <div className="bree-brief" style={{ padding: "32px 24px", textAlign: "center", alignItems: "center" }}>
        <Sparkles size={32} style={{ color: "#236f65", marginBottom: "8px" }} />
        <h2 style={{ margin: 0 }}>Coming soon</h2>
        <p style={{ maxWidth: "36ch", margin: "8px auto 18px", opacity: 0.8 }}>
          Bree&apos;s letter-writing assistant is currently unavailable. Write your letter directly in the studio for now — this feature is coming soon!
        </p>
        <button type="button" className="ll-primary" onClick={close}>
          Got it
        </button>
      </div>
    </dialog>
  );
}
