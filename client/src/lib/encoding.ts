export function toBase64(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function formatDigestAsDigits(digest: ArrayBuffer): string {
  const bytes = new Uint8Array(digest);
  const groups: string[] = [];
  for (let i = 0; i + 1 < bytes.length && groups.length < 12; i += 2) {
    const num = ((bytes[i] << 8) | bytes[i + 1]) % 100000;
    groups.push(String(num).padStart(5, "0"));
  }
  return groups.join(" ");
}

export async function computeFingerprint(
  identityPub: Uint8Array<ArrayBuffer>
): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", identityPub);
  return formatDigestAsDigits(digest);
}

export async function computeSafetyNumber(
  pubA: Uint8Array<ArrayBuffer>,
  pubB: Uint8Array<ArrayBuffer>
): Promise<string> {
  const aB64 = toBase64(pubA);
  const bB64 = toBase64(pubB);
  const [first, second] = aB64 <= bB64 ? [pubA, pubB] : [pubB, pubA];

  const combined = new Uint8Array(first.length + second.length);
  combined.set(first, 0);
  combined.set(second, first.length);

  const digest = await crypto.subtle.digest("SHA-256", combined);
  return formatDigestAsDigits(digest);
}
