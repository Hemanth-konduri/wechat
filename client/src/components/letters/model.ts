export type Person = { id: string; displayName: string; username: string };
export const papers = [
  ["Sunny Meadow", "#fffbee", "🌻"],
  ["Vintage Parchment", "#ecd6aa", "🪶"],
  ["Starry Night", "#232941", "✨"],
  ["Dear Diary", "#fffdf8", "📓"],
  ["Birthday Wishes", "#fff0cd", "🎉"],
  ["Love Letter", "#ffe4ec", "💗"],
  ["Cherry Blossom", "#fff0f4", "🌸"],
  ["Coffee & Thoughts", "#f2dfcb", "☕"],
  ["Ocean Breeze", "#dcf3f6", "🐚"],
  ["Rainy Evening", "#dce5ef", "🌧️"],
  ["Butterfly Garden", "#eef7d8", "🦋"],
  ["Moonlight", "#e9e2fc", "🌙"],
  ["Autumn Memories", "#ffead2", "🍁"],
  ["Teddy Hugs", "#fae9d4", "🧸"],
  ["Film Memories", "#f1e6d5", "🎞️"],
  ["Midnight Ink", "#1c2229", "✧"],
  ["Pure Paper", "#ffffff", ""],
  ["Custom", "#e2f4e9", "🎨"],
];
export const fonts = [
  "Caveat",
  "Patrick Hand",
  "Dancing Script",
  "Kalam",
  "Indie Flower",
  "Sacramento",
  "Courgette",
  "Architects Daughter",
  "Kaushan Script",
  "Shadows Into Light",
  "Handlee",
  "Satisfy",
];
export const colors = [
  "#f8cbbd",
  "#bce4ce",
  "#ffe5a1",
  "#c8dbf5",
  "#ddd0f3",
  "#ffceea",
  "#ffd1a0",
  "#b9ece8",
  "#fff4df",
  "#d0d6a0",
  "#f6aba1",
  "#eab198",
  "#c7d0e5",
  "#98c1b6",
  "#d8c1a5",
  "#e2acbb",
];
export const waxes = [
  "#bf4d4a",
  "#21685e",
  "#c77a2d",
  "#82589a",
  "#386bb2",
  "#be5480",
  "#954231",
  "#222944",
  "#598141",
  "#b89147",
];
export const patterns = ["Plain", "Dots", "Stripes", "Gingham", "Stars", "Hearts", "Leaves", "Diamonds"];
export const seals = ["♥", "✿", "☀", "☾", "★", "✦", "❄", "☘", "✉", "♫", "∞", "♛"];
export const prizes = [
  "First Post · send 1",
  "Birthday Cake · send a birthday letter",
  "Little Postman · send 10",
  "Friendship · receive a reply",
  "Time Traveller · send a capsule",
  "Future Me · write to yourself",
  "Artist · send a drawing",
  "Golden Envelope · send 50",
];
export const reactions = ["❤️", "😂", "🙏", "🥹", "🌻", "💌"];
export const limits = { pages: 10, files: 25 * 1024 * 1024, drafts: 20 };
export type Piece = {
  id: string;
  x: number;
  y: number;
  w: number;
  angle: number;
  kind: "sticker" | "photo" | "video" | "audio" | "file" | "map" | "secret" | "text";
  label: string;
  data?: string;
  mime?: string;
  key?: string;
  hash?: string;
  slot?: number;
};
export type Stroke = { path: string; color: string; width: number };
export type Page = {
  text: string;
  items: Piece[];
  lines: Stroke[];
  font: number;
  size: number;
  ink: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: "left" | "right" | "center";
};
export function fresh(ink = "#294943"): Page {
  return {
    text: "",
    items: [],
    lines: [],
    font: 0,
    size: 29,
    ink,
    bold: false,
    italic: false,
    underline: false,
    align: "left",
  };
}
export type Cover = {
  color: string;
  wax: string;
  pattern: number;
  seal: string;
  stamp: number;
  occasion: string;
  city: string;
  destination?: string;
  when: string;
  lock: "none" | "pin" | "question" | "scratch";
  question: string;
  handwritten: boolean;
  capsule: boolean;
};
export type Paper = { theme: number; custom: string; motif: string; pages: Page[] };
export type Draft = {
  id: string;
  recipient: string;
  parent: string | null;
  cover: Cover;
  paper: Paper;
  timing: string;
  date: string;
  answer: string;
  changed: number;
};
export const uid = () => crypto.randomUUID();
export function blank(recipient = "", parent: string | null = null): Draft {
  return {
    id: uid(),
    recipient,
    parent,
    changed: Date.now(),
    timing: "Now",
    date: "",
    answer: "",
    cover: {
      color: colors[0],
      wax: waxes[0],
      pattern: 0,
      seal: seals[0],
      stamp: 0,
      destination: "",
      occasion: "Just because",
      city: "",
      when: "",
      lock: "none",
      question: "",
      handwritten: false,
      capsule: false,
    },
    paper: { theme: 0, custom: "#e2f4e9", motif: "", pages: [fresh()] },
  };
}
export type Letter = {
  id: string;
  sender: string;
  recipient: string;
  fromName: string;
  toName: string;
  created: string;
  arrive: string;
  unlock: string;
  delivered: string | null;
  opened: string | null;
  cover: Cover;
  reaction: string | null;
  collection: string | null;
  parent: string | null;
};
export type Box = {
  letters: Letter[];
  daily: number;
  weekly: number;
  awards: boolean[];
  audience: string;
  now: number;
};
export const empty: Box = {
  letters: [],
  daily: 0,
  weekly: 0,
  awards: [],
  audience: "friends",
  now: Date.now(),
};
export const short = (v: string | number) =>
  new Date(v).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
export const full = (v: string) =>
  short(v) + " · " + new Date(v).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
export function times(d: Draft) {
  const now = Date.now(),
    tom = new Date();
  tom.setDate(tom.getDate() + 1);
  tom.setHours(8, 0, 0, 0);
  const date = new Date(d.date).getTime();
  const scheduled = d.timing === "Schedule";
  if ((scheduled || d.timing === "Capsule") && (!(date > now) || date > now + 3660 * 86400000))
    throw Error("Pick a future time within ten years.");
  const t = scheduled
    ? date
    : d.timing === "Tomorrow"
      ? +tom
      : now + (d.timing === "1 minute" ? 60000 : d.timing === "1 hour" ? 3600000 : 0);
  return {
    arrive: new Date(t).toISOString(),
    unlock: new Date(d.timing === "Capsule" ? date : t).toISOString(),
  };
}
export function remaining(t: string, now: number) {
  const n = Math.max(0, Math.ceil((+new Date(t) - now) / 1000));
  return [
    Math.floor(n / 86400) + "d",
    (Math.floor(n / 3600) % 24) + "h",
    (Math.floor(n / 60) % 60) + "m",
    (n % 60) + "s",
  ]
    .slice(n >= 86400 ? 0 : n >= 3600 ? 1 : 2)
    .join(" ");
}
export const asleep = (l: Letter, me: string, now: number) =>
  l.recipient === me && (!l.delivered || Date.parse(l.unlock) > now);
export const eligible = (l: Letter, me: string) => l.recipient === me && !!l.delivered && !l.opened;
export function status(l: Letter, now: number) {
  if (!l.delivered) return Date.parse(l.arrive) - now > 3600000 ? "Scheduled" : "Travelling";
  if (Date.parse(l.unlock) > now) return "Time capsule";
  if (l.opened) return "Opened";
  return "Delivered";
}
