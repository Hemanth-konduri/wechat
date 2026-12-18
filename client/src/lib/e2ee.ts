import {
  fetchKeyStatus,
  fetchPrekeyBundle,
  publishKeyBundle,
  uploadOneTimePrekeys,
} from "./api";
import { computeFingerprint, fromBase64, toBase64 } from "./encoding";
import {
  getStoredKeys,
  sentCopyKey,
  saveStoredKeys,
  type StoredKeyRecord,
} from "./keyStore";
import type {
  E2EEStatusState,
  OneTimePrekeyPayload,
  PrekeyBundleResponse,
} from "../types/keys";
import type { MessagePlaintextPayload } from "../types/messaging";

const PREKEY_BATCH_SIZE = 20;
const LOW_PREKEY_THRESHOLD = 10;

async function generateIdentityKeyPair(): Promise<CryptoKeyPair> {
  return crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"]
  );
}

async function generateEcdhKeyPair(): Promise<CryptoKeyPair> {
  return crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveKey", "deriveBits"]
  );
}

async function exportRawPublicKey(
  publicKey: CryptoKey
): Promise<Uint8Array<ArrayBuffer>> {
  const raw = await crypto.subtle.exportKey("raw", publicKey);
  return new Uint8Array(raw);
}

async function signPrekey(
  identityPrivateKey: CryptoKey,
  prekeyPub: Uint8Array<ArrayBuffer>
): Promise<Uint8Array<ArrayBuffer>> {
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    identityPrivateKey,
    prekeyPub
  );
  return new Uint8Array(signature);
}

export async function verifyPrekeyBundle(
  bundle: PrekeyBundleResponse
): Promise<boolean> {
  try {
    const identityPubBytes = fromBase64(bundle.identityPub);
    const signedPrekeyPubBytes = fromBase64(bundle.signedPrekey.publicKey);
    const signatureBytes = fromBase64(bundle.signedPrekey.signature);

    const identityKey = await crypto.subtle.importKey(
      "raw",
      identityPubBytes,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );

    return crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      identityKey,
      signatureBytes,
      signedPrekeyPubBytes
    );
  } catch {
    return false;
  }
}

async function createOneTimePrekeys(
  startId: number,
  count: number
): Promise<{
  payloads: OneTimePrekeyPayload[];
  keyPairs: Record<number, CryptoKeyPair>;
  nextPrekeyId: number;
}> {
  const payloads: OneTimePrekeyPayload[] = [];
  const keyPairs: Record<number, CryptoKeyPair> = {};

  for (let i = 0; i < count; i += 1) {
    const id = startId + i;
    const kp = await generateEcdhKeyPair();
    const pubBytes = await exportRawPublicKey(kp.publicKey);
    payloads.push({ id, publicKey: toBase64(pubBytes) });
    keyPairs[id] = kp;
  }

  return {
    payloads,
    keyPairs,
    nextPrekeyId: startId + count,
  };
}

async function generateAndPublishBundle(
  userId: string,
  replaceExisting: boolean
): Promise<E2EEStatusState> {
  const identityKeyPair = await generateIdentityKeyPair();
  const identityPubBytes = await exportRawPublicKey(identityKeyPair.publicKey);
  const identityPubB64 = toBase64(identityPubBytes);
  const fingerprint = await computeFingerprint(identityPubBytes);

  const signedPrekeyId = 1;
  const signedPrekeyPair = await generateEcdhKeyPair();
  const signedPrekeyPubBytes = await exportRawPublicKey(
    signedPrekeyPair.publicKey
  );
  const signatureBytes = await signPrekey(
    identityKeyPair.privateKey,
    signedPrekeyPubBytes
  );

  const otks = await createOneTimePrekeys(1, PREKEY_BATCH_SIZE);

  const record: StoredKeyRecord = {
    userId,
    identityKeyPair,
    identityPubB64,
    fingerprint,
    signedPrekeys: { [signedPrekeyId]: signedPrekeyPair },
    oneTimePrekeys: otks.keyPairs,
    nextPrekeyId: otks.nextPrekeyId,
    updatedAt: new Date().toISOString(),
  };

  await saveStoredKeys(record);

  const res = await publishKeyBundle({
    identityPub: identityPubB64,
    fingerprint,
    signedPrekey: {
      id: signedPrekeyId,
      publicKey: toBase64(signedPrekeyPubBytes),
      signature: toBase64(signatureBytes),
    },
    oneTimePrekeys: otks.payloads,
    replaceExisting,
  });

  return {
    state: "ready",
    fingerprint,
    identityPub: identityPubB64,
    oneTimePrekeyCount: res.oneTimePrekeyCount,
  };
}

