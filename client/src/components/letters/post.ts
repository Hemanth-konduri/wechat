import { apiFetch } from "../../lib/api";
import { decryptMessagePayload, encryptMessageForMembers, unwrapMessageKey } from "../../lib/e2ee";
import { decryptMediaToBlob, encryptFileForUpload } from "../../lib/mediaCrypto";
import { fromBase64, toBase64 } from "../../lib/encoding";
import {
  blank,
  empty,
  times,
  type Box,
  type Draft,
  type Letter,
  type Paper,
  type Person,
} from "./model";

const base = "/api/letters";
const post = (url: string, data: unknown) =>
  apiFetch(base + url, { method: "POST", body: JSON.stringify(data) });
export const asData = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("Could not read attachment."));
    reader.readAsDataURL(blob);
  });

// Draft keys never leave this browser. A single transaction decides which tab's key wins.
let opening: Promise<IDBDatabase> | undefined;
function storage() {
  return (opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open("breev.letters", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("vault");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}
async function store<T>(key: string, value?: T, insert = false): Promise<T | undefined> {
  const db = await storage();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("vault", value === undefined ? "readonly" : "readwrite");
    const obj = tx.objectStore("vault");
    const r = value === undefined ? obj.get(key) : insert ? obj.add(value, key) : obj.put(value, key);
    tx.oncomplete = () => resolve(r.result as T);
    tx.onabort = () => reject(Error("Device storage is unavailable or full."));
  });
}
async function localKey(owner: string) {
  const id = "key:" + owner;
  let key = await store<CryptoKey>(id);
  if (!key) {
    key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
      "encrypt",
      "decrypt",
    ]);
    try {
      await store(id, key, true);
    } catch {
      key = await store<CryptoKey>(id);
    }
  }
  if (!key) throw Error("Could not save a private draft on this device.");
  return key;
}
type Saved = { iv: Uint8Array<ArrayBuffer>; bytes: ArrayBuffer };
export async function vault<T>(owner: string, slot: string, data?: T) {
  const key = await localKey(owner),
    id = owner + ":" + slot;
  const additionalData = new TextEncoder().encode(id);
  if (data !== undefined) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const bytes = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData },
      key,
      new TextEncoder().encode(JSON.stringify(data)),
    );
    await store(id, { iv, bytes });
    return data;
  }
  const old = await store<Saved>(id);
  if (old)
    return JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt({ name: "AES-GCM", iv: old.iv, additionalData }, key, old.bytes),
      ),
    ) as T;
}
export async function drafts(owner: string) {
  const ids = (await store<string[]>("drafts:" + owner)) ?? [];
  return (await Promise.all(ids.map((id) => vault<Draft>(owner, id)))).filter((x): x is Draft => !!x);
}
let writes = Promise.resolve();
export function draftChange(owner: string, id: string, d?: Draft) {
  const save = writes.then(async () => {
    const k = "drafts:" + owner,
      ids = ((await store<string[]>(k)) ?? []).filter((x) => x !== id);
    if (d) {
      if (ids.length >= 20) throw Error("You have 20 drafts. Remove one before writing another.");
      await vault(owner, id, { ...d, changed: Date.now() });
      ids.unshift(id);
    } else {
      const db = await storage();
      db.transaction("vault", "readwrite")
        .objectStore("vault")
        .delete(owner + ":" + id);
    }
    await store(k, ids);
  });
  writes = save.catch(() => {});
  return save;
}

