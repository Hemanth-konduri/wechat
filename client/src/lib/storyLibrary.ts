import type { StoryMetadata } from "../types/messaging";
import type { DecryptedStoryItem } from "../types/community";
import { downloadEncryptedMedia } from "./api";
import { decryptMediaToBlob } from "./mediaCrypto";

export type StoryDraft = {
  id: string;
  caption: string;
  meta: StoryMetadata;
  file?: File;
  savedAt: number;
  archived?: boolean;
  friends?: string[];
};

interface StoredDraft {
  id: string;
  owner: string;
  key: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
  savedAt: number;
  archived: boolean;
}

async function library() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("wechat-story-library", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("entries", { keyPath: ["owner", "id"] })
        .createIndex("owner", "owner");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(action: (store: IDBObjectStore) => IDBRequest<T>, write = false) {
  const db = await library();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("entries", write ? "readwrite" : "readonly");
      const req = action(tx.objectStore("entries"));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function saveDraft(owner: string, draft: StoryDraft) {
  const { file, ...rest } = draft;
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const header = new TextEncoder().encode(JSON.stringify({ ...rest, name: file?.name, mime: file?.type }));
  const size = new DataView(new ArrayBuffer(4));
  size.setUint32(0, header.length);
  const bytes = await new Blob([size, header, file ?? ""]).arrayBuffer();
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
  await run((store) => store.put({
    id: draft.id, owner, key, iv, data, savedAt: draft.savedAt, archived: !!draft.archived,
  } satisfies StoredDraft), true);
}

export async function listDrafts(owner: string) {
  const db = await library();
  try {
    return await new Promise<Pick<StoredDraft, "id" | "savedAt" | "archived">[]>((resolve, reject) => {
      const req = db.transaction("entries").objectStore("entries").index("owner").openCursor(owner);
      const items: Pick<StoredDraft, "id" | "savedAt" | "archived">[] = [];
      req.onsuccess = () => {
        if (!req.result) return resolve(items.sort((a, b) => b.savedAt - a.savedAt));
        const { id, savedAt, archived } = req.result.value as StoredDraft;
        items.push({ id, savedAt, archived });
        req.result.continue();
      };
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}

export async function openDraft(owner: string, id: string): Promise<StoryDraft> {
  const row: StoredDraft = await run((store) => store.get([owner, id]));
  const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: row.iv }, row.key, row.data);
  const offset = 4 + new DataView(data).getUint32(0);
  const { name, mime, ...draft } = JSON.parse(new TextDecoder().decode(data.slice(4, offset)));
  return { ...draft, file: name ? new File([data.slice(offset)], name, { type: mime }) : undefined };
}

export function removeDraft(owner: string, id: string) {
  return run((store) => store.delete([owner, id]), true);
}

export async function storyFile(story: DecryptedStoryItem) {
  const media = story.decryptedMedia;
  if (!media) return;
  const { buffer } = await downloadEncryptedMedia(media.blobId);
  const blob = await decryptMediaToBlob(buffer, media.key, media.sha256, media.mimeType);
  return new File([blob], media.fileName, { type: media.mimeType });
}

export async function archiveStory(owner: string, story: DecryptedStoryItem) {
  if (story.authorId !== owner || story.decryptionError) throw new Error("Not available");
  await saveDraft(owner, {
    id: "archive-" + story.id, savedAt: Date.now(), archived: true,
    meta: story.storyMeta ?? { mode: story.decryptedMedia ? "media" : "text" },
    caption: story.decryptedCaption, file: await storyFile(story),
  });
}
