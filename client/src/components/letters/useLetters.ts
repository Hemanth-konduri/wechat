import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { socket } from "../../lib/socket";
import { empty, eligible, type Person } from "./model";
import { office } from "./post";

export function useLetters(me: Person, people: Person[], demo: boolean) {
  const service = useMemo(() => office(me, demo, people), [me, demo, people]);
  const alertKey = "letter-alerts:" + service.owner;
  const [alerts, setAlerts] = useState(
    () =>
      "Notification" in window &&
      Notification.permission === "granted" &&
      localStorage.getItem(alertKey) === "yes",
  );
  async function toggleAlerts() {
    if (
      !alerts &&
      (!("Notification" in window) || (await Notification.requestPermission()) !== "granted")
    ) {
      toast("Browser alerts are unavailable. You’ll still see new letters here.");
      return;
    }
    localStorage.setItem(alertKey, alerts ? "no" : "yes");
    setAlerts(!alerts);
  }
  const [box, setBox] = useState(empty),
    [error, warn] = useState(""),
    [notification, toast] = useState("");
  const generation = useRef(0),
    offset = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++generation.current;
    try {
      const data = await service.list();
      if (seq === generation.current) {
        offset.current = data.now - Date.now();
        setBox(data);
        warn("");
      }
    } catch (e) {
      if (seq === generation.current) warn((e as Error).message);
    }
  }, [service]);
  useEffect(() => {
    function update(from?: string) {
      if (from) toast("You’ve got a letter from " + from + " ✉️");
      if (from && document.hidden && alerts && Notification.permission === "granted") {
        try {
          const n = new Notification("Breev · Little Letters", {
            body: "A sealed letter has arrived.",
            icon: "/sunny.svg",
            tag: "little-letters",
          });
          n.onclick = () => {
            window.focus();
            n.close();
          };
        } catch {
          /* Some mobile browsers only support service-worker notifications. */
        }
      }
      void refresh();
    }
    void refresh();
    window.addEventListener("focus", refresh);
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 60000);
    if (!demo) {
      socket.on("letters_changed", update);
      socket.on("connect", refresh);
    }
    return () => {
      generation.current++;
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
      socket.off("letters_changed", update);
      socket.off("connect", refresh);
    };
  }, [refresh, demo, alerts]);
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => toast(""), 6000);
    return () => clearTimeout(timer);
  }, [notification]);
  useEffect(() => {
    const pending = box.letters.filter((l) => !l.delivered);
    if (!pending.length) return;
    const timer = setTimeout(
      () => void refresh(),
      Math.min(
        60000,
        Math.max(
          3000,
          Math.min(...pending.map((l) => Date.parse(l.arrive))) - Date.now() - offset.current + 500,
        ),
      ),
    );
    return () => clearTimeout(timer);
  }, [box, refresh]);
  return {
    alerts,
    toggleAlerts,
    office: service,
    box,
    error,
    refresh,
    offset,
    notification,
    toast,
    unread: box.letters.filter((l) => eligible(l, me.id)).length,
  };
}
