import { Archive, ChevronLeft, Eye, ImagePlus, Mic, Pencil, Trash2, Type } from "lucide-react";
import { useEffect, useState } from "react";
import type { DecryptedStoryItem } from "../../../types/community";
import { archiveStory, listDrafts, openDraft, removeDraft, type StoryDraft } from "../../../lib/storyLibrary";
import type { StoryMetadata } from "../../../types/messaging";
import "./stories.css";

export function StoryHome({ owner, stories, onCreate, onOpen, onEdit, onBack }: {
  owner: string;
  stories: DecryptedStoryItem[];
  onCreate: (mode: StoryMetadata["mode"], draft?: StoryDraft) => void;
  onOpen: (story: DecryptedStoryItem) => void;
  onEdit: (story: DecryptedStoryItem) => void;
  onBack: () => void;
}) {
  const [library, setLibrary] = useState<Awaited<ReturnType<typeof listDrafts>>>([]);
  const [tab, setTab] = useState<"Active" | "Drafts" | "Archive">("Active");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setLibrary(await listDrafts(owner));
  }
  useEffect(() => {
    listDrafts(owner).then(setLibrary).catch(() => setNotice("Device storage unavailable."));
  }, [owner]);

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try { await action(); }
    catch { setNotice("Couldn’t access this story. Check your connection and device storage."); }
    finally { setBusy(false); }
  }
  const entries = library.filter((entry) => entry.archived === (tab === "Archive"));
  return (
    <div className="story-home story-scene thin-scroll">
      <button className="mb-3 flex items-center font-bold md:hidden" onClick={onBack}><ChevronLeft /> Stories</button>
      <div className="story-desk">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1>Story studio</h1>
            <p>Share a moment for 24 hours.</p>
          </div>
          <img src="/sunny.svg" width="58" alt="" />
        </div>
        <div className="story-modes">
          <button onClick={() => onCreate("media")}><ImagePlus />Photo or video</button>
          <button onClick={() => onCreate("text")}><Type />Text</button>
          <button onClick={() => onCreate("voice")}><Mic />Voice</button>
        </div>
        <div className="story-tabs">
          {(["Active", "Drafts", "Archive"] as const).map((label) =>
            <button key={label} aria-pressed={tab === label} onClick={() => {setTab(label); setNotice("");}}>
              {label} {label === "Active" ? stories.length : library.filter((d) => d.archived === (label === "Archive")).length}
            </button>
          )}
        </div>
        {!!notice && <p role="status">{notice}</p>}
        {tab === "Active" ? stories.length ? stories.map((story) => (
          <div className="library-row" key={story.id}>
            <button className="min-w-0 flex-1 text-left" onClick={() => onOpen(story)}>
              <strong className="block truncate">{story.storyMeta?.heading || story.decryptedCaption || "Media story"}</strong>
              <small className="flex items-center gap-1"><Eye size={14} /> {story.viewReceipts?.length ?? 0} · Expires {new Date(story.expiresAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</small>
            </button>
            <button title="Edit story" disabled={story.decryptionError} onClick={() => onEdit(story)}><Pencil /></button>
            <button title="Save a copy to device archive" disabled={busy || story.decryptionError} onClick={() => void perform(async () => {
              await archiveStory(owner, story);
              await refresh();
              setNotice("Saved a private copy on this device.");
            })}><Archive /></button>
          </div>
        )) : <p>Your active stories will appear here.</p> : (
          <>
            <p>{tab === "Archive" ? "Private copies saved on this device. Open a copy to share it again." : "Drafts are saved only on this device."}</p>
            {!entries.length && <p className="mt-3">Nothing saved yet.</p>}
            {entries.map((entry) => (
              <div key={entry.id} className="library-row">
                <button className="min-w-0 flex-1 text-left" disabled={busy} onClick={() => void perform(async () => {
                  const draft = await openDraft(owner, entry.id);
                  onCreate(draft.meta.mode, draft);
                })}>
                  <strong>{entry.archived ? "Reuse story" : "Continue editing"}</strong>
                  <small className="block">{new Date(entry.savedAt).toLocaleString()}</small>
                </button>
                <button title="Remove saved copy" disabled={busy} onClick={() => {
                  if (confirm("Remove this saved copy from this device?")) void perform(async () => {
                    await removeDraft(owner, entry.id);
                    await refresh();
                  });
                }}><Trash2 /></button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
