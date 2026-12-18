import { fromBase64, toBase64 } from "./encoding";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import type { Acceptance } from "../components/privacy/Consent";
import type {
  AuthResponse,
  AvailabilityCheckResponse,
  OtpChallengeResponse,
  SessionInfo,
} from "../types/auth";
import type {
  FingerprintLookupResponse,
  KeyStatusResponse,
  OneTimePrekeyPayload,
  PrekeyBundleResponse,
  SignedPrekeyPayload,
} from "../types/keys";
import type {
  ContactsOverviewResponse,
  PrivacyExceptionEntry,
  PrivacySettingKey,
  PrivacySettingsData,
  VisibilityOption,
  SettingsResponse,
  UserPreferencesData,
  UserSearchResult,
} from "../types/social";
import type {
  ConversationSummary,
  EncryptedMessageItem,
  MessageKind,
} from "../types/messaging";
import type {
  ChannelAnalyticsResponse,
  ChannelPostItem,
  ChannelSummary,
  ReportItem,
  StoryItem,
  UserAnalyticsResponse,
} from "../types/community";

export const API_BASE = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "") ||
  (Capacitor.isNativePlatform() ? "https://wechat-1pkt.onrender.com" : "");

export function currentAccessToken() { return accessTokenRef; }

// Use one transport for the entire authenticated session. WebView fetch cannot
// read responses from deployments that allow only the website's CORS origin.
async function request(path: string, options: RequestInit, binary = false) {
  const url = API_BASE + path;
  if (!Capacitor.isNativePlatform()) return fetch(url, options);

  options.signal?.throwIfAborted();
  const headers = Object.fromEntries(new Headers(options.headers).entries());
  if (headers["content-type"]) {
    headers["Content-Type"] = headers["content-type"];
    delete headers["content-type"];
  }
  const body = options.body;
  const upload = body instanceof Uint8Array;
  if (body != null && !upload && typeof body !== "string") {
    throw new TypeError("Unsupported mobile request body");
  }
  const isEmailRequest = /^\/api\/auth\/(register|forgot-password)\/(start|resend)$/.test(path);
  const result = await CapacitorHttp.request({
    url, method: options.method ?? "GET", headers,
    data: upload ? toBase64(body) : typeof body === "string" ? JSON.parse(body) : undefined,
    dataType: upload ? "file" : undefined,
    responseType: binary ? "arraybuffer" : "json",
    connectTimeout: 30000, readTimeout: isEmailRequest ? 30000 : 65000,
  }).catch((err: unknown) => {
    if (isEmailRequest) {
      throw new ApiError("The server did not confirm email delivery. Check your inbox, then try again in a minute.", 503);
    }
    throw err;
  });
  options.signal?.throwIfAborted();

  const empty = [204, 205, 304].includes(result.status);
  const data = empty ? null : binary && result.status === 200
    ? fromBase64(result.data)
    : JSON.stringify(result.data);
  const responseHeaders = new Headers();
  for (const [name, value] of Object.entries(result.headers ?? {})) {
    if (name.toLowerCase() === "x-ciphertext-sha256") responseHeaders.set(name, value);
  }
  return new Response(data, { status: result.status, headers: responseHeaders });
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let accessTokenRef: string | null = null;
let onUnauthorizedRef: (() => void) | null = null;
let refreshPromise: Promise<AuthResponse | null> | null = null;

export function setApiAccessToken(token: string | null) {
  accessTokenRef = token;
}

export function setApiUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedRef = handler;
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function refreshAuthSession(): Promise<AuthResponse | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  const previousToken = accessTokenRef;
  refreshPromise = (async () => {
    try {
      const res = await request("/api/auth/refresh", {
        method: "POST",
        headers: { "X-WeChat-Request": "1" },
        credentials: "include",
      });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as AuthResponse;
      if (accessTokenRef !== previousToken) return null;
      accessTokenRef = data.accessToken;
      return data;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const headers = new Headers(options.headers);
  if (path.startsWith("/api/auth/")) headers.set("X-WeChat-Request","1");
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessTokenRef && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${accessTokenRef}`);
  }

  const res = await request(path, {
    ...options,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && retryOn401) {
    const refreshed = await refreshAuthSession();
    if (refreshed) {
      return apiFetch<T>(path, options, false);
    }
    onUnauthorizedRef?.();
  }

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    const message =
      typeof data.error === "string"
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status);
  }

  return data as T;
}

export function checkUsernameAvailability(username: string) {
  return apiFetch<AvailabilityCheckResponse>(
    `/api/auth/check-username?username=${encodeURIComponent(username)}`,
    {},
    false
  );
}

export function checkEmailAvailability(email: string) {
  return apiFetch<AvailabilityCheckResponse>(
    "/api/auth/check-email",
    {
      method: "POST",
      body: JSON.stringify({ email }),
    },
    false
  );
}

export function startRegistration(payload: {
  username: string;
  displayName: string;
  email: string;
  password: string;
  acceptance?: Acceptance;
}) {
  return apiFetch<OtpChallengeResponse>(
    "/api/auth/register/start",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    false
  );
}

export function resendRegistrationOtp(email: string) {
  return apiFetch<{ ok: boolean; expiresInSeconds: number; cooldownSeconds: number }>(
    "/api/auth/register/resend",
    {
      method: "POST",
      body: JSON.stringify({ email }),
    },
    false
  );
}

export function verifyRegistrationOtp(payload: { email: string; otp: string; acceptance: Acceptance }) {
  return apiFetch<AuthResponse>(
    "/api/auth/register/verify",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    false
  );
}

export function loginAccount(payload: { identifier: string; password: string; acceptance?: Acceptance }) {
  return apiFetch<AuthResponse>(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    false
  );
}

export function startForgotPassword(email: string) {
  return apiFetch<OtpChallengeResponse>(
    "/api/auth/forgot-password/start",
    {
      method: "POST",
      body: JSON.stringify({ email }),
    },
    false
  );
}

export function verifyForgotPasswordOtp(payload: { email: string; otp: string }) {
  return apiFetch<{ ok: boolean; resetToken: string }>(
    "/api/auth/forgot-password/verify",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    false
  );
}

export function resetPasswordWithToken(payload: {
  resetToken: string;
  newPassword: string;
}) {
  return apiFetch<{ ok: boolean }>(
    "/api/auth/forgot-password/reset",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    false
  );
}

export function logoutAccount() {
  return apiFetch<{ ok: boolean }>(
    "/api/auth/logout",
    { method: "POST" },
    false
  );
}

export function fetchActiveSessions() {
  return apiFetch<{ sessions: SessionInfo[] }>("/api/auth/sessions");
}

export function revokeSession(sessionId: string) {
  return apiFetch<{ ok: boolean }>(`/api/auth/sessions/${sessionId}`, {
    method: "DELETE",
  });
}

export function fetchKeyStatus() {
  return apiFetch<KeyStatusResponse>("/api/keys/status");
}

export function publishKeyBundle(payload: {
  identityPub: string;
  fingerprint: string;
  signedPrekey: SignedPrekeyPayload;
  oneTimePrekeys?: OneTimePrekeyPayload[];
  replaceExisting?: boolean;
}) {
  return apiFetch<{
    ok: boolean;
    fingerprint: string;
    oneTimePrekeyCount: number;
  }>("/api/keys/bundle", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function uploadOneTimePrekeys(prekeys: OneTimePrekeyPayload[]) {
  return apiFetch<{ ok: boolean; oneTimePrekeyCount: number }>(
    "/api/keys/prekeys",
    {
      method: "POST",
      body: JSON.stringify({ prekeys }),
    }
  );
}

export function fetchPrekeyBundle(userId: string) {
  return apiFetch<PrekeyBundleResponse>(`/api/keys/bundle/${userId}`);
}

export function lookupFingerprintByUsername(username: string) {
  return apiFetch<FingerprintLookupResponse>(
    `/api/keys/fingerprint/by-username/${encodeURIComponent(username)}`
  );
}

export function fetchContactsOverview() {
  return apiFetch<ContactsOverviewResponse>("/api/contacts");
}

export function searchUsers(query: string) {
  return apiFetch<{ users: UserSearchResult[] }>(
    `/api/contacts/search?q=${encodeURIComponent(query)}`
  );
}

export function sendContactRequest(payload: {
  userId?: string;
  username?: string;
}) {
  return apiFetch<{ ok: boolean; status: "pending" | "accepted" }>(
    "/api/contacts/request",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function acceptContactRequest(userId: string) {
  return apiFetch<{ ok: boolean }>(`/api/contacts/${userId}/accept`, {
    method: "POST",
  });
}

export function rejectContactRequest(userId: string) {
  return apiFetch<{ ok: boolean }>(`/api/contacts/${userId}/reject`, {
    method: "POST",
  });
}

export function updateContactNickname(userId: string, nickname: string | null) {
  return apiFetch<{ ok: boolean }>(`/api/contacts/${userId}`, {
    method: "PATCH",
    body: JSON.stringify({ nickname }),
  });
}

export function removeContact(userId: string) {
  return apiFetch<{ ok: boolean }>(`/api/contacts/${userId}`, {
    method: "DELETE",
  });
}

export function blockUser(userId: string) {
  return apiFetch<{ ok: boolean }>(`/api/contacts/${userId}/block`, {
    method: "POST",
  });
}

export function unblockUser(userId: string) {
  return apiFetch<{ ok: boolean }>(`/api/contacts/${userId}/block`, {
    method: "DELETE",
  });
}

export function fetchSettings() {
  return apiFetch<SettingsResponse>("/api/settings");
}

export function updateProfile(payload: {
  displayName: string;
  about: string | null;
}) {
  return apiFetch<{ profile: SettingsResponse["profile"] }>(
    "/api/settings/profile",
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function updatePrivacySettings(
  payload: Partial<
    Omit<PrivacySettingsData, "userId" | "updatedAt">
  >
) {
  return apiFetch<{ privacy: PrivacySettingsData }>("/api/settings/privacy", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function updatePrivacyExceptions(
  setting: PrivacySettingKey,
  exceptions: Array<{ targetId: string; allow: boolean }>
) {
  return apiFetch<{ exceptions: PrivacyExceptionEntry[] }>(
    "/api/settings/privacy/exceptions",
    {
      method: "PUT",
      body: JSON.stringify({ setting, exceptions }),
    }
  );
}

export function updateUserPreferences(
  payload: Partial<Omit<UserPreferencesData, "userId">>
) {
  return apiFetch<{ preferences: UserPreferencesData }>(
    "/api/settings/preferences",
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function fetchConversations() {
  return apiFetch<{ conversations: ConversationSummary[] }>(
    "/api/conversations"
  );
}

export function createOrOpenDirectConversation(payload: {
  targetUserId?: string;
  username?: string;
}) {
  return apiFetch<{ conversation: ConversationSummary }>(
    "/api/conversations/direct",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function createGroupConversation(payload: {
  name: string;
  description?: string | null;
  memberIds: string[];
  onlyAdminsPost?: boolean;
  onlyAdminsEdit?: boolean;
}) {
  return apiFetch<{
    conversation: ConversationSummary;
    skippedMemberIds: string[];
  }>("/api/conversations/group", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateGroupInfo(
  conversationId: string,
  payload: {
    name?: string;
    description?: string | null;
    iconBlobId?: string | null;
    onlyAdminsPost?: boolean;
    onlyAdminsEdit?: boolean;
  }
) {
  return apiFetch<{ conversation: ConversationSummary }>(
    `/api/conversations/${conversationId}/group`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function addGroupMembers(conversationId: string, memberIds: string[]) {
  return apiFetch<{
    conversation: ConversationSummary;
    addedMemberIds: string[];
    skippedMemberIds: string[];
  }>(`/api/conversations/${conversationId}/members`, {
    method: "POST",
    body: JSON.stringify({ memberIds }),
  });
}

export function removeGroupMember(
  conversationId: string,
  targetUserId: string
) {
  return apiFetch<{ ok: boolean }>(
    `/api/conversations/${conversationId}/members/${targetUserId}`,
    {
      method: "DELETE",
    }
  );
}

export function updateConversationMembership(
  conversationId: string,
  payload: {
    isPinned?: boolean;
    isArchived?: boolean;
    mutedUntil?: string | null;
    disappearSec?: number | null;
  }
) {
  return apiFetch<{ conversation: ConversationSummary }>(
    `/api/conversations/${conversationId}/membership`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function generateGroupInvite(conversationId: string) {
  return apiFetch<{ inviteToken: string }>(
    `/api/conversations/${conversationId}/invite`,
    { method: "POST" }
  );
}

export function joinGroupByInvite(inviteToken: string) {
  return apiFetch<{ conversation: ConversationSummary }>(
    "/api/conversations/join-by-invite",
    {
      method: "POST",
      body: JSON.stringify({ inviteToken }),
    }
  );
}

export function fetchConversationMessages(
  conversationId: string,
  before?: string
) {
  const qs = before ? `?before=${encodeURIComponent(before)}` : "";
  return apiFetch<{ messages: EncryptedMessageItem[]; calls?: import("../types/chat").CallRecord[] }>(
    `/api/messages/${conversationId}${qs}`
  );
}

export function sendEncryptedMessage(payload: {
  visibility?: import("../types/messaging").CardVisibility;
  finalize?: { id: string; revision: number };
  conversationId: string;
  clientMsgId: string;
  kind: MessageKind;
  ciphertext: string;
  keyEpoch?: number;
  mediaBlobId?: string | null;
  replyToId?: string | null;
  expiresInSec?: number | null;
  recipients: Array<{ recipientId: string; wrappedKey: string }>;
}) {
  return apiFetch<{ message: EncryptedMessageItem; duplicate: boolean }>(
    "/api/messages",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function editEncryptedMessage(messageId: string, ciphertext: string) {
  return apiFetch<{ ok: boolean; editedAt: string }>(
    `/api/messages/${messageId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ ciphertext }),
    }
  );
}

