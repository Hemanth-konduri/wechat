const DB_NAME = "wechat_e2ee_keys";
const DB_VERSION = 1;
const STORE_NAME = "user_keys";

export interface StoredKeyRecord {
  userId: string;
  identityKeyPair: CryptoKeyPair;
  identityPubB64: string;
  fingerprint: string;
  signedPrekeys: Record<number, CryptoKeyPair>;
  oneTimePrekeys: Record<number, CryptoKeyPair>;
  nextPrekeyId: number;
  updatedAt: string;
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "userId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getStoredKeys(
  userId: string
): Promise<StoredKeyRecord | null> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(userId);
    req.onsuccess = () => {
      resolve((req.result as StoredKeyRecord | undefined) ?? null);
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

export async function saveStoredKeys(record: StoredKeyRecord): Promise<void> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function deleteStoredKeys(userId: string): Promise<void> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(userId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

// Keep the secondary device's sent-message key separate from the account
// identity. This record never leaves IndexedDB or replaces the receiving key.
export async function sentCopyKey(userId: string, create: boolean): Promise<CryptoKey | undefined> {
  const id = "sent-copy:" + userId;
  const candidate = create ? await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
  ) : undefined;
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, create ? "readwrite" : "readonly");
    const store = tx.objectStore(STORE_NAME);
    const read = store.get(id);
    let key: CryptoKey | undefined;
    read.onsuccess = () => {
      key = read.result?.key;
      if (!key && candidate) {
        key = candidate;
        store.add({userId: id, key});
      }
    };
    tx.oncomplete = () => { db.close(); resolve(key); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}
