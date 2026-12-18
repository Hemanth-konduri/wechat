import { iconBytes } from "../lib/iconUpload";
import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  ApiError,
  downloadEncryptedMedia,
  fetchContactsOverview,
  fetchSettings,
  updatePrivacyExceptions,
  updatePrivacySettings,
  updateProfile,
  updateProfileAvatar,
  updateUserPreferences,
  uploadEncryptedMedia,
} from "../lib/api";
import { toBase64 } from "../lib/encoding";
import type {
  ContactEntry,
  PrivacyExceptionEntry,
  PrivacySettingKey,
  PrivacySettingsData,
  UserPreferencesData,
  VisibilityOption,
} from "../types/social";

interface SettingsModalProps {
  onClose: () => void;
}

type SettingsTab = "profile" | "privacy" | "preferences";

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
  settingKey: PrivacySettingKey;
  label: string;
}> = [
  { key: "lastSeenVis", settingKey: "last_seen", label: "Last Seen" },
  { key: "onlineVis", settingKey: "online", label: "Online Status" },
  {
    key: "profilePhotoVis",
    settingKey: "profile_photo",
    label: "Profile Photo",
  },
  { key: "aboutVis", settingKey: "about", label: "About Bio" },
  { key: "storiesVis", settingKey: "stories", label: "Stories" },
  { key: "groupsAddVis", settingKey: "groups_add", label: "Add Me to Groups" },
  {
    key: "liveLocationVis",
    settingKey: "live_location",
    label: "Live Location",
  },
];