// Keep key generation, IndexedDB writes and publication in the same critical
// section. Otherwise a slower tab can publish a key the browser just replaced.
const pendingSync = new Map<string, Promise<E2EEStatusState>>();
async function withDeviceLock(userId: string, task: () => Promise<E2EEStatusState>): Promise<E2EEStatusState> {
  return navigator.locks ? navigator.locks.request("breev-keys:" + userId, task) : task();
}

export function initializeOrSyncKeys(userId: string): Promise<E2EEStatusState> {
  const pending = pendingSync.get(userId);
  if (pending) return pending;
  const sync = withDeviceLock(userId, () => syncKeys(userId))
    .finally(() => pendingSync.delete(userId));
  pendingSync.set(userId, sync);
  return sync;
}

async function syncKeys(userId: string, activate = false): Promise<E2EEStatusState> {
  const [serverStatus, localKeys] = await Promise.all([
    fetchKeyStatus(),
    getStoredKeys(userId),
  ]);

  if (!serverStatus.hasIdentityKey && !localKeys) {
    return generateAndPublishBundle(userId, false);
  }

  if (serverStatus.hasIdentityKey && serverStatus.identityPub !== localKeys?.identityPubB64 && !activate) {
    return {
      state: "missing_local_keys",
      serverFingerprint: serverStatus.fingerprint || "",
    };
  }

  if (!localKeys && activate) return generateAndPublishBundle(userId, true);

  if (
    localKeys &&
    (!serverStatus.hasIdentityKey ||
      serverStatus.identityPub !== localKeys.identityPubB64)
  ) {
    const signedIds = Object.keys(localKeys.signedPrekeys).map(Number);
    const activeSignedId = signedIds.length > 0 ? Math.max(...signedIds) : 1;
    const signedPair =
      localKeys.signedPrekeys[activeSignedId] || (await generateEcdhKeyPair());
    const signedPubBytes = await exportRawPublicKey(signedPair.publicKey);
    const signatureBytes = await signPrekey(
      localKeys.identityKeyPair.privateKey,
      signedPubBytes
    );

    const otks = await createOneTimePrekeys(
      localKeys.nextPrekeyId,
      PREKEY_BATCH_SIZE
    );

    await saveStoredKeys({
      ...localKeys,
      signedPrekeys: {
        ...localKeys.signedPrekeys,
        [activeSignedId]: signedPair,
      },
      oneTimePrekeys: {
        ...localKeys.oneTimePrekeys,
        ...otks.keyPairs,
      },
      nextPrekeyId: otks.nextPrekeyId,
      updatedAt: new Date().toISOString(),
    });

    const res = await publishKeyBundle({
      identityPub: localKeys.identityPubB64,
      fingerprint: localKeys.fingerprint,
      signedPrekey: {
        id: activeSignedId,
        publicKey: toBase64(signedPubBytes),
        signature: toBase64(signatureBytes),
      },
      oneTimePrekeys: otks.payloads,
      replaceExisting: true,
    });

    return {
      state: "ready",
      fingerprint: localKeys.fingerprint,
      identityPub: localKeys.identityPubB64,
      oneTimePrekeyCount: res.oneTimePrekeyCount,
    };
  }

  if (!localKeys) {
    return {
      state: "error",
      message: "Unexpected E2EE key state",
    };
  }

  let prekeyCount = serverStatus.oneTimePrekeyCount;
  if (prekeyCount < LOW_PREKEY_THRESHOLD) {
    const otks = await createOneTimePrekeys(
      localKeys.nextPrekeyId,
      PREKEY_BATCH_SIZE
    );
    await saveStoredKeys({
      ...localKeys,
      oneTimePrekeys: {
        ...localKeys.oneTimePrekeys,
        ...otks.keyPairs,
      },
      nextPrekeyId: otks.nextPrekeyId,
      updatedAt: new Date().toISOString(),
    });
    const res = await uploadOneTimePrekeys(otks.payloads);
    prekeyCount = res.oneTimePrekeyCount;
  }

  return {
    state: "ready",
    fingerprint: localKeys.fingerprint,
    identityPub: localKeys.identityPubB64,
    oneTimePrekeyCount: prekeyCount,
  };
}

export async function rotateDeviceKeys(
  userId: string
): Promise<E2EEStatusState> {
  return withDeviceLock(userId, () => syncKeys(userId, true));
}

const messageKeyCache = new Map<string, CryptoKey>();
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

interface WrappedKeyEnvelope {
  v: 1;
  epk: string;
  pkKind: "otk" | "spk";
  pkId: number;
  iv: string;
  ct: string;
  sentCopy?: string;
}

async function encryptBytesWithAesGcm(
  key: CryptoKey,
  plaintextBytes: Uint8Array<ArrayBuffer>
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintextBytes
  );
  const ctBytes = new Uint8Array(encrypted);
  const packed = new Uint8Array(1 + iv.length + ctBytes.length);
  packed[0] = 1;
  packed.set(iv, 1);
  packed.set(ctBytes, 1 + iv.length);
  return toBase64(packed);
}

