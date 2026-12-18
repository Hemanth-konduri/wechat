import { ArrowDown, Heart, Mail, PenLine, Sparkle } from "lucide-react";
import gsap from "gsap";
import "@fontsource/caveat/latin-500.css";
import "./letters-showcase.css";

// Runs in the landing page's scoped matchMedia context alongside Lenis.
export function animateLetters() {
  const tl = gsap.timeline({
    defaults: { ease: "sine.inOut" },
    scrollTrigger: {
      trigger: "#letters",
      start: "top top",
      // Finish early so the open note stays pinned for the rest of the section.
      // Lenis already smooths scrolling, so avoid a second delay here.
      end: "+=55%",
      scrub: true,
    },
  });

  tl.to(".lp-unseal", { opacity: 0, y: 10, duration: 0.12 }, 0)
    .to(".lp-wax", { scale: 1.16, rotation: 12, duration: 0.08 }, 0)
    .to(".lp-wax", { scale: 0.5, yPercent: 60, opacity: 0, duration: 0.12 }, 0.08)
    .to(".lp-envelope", { rotation: 0, yPercent: 44, duration: 0.6 }, 0.05)
    .to(".lp-flap", { rotationX: 180, duration: 0.36 }, 0.15)
    // Swap layers edge-on so the paper can slide past the open flap.
    .set(".lp-flap", { zIndex: 1 }, 0.33)
    .to(".lp-paper", { yPercent: -103, duration: 0.34 }, 0.43)
    .set(".lp-paper", { zIndex: 5 }, 0.77)
    .to(".lp-paper", { yPercent: -78, scale: 1.09, rotation: -5, duration: 0.23 }, 0.77)
    .from(".lp-confetti", { opacity: 0, scale: 0, y: 50, stagger: 0.035, duration: 0.22 }, 0.62);
}

export function LettersShowcase() {
  return (
    <section id="letters" aria-labelledby="lp-letters-title">
      <div className="lp-block lp-split lp-letter-panel">
        <div>
          <strong className="lp-kicker"><Mail size={20} /> Little Letters</strong>
          <h2 id="lp-letters-title">Send a little <em>piece of you.</em></h2>
          <p>Pick your paper, tuck in a photo or a voice note, and seal it with wax. Choose when it arrives, from a minute away to their next birthday.</p>
          <a className="lp-button" href="/register">Write a letter <PenLine size={19} /></a>
        </div>
        <div className="lp-post" aria-hidden="true">
          <div className="lp-envelope">
            <div className="lp-flap" />
            <div className="lp-paper">
              <div className="lp-postmark">
                <img src="/sunny.svg" alt="" />
                <svg viewBox="0 0 70 36" fill="none" stroke="currentColor" strokeWidth="2">
                  {[6, 16, 26].map(y => <path key={y} d={`M0 ${y} q16 -8 34 0 t34 0`} />)}
                </svg>
              </div>
              <b>Dear Mira,</b>
              Remember our tiny balcony garden?<br />
              The first sunflower bloomed today.<br />
              I saved you a seed.
              <span>Love, Sam ♡</span>
            </div>
            <div className="lp-pocket" />
            <div className="lp-wax"><Heart fill="currentColor" /></div>
          </div>
          <Sparkle className="lp-confetti" />
          <Heart className="lp-confetti" />
          <Sparkle className="lp-confetti" />
          <Heart className="lp-confetti" />
          <span className="lp-unseal"><ArrowDown size={18} /> Scroll to open</span>
        </div>
      </div>
    </section>
  );
}