export function deleteEncryptedMessage(messageId: string) {
  return apiFetch<{ ok: boolean; deletedAt: string }>(
    `/api/messages/${messageId}`,
    { method: "DELETE" }
  );
}

export function markMessageRead(messageId: string) {
  return apiFetch<{ ok: boolean }>(`/api/messages/${messageId}/read`, {
    method: "POST",
  });
}

export function markConversationRead(conversationId: string) {
  return apiFetch<{ ok: boolean }>(`/api/conversations/${conversationId}/read`, {
    method: "POST",
  });
}

export function setEncryptedReaction(
  messageId: string,
  reactionCt: string | null
) {
  return apiFetch<{ ok: boolean }>(`/api/messages/${messageId}/reaction`, {
    method: "PUT",
    body: JSON.stringify({ reactionCt }),
  });
}

export function toggleMessageStar(messageId: string, star: boolean) {
  return apiFetch<{ ok: boolean }>(`/api/messages/${messageId}/star`, {
    method: star ? "POST" : "DELETE",
  });
}

export function toggleMessagePin(messageId: string, pin: boolean) {
  return apiFetch<{ ok: boolean }>(`/api/messages/${messageId}/pin`, {
    method: pin ? "POST" : "DELETE",
  });
}

export interface MediaUploadResponse {
  id: string;
  sizeBytes: number;
  ciphertextSha256: string;
  expiresAt: string | null;
}