async function decryptBytesWithAesGcm(
  key: CryptoKey,
  payloadB64: string
): Promise<Uint8Array<ArrayBuffer>> {
  const packed = fromBase64(payloadB64);
  if (packed.length < 14 || packed[0] !== 1) {
    throw new Error("Unsupported ciphertext format");
  }
  const iv = packed.slice(1, 13);
  const ct = packed.slice(13);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ct
  );
  return new Uint8Array(decrypted);
}

async function deriveWrappingKey(
  ownPrivateKey: CryptoKey,
  peerRawPublicKey: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const peerPubKey = await crypto.subtle.importKey(
    "raw",
    peerRawPublicKey,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );

  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: peerPubKey },
    ownPrivateKey,
    256
  );

  const hkdfKey = await crypto.subtle.importKey(
    "raw",
    sharedBits,
    "HKDF",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array(0),
      info: textEncoder.encode("wechat-msg-key-v1"),
    },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function wrapKeyForBundle(
  msgKeyRaw: Uint8Array<ArrayBuffer>,
  bundle: PrekeyBundleResponse,
  senderId?: string
): Promise<string> {
  const isValid = await verifyPrekeyBundle(bundle);
  if (!isValid) {
    throw new Error(
      `Invalid signed prekey signature for @${bundle.username}`
    );
  }

  const chosen = bundle.oneTimePrekey
    ? {
        pkKind: "otk" as const,
        pkId: bundle.oneTimePrekey.id,
        pubBytes: fromBase64(bundle.oneTimePrekey.publicKey),
      }
    : {
        pkKind: "spk" as const,
        pkId: bundle.signedPrekey.id,
        pubBytes: fromBase64(bundle.signedPrekey.publicKey),
      };

  const ephemeralPair = await generateEcdhKeyPair();
  const ephemeralPubBytes = await exportRawPublicKey(ephemeralPair.publicKey);
  const wrappingKey = await deriveWrappingKey(
    ephemeralPair.privateKey,
    chosen.pubBytes
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrappedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    wrappingKey,
    msgKeyRaw
  );

  const envelope: WrappedKeyEnvelope = {
    v: 1,
    epk: toBase64(ephemeralPubBytes),
    pkKind: chosen.pkKind,
    pkId: chosen.pkId,
    iv: toBase64(iv),
    ct: toBase64(wrappedBuffer),
  };

  // Older clients still unwrap the standard account envelope above.
  if (senderId === bundle.userId && (await getStoredKeys(senderId))?.identityPubB64 !== bundle.identityPub) {
    const local = await sentCopyKey(senderId, true);
    if (!local) throw new Error("Unable to save the sent copy on this device");
    envelope.sentCopy = await encryptBytesWithAesGcm(local, msgKeyRaw);
  }
  return toBase64(textEncoder.encode(JSON.stringify(envelope)));
}

export async function encryptMessageForMembers(
  plaintextObj: MessagePlaintextPayload,
  memberIds: string[],
  senderId?: string
): Promise<{
  ciphertext: string;
  recipients: Array<{ recipientId: string; wrappedKey: string }>;
}> {
  const msgKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
  const msgKeyRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", msgKey)
  );

  const plaintextBytes = textEncoder.encode(JSON.stringify(plaintextObj));
  const ciphertext = await encryptBytesWithAesGcm(msgKey, plaintextBytes);

  const uniqueMemberIds = Array.from(new Set(memberIds));
  // Keep large story audiences from flooding the key service.
  const bundles: Awaited<ReturnType<typeof fetchPrekeyBundle>>[] = [];
  for (let i = 0; i < uniqueMemberIds.length; i += 10) {
    const batch = uniqueMemberIds.slice(i, i + 10);
    bundles.push(...await Promise.all(batch.map((id) => fetchPrekeyBundle(id))));
  }

  const recipients = await Promise.all(
    bundles.map(async (bundle) => ({
      recipientId: bundle.userId,
      wrappedKey: await wrapKeyForBundle(msgKeyRaw, bundle, senderId),
    }))
  );

  return { ciphertext, recipients };
}

