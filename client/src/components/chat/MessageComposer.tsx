import {
  Mic,
  Paperclip,
  Plus,
  Send,
  Smile,
  Square,
  Sticker,
  X,
} from "lucide-react";
import {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import type { StickerItem } from "../../config/stickers";
import { formatFileSize } from "../../lib/mediaCrypto";
import type { ChatMessageItem } from "./chatTypes";
import { EmojiPickerPopover } from "./EmojiPickerPopover";

interface MessageComposerProps {
  composerText: string;
  selectedFiles: File[];
  replyTo: ChatMessageItem | null;
  editingMsg: ChatMessageItem | null;
  sending: boolean;
  disabled: boolean;
  enterToSend: boolean;
  onChangeText: (value: string) => void;
  onPickFiles: (files: File[]) => void;
  onRemoveFile: (index: number) => void;
  onClearReplyOrEdit: () => void;
  onOpenRichModal: (anchor: DOMRect) => void;
  onSendVoiceFile: (file: File) => Promise<void>;
  onSendSticker?: (sticker: StickerItem) => void;
  onSubmit: () => void;
}

export function MessageComposer({
  composerText,
  selectedFiles,
  replyTo,
  editingMsg,
  sending,
  disabled,
  enterToSend,
  onChangeText,
  onPickFiles,
  onRemoveFile,
  onClearReplyOrEdit,
  onOpenRichModal,
  onSendVoiceFile,
  onSendSticker,
  onSubmit,
}: MessageComposerProps) {
  const [pickerMode, setPickerMode] = useState<"emojis" | "stickers" | null>(
    null
  );
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingError, setRecordingError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const emojiRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const discardRecordingRef = useRef(false);

  // Auto-expand textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [composerText]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) {
        setPickerMode(null);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current !== null) {
        window.clearInterval(recordingTimerRef.current);
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        discardRecordingRef.current = true;
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    if (picked.length > 0) {
      onPickFiles(picked);
    }
    e.target.value = "";
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!e.nativeEvent.isComposing && !e.repeat && enterToSend && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSubmit();
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    textareaRef.current?.focus({preventScroll:true});
    onSubmit();
  };

  const startVoiceRecording = async () => {
    setRecordingError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setRecordingError("Voice recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/ogg")
          ? "audio/ogg"
          : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recordingChunksRef.current = [];
      discardRecordingRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          recordingChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordingTimerRef.current !== null) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        const shouldDiscard = discardRecordingRef.current;
        setIsRecording(false);
        setRecordingSeconds(0);

        if (shouldDiscard || recordingChunksRef.current.length === 0) return;
        const type = recorder.mimeType || "audio/webm";
        const ext = type.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(recordingChunksRef.current, { type });
        const voiceFile = new File([blob], `voice-${Date.now()}.${ext}`, {
          type,
        });
        void onSendVoiceFile(voiceFile);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setRecordingError("Microphone permission denied or unavailable.");
    }
  };

  const stopVoiceRecording = (discard: boolean) => {
    discardRecordingRef.current = discard;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    } else {
      setIsRecording(false);
      setRecordingSeconds(0);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const canSend =
    !sending &&
    !disabled &&
    (Boolean(composerText.trim()) || selectedFiles.length > 0);

  return (
    <div className="chat-composer">
      {(replyTo || editingMsg) && (
        <div className="flex items-center justify-between border-b border-[#E8EFEB] bg-[#F4F7F4] px-4 py-2 text-xs text-[#203C39] sm:px-7 lg:px-9">
          <div className="min-w-0 truncate">
            <span className="font-semibold text-[#1A655C]">
              {editingMsg
                ? "Editing message"
                : `Replying to ${replyTo?.senderDisplayName}`}
              :
            </span>{" "}
            <span className="text-[#6D807C]">
              {(editingMsg || replyTo)?.decryptedText}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearReplyOrEdit}
            aria-label="Cancel reply or edit"
            className="ml-3 rounded-full p-1 text-[#6D807C] hover:bg-white hover:text-[#203C39]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {selectedFiles.length > 0 && !editingMsg && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E8EFEB] bg-[#F4F7F4] px-4 py-2 sm:px-7 lg:px-9">
          {selectedFiles.map((file, idx) => (
            <span
              key={`${file.name}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EEEEF2] bg-white px-3 py-1 text-xs text-[#203C39]"
            >
              <span className="max-w-[160px] truncate font-medium">
                {file.name}
              </span>
              <span className="text-[#A1A1AA]">
                ({formatFileSize(file.size)})
              </span>
              <button
                type="button"
                onClick={() => onRemoveFile(idx)}
                aria-label={`Remove ${file.name}`}
                className="text-[#6D807C] hover:text-rose-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {recordingError && (
        <div className="border-b border-rose-100 bg-rose-50 px-4 py-1.5 text-xs text-rose-600 sm:px-7 lg:px-9">
          {recordingError}
        </div>
      )}

      <form
        onSubmit={handleFormSubmit}
        className="flex min-h-[60px] items-center gap-1 px-2 py-2 sm:gap-2 sm:px-3"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          disabled={disabled || Boolean(editingMsg) || isRecording}
          onClick={() => fileInputRef.current?.click()}
          aria-label="Attach files"
          title="Attach image, video, or document"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#6D807C] transition duration-150 hover:bg-[#F4F7F4] hover:text-[#203C39] disabled:opacity-40"
        >
          <Paperclip className="h-[19px] w-[19px]" strokeWidth={1.9} />
        </button>

        <button
          type="button"
          disabled={disabled || Boolean(editingMsg) || isRecording}
          onClick={e => onOpenRichModal(e.currentTarget.getBoundingClientRect())}
          aria-haspopup="dialog"
          aria-label="Create poll, event, decision, or location"
          title="Poll, event, decision, or location"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#DDF1E9] text-[#1A655C] transition hover:bg-[#c6e7da] disabled:opacity-40">
          <Plus className="h-[19px] w-[19px]" strokeWidth={1.9} />
        </button>

        {isRecording ? (
          <div className="flex flex-1 items-center gap-3 rounded-full bg-[#DDF1E9] px-4 py-2 text-xs font-medium text-[#1A655C]">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
            <span>Recording voice note... {formatTimer(recordingSeconds)}</span>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => stopVoiceRecording(true)}
                className="rounded-full px-2.5 py-1 text-xs font-medium text-[#6D807C] hover:bg-white hover:text-[#203C39]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => stopVoiceRecording(false)}
                className="inline-flex items-center gap-1 rounded-full bg-[#26756B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#1A655C]"
              >
                <Square className="h-3 w-3 fill-current" />
                Send voice
              </button>
            </div>
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            rows={1}
            value={composerText}
            onChange={(e) => onChangeText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              disabled ? "Loading..." : "Type a message…"
            }
            disabled={disabled}
            className="max-h-28 min-w-0 flex-1 resize-none bg-transparent py-2 text-base text-[#203C39] placeholder-[#A1A1AA] focus:outline-none disabled:opacity-50 sm:text-[14.5px]"
          />
        )}

        <div ref={emojiRef} className="relative flex items-center gap-0.5">
          {onSendSticker && (
            <button
              type="button"
              disabled={disabled || isRecording}
              onClick={() =>
                setPickerMode((prev) =>
                  prev === "stickers" ? null : "stickers"
                )
              }
              aria-label="Send sticker"
              title="Stickers"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition duration-150 disabled:opacity-40 ${
                pickerMode === "stickers"
                  ? "bg-[#DDF1E9] text-[#1A655C]"
                  : "text-[#6D807C] hover:bg-[#F4F7F4] hover:text-[#203C39]"
              }`}
            >
              <Sticker className="h-[19px] w-[19px]" strokeWidth={1.9} />
            </button>
          )}

          <button
            type="button"
            disabled={disabled || isRecording}
            onClick={() =>
              setPickerMode((prev) => (prev === "emojis" ? null : "emojis"))
            }
            aria-label="Insert emoji"
            title="Emojis"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition duration-150 disabled:opacity-40 ${
              pickerMode === "emojis"
                ? "bg-[#DDF1E9] text-[#1A655C]"
                : "text-[#6D807C] hover:bg-[#F4F7F4] hover:text-[#203C39]"
            }`}
          >
            <Smile className="h-[19px] w-[19px]" strokeWidth={1.9} />
          </button>

          {pickerMode && (
            <EmojiPickerPopover
              initialTab={pickerMode}
              onSelect={(emoji) => {
                onChangeText(`${composerText}${emoji}`);
                textareaRef.current?.focus();
              }}
              onSelectSticker={
                onSendSticker
                  ? (sticker) => {
                      onSendSticker(sticker);
                      setPickerMode(null);
                    }
                  : undefined
              }
            />
          )}

          {!isRecording && (
            <button
              type="button"
              disabled={disabled || Boolean(editingMsg)}
              onClick={() => void startVoiceRecording()}
              aria-label="Record voice message"
              title="Record voice message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#6D807C] transition duration-150 hover:bg-[#F4F7F4] hover:text-[#203C39] disabled:opacity-40"
            >
              <Mic className="h-[19px] w-[19px]" strokeWidth={1.9} />
            </button>
          )}

          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            title="Send message"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#26756B] transition duration-150 hover:bg-[#DDF1E9] hover:text-[#1A655C] disabled:cursor-not-allowed disabled:text-[#D4D4DC] disabled:hover:bg-transparent"
          >
            {sending ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#26756B]/30 border-t-[#26756B]" />
            ) : (
              <Send className="h-[19px] w-[19px]" strokeWidth={2} />
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
