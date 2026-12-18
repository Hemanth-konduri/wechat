import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import "./mobileWelcome.css";

export const mobile = Capacitor.isNativePlatform() ||
  (import.meta.env.DEV && new URLSearchParams(location.search).has("mobile"));

export function useMobileLaunch() {
  const [launching, setLaunching] = useState(mobile);
  useEffect(() => {
    if (!mobile) return;
    const timer = window.setTimeout(() => setLaunching(false), 1250);
    const handles = [];
    if (Capacitor.getPlatform() === "android") {
      handles.push(App.addListener("backButton", ({canGoBack}) => {
        if (canGoBack) history.back();
        else void App.minimizeApp();
      }));
    }
    if (Capacitor.isNativePlatform()) {
      handles.push(App.addListener("resume", () => window.dispatchEvent(new Event("breev-resume"))));
    }
    const cleanup = Promise.all(handles);
    return () => {
      clearTimeout(timer);
      void cleanup.then(list => list.forEach(handle => void handle.remove()));
    };
  }, []);
  return launching;
}

export function Splash() {
  return <main className="breev-intro breev-launch">
    <img width="114" src="/sunny.svg" alt="" />
    <h1>Breev</h1>
    <p>A little closer, every day.</p>
  </main>;
}

const cards = [
  ["Hello", "Say hello", "Your people, right here", "Catch up in private chats, leave a voice note or call a friend face to face.", "#d5f1e6"],
  ["Selfie", "Stories", "Share the little things", "Turn a snapshot into a story with doodles and stickers, then see what your friends are up to.", "#ffe1ca"],
  ["Flowers", "Little Letters", "Send a little sunshine", "Pick your paper, write from the heart and seal a letter for someone to open on a special day.", "#efdef4"],
] as const;

export function Welcome({enter}: {enter: (path: "/auth/login" | "/auth/register") => void}) {
  const [index, setIndex] = useState(0);
  const start = useRef(0);
  const [image, label, title, body, color] = cards[index];
  const last = index === cards.length - 1;
  function finish(path: "/auth/login" | "/auth/register") {
    localStorage.setItem("breev.welcomed", "1");
    enter(path);
  }
  return <main className="breev-intro">
    <div className="welcome-wrap">
      <header><img src="/sunny.svg" width="42" alt="" /> Breev
        <button onClick={() => finish("/auth/login")}>Skip</button>
      </header>
      <article key={image} aria-live="polite"
        onTouchStart={e => { start.current = e.touches[0].clientX; }}
        onTouchEnd={e => {
          const delta = start.current - e.changedTouches[0].clientX;
          if (Math.abs(delta) > 48) setIndex(Math.max(0, Math.min(cards.length - 1, index + Math.sign(delta))));
        }}>
        <div style={{backgroundColor: color}}><img src={"/WEBP/" + image + ".webp"} alt="" /></div>
        <strong>{label}</strong>
        <h1>{title}</h1>
        <p>{body}</p>
      </article>
      <nav aria-label="Welcome cards">{cards.map((card,i) =>
        <button key={card[0]} aria-label={card[1]} aria-current={i === index} onClick={() => setIndex(i)} />
      )}</nav>
      <button className="welcome-next" onClick={() => last ? finish("/auth/register") : setIndex(index + 1)}>
        {last ? "Create account" : "Next"} <span aria-hidden="true">&rarr;</span>
      </button>
      <button onClick={() => finish("/auth/login")}>I already have an account</button>
    </div>
  </main>;
}