export function SettingsModal({ onClose }: SettingsModalProps) {
  const { updateUserState } = useAuth();
  const [tab, setTab] = useState<SettingsTab>("profile");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [about, setAbout] = useState("");
  const [avatarBlobId, setAvatarBlobId] = useState<string | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [privacy, setPrivacy] = useState<PrivacySettingsData | null>(null);
  const [preferences, setPreferences] = useState<UserPreferencesData | null>(
    null
  );
  const [exceptions, setExceptions] = useState<PrivacyExceptionEntry[]>([]);
  const [contacts, setContacts] = useState<ContactEntry[]>([]);
  const [selectedExceptionSetting, setSelectedExceptionSetting] =
    useState<PrivacySettingKey>("last_seen");
  const [exceptionTargetId, setExceptionTargetId] = useState("");
  const [exceptionAllow, setExceptionAllow] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetchSettings(), fetchContactsOverview()])
      .then(([settingsRes, contactsRes]) => {
        if (!active) return;
        setDisplayName(settingsRes.profile.displayName);
        setAbout(settingsRes.profile.about || "");
        setAvatarBlobId(settingsRes.profile.avatarBlobId);
        if (settingsRes.profile.avatarBlobId) {
          void downloadEncryptedMedia(settingsRes.profile.avatarBlobId)
            .then(({ buffer }) => {
              if (active) {
                setAvatarPreviewUrl(URL.createObjectURL(new Blob([buffer])));
              }
            })
            .catch(() => undefined);
        }
        setPrivacy(settingsRes.privacy);
        setPreferences(settingsRes.preferences);
        setExceptions(settingsRes.exceptions);
        setContacts(contactsRes.contacts);
        if (contactsRes.contacts[0]) {
          setExceptionTargetId(contactsRes.contacts[0].id);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : "Failed to load settings"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await updateProfile({
        displayName: displayName.trim(),
        about: about.trim() || null,
      });
      updateUserState(res.profile);
      setMessage("Profile saved.");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to save profile"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file for your avatar.");
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const bytes = await iconBytes(file);
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const uploaded = await uploadEncryptedMedia(bytes, toBase64(digest));
      const res = await updateProfileAvatar(uploaded.id);
      setAvatarBlobId(res.profile.avatarBlobId);
      setAvatarPreviewUrl(URL.createObjectURL(file));
      updateUserState(res.profile);
      setMessage("Profile photo updated.");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to upload avatar"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await updateProfileAvatar(null);
      setAvatarBlobId(null);
      setAvatarPreviewUrl(null);
      updateUserState(res.profile);
      setMessage("Profile photo removed.");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to remove avatar"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrivacy = async (e: FormEvent) => {
    e.preventDefault();
    if (!privacy) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await updatePrivacySettings({
        lastSeenVis: privacy.lastSeenVis,
        onlineVis: privacy.onlineVis,
        profilePhotoVis: privacy.profilePhotoVis,
        aboutVis: privacy.aboutVis,
        storiesVis: privacy.storiesVis,
        groupsAddVis: privacy.groupsAddVis,
        liveLocationVis: privacy.liveLocationVis,
        readReceipts: privacy.readReceipts,
        typingIndicator: privacy.typingIndicator,
        defaultDisappearSec: privacy.defaultDisappearSec,
        analyticsEnabled: privacy.analyticsEnabled,
      });
      setPrivacy(res.privacy);
      setMessage("Privacy settings saved.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to save privacy settings"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddException = async () => {
    if (!exceptionTargetId) return;
    setError(null);
    const currentForSetting = exceptions
      .filter(
        (ex) =>
          ex.setting === selectedExceptionSetting &&
          ex.targetId !== exceptionTargetId
      )
      .map((ex) => ({ targetId: ex.targetId, allow: ex.allow }));

    currentForSetting.push({
      targetId: exceptionTargetId,
      allow: exceptionAllow,
    });

    try {
      const res = await updatePrivacyExceptions(
        selectedExceptionSetting,
        currentForSetting
      );
      setExceptions(res.exceptions);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to update exception"
      );
    }
  };

  const handleRemoveException = async (
    setting: PrivacySettingKey,
    targetId: string
  ) => {
    setError(null);
    const remaining = exceptions
      .filter((ex) => ex.setting === setting && ex.targetId !== targetId)
      .map((ex) => ({ targetId: ex.targetId, allow: ex.allow }));

    try {
      const res = await updatePrivacyExceptions(setting, remaining);
      setExceptions(res.exceptions);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to remove exception"
      );
    }
  };

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    if (!preferences) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await updateUserPreferences({
        theme: preferences.theme,
        language: preferences.language,
        enterToSend: preferences.enterToSend,
      });
      setPreferences(res.preferences);
      setMessage("Preferences saved.");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to save preferences"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-3xl border border-neutral-200/80 bg-white p-6 text-neutral-900 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">
              Account &amp; Privacy Settings
            </h2>
            <p className="text-xs text-neutral-400">
              Control who sees your status and customize your preferences.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-medium text-neutral-600 hover:bg-[#EBEBF0] hover:text-neutral-900"
          >
            Close
          </button>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-1 rounded-full bg-[#F5F5F7] p-1">
          {(
            [
              ["profile", "Profile"],
              ["privacy", "Privacy"],
              ["preferences", "Preferences"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setMessage(null);
                setError(null);
              }}
              className={`rounded-full py-2 text-xs font-semibold transition ${
                tab === key
                  ? "bg-white text-neutral-900 shadow-xs"
                  : "text-neutral-500 hover:text-neutral-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-3 rounded-2xl bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-700">
            {message}
          </div>
        )}

        <div className="max-h-96 overflow-y-auto pr-1">
          {loading ? (
            <p className="py-10 text-center text-sm text-neutral-400">
              Loading settings...
            </p>
          ) : tab === "profile" ? (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-4 rounded-2xl bg-[#FAFAFC] p-3.5">
                {avatarPreviewUrl ? (
                  <img
                    src={avatarPreviewUrl}
                    alt="Avatar"
                    className="h-14 w-14 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F2EEFF] text-sm font-bold text-[#6E46FF]">
                    {(displayName || "U").slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-700 ring-1 ring-neutral-200 hover:bg-neutral-50">
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                  {avatarBlobId && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleRemoveAvatar()}
                      className="rounded-full bg-rose-50 px-3.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-100"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={50}
                  required
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-600">
                  About
                </label>
                <textarea
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  maxLength={140}
                  rows={3}
                  placeholder="Write a short bio (max 140 chars)"
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#6E46FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Profile"}
              </button>
            </form>
          ) : tab === "privacy" && privacy ? (
            <div className="space-y-5">
              <form onSubmit={handleSavePrivacy} className="space-y-2.5">
                {VISIBILITY_FIELDS.map(({ key, label }) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-4 rounded-2xl bg-[#FAFAFC] px-4 py-2.5"
                  >
                    <span className="text-xs font-medium text-neutral-800">
                      {label}
                    </span>
                    <select
                      value={privacy[key]}
                      onChange={(e) =>
                        setPrivacy({
                          ...privacy,
                          [key]: e.target.value as VisibilityOption,
                        })
                      }
                      className="rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 focus:border-[#6E46FF] focus:outline-none"
                    >
                      <option value="everyone">Everyone</option>
                      <option value="contacts">My Contacts</option>
                      <option value="except">Custom / Except</option>
                      <option value="nobody">Nobody</option>
                    </select>
                  </div>
                ))}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      ["readReceipts", "Read Receipts"],
                      ["typingIndicator", "Typing Indicator"],
                      ["analyticsEnabled", "Activity Analytics"],
                    ] as const
                  ).map(([field, label]) => (
                    <label
                      key={field}
                      className="flex cursor-pointer items-center justify-between rounded-2xl bg-[#FAFAFC] px-3.5 py-2.5 text-xs font-medium text-neutral-800"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={privacy[field]}
                        onChange={(e) =>
                          setPrivacy({ ...privacy, [field]: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#6E46FF]"
                      />
                    </label>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#FAFAFC] px-4 py-2.5">
                  <span className="text-xs font-medium text-neutral-800">
                    Default Disappearing Timer
                  </span>
                  <select
                    value={privacy.defaultDisappearSec ?? ""}
                    onChange={(e) =>
                      setPrivacy({
                        ...privacy,
                        defaultDisappearSec: e.target.value
                          ? Number(e.target.value)
                          : null,
                      })
                    }
                    className="rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 focus:border-[#6E46FF] focus:outline-none"
                  >
                    <option value="">Off</option>
                    <option value="3600">1 hour</option>
                    <option value="86400">24 hours</option>
                    <option value="604800">7 days</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-[#6E46FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Privacy Rules"}
                </button>
              </form>

              <div className="border-t border-neutral-100 pt-4">
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Privacy Exceptions
                </h3>
                {contacts.length === 0 ? (
                  <p className="text-xs text-neutral-400">
                    Add contacts first to configure per-user exceptions.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={selectedExceptionSetting}
                        onChange={(e) =>
                          setSelectedExceptionSetting(
                            e.target.value as PrivacySettingKey
                          )
                        }
                        className="rounded-xl border border-neutral-200 bg-[#F8F8FA] px-2.5 py-1.5 text-xs text-neutral-900"
                      >
                        {VISIBILITY_FIELDS.map((f) => (
                          <option key={f.settingKey} value={f.settingKey}>
                            {f.label}
                          </option>
                        ))}
                      </select>

                      <select
                        value={exceptionTargetId}
                        onChange={(e) => setExceptionTargetId(e.target.value)}
                        className="rounded-xl border border-neutral-200 bg-[#F8F8FA] px-2.5 py-1.5 text-xs text-neutral-900"
                      >
                        {contacts.map((c) => (
                          <option key={c.id} value={c.id}>
                            @{c.username}
                          </option>
                        ))}
                      </select>

                      <select
                        value={exceptionAllow ? "allow" : "deny"}
                        onChange={(e) =>
                          setExceptionAllow(e.target.value === "allow")
                        }
                        className="rounded-xl border border-neutral-200 bg-[#F8F8FA] px-2.5 py-1.5 text-xs text-neutral-900"
                      >
                        <option value="deny">Always Deny</option>
                        <option value="allow">Always Allow</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => void handleAddException()}
                        className="rounded-full bg-[#161618] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#27272a]"
                      >
                        Add Rule
                      </button>
                    </div>

                    {exceptions.length > 0 && (
                      <ul className="space-y-1.5">
                        {exceptions.map((ex) => (
                          <li
                            key={`${ex.setting}-${ex.targetId}`}
                            className="flex items-center justify-between rounded-xl bg-[#FAFAFC] px-3 py-2 text-xs"
                          >
                            <span className="text-neutral-700">
                              <span className="font-semibold">
                                {ex.setting}
                              </span>{" "}
                              → @{ex.username} (
                              <span
                                className={
                                  ex.allow
                                    ? "font-medium text-emerald-600"
                                    : "font-medium text-rose-600"
                                }
                              >
                                {ex.allow ? "Allow" : "Deny"}
                              </span>
                              )
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleRemoveException(
                                  ex.setting,
                                  ex.targetId
                                )
                              }
                              className="text-neutral-400 hover:text-neutral-900"
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : preferences ? (
            <form onSubmit={handleSavePreferences} className="space-y-3">
              <div className="flex items-center justify-between rounded-2xl bg-[#FAFAFC] px-4 py-2.5">
                <span className="text-xs font-medium text-neutral-800">
                  Theme
                </span>
                <select
                  value={preferences.theme}
                  onChange={(e) =>
                    setPreferences({
                      ...preferences,
                      theme: e.target.value as "dark" | "light" | "system",
                    })
                  }
                  className="rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900"
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">System</option>
                </select>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[#FAFAFC] px-4 py-2.5">
                <span className="text-xs font-medium text-neutral-800">
                  Language
                </span>
                <input
                  type="text"
                  value={preferences.language}
                  onChange={(e) =>
                    setPreferences({
                      ...preferences,
                      language: e.target.value,
                    })
                  }
                  className="w-24 rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[#FAFAFC] px-4 py-2.5 text-xs font-medium text-neutral-800">
                <span>Press Enter to Send</span>
                <input
                  type="checkbox"
                  checked={preferences.enterToSend}
                  onChange={(e) =>
                    setPreferences({
                      ...preferences,
                      enterToSend: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#6E46FF]"
                />
              </label>

              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#6E46FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Preferences"}
              </button>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