type Demo = Box & { contents: Record<string, Draft> };
function sample(me: Person, peer: Person): Demo {
  const demo: Demo = { ...empty, letters: [], contents: {}, awards: [] };
  ["A little sunshine", "Birthday", "Thinking of you"].forEach((occasion, i) => {
    const d = blank(me.id);
    const date = new Date();
    date.setHours(date.getHours() - i);
    if (i === 2) date.setFullYear(date.getFullYear() - 1);
    const time = date.toISOString();
    Object.assign(d.cover, {
      occasion,
      stamp: [0, 10, 4][i],
      color: ["#ffccad", "#d6c3ee", "#bce4ce"][i],
      pattern: i,
      wax: ["#c65146", "#805798", "#257969"][i],
      capsule: i === 1,
    });
    d.paper.theme = [0, 4, 8][i];
    d.paper.pages[0].text =
      "Dear " +
      me.displayName.split(" ")[0] +
      ",\n\n" +
      [
        "I walked past our favourite little café today. The sun was out and the whole street smelled like cinnamon.\n\nLet's go back there soon? My treat.",
        "I hope this year brings you a hundred tiny adventures.",
        "Remember the day we watched the waves until the moon came out?",
      ][i] +
      "\n\nWith love,\n" +
      peer.displayName.split(" ")[0];
    demo.contents[d.id] = d;
    demo.letters.push({
      id: d.id,
      sender: peer.id,
      recipient: me.id,
      fromName: peer.displayName,
      toName: me.displayName,
      cover: d.cover,
      created: time,
      arrive: time,
      delivered: time,
      unlock: i === 1 ? new Date(Date.now() + 86400000).toISOString() : time,
      opened: i === 2 ? time : null,
      collection: i === 2 ? "Favourites" : null,
      reaction: null,
      parent: null,
    });
  });
  return demo;
}
export function office(me: Person, demo: boolean, people: Person[]) {
  const owner = (demo ? "demo:" : "user:") + me.id;
  let cached: Promise<Demo> | undefined;
  const example = () =>
    (cached ??= vault<Demo>(owner, "sample").then(
      (v) => v ?? sample(me, people.find((p) => p.id !== me.id) ?? me),
    ));
  const persist = (v: Demo) => vault(owner, "sample", v);
  async function list(): Promise<Box> {
    if (!demo) return apiFetch<Box>(base);
    const db = await example(),
      now = Date.now();
    db.letters.forEach((l) => {
      if (!l.delivered && Date.parse(l.arrive) <= now) l.delivered = l.arrive;
    });
    const sent = db.letters.filter((l) => l.sender === me.id);
    const count = (days: number) =>
      sent.filter((l) => Date.parse(l.created) > now - days * 86400000).length;
    return {
      ...db,
      letters: db.letters.map((l) => ({ ...l })),
      daily: count(1),
      weekly: count(7),
      now,
      awards: [
        !!sent.length,
        sent.some((l) => l.cover.occasion === "Birthday"),
        sent.length >= 10,
        false,
        sent.some((l) => l.cover.capsule),
        sent.some((l) => l.recipient === me.id),
        sent.some((l) => l.cover.handwritten),
        sent.length >= 50,
      ],
    };
  }
  async function send(d: Draft) {
    const { arrive, unlock } = times(d);
    const cover = {
      ...d.cover,
      capsule: d.timing === "Capsule",
      handwritten: d.paper.pages.some((p) => p.lines.length > 0),
      question: d.cover.lock === "question" ? d.cover.question : "",
    };
    const answer = ["pin", "question"].includes(cover.lock) ? d.answer.trim() : "";
    if (demo) {
      const db = await example(),
        now = new Date().toISOString();
      if (db.letters.some((l) => l.id === d.id)) return;
      db.letters.unshift({
        id: d.id,
        recipient: d.recipient,
        sender: me.id,
        fromName: me.displayName,
        toName: people.find((p) => p.id === d.recipient)?.displayName ?? me.displayName,
        cover,
        created: now,
        arrive,
        unlock,
        delivered: arrive <= now ? now : null,
        opened: null,
        collection: null,
        reaction: null,
        parent: d.parent,
      });
      db.contents[d.id] = d;
      await persist(db);
      return;
    }
    const paper = structuredClone(d.paper);
    const files: string[] = [];
    for (const piece of paper.pages.flatMap((p) => p.items)) {
      if (!piece.data) continue;
      const blob = await (await fetch(piece.data)).blob();
      const sealed = await encryptFileForUpload(new File([blob], piece.label, { type: blob.type }));
      piece.slot = files.push(toBase64(sealed.encryptedBytes)) - 1;
      piece.key = sealed.mediaKeyB64;
      piece.hash = sealed.ciphertextSha256B64;
      piece.mime = blob.type;
      delete piece.data;
    }
    const { ciphertext, recipients } = await encryptMessageForMembers({ text: JSON.stringify(paper) }, [
      me.id,
      d.recipient,
    ]);
    const key = (id: string) => recipients.find((r) => r.recipientId === id)!.wrappedKey;
    // Confirm the local copy can be unwrapped before committing the letter.
    try {
      await unwrapMessageKey(me.id, key(me.id));
    } catch {
      throw Error("Use your original browser to send, or set up encryption in chat for new messages.");
    }
    await post("", {
      id: d.id,
      parent: d.parent,
      recipient: d.recipient,
      arrive,
      unlock,
      cover,
      answer,
      files,
      body: ciphertext,
      senderKey: key(me.id),
      recipientKey: key(d.recipient),
    });
  }
  async function action(id: string, task: string, args: Record<string, string> = {}) {
    if (!demo) return post(id ? "/" + id + "/" + task : "/preferences", args);
    const db = await example(),
      l = db.letters.find((row) => row.id === id);
    if (task === "preferences") db.audience = args.audience;
    if (l) {
      if (task === "cancel") {
        db.letters = db.letters.filter((a) => a !== l);
        delete db.contents[id];
      }
      if (task === "open") l.opened ??= new Date().toISOString();
      if (task === "save") l.collection = args.collection || null;
      if (task === "react") l.reaction = args.reaction;
    }
    await persist(db);
  }
  async function read(l: Letter, answer: string) {
    if (demo) {
      const d = (await example()).contents[l.id];
      if (
        l.recipient === me.id &&
        !l.opened &&
        ["pin", "question"].includes(l.cover.lock) &&
        answer.trim().toLowerCase() !== d.answer.trim().toLowerCase()
      )
        throw Error("That secret does not match.");
      return d.paper;
    }
    const res = (await post("/" + l.id + "/read", { answer })) as {
      body: string;
      key: string;
      files: string[];
    };
    const decoded = await decryptMessagePayload(
      me.id,
      "letter:" + me.id + ":" + l.id,
      res.body,
      res.key,
    );
    const paper = JSON.parse(decoded.text) as Paper;
    if (!Array.isArray(paper.pages) || !paper.pages.length || paper.pages.length > 10)
      throw Error("Unreadable letter.");
    if (
      !Number.isInteger(paper.theme) ||
      paper.theme < 0 ||
      paper.theme > 17 ||
      typeof paper.motif !== "string" ||
      paper.motif.length > 8 ||
      typeof paper.custom !== "string" ||
      !/^#[a-f0-9]{6}$/i.test(paper.custom)
    )
      throw Error("Unknown stationery.");
    const used = new Set<number>();
    for (const p of paper.pages) {
      if (
        !Array.isArray(p.items) ||
        !Array.isArray(p.lines) ||
        typeof p.text !== "string" ||
        p.items.length > 100
      )
        throw Error("Invalid page.");
      if (
        !Number.isInteger(p.font) ||
        p.font < 0 ||
        p.font > 11 ||
        !Number.isFinite(p.size) ||
        p.size < 17 ||
        p.size > 48 ||
        typeof p.ink !== "string" ||
        !/^#[a-f0-9]{6}$/i.test(p.ink) ||
        !["left", "center", "right"].includes(p.align) ||
        p.lines.length > 5000
      )
        throw Error("Invalid handwriting.");
      for (const line of p.lines)
        if (
          typeof line.path !== "string" ||
          typeof line.color !== "string" ||
          !Number.isFinite(line.width)
        )
          throw Error("Invalid drawing.");
      for (const item of p.items) {
        if (
          !item ||
          typeof item.id !== "string" ||
          !["photo", "video", "audio", "file", "map", "text", "sticker", "secret"].includes(item.kind) ||
          ![item.x, item.y, item.w, item.angle].every(Number.isFinite)
        )
          throw Error("Invalid object.");
        delete item.data;
        if (typeof item.label !== "string") throw Error("Unreadable attachment.");
        if (item.slot === undefined) continue;
        if (!Number.isInteger(item.slot) || !res.files[item.slot] || used.has(item.slot))
          throw Error("Invalid attachment.");
        used.add(item.slot);
        const mime =
          /^(image\/(png|jpeg|webp|gif)|video\/(webm|mp4)|audio\/(webm|mp4|mpeg|ogg|wav)|application\/pdf)$/i.test(
            item.mime ?? "",
          )
            ? item.mime!
            : "application/octet-stream";
        item.data = await asData(
          await decryptMediaToBlob(fromBase64(res.files[item.slot]).buffer, item.key!, item.hash!, mime),
        );
      }
    }
    return paper;
  }
  async function readLetter(l: Letter, answer: string) {
    try {
      return await read(l, answer.trim());
    } catch (error) {
      if (error instanceof Error && (error.name === "OperationError" ||
          /Local private keys|Matching decryption key/.test(error.message))) {
        throw Error("This browser can’t decrypt this letter. Try the original browser and device that received it. Resetting keys won’t recover it.");
      }
      throw error;
    }
  }
  return { owner, me, demo, people, list, send, action, read: readLetter };
}
export type Office = ReturnType<typeof office>;
