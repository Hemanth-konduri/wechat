import { useChatTheme } from "../../themes/ThemeProvider";
import { Palette } from "lucide-react";
import {
  Activity,
  Ban,
  Bell,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Shield,
  Trash2,
  User,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useAuth } from "../../../context/AuthContext";
import {
  ApiError,
  fetchActiveSessions,
  fetchContactsOverview,
  fetchMyAnalytics,
  fetchSettings,
  lookupFingerprintByUsername,
  revokeSession,
  unblockUser,
  updatePrivacySettings,
  updateUserPreferences,
} from "../../../lib/api";
import { computeSafetyNumber, fromBase64 } from "../../../lib/encoding";
import type { AuthUser, SessionInfo } from "../../../types/auth";
import type { UserAnalyticsResponse } from "../../../types/community";
import type { E2EEStatusState, FingerprintLookupResponse } from "../../../types/keys";
import type {
  BlockedUserEntry,
  PrivacySettingsData,
  UserPreferencesData,
  VisibilityOption,
} from "../../../types/social";
import { UserAvatar } from "../UserAvatar";

type SettingsRoute =
  | { view: "main" }
  | { view: "account" }
  | { view: "privacy" }
  | {
      view: "privacy_detail";
      field: keyof Pick<
        PrivacySettingsData,
        | "lastSeenVis"
        | "onlineVis"
        | "profilePhotoVis"
        | "aboutVis"
        | "storiesVis"
        | "groupsAddVis"
        | "liveLocationVis"
      >;
      label: string;
    }
  | { view: "security" }
  | { view: "preferences" }
  | { view: "devices" }
  | { view: "activity" }
  | { view: "blocked" }
  | { view: "help" };

const VISIBILITY_FIELDS: Array<{
  key: keyof Pick<
    PrivacySettingsData,
    | "lastSeenVis"
    | "onlineVis"
    | "profilePhotoVis"
    | "aboutVis"
    | "storiesVis"
    | "groupsAddVis"
    | "liveLocationVis"
  >;
  label: string;
}> = [
  { key: "lastSeenVis", label: "Last Seen" },
  { key: "onlineVis", label: "Online Status" },
  { key: "profilePhotoVis", label: "Profile Photo" },
  { key: "aboutVis", label: "About Bio" },
  { key: "storiesVis", label: "Stories" },
  { key: "groupsAddVis", label: "Add Me to Groups" },
  { key: "liveLocationVis", label: "Live Location" },
];

const VISIBILITY_OPTIONS: Array<{ value: VisibilityOption; label: string }> = [
  { value: "everyone", label: "Everyone" },
  { value: "contacts", label: "My Contacts" },
  { value: "nobody", label: "Nobody" },
];

interface SettingsPanelProps {
  currentUser: AuthUser;
  avatarUrl?: string | null;
  e2eeStatus: E2EEStatusState;
  isPreview?: boolean;
  onOpenProfile: () => void;
  onLogout: () => void;
}

