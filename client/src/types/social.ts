import type { AuthUser } from "./auth";

export type VisibilityOption = "everyone" | "contacts" | "nobody" | "except";

export type PrivacySettingKey =
  | "last_seen"
  | "online"
  | "profile_photo"
  | "about"
  | "stories"
  | "groups_add"
  | "live_location";

export interface ContactEntry {
  id: string;
  username: string;
  displayName: string;
  about: string | null;
  avatarBlobId: string | null;
  isOnline: boolean;
  lastSeenAt: string | null;
  nickname: string | null;
  addedAt: string;
}

export interface PendingContactRequest {
  userId: string;
  username: string;
  displayName: string;
  createdAt: string;
}

export interface BlockedUserEntry {
  userId: string;
  username: string;
  displayName: string;
  blockedAt: string;
}

export interface ContactsOverviewResponse {
  contacts: ContactEntry[];
  incomingRequests: PendingContactRequest[];
  outgoingRequests: PendingContactRequest[];
  blocked: BlockedUserEntry[];
}

export interface UserSearchResult {
  id: string;
  username: string;
  displayName: string;
  relation: "none" | "accepted" | "pending_outgoing" | "pending_incoming";
}

export interface PrivacySettingsData {
  userId: string;
  lastSeenVis: VisibilityOption;
  onlineVis: VisibilityOption;
  profilePhotoVis: VisibilityOption;
  aboutVis: VisibilityOption;
  storiesVis: VisibilityOption;
  groupsAddVis: VisibilityOption;
  liveLocationVis: VisibilityOption;
  readReceipts: boolean;
  typingIndicator: boolean;
  defaultDisappearSec: number | null;
  analyticsEnabled: boolean;
  updatedAt: string;
}

export interface PrivacyExceptionEntry {
  setting: PrivacySettingKey;
  targetId: string;
  allow: boolean;
  username: string;
  displayName: string;
}

export interface UserPreferencesData {
  userId: string;
  theme: "dark" | "light" | "system";
  language: string;
  enterToSend: boolean;
  mediaAutodownload: Record<string, unknown>;
  notificationPrefs: Record<string, unknown>;
}

export interface SettingsResponse {
  profile: AuthUser;
  privacy: PrivacySettingsData;
  exceptions: PrivacyExceptionEntry[];
  preferences: UserPreferencesData;
}
