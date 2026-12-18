import { iconBytes } from "../../../lib/iconUpload";
import { Camera, ChevronLeft, Globe, LockKeyhole, Plus } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { ApiError, createChannel, uploadEncryptedMedia } from "../../../lib/api";
import { toBase64 } from "../../../lib/encoding";
import { getInitials } from "../chatTypes";
import type { ChannelSummary } from "../../../types/community";

export function ChannelHome({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="channel-scene channel-home">
      <img src="/channel-radio.svg" alt="" />
      <h1>Channels</h1>
      <p>Follow your favourite channels or start one to share updates with your community.</p>
      <button className="channel-primary" onClick={onCreate}>
        <Plus size={19} /> Create a channel
      </button>
    </div>
  );
}

interface CreateProps {
  isPreview: boolean;
  onBack: () => void;
  onCreated: (channel: ChannelSummary) => void;
}

function suggestHandle(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 32).replace(/^_+|_+$/g, "");
}

export function CreateChannelView({ isPreview, onBack, onCreated }: CreateProps) {
  const [name, setName] = useState("");
  const [customHandle, setCustomHandle] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [icon, setIcon] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const handle = customHandle ?? suggestHandle(name);
  const validHandle = /^[a-z0-9_]{3,32}$/.test(handle);
  const invalid = !validHandle && (customHandle !== null || Boolean(name.trim()));

  useEffect(() => {
    if (!icon) return;
    const url = URL.createObjectURL(icon);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [icon]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (creating || !validHandle || !name.trim() || isPreview) return;
    setCreating(true);
    setError("");
    try {
      let iconBlobId: string | null = null;
      if (icon) {
        const bytes = await iconBytes(icon);
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        iconBlobId = (await uploadEncryptedMedia(bytes, toBase64(digest))).id;
      }
      const { channel } = await createChannel({
        name: name.trim(), handle, description: description.trim() || null, iconBlobId, isPublic,
      });
      onCreated(channel);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn’t create this channel. Please try again.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="channel-scene channel-create thin-scroll">
      <button type="button" className="channel-back" disabled={creating} onClick={onBack}>
        <ChevronLeft size={18} /> Channels
      </button>
      <form onSubmit={submit}>
        <div className="flex items-center gap-4">
          <label className="channel-photo" title="Choose a channel icon">
            {preview ? <img src={preview} alt="" /> : name.trim() ? (
              <strong className="text-2xl">{getInitials(name)}</strong>
            ) : <Camera size={26} />}
            <input type="file" className="sr-only" accept="image/*" aria-label="Choose a channel icon"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file?.type.startsWith("image/")) setIcon(file);
                event.target.value = "";
              }} />
          </label>
          <div>
            <h1>New channel</h1>
            {icon ? <button type="button" className="text-sm font-bold" onClick={() => {
              setIcon(null);
              setPreview("");
            }}>Remove icon</button> : <p>Add an icon or use the channel’s initials.</p>}
          </div>
        </div>
        <label>Channel name
          <input autoFocus required maxLength={60} placeholder="Sunday Sketch Club"
            value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>Handle
          <span className="channel-handle">
            <span aria-hidden="true">@</span>
            <input required maxLength={32} autoCapitalize="none" spellCheck={false}
              aria-invalid={invalid} aria-describedby="handle-help" placeholder="sunday_sketch_club"
              value={handle} onChange={(event) => setCustomHandle(event.target.value.toLowerCase().replace(/^@/, ""))} />
          </span>
          <small id="handle-help" className={invalid ? "text-rose-700" : ""}>
            Use 3–32 letters (a–z), numbers or underscores.
          </small>
        </label>
        <label>Description <span className="font-normal">(optional)</span>
          <textarea rows={2} maxLength={500} value={description}
            placeholder="What will you share here?" onChange={(event) => setDescription(event.target.value)} />
        </label>
        <fieldset>
          <legend>Visibility</legend>
          <div className="channel-options">
            {[true, false].map((publicOption) => (
              <label key={String(publicOption)}>
                <input type="radio" name="visibility" className="sr-only" checked={isPublic === publicOption}
                  onChange={() => setIsPublic(publicOption)} />
                {publicOption ? <Globe size={17} /> : <LockKeyhole size={17} />}
                {publicOption ? "Public" : "Private"}
              </label>
            ))}
          </div>
          <small>{isPublic ? "Anyone can find and follow this channel." : "Hidden from discovery. Only admins and followers can read posts."}</small>
        </fieldset>
        {error && <div role="alert" className="text-sm text-rose-700">{error}</div>}
        <button className="channel-primary" disabled={creating || !name.trim() || !validHandle || isPreview}>
          {creating ? "Creating…" : isPreview ? "Create channel (preview only)" : "Create channel"}
        </button>
      </form>
    </div>
  );
}
