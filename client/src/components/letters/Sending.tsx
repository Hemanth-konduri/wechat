import { Motif } from "./Prints";
import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { Envelope, Sheet } from "./Art";
import { papers, type Draft } from "./model";
import "./sending.css";

export function Sending({
  draft,
  recipient,
  onFinish,
}: {
  draft: Draft;
  recipient: string;
  onFinish: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const finish = useRef(onFinish);
  const { paper, cover } = draft;
  const [, color] = papers[paper.theme] ?? papers[0];
  const custom = paper.theme === 17;

  // Mailbox updates (including its clock) must not restart a flight.
  useLayoutEffect(() => {
    finish.current = onFinish;
  }, [onFinish]);
  useLayoutEffect(() => {
    const root = stage.current!;
    const ctx = gsap.context(() => {
      const pocket = ".ll-back, .ll-flap, .ll-face";
      const address = ".ll-mark, .ll-env-name, .ll-postage";
      const tl = gsap.timeline({
        defaults: { ease: "sine.inOut" },
        onComplete: () => finish.current(),
      });
      tl.set(".ll-flap", { rotationX: 180, zIndex: 1 })
        .set(pocket, { yPercent: 115, opacity: 0 })
        .set(".ll-fold", { yPercent: -51, opacity: 0, scale: 0.86, rotation: -5 })
        .from(".ll-veil", { opacity: 0, duration: 0.32 })
        .to(".ll-fold", { opacity: 1, scale: 1, rotation: 0, duration: 0.4 }, 0.04)
        .from("button", { opacity: 0, duration: 0.2 }, 0.15)
        // The two faces share the crease. Only the outward-facing side is visible.
        .to(".ll-hinge", { rotationX: 180, duration: 0.58, ease: "power2.inOut" }, 0.38)
        .to(".ll-fold", { yPercent: -80, duration: 0.55 }, 0.65)
        .to(pocket, { yPercent: 47, opacity: 1, duration: 0.48 }, 0.76)
        .to(".ll-fold", { yPercent: 51, duration: 0.48, ease: "power2.inOut" }, 1.21)
        .to(pocket + ", .ll-fold", { yPercent: 0, duration: 0.45 }, 1.69)
        .to(".ll-flap", { rotationX: 0, duration: 0.46 }, 1.69)
        .set(".ll-flap", { zIndex: 4 }, 1.92)
        .from(address, { opacity: 0, duration: 0.2 }, 1.98)
        .from(
          ".ll-seal",
          { scale: 1.55, rotation: -18, opacity: 0, duration: 0.18, ease: "power2.in" },
          2.08,
        )
        .to(".ll-seal", { scale: 0.88, duration: 0.07 }, 2.26)
        .to(".ll-seal", { scale: 1, rotation: 0, duration: 0.2, ease: "back.out(2)" }, 2.33)
        .fromTo(
          ".ll-glint",
          { scale: 0, opacity: 1 },
          {
            scale: 1,
            x: (i) => Math.cos((i * Math.PI) / 4) * root.clientWidth * 0.19,
            y: (i) => Math.sin((i * Math.PI) / 4) * root.clientHeight * 0.25,
            duration: 0.46,
            ease: "power2.out",
          },
          2.27,
        )
        .to(".ll-glint", { opacity: 0, duration: 0.28 }, 2.52)
        .to(".ll-env", { xPercent: -8, yPercent: 9, rotation: -7, scale: 0.93, duration: 0.32 }, 2.27)
        .to(
          ".ll-env",
          { x: root.clientWidth * 0.7, rotation: 14, scale: 0.14, duration: 0.76, ease: "power2.in" },
          2.59,
        )
        .to(".ll-env", { y: -root.clientHeight * 0.48, duration: 0.76, ease: "sine.inOut" }, 2.59)
        .to(".ll-env", { opacity: 0, duration: 0.18 }, 3.16)
        .to("button", { opacity: 0, duration: 0.23 }, 3.05);
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <div
      className="ll-ritual ll-sending"
      ref={stage}
      onKeyDown={(e) => {
        if (e.key === "Escape") onFinish();
      }}
    >
      <div className="ll-veil" />
      <Envelope cover={cover} title={recipient} date={new Date().toISOString()}>
        <div className="ll-fold" inert>
          <div className="ll-fold-top">
            <Sheet paper={paper} index={0} />
          </div>
          <div className="ll-hinge">
            <div className="ll-fold-bottom">
              <Sheet paper={paper} index={0} />
            </div>
            <div className="ll-fold-reverse" style={{ backgroundColor: custom ? paper.custom : color }}>
              {custom && paper.motif ? paper.motif : <Motif theme={paper.theme}/>}
            </div>
          </div>
        </div>
      </Envelope>
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} aria-hidden="true" className="ll-glint">
          ✦
        </span>
      ))}
      <button autoFocus onClick={onFinish}>
        Skip
      </button>
    </div>
  );
}
