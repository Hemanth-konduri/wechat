import { Activity, Laptop, LogOut, Settings, ShieldCheck } from "lucide-react";
import { useEffect, useRef } from "react";
import type { AuthUser } from "../../types/auth";
import type { E2EEStatusState } from "../../types/keys";
import { UserAvatar } from "./UserAvatar";

interface ProfileMenuProps {
  currentUser: AuthUser;
  avatarUrl?: string | null;
  e2eeStatus: E2EEStatusState;
  isSocketConnected: boolean;
  onOpenSettings: () => void;
  onOpenSessions: () => void;
  onOpenActivity: () => void;
  onOpenKeys: () => void;
  onLogout: () => void;
  onClose: () => void;
}

export function ProfileMenu({
  currentUser,
  avatarUrl,
  e2eeStatus,
  isSocketConnected,
  onOpenSettings,
  onOpenSessions,
  onOpenActivity,
  onOpenKeys,
  onLogout,
  onClose,
}: ProfileMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Account menu"
      className="menu-pop fixed bottom-4 left-[86px] z-50 w-64 rounded-2xl border border-[#EEEEF2] bg-white p-2 shadow-[0_12px_32px_rgba(17,17,24,0.12)]"
    >
      <div className="flex items-center gap-3 rounded-xl px-2.5 py-2.5">
        <UserAvatar
          seed={currentUser.id}
          name={currentUser.displayName}
          avatarBlobId={currentUser.avatarBlobId}
          avatarUrl={avatarUrl}
          size="md"
          isOnline={isSocketConnected}
          statusBorderClass="border-white"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-[#1D1D22]">
            {currentUser.displayName}
          </p>
          <p className="truncate text-xs text-[#85858F]">
            @{currentUser.username}
          </p>
        </div>
      </div>

      <div className="my-1.5 h-px bg-[#EEEEF2]" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onOpenSettings();
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-[#1D1D22] transition duration-150 hover:bg-[#F8F8FA]"
      >
        <Settings className="h-4 w-4 text-[#85858F]" />
        Profile & settings
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onOpenSessions();
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-[#1D1D22] transition duration-150 hover:bg-[#F8F8FA]"
      >
        <Laptop className="h-4 w-4 text-[#85858F]" />
        Linked devices
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onOpenActivity();
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-[#1D1D22] transition duration-150 hover:bg-[#F8F8FA]"
      >
        <Activity className="h-4 w-4 text-[#85858F]" />
        Activity & safety
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onOpenKeys();
        }}
        className="flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-[#1D1D22] transition duration-150 hover:bg-[#F8F8FA]"
      >
        <span className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 text-[#85858F]" />
          Encryption keys
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            e2eeStatus.state === "ready"
              ? "bg-emerald-50 text-[#22C58B]"
              : "bg-amber-50 text-amber-600"
          }`}
        >
          {e2eeStatus.state === "ready" ? "Active" : "Sync"}
        </span>
      </button>

      <div className="my-1.5 h-px bg-[#EEEEF2]" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onLogout();
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-rose-600 transition duration-150 hover:bg-rose-50"
      >
        <LogOut className="h-4 w-4" />
        Sign out
      </button>
    </div>
  );
}
