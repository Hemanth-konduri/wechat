import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction, type RefObject } from "react";
import type { ChatMessageItem as Item } from "../components/chat/chatTypes";
import type { AuthUser } from "../types/auth";
import type { ConversationSummary, MessageKind, MessagePlaintextPayload } from "../types/messaging";
import { sendEncryptedMessage, uploadEncryptedMedia } from "../lib/api";
import { encryptMessageForMembers, formatPayloadPreview } from "../lib/e2ee";
import { encryptFileForUpload, inferMessageKindFromMime } from "../lib/mediaCrypto";

// Serialize writes to the same resource only. Failed writes must not stall the queue.
export function useWriteQueue() {
  const tails = useRef(new Map<string, Promise<void>>());
  return (key: string, job: () => Promise<void>) => {
    const pending = tails.current;
    const next = (pending.get(key) ?? Promise.resolve()).then(job);
    const done = () => { if (pending.get(key) === tail) pending.delete(key); };
    const tail = next.then(done, done);
    pending.set(key, tail);
    return next;
  };
}

export function useChatWrites(user: AuthUser, active: string | null, current: RefObject<string | null>,
  saved: Item[], setSaved: Dispatch<SetStateAction<Item[]>>, preview: (id: string, text: string) => void) {
  const [outbox, update] = useState<Item[]>([]);
  const queue = useWriteQueue();
  // Socket and HTTP acknowledgements can arrive in either order.
  useEffect(() => {
    const confirmed = new Set(saved.filter(m => m.senderId === user.id).map(m => m.clientMsgId));
    update(rows => rows.some(row => confirmed.has(row.clientMsgId))
      ? rows.filter(row => !confirmed.has(row.clientMsgId)) : rows);
  }, [saved, user.id]);
  const messages = useMemo(() => {
    const rows = saved.filter(m => m.conversationId === active);
    const ids = new Set(rows.filter(m => m.senderId === user.id).map(m => m.clientMsgId));
    return rows.concat(outbox.filter(m => m.conversationId === active && !ids.has(m.clientMsgId)));
  }, [saved, outbox, active, user.id]);

  function send(chat: ConversationSummary, kind: MessageKind, payload: MessagePlaintextPayload,
    replyToId: string | null = null, file?: File) {
    const clientMsgId = crypto.randomUUID();
    const conversationId = chat.id;
    const keyEpoch = chat.group?.keyEpoch ?? 1;
    const hiddenResponse = kind === "poll_vote" || kind === "event_rsvp";
    const item: Item = {
      id: "pending-" + clientMsgId, clientMsgId, conversationId, kind, replyToId, keyEpoch,
      senderId: user.id, senderUsername: user.username, senderDisplayName: user.displayName,
      ciphertext: "", wrappedKey: null, mediaBlobId: null, createdAt: new Date().toISOString(),
      editedAt: null, deletedAt: null, expiresAt: null, reactions: [], isStarred: false, isPinned: false,
      deliveredCount: 0, readCount: 0, decryptedReactions: [], decryptionError: false,
      decryptedText: file ? [file.name, payload.text].filter(Boolean).join(" · ") : payload.text || formatPayloadPreview(payload),
      decryptedPayload: payload, pending: true,
    };
    // Preserve the exact encrypted envelope across ambiguous network failures.
    let envelope: Parameters<typeof sendEncryptedMessage>[0] | undefined;
    let busy = false;
    const remove = () => update(prev => prev.filter(m => m.clientMsgId !== clientMsgId));
    const attempt = () => {
      if (busy) return Promise.resolve();
      busy = true;
      update(prev => [...prev.filter(m => m.clientMsgId !== clientMsgId), item]);
      return queue(conversationId, async () => {
        if (!envelope) {
          if (file && !payload.media) {
            const data = await encryptFileForUpload(file);
            const uploaded = await uploadEncryptedMedia(data.encryptedBytes, data.ciphertextSha256B64,
              chat.membership.disappearSec ?? undefined);
            payload = { ...payload, media: {blobId: uploaded.id, key:data.mediaKeyB64,
              sha256:data.ciphertextSha256B64, mimeType:data.mimeType, fileName:data.fileName, sizeBytes:data.originalSize} };
            kind = inferMessageKindFromMime(data.mimeType) as MessageKind;
          }
          const encrypted = await encryptMessageForMembers(payload, chat.members.map(m => m.userId), user.id);
          envelope = { ...encrypted, conversationId, clientMsgId, kind, keyEpoch, replyToId,
            mediaBlobId: payload.media?.blobId, visibility: payload.visibility,
            finalize: payload.result ? {id:payload.result.id, revision:payload.result.revision} : undefined };
        }
        const {message} = await sendEncryptedMessage(envelope);
        const text = payload.text || formatPayloadPreview(payload);
        if (current.current === conversationId) {
          setSaved(prev => prev.some(m => m.id === message.id) ? prev : [...prev, {
            ...message, decryptedPayload: payload, decryptedText: text, decryptedMedia: payload.media,
            decryptionError: false, decryptedReactions: [],
          }]);
        }
        preview(conversationId, text);
        remove();
      }).catch(error => {
        busy = false;
        if (hiddenResponse || payload.result) {
          remove();
          throw error;
        }
        update(prev => prev.map(m => m.clientMsgId !== clientMsgId ? m : {
          ...m, pending:false, retry: () => void attempt(), dismiss:remove,
          sendError: error instanceof Error ? error.message : "Unable to send",
        }));
      });
    };
    const result = attempt();
    return hiddenResponse || payload.result ? result : Promise.resolve();
  }
  const drafts = useMemo(() => {
    const previews: Record<string,string> = {};
    for (const item of outbox) {
      if (item.kind !== "poll_vote" && item.kind !== "event_rsvp") {
        previews[item.conversationId] = (item.pending ? "Sending… " : "Not sent · ") + item.decryptedText;
      }
    }
    return previews;
  }, [outbox]);
  return { messages, send, drafts };
}