export async function uploadEncryptedMedia(
  encryptedBytes: Uint8Array<ArrayBuffer>,
  ciphertextSha256B64: string,
  expiresInSec?: number
): Promise<MediaUploadResponse> {
  const headers: Record<string, string> = {
    "Content-Type": "application/octet-stream",
    "X-Ciphertext-Sha256": ciphertextSha256B64,
  };
  if (expiresInSec && expiresInSec > 0) {
    headers["X-Expires-In-Sec"] = String(expiresInSec);
  }

  return apiFetch<MediaUploadResponse>("/api/media/upload", {
    method: "POST",
    headers,
    body: encryptedBytes,
  });
}

export async function downloadEncryptedMedia(
  blobId: string
): Promise<{ buffer: ArrayBuffer; sha256: string | null }> {
  const performFetch = async () => {
    const headers = new Headers();
    if (accessTokenRef) {
      headers.set("Authorization", `Bearer ${accessTokenRef}`);
    }
    return request("/api/media/" + blobId, { headers, credentials: "include" }, true);
  };

  let res = await performFetch();
  if (res.status === 401) {
    const refreshed = await refreshAuthSession();
    if (refreshed) {
      res = await performFetch();
    } else {
      onUnauthorizedRef?.();
    }
  }

  if (!res.ok) {
    const data = await parseJsonSafe(res);
    throw new ApiError(
      typeof data.error === "string" ? data.error : "Failed to download media",
      res.status
    );
  }

  const buffer = await res.arrayBuffer();
  return {
    buffer,
    sha256: res.headers.get("X-Ciphertext-Sha256"),
  };
}

