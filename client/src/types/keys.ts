export interface KeyStatusResponse {
  hasIdentityKey: boolean;
  identityPub: string | null;
  fingerprint: string | null;
  activeSignedPrekeyId: number | null;
  oneTimePrekeyCount: number;
}

export interface SignedPrekeyPayload {
  id: number;
  publicKey: string;
  signature: string;
}

export interface OneTimePrekeyPayload {
  id: number;
  publicKey: string;
}

export interface PrekeyBundleResponse {
  userId: string;
  username: string;
  displayName: string;
  identityPub: string;
  fingerprint: string;
  signedPrekey: SignedPrekeyPayload;
  oneTimePrekey: OneTimePrekeyPayload | null;
}

export interface FingerprintLookupResponse {
  userId: string;
  username: string;
  displayName: string;
  identityPub: string;
  fingerprint: string;
}

export type E2EEStatusState =
  | { state: "idle" }
  | { state: "syncing" }
  | {
      state: "ready";
      fingerprint: string;
      identityPub: string;
      oneTimePrekeyCount: number;
    }
  | {
      state: "missing_local_keys";
      serverFingerprint: string;
    }
  | {
      state: "error";
      message: string;
    };
