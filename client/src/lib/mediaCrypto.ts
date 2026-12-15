import { fromBase64, toBase64 } from "./encoding";
import type { MessageKind } from "../types/messaging";

export const MAX_MEDIA_BYTES = 104_857_600; // 100 MB

export interface EncryptedUploadBundle {
  encryptedBytes: Uint8Array<ArrayBuffer>;
  mediaKeyB64: string;
  ciphertextSha256B64: string;
  mimeType: string;
  fileName: string;
  originalSize: number;
}

export function inferMessageKindFromMime(mimeType: string): MessageKind {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "voice";
  return "file";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function encryptFileForUpload(
  file: File
): Promise<EncryptedUploadBundle> {
  if (file.size === 0) {
    throw new Error("Cannot encrypt an empty file");
  }
  if (file.size > MAX_MEDIA_BYTES - 64) {
    throw new Error("File exceeds maximum 100 MB encrypted size");
  }

  const rawBuffer = await file.arrayBuffer();
  const mediaKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
  const mediaKeyRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", mediaKey)
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    mediaKey,
    rawBuffer
  );

  const ctBytes = new Uint8Array(encryptedBuffer);
  const encryptedBytes = new Uint8Array(1 + iv.length + ctBytes.length);
  encryptedBytes[0] = 1;
  encryptedBytes.set(iv, 1);
  encryptedBytes.set(ctBytes, 1 + iv.length);

  const shaDigest = await crypto.subtle.digest("SHA-256", encryptedBytes);

  return {
    encryptedBytes,
    mediaKeyB64: toBase64(mediaKeyRaw),
    ciphertextSha256B64: toBase64(shaDigest),
    mimeType: file.type || "application/octet-stream",
    fileName: file.name || "attachment",
    originalSize: file.size,
  };
}

export async function decryptMediaToBlob(
  encryptedBuffer: ArrayBuffer,
  mediaKeyB64: string,
  expectedSha256B64: string,
  mimeType: string
): Promise<Blob> {
  const encryptedBytes = new Uint8Array(encryptedBuffer);
  const actualDigest = await crypto.subtle.digest("SHA-256", encryptedBytes);
  if (toBase64(actualDigest) !== expectedSha256B64) {
    throw new Error("Encrypted media integrity check failed");
  }

  if (encryptedBytes.length < 14 || encryptedBytes[0] !== 1) {
    throw new Error("Unsupported encrypted media format");
  }

  const iv = encryptedBytes.slice(1, 13);
  const ct = encryptedBytes.slice(13);

  const mediaKey = await crypto.subtle.importKey(
    "raw",
    fromBase64(mediaKeyB64),
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    mediaKey,
    ct
  );

  return new Blob([decryptedBuffer], {
    type: mimeType || "application/octet-stream",
  });
}