export async function unwrapMessageKey(
  userId: string,
  wrappedKeyB64: string,
  messageId?: string
): Promise<CryptoKey> {
  const cacheId = userId + ":" + messageId;
  if (messageId) {
    const cached = messageKeyCache.get(cacheId);
    if (cached) return cached;
  }

  const envelopeJson = textDecoder.decode(fromBase64(wrappedKeyB64));
  const envelope = JSON.parse(envelopeJson) as WrappedKeyEnvelope;
  if (envelope.v !== 1) {
    throw new Error("Unsupported wrapped key version");
  }

  const copy = envelope.sentCopy && await sentCopyKey(userId, false);
  if (copy && envelope.sentCopy) {
    const raw = await decryptBytesWithAesGcm(copy, envelope.sentCopy);
    return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  }

  const localKeys = await getStoredKeys(userId);
  if (!localKeys) {
    throw new Error("Local private keys are not available on this device");
  }

  const keyPair =
    envelope.pkKind === "otk"
      ? localKeys.oneTimePrekeys[envelope.pkId]
      : localKeys.signedPrekeys[envelope.pkId];

  if (!keyPair) {
    throw new Error("Matching decryption key not found on this device");
  }

  const wrappingKey = await deriveWrappingKey(
    keyPair.privateKey,
    fromBase64(envelope.epk)
  );

  const rawMsgKey = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(envelope.iv) },
    wrappingKey,
    fromBase64(envelope.ct)
  );

  const msgKey = await crypto.subtle.importKey(
    "raw",
    rawMsgKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

  if (messageId) {
    messageKeyCache.set(cacheId, msgKey);
  }

  return msgKey;
}

export async function decryptMessagePayload(
  userId: string,
  messageId: string,
  ciphertextB64: string,
  wrappedKeyB64: string
): Promise<MessagePlaintextPayload> {
  const msgKey = await unwrapMessageKey(userId, wrappedKeyB64, messageId);
  const plaintextBytes = await decryptBytesWithAesGcm(msgKey, ciphertextB64);
  const parsed = JSON.parse(
    textDecoder.decode(plaintextBytes)
  ) as Partial<MessagePlaintextPayload>;
  return {
    ...parsed,
    text: typeof parsed.text === "string" ? parsed.text : "",
  };
}

export function formatPayloadPreview(payload: MessagePlaintextPayload): string {
  if (payload.result) return "Final results · " + payload.result.title;
  if (payload.sticker) return `Sticker: ${payload.sticker.label}`;
  if (payload.text) return payload.text;
  if (payload.poll) return `Poll: ${payload.poll.question}`;
  if (payload.pollVote) return "Voted in a poll";
  if (payload.event) return `Event: ${payload.event.title}`;
  if (payload.eventRsvp) return `RSVP: ${payload.eventRsvp.status}`;
  if (payload.decision) return `Decision: ${payload.decision.title}`;
  if (payload.liveLocation) return "Shared live location";
  if (payload.location) {
    return payload.location.label
      ? `Location: ${payload.location.label}`
      : "Shared location";
  }
  if (payload.media) {
    if (payload.media.mimeType.startsWith("image/")) return "Photo";
    if (payload.media.mimeType.startsWith("video/")) return "Video";
    if (payload.media.mimeType.startsWith("audio/")) return "Voice message";
    return payload.media.fileName;
  }
  return "";
}

export async function decryptMessageText(
  userId: string,
  messageId: string,
  ciphertextB64: string,
  wrappedKeyB64: string
): Promise<string> {
  const payload = await decryptMessagePayload(
    userId,
    messageId,
    ciphertextB64,
    wrappedKeyB64
  );
  return formatPayloadPreview(payload);
}

export async function encryptEditedPayload(
  userId: string,
  messageId: string,
  wrappedKeyB64: string,
  payload: MessagePlaintextPayload
): Promise<string> {
  const msgKey = await unwrapMessageKey(userId, wrappedKeyB64, messageId);
  const plaintextBytes = textEncoder.encode(JSON.stringify(payload));
  return encryptBytesWithAesGcm(msgKey, plaintextBytes);
}

export async function encryptEditedText(
  userId: string,
  messageId: string,
  wrappedKeyB64: string,
  newText: string
): Promise<string> {
  const msgKey = await unwrapMessageKey(userId, wrappedKeyB64, messageId);
  const plaintextBytes = textEncoder.encode(JSON.stringify({ text: newText }));
  return encryptBytesWithAesGcm(msgKey, plaintextBytes);
}

export async function encryptMessageReaction(
  userId: string,
  messageId: string,
  wrappedKeyB64: string,
  emoji: string
): Promise<string> {
  const msgKey = await unwrapMessageKey(userId, wrappedKeyB64, messageId);
  const plaintextBytes = textEncoder.encode(JSON.stringify({ emoji }));
  return encryptBytesWithAesGcm(msgKey, plaintextBytes);
}

export async function decryptMessageReaction(
  userId: string,
  messageId: string,
  wrappedKeyB64: string,
  reactionCtB64: string
): Promise<string> {
  const msgKey = await unwrapMessageKey(userId, wrappedKeyB64, messageId);
  const plaintextBytes = await decryptBytesWithAesGcm(msgKey, reactionCtB64);
  const parsed = JSON.parse(textDecoder.decode(plaintextBytes)) as {
    emoji?: string;
  };
  return typeof parsed.emoji === "string" ? parsed.emoji : "?";
}