export function SettingsPanel({
  currentUser,
  avatarUrl,
  e2eeStatus,
  isPreview = false,
  onOpenProfile,
  onLogout,
}: SettingsPanelProps) {
  const themes=useChatTheme();
  const { resetDeviceKeys } = useAuth();
  const [route, setRoute] = useState<SettingsRoute>({ view: "main" });
  const [privacy, setPrivacy] = useState<PrivacySettingsData | null>(null);
  const [preferences, setPreferences] = useState<UserPreferencesData | null>(
    null
  );
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserEntry[]>([]);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [analytics, setAnalytics] = useState<UserAnalyticsResponse | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [loadingSubView, setLoadingSubView] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Safety number lookup
  const [lookupUsername, setLookupUsername] = useState("");
  const [lookupResult, setLookupResult] =
    useState<FingerprintLookupResponse | null>(null);
  const [sharedSafetyNumber, setSharedSafetyNumber] = useState<string | null>(
    null
  );

  const loadSettingsData = useCallback(async () => {
    if (isPreview) return;
    try {
      const [settingsRes, contactsRes] = await Promise.all([
        fetchSettings(),
        fetchContactsOverview(),
      ]);
      setPrivacy(settingsRes.privacy);
      setPreferences(settingsRes.preferences);
      setBlockedUsers(contactsRes.blocked);
    } catch {
      // ignore initial load errors
    }
  }, [isPreview]);

  useEffect(() => {
    void loadSettingsData();
  }, [loadSettingsData]);

  useEffect(() => {
    if (isPreview) return;
    if (route.view === "devices") {
      setLoadingSubView(true);
      fetchActiveSessions()
        .then((res) => setSessions(res.sessions))
        .catch(() => undefined)
        .finally(() => setLoadingSubView(false));
    } else if (route.view === "activity") {
      setLoadingSubView(true);
      fetchMyAnalytics(30)
        .then((res) => setAnalytics(res))
        .catch(() => undefined)
        .finally(() => setLoadingSubView(false));
    }
  }, [isPreview, route.view]);

  const handleUpdatePrivacyField = async (
    patch: Partial<PrivacySettingsData>
  ) => {
    if (!privacy || isPreview) return;
    const next = { ...privacy, ...patch };
    setPrivacy(next);
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await updatePrivacySettings({
        lastSeenVis: next.lastSeenVis,
        onlineVis: next.onlineVis,
        profilePhotoVis: next.profilePhotoVis,
        aboutVis: next.aboutVis,
        storiesVis: next.storiesVis,
        groupsAddVis: next.groupsAddVis,
        liveLocationVis: next.liveLocationVis,
        readReceipts: next.readReceipts,
        typingIndicator: next.typingIndicator,
        defaultDisappearSec: next.defaultDisappearSec,
        analyticsEnabled: patch.analyticsEnabled,
      });
      setPrivacy(res.privacy);
      if(patch.analyticsEnabled!==undefined) window.dispatchEvent(new Event("analytics-choice"));
      setMessage("Saved.");
    } catch (err) {
      setPrivacy(privacy);
      setError(err instanceof ApiError ? err.message : "Unable to save");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnterToSend = async (nextVal: boolean) => {
    if (!preferences || isPreview) return;
    const next = { ...preferences, enterToSend: nextVal };
    setPreferences(next);
    try {
      const res = await updateUserPreferences({ enterToSend: nextVal });
      setPreferences(res.preferences);
    } catch {
      // ignore
    }
  };

  const handleUnblock = async (userId: string) => {
    if (isPreview) return;
    try {
      await unblockUser(userId);
      setBlockedUsers((prev) => prev.filter((u) => u.userId !== userId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to unblock");
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    if (isPreview) return;
    try {
      await revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to revoke session"
      );
    }
  };

  const handleSafetyLookup = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = lookupUsername.trim().toLowerCase().replace(/^@/, "");
    if (!cleaned || isPreview) return;
    setError(null);
    setLookupResult(null);
    setSharedSafetyNumber(null);
    try {
      const peer = await lookupFingerprintByUsername(cleaned);
      setLookupResult(peer);
      if (e2eeStatus.state === "ready") {
        const safety = await computeSafetyNumber(
          fromBase64(e2eeStatus.identityPub),
          fromBase64(peer.identityPub)
        );
        setSharedSafetyNumber(safety);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "User not found");
    }
  };

  const renderSubHeader = (title: string, backTo: SettingsRoute) => (
    <div className="flex items-center gap-2 px-4 pb-3 pt-5">
      <button
        type="button"
        onClick={() => {
          setMessage(null);
          setError(null);
          setRoute(backTo);
        }}
        aria-label="Back"
        className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <h2 className="text-[20px] font-semibold text-[#203C39]">{title}</h2>
    </div>
  );

  // Nested: Privacy Detail (e.g. Settings -> Privacy -> Last Seen)
  if (route.view === "privacy_detail") {
    const currentValue = privacy?.[route.field] ?? "everyone";
    return (
      <div className="flex h-full flex-col bg-white">
        {renderSubHeader(route.label, { view: "privacy" })}
        <div className="flex-1 space-y-2 overflow-y-auto px-5 py-2 thin-scroll">
          <p className="pb-2 text-[12.5px] text-[#6D807C]">
            Who can see my {route.label.toLowerCase()}
          </p>
          {VISIBILITY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={saving}
              onClick={() =>
                void handleUpdatePrivacyField({ [route.field]: opt.value })
              }
              className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-[14px] font-medium transition ${
                currentValue === opt.value
                  ? "border-[#26756B]/40 bg-[#DDF1E9] text-[#1A655C]"
                  : "border-[#E7EDE9] bg-white text-[#203C39] hover:bg-[#F2F6F3]"
              }`}
            >
              <span>{opt.label}</span>
              {currentValue === opt.value && (
                <span className="h-2.5 w-2.5 rounded-full bg-[#26756B]" />
              )}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Nested: Privacy
  if (route.view === "privacy") {
    return (
      <div className="flex h-full flex-col bg-white">
        {renderSubHeader("Privacy", { view: "main" })}
        <div className="flex-1 space-y-4 overflow-y-auto px-3 pb-6 thin-scroll">
          <div className="space-y-0.5">
            {VISIBILITY_FIELDS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setRoute({
                    view: "privacy_detail",
                    field: item.key,
                    label: item.label,
                  })
                }
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-left transition hover:bg-[#F2F6F3]"
              >
                <div>
                  <p className="text-[14.5px] font-medium text-[#203C39]">
                    {item.label}
                  </p>
                  <p className="text-[12px] capitalize text-[#6D807C]">
                    {privacy?.[item.key] ?? "everyone"}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#A1A1AA]" />
              </button>
            ))}
          </div>

          <div className="border-t border-[#E7EDE9] pt-3 space-y-1 px-2">
            <label className="flex items-center justify-between rounded-xl px-2 py-2.5">
              <div>
                <p className="text-[14px] font-medium text-[#203C39]">
                  Read receipts
                </p>
                <p className="text-[12px] text-[#6D807C]">
                  Let others see when you read messages
                </p>
              </div>
              <input
                type="checkbox"
                checked={privacy?.readReceipts ?? true}
                onChange={(e) =>
                  void handleUpdatePrivacyField({
                    readReceipts: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#26756B]"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl px-2 py-2.5">
              <div>
                <p className="text-[14px] font-medium text-[#203C39]">
                  Typing indicators
                </p>
                <p className="text-[12px] text-[#6D807C]">
                  Show when you are typing
                </p>
              </div>
              <input
                type="checkbox"
                checked={privacy?.typingIndicator ?? true}
                onChange={(e) =>
                  void handleUpdatePrivacyField({
                    typingIndicator: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#26756B]"
              />
            </label>
            <label className="flex items-center justify-between gap-3 px-2 py-3 text-sm">
              <span>Optional activity analytics<small className="block text-xs text-[#526c64]">Count messages, media, stories and active time for your activity summary.</small></span>
              <input type="checkbox" className="h-4 w-4 shrink-0 accent-[#26756B]" checked={privacy?.analyticsEnabled ?? false}
                disabled={!privacy || saving || isPreview} onChange={e=>void handleUpdatePrivacyField({analyticsEnabled:e.target.checked})}/>
            </label>
            <div className="grid gap-3 p-2 text-sm font-bold text-[#20665c]">
              <a href="/legal/privacy">Privacy Policy and cookies</a>
              <a href="/legal/terms">Terms and Conditions</a>
              <a href="/legal/data-request">Privacy requests and account deletion</a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Nested: Security & Encryption
  if (route.view === "security") {
    return (
      <div className="flex h-full flex-col bg-white">
        {renderSubHeader("Security & Verification", { view: "main" })}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 pb-6 thin-scroll">
          <div className="rounded-2xl bg-[#F2F6F3] p-4">
            <p className="text-[12px] font-medium text-[#6D807C]">
              Device Verification Code
            </p>
            <p className="mt-1 break-all font-mono text-[12px] font-semibold text-[#203C39]">
              {e2eeStatus.state === "ready"
                ? e2eeStatus.fingerprint
                : "Loading..."}
            </p>
          </div>

          <form onSubmit={handleSafetyLookup} className="space-y-2.5">
            <label className="block text-[12.5px] font-medium text-[#496762]">
              Verify contact
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={lookupUsername}
                onChange={(e) => setLookupUsername(e.target.value)}
                placeholder="@username"
                className="h-[42px] flex-1 rounded-xl bg-[#F2F6F3] px-3.5 text-[13.5px] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#26756B] px-4 text-[13px] font-medium text-white hover:bg-[#1A655C]"
              >
                Verify
              </button>
            </div>
          </form>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
              {error}
            </div>
          )}

          {lookupResult && sharedSafetyNumber && (
            <div className="rounded-2xl border border-[#26756B]/30 bg-[#DDF1E9]/60 p-4">
              <p className="text-[13px] font-semibold text-[#203C39]">
                Verification Code with @{lookupResult.username}
              </p>
              <p className="mt-2 font-mono text-[13px] tracking-wider text-[#1A655C]">
                {sharedSafetyNumber}
              </p>
            </div>
          )}

          {!isPreview && (
            <button
              type="button"
              onClick={() => {
                if (e2eeStatus.state !== "missing_local_keys" || window.confirm("Switch incoming messages to this device? Older messages will stay on the original device.")) void resetDeviceKeys();
              }}
              className="w-full rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-[13px] font-medium text-rose-600 hover:bg-rose-100"
            >
              {e2eeStatus.state === "missing_local_keys" ? "Switch new messages to this device" : "Refresh Device Connection"}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Nested: Preferences / Notifications
  if (route.view === "preferences") {
    return (
      <div className="flex h-full flex-col bg-white">
        {renderSubHeader("Notifications & Chats", { view: "main" })}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-2 thin-scroll">
          <label className="flex items-center justify-between rounded-2xl border border-[#E7EDE9] p-4">
            <div>
              <p className="text-[14px] font-medium text-[#203C39]">
                Enter to send
              </p>
              <p className="text-[12px] text-[#6D807C]">
                Press Enter key to send messages
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences?.enterToSend ?? true}
              onChange={(e) => void handleToggleEnterToSend(e.target.checked)}
              className="h-4 w-4 accent-[#26756B]"
            />
          </label>
          {message && (
            <p className="text-xs font-medium text-[#1A655C]">{message}</p>
          )}
        </div>
      </div>
    );
  }

  // Nested: Linked Devices
  if (route.view === "devices") {
    return (
      <div className="flex h-full flex-col bg-white">
        {renderSubHeader("Linked Devices", { view: "main" })}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 pb-6 thin-scroll">
          {loadingSubView ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-2xl bg-[#F2F6F3]"
                />
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[#6D807C]">
              No active sessions found.
            </p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#E7EDE9] p-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-[#203C39]">
                    {s.deviceLabel}
                  </p>
                  <p className="text-[11.5px] text-[#6D807C]">
                    {s.isCurrent ? "Current session" : "Active session"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRevokeSession(s.id)}
                  aria-label="Revoke session"
                  className="rounded-full p-2 text-[#6D807C] hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // Nested: Activity
  if (route.view === "activity") {
    return (
      <div className="flex h-full flex-col bg-white">
        {renderSubHeader("Activity", { view: "main" })}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 pb-6 thin-scroll">
          {loadingSubView ? (
            <div className="grid grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl bg-[#F2F6F3]"
                />
              ))}
            </div>
          ) : analytics ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#F2F6F3] p-3.5">
                <p className="text-[11.5px] text-[#6D807C]">Messages Sent</p>
                <p className="mt-1 text-[18px] font-semibold text-[#203C39]">
                  {analytics.totals.messagesSent}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F2F6F3] p-3.5">
                <p className="text-[11.5px] text-[#6D807C]">
                  Messages Received
                </p>
                <p className="mt-1 text-[18px] font-semibold text-[#203C39]">
                  {analytics.totals.messagesReceived}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F2F6F3] p-3.5">
                <p className="text-[11.5px] text-[#6D807C]">Media Shared</p>
                <p className="mt-1 text-[18px] font-semibold text-[#203C39]">
                  {analytics.totals.mediaSent}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F2F6F3] p-3.5">
                <p className="text-[11.5px] text-[#6D807C]">Stories Posted</p>
                <p className="mt-1 text-[18px] font-semibold text-[#203C39]">
                  {analytics.totals.storiesPosted}
                </p>
              </div>
            </div>
          ) : (
            <p className="py-8 text-center text-[13px] text-[#6D807C]">
              No activity data available.
            </p>
          )}
        </div>
      </div>
    );
  }

  // Nested: Blocked Users
  if (route.view === "blocked") {
    return (
      <div className="flex h-full flex-col bg-white">
        {renderSubHeader("Blocked Users", { view: "main" })}
        <div className="flex-1 space-y-2 overflow-y-auto px-5 pb-6 thin-scroll">
          {blockedUsers.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[#6D807C]">
              No blocked users.
            </p>
          ) : (
            blockedUsers.map((u) => (
              <div
                key={u.userId}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E7EDE9] p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-[#203C39]">
                    {u.displayName}
                  </p>
                  <p className="truncate text-[12px] text-[#6D807C]">
                    @{u.username}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleUnblock(u.userId)}
                  className="rounded-full bg-[#F2F6F3] px-3 py-1.5 text-[12px] font-medium text-[#203C39] hover:bg-[#EAEAEF]"
                >
                  Unblock
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // Nested: Account or Help
  if (route.view === "account" || route.view === "help") {
    return (
      <div className="flex h-full flex-col bg-white">
        {renderSubHeader(
          route.view === "account" ? "Account" : "Help & Support",
          { view: "main" }
        )}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 pb-6 thin-scroll">
          {route.view === "account" ? (
            <div className="space-y-3 rounded-2xl bg-[#F2F6F3] p-4 text-[13.5px]">
              <div className="flex justify-between">
                <span className="text-[#6D807C]">Username</span>
                <span className="font-medium text-[#203C39]">
                  @{currentUser.username}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6D807C]">Email</span>
                <span className="font-medium text-[#203C39]">
                  {currentUser.email}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenProfile}
                className="mt-2 w-full rounded-full bg-[#26756B] py-2 text-[13px] font-semibold text-white hover:bg-[#1A655C]"
              >
                Edit Profile
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl bg-[#F2F6F3] p-4 text-[13.5px] text-[#496762]">
              <p className="font-semibold text-[#203C39]">Breev Web</p>
              <p>
                Your messages, media, and stories are private and securely
                protected on your device.
              </p>
              <div className="grid gap-1.5 border-t border-[#DCE6DF] pt-2.5 text-[13px] font-medium text-[#1A655C]">
                <a href="/legal/privacy" className="hover:underline">Privacy Policy and cookies</a>
                <a href="/legal/terms" className="hover:underline">Terms and Conditions</a>
                <a href="/legal/data-request" className="hover:underline">Privacy requests &amp; account deletion</a>
                <a
                  href={`mailto:${import.meta.env.VITE_PRIVACY_EMAIL || "kondurihemanth62@gmail.com"}`}
                  className="hover:underline"
                >
                  Contact privacy &amp; support team
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Root Settings Menu
  const menuItems: Array<{
    id: SettingsRoute["view"];
    label: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "account",
      label: "Account",
      subtitle: `@${currentUser.username} · ${currentUser.email}`,
      icon: <User className="h-[19px] w-[19px]" />,
    },
    {
      id: "privacy",
      label: "Privacy",
      subtitle: "Last seen, profile photo, read receipts",
      icon: <Lock className="h-[19px] w-[19px]" />,
    },
    {
      id: "security",
      label: "Security & Verification",
      subtitle: "Account protection and verification",
      icon: <Shield className="h-[19px] w-[19px]" />,
    },
    {
      id: "preferences",
      label: "Notifications & Chats",
      subtitle: "Enter to send and message preferences",
      icon: <Bell className="h-[19px] w-[19px]" />,
    },
    {
      id: "devices",
      label: "Linked Devices",
      subtitle: "Manage active web & desktop sessions",
      icon: <Laptop className="h-[19px] w-[19px]" />,
    },
    {
      id: "activity",
      label: "Activity",
      subtitle: "30-day messaging & media summary",
      icon: <Activity className="h-[19px] w-[19px]" />,
    },
    {
      id: "blocked",
      label: "Blocked Users",
      subtitle: `${blockedUsers.length} blocked`,
      icon: <Ban className="h-[19px] w-[19px]" />,
    },
    {
      id: "help",
      label: "Help & Support",
      subtitle: "Encryption info & app details",
      icon: <HelpCircle className="h-[19px] w-[19px]" />,
    },
  ];

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="px-5 pb-3 pt-5">
        <h2 className="text-[23px] font-semibold tracking-tight text-[#203C39]">
          Settings
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-5 thin-scroll">
        {/* Profile Summary Card */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="mb-3 flex w-full items-center gap-3.5 rounded-2xl p-3 text-left transition hover:bg-[#F2F6F3]"
        >
          <UserAvatar
            seed={currentUser.id}
            name={currentUser.displayName}
            avatarBlobId={currentUser.avatarBlobId}
            avatarUrl={avatarUrl}
            size="xl"
            statusBorderClass="border-white"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-semibold text-[#203C39]">
              {currentUser.displayName}
            </p>
            <p className="truncate text-[13px] text-[#6D807C]">
              {currentUser.about || `@${currentUser.username}`}
            </p>
          </div>
          <KeyRound className="h-4 w-4 shrink-0 text-[#26756B]" />
        </button>

        <div className="mb-2 h-px bg-[#E7EDE9]" />

        <button type="button" onClick={()=>themes.open(false)} className="flex w-full items-center gap-3.5 rounded-xl px-3 py-3 text-left hover:bg-[#F2F6F3]">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#ffebd4] text-[#a65b37]"><Palette size={19}/></span>
          <span className="flex-1 text-sm font-semibold text-[#203C39]">Appearance<small className="block font-normal text-[#6D807C]">Chat themes, wallpapers and motion</small></span>
          <ChevronRight size={16}/>
        </button>
        <ul className="space-y-0.5">
          {menuItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setRoute({ view: item.id } as SettingsRoute)}
                className="flex w-full items-center gap-3.5 rounded-xl px-3 py-3 text-left transition hover:bg-[#F2F6F3]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F2F6F3] text-[#496762]">
                  {item.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-medium text-[#203C39]">
                    {item.label}
                  </p>
                  <p className="truncate text-[12px] text-[#6D807C]">
                    {item.subtitle}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#A1A1AA]" />
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-3 border-t border-[#E7EDE9] pt-3">
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3.5 rounded-xl px-3 py-3 text-left text-rose-600 transition hover:bg-rose-50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <LogOut className="h-[18px] w-[18px]" />
            </span>
            <span className="text-[14.5px] font-semibold">Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
