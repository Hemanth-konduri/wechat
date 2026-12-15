export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  about: string | null;
  avatarBlobId: string | null;
  email?: string | null;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

export interface SessionInfo {
  id: string;
  deviceLabel: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface AvailabilityCheckResponse {
  valid: boolean;
  available: boolean;
  reason?: string;
}

export interface OtpChallengeResponse {
  ok: boolean;
  email: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}