export function updateProfileAvatar(avatarBlobId: string | null) {
  return apiFetch<{ profile: SettingsResponse["profile"] }>(
    "/api/settings/avatar",
    {
      method: "PATCH",
      body: JSON.stringify({ avatarBlobId }),
    }
  );
}

export function fetchAllowedStoryViewers() {
  return apiFetch<{ viewerIds: string[]; visibility: VisibilityOption }>("/api/stories/allowed-viewers");
}

export function fetchStories() {
  return apiFetch<{ stories: StoryItem[] }>("/api/stories");
}

export function publishEncryptedStory(payload: {
  mediaBlobId?: string | null;
  captionCt?: string | null;
  viewers: Array<{ viewerId: string; wrappedKey: string }>;
}) {
  return apiFetch<{ story: { id: string; createdAt: string; expiresAt: string } }>(
    "/api/stories",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function updateStory(id: string, previous: string, captionCt: string) {
  return apiFetch<{ ok: boolean }>(`/api/stories/${id}`, {
    method: "PATCH", body: JSON.stringify({ previous, captionCt }),
  });
}

export interface StoryActivity {
  liked: boolean;
  likes: string[];
  vote: number | null;
  votes: number[];
}

export function storyActivity(id: string, change?: { liked: boolean } | { vote: number }) {
  return apiFetch<StoryActivity>(`/api/stories/${id}/activity`,
    change ? { method: "POST", body: JSON.stringify(change) } : {});
}

export function markStoryViewed(storyId: string) {
  return apiFetch<{ ok: boolean }>(`/api/stories/${storyId}/view`, {
    method: "POST",
  });
}

export function deleteStory(storyId: string) {
  return apiFetch<{ ok: boolean }>(`/api/stories/${storyId}`, {
    method: "DELETE",
  });
}

export function fetchChannels(query?: string) {
  const qs = query ? `?q=${encodeURIComponent(query)}` : "";
  return apiFetch<{ channels: ChannelSummary[] }>(`/api/channels${qs}`);
}

export function createChannel(payload: {
  handle: string;
  name: string;
  description?: string | null;
  iconBlobId?: string | null;
  isPublic?: boolean;
}) {
  return apiFetch<{ channel: ChannelSummary }>("/api/channels", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function followChannel(channelId: string) {
  return apiFetch<{ ok: boolean }>(`/api/channels/${channelId}/follow`, {
    method: "POST",
  });
}

export function unfollowChannel(channelId: string) {
  return apiFetch<{ ok: boolean }>(`/api/channels/${channelId}/follow`, {
    method: "DELETE",
  });
}

export function toggleChannelMute(channelId: string, muted: boolean) {
  return apiFetch<{ ok: boolean }>(`/api/channels/${channelId}/mute`, {
    method: "PATCH",
    body: JSON.stringify({ muted }),
  });
}

export function fetchChannelPosts(channelId: string) {
  return apiFetch<{ posts: ChannelPostItem[] }>(
    `/api/channels/${channelId}/posts`
  );
}

export function publishChannelPost(
  channelId: string,
  payload: { body?: string | null; mediaBlobId?: string | null }
) {
  return apiFetch<{ post: ChannelPostItem }>(
    `/api/channels/${channelId}/posts`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function deleteChannelPost(channelId: string, postId: string) {
  return apiFetch<{ ok: boolean }>(
    `/api/channels/${channelId}/posts/${postId}`,
    { method: "DELETE" }
  );
}

export function reactChannelPost(
  channelId: string,
  postId: string,
  emoji: string | null
) {
  return apiFetch<{ ok: boolean }>(
    `/api/channels/${channelId}/posts/${postId}/reaction`,
    {
      method: "PUT",
      body: JSON.stringify({ emoji }),
    }
  );
}

export function fetchMyAnalytics(days = 30) {
  return apiFetch<UserAnalyticsResponse>(`/api/analytics/me?days=${days}`);
}

export function sendAnalyticsHeartbeat(seconds = 60) {
  return apiFetch<{ ok: boolean }>("/api/analytics/heartbeat", {
    method: "POST",
    body: JSON.stringify({ seconds }),
  });
}

export function fetchChannelAnalytics(channelId: string, days = 30) {
  return apiFetch<ChannelAnalyticsResponse>(
    `/api/analytics/channels/${channelId}?days=${days}`
  );
}

export function fetchMyReports() {
  return apiFetch<{ reports: ReportItem[] }>("/api/reports/mine");
}

export function submitReport(payload: {
  reportedUserId?: string;
  reportedUsername?: string;
  channelId?: string;
  reason: string;
  evidenceText?: string;
}) {
  return apiFetch<{ report: { id: string; status: string; createdAt: string } }>(
    "/api/reports",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}
