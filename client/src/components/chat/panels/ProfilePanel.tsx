import { iconBytes } from "../../../lib/iconUpload";
import { Camera, Check, ChevronLeft, ShieldCheck, Trash2 } from "lucide-react";
import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { useAuth } from "../../../context/AuthContext";
import {
  ApiError,
  fetchSettings,
  updateProfile,
  updateProfileAvatar,
  uploadEncryptedMedia,
} from "../../../lib/api";
import { toBase64 } from "../../../lib/encoding";
import type { AuthUser } from "../../../types/auth";
import type { E2EEStatusState } from "../../../types/keys";
import { UserAvatar } from "../UserAvatar";

interface ProfilePanelProps {
  currentUser: AuthUser;
  avatarUrl?: string | null;
  e2eeStatus: E2EEStatusState;
  isPreview?: boolean;
  onBack?: () => void;
}

export function ProfilePanel({
  currentUser,
  avatarUrl,
  e2eeStatus,
  isPreview = false,
  onBack,
}: ProfilePanelProps) {
  const { updateUserState } = useAuth();
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [about, setAbout] = useState(currentUser.about || "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [localAvatarPreview, setLocalAvatarPreview] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (isPreview) return;
    fetchSettings()
      .then((res) => {
        setDisplayName(res.profile.displayName);
        setAbout(res.profile.about || "");
      })
      .catch(() => undefined);
  }, [isPreview]);

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || isPreview) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file.");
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
      setLocalAvatarPreview(URL.createObjectURL(file));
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
    if (isPreview) return;
    setSaving(true);
    setError(null);
    try {
      const res = await updateProfileAvatar(null);
      setLocalAvatarPreview(null);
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

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || isPreview) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await updateProfile({
        displayName: displayName.trim(),
        about: about.trim() || null,
      });
      updateUserState(res.profile);
      setMessage("Profile updated.");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to save profile"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center gap-2 px-5 pb-3 pt-5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#496762] transition hover:bg-[#F2F6F3] hover:text-[#203C39]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <h2 className="text-[23px] font-semibold tracking-tight text-[#203C39]">
          Profile
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-6 thin-scroll">
        {/* Avatar Section */}
        <div className="flex flex-col items-center py-5">
          <div className="relative">
            <UserAvatar
              seed={currentUser.id}
              name={displayName || currentUser.displayName}
              avatarBlobId={currentUser.avatarBlobId}
              avatarUrl={localAvatarPreview || avatarUrl}
              size="xl"
              className="scale-150"
              statusBorderClass="border-white"
            />
          </div>

          <div className="mt-7 flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#DDF1E9] px-3.5 py-1.5 text-[12.5px] font-medium text-[#1A655C] transition hover:bg-[#CBE9DE]">
              <Camera className="h-3.5 w-3.5" />
              <span>Change photo</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </label>

            {(currentUser.avatarBlobId || localAvatarPreview) && (
              <button
                type="button"
                onClick={() => void handleRemoveAvatar()}
                disabled={saving}
                className="inline-flex items-center gap-1 rounded-full bg-[#F2F6F3] px-3 py-1.5 text-[12.5px] font-medium text-[#496762] transition hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>

        {message && (
          <div className="mb-3 flex items-center gap-1.5 rounded-xl bg-[#DDF1E9] px-3.5 py-2 text-xs font-medium text-[#1A655C]">
            <Check className="h-3.5 w-3.5" />
            <span>{message}</span>
          </div>
        )}

        {error && (
          <div className="mb-3 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}

        {/* Editable Profile Fields */}
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#6D807C]">
              Display Name
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-[44px] w-full rounded-xl border border-[#E5E5EA] bg-[#F2F6F3] px-3.5 text-[14px] text-[#203C39] focus:border-[#26756B] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#6D807C]">
              About / Bio
            </label>
            <textarea
              rows={2}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="Hey there! I am using Breev."
              className="w-full rounded-xl border border-[#E5E5EA] bg-[#F2F6F3] p-3 text-[13.5px] text-[#203C39] placeholder-[#6D807C] focus:border-[#26756B] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving || isPreview}
            className="w-full rounded-full bg-[#26756B] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#1A655C] disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>

        {/* Read-only Account Info */}
        <div className="mt-6 space-y-3 rounded-2xl border border-[#E7EDE9] bg-[#FAFAFC] p-4">
          <h3 className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6D807C]">
            Account Information
          </h3>

          <div className="flex items-center justify-between text-[13px]">
            <span className="text-[#6D807C]">Username</span>
            <span className="font-medium text-[#203C39]">
              @{currentUser.username}
            </span>
          </div>

          <div className="flex items-center justify-between text-[13px]">
            <span className="text-[#6D807C]">Email</span>
            <span className="truncate font-medium text-[#203C39]">
              {currentUser.email}
            </span>
          </div>

          <div className="flex items-center justify-between text-[13px]">
            <span className="text-[#6D807C]">Status</span>
            <span className="inline-flex items-center gap-1 font-medium text-[#1A655C]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {e2eeStatus.state === "ready" ? "Active" : "Loading..."}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
