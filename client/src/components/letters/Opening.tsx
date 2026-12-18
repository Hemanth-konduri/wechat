import { useLayoutEffect, useRef, type RefObject } from "react";
import gsap from "gsap";
import { Envelope } from "./Art";
import type { Letter, Paper } from "./model";

export function Opening({
  letter,
  paper,
  source,
  animate,
}: {
  letter: Letter;
  paper: Paper;
  source: RefObject<HTMLDivElement | null>;
  animate: (active: boolean) => void;
}) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stage = root.current!;
    const origin = source.current;
    const reader = stage.parentElement?.querySelector<HTMLElement>(".ll-reader");
    const destination = reader?.querySelector<HTMLElement>(".ll-turn .ll-page");
    const finish = () => animate(false);
    if (!origin || !destination || !reader) {
      finish();
      return;
    }

    const ctx = gsap.context(() => {
      const env = stage.querySelector<HTMLElement>(".ll-env")!;
      const page = stage.querySelector<HTMLElement>(".ll-opening-page")!;
      const start = origin.getBoundingClientRect();
      const box = env.getBoundingClientRect();
      const end = destination.getBoundingClientRect();
      const sheet = page.getBoundingClientRect();
      // Use the final typesetting throughout, even when the envelope is narrower.
      gsap.set(page, { width: end.width, scale: sheet.width / end.width });
      const drop = box.height * 0.4;
      const dx = start.left + start.width / 2 - (box.left + box.width / 2);
      const dy = start.top + start.height / 2 - (box.top + box.height / 2);

      // Move from the actual envelope in the mailbox, keeping its size and tilt.
      gsap.set(origin, { visibility: "hidden" });
      gsap.set(reader, { opacity: 0 });
      const tl = gsap.timeline({ defaults: { ease: "sine.inOut" }, onComplete: finish });
      tl.from(".ll-veil", { opacity: 0, duration: 0.38 }, 0)
        .from(
          env,
          {
            x: dx,
            y: dy,
            rotation: -4,
            scale: origin.offsetWidth / box.width,
            duration: 0.48,
            ease: "power2.inOut",
          },
          0,
        )
        .from(".ll-ritual button", { opacity: 0, duration: 0.25 }, 0.1)
        .to(".ll-seal", { scale: 1.13, rotation: 8, duration: 0.15 }, 0.36)
        .to(".ll-seal", { scale: 0.64, rotation: -16, yPercent: 48, opacity: 0, duration: 0.22 }, 0.51)
        .to(".ll-postage, .ll-env-name, .ll-mark", { opacity: 0, duration: 0.18 }, 0.48)
        .to(env, { y: drop, duration: 0.72 }, 0.54)
        .to(".ll-flap", { rotationX: 180, duration: 0.48 }, 0.59)
        // Swap layers while the flap is edge-on, then clear the pocket before unfolding.
        .set(".ll-flap", { zIndex: 1 }, 0.83)
        .to(page, { y: -box.height * 1.04, duration: 0.48 }, 0.92)
        .set(page, { zIndex: 5 }, 1.4)
        .to(".ll-back, .ll-face, .ll-flap", { yPercent: 30, opacity: 0, duration: 0.39 }, 1.4)
        .to(
          page,
          {
            x: end.left - sheet.left,
            y: end.top - sheet.top - drop,
            scale: 1,
            clipPath: "inset(0% 0% 0% round 5px)",
            duration: 0.53,
            ease: "power2.inOut",
          },
          1.4,
        )
        .to(reader, { opacity: 1, duration: 0.24 }, 1.39)
        .to(".ll-veil, .ll-ritual button", { opacity: 0, duration: 0.32 }, 1.61)
        .to(page, { opacity: 0, duration: 0.06 }, 1.93);
    }, stage);

    // A resize invalidates the measured endpoints. Show the responsive reader directly.
    window.addEventListener("resize", finish);
    return () => {
      window.removeEventListener("resize", finish);
      ctx.revert();
    };
  }, [animate, source]);

  return (
    <div className="ll-ritual" ref={root}>
      <div className="ll-veil" />
      <Envelope cover={letter.cover} title={letter.toName} date={letter.created} paper={paper} />
      <span className="ll-burst" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <b key={i} style={{ rotate: i * 30 + "deg" }}>
            {letter.cover.occasion === "Birthday" ? "🎉" : "✦"}
          </b>
        ))}
      </span>
      <button autoFocus onClick={() => animate(false)}>
        Skip
      </button>
    </div>
  );
}
