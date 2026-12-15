import { useEffect, useState } from "react";
import { ApiError, fetchActiveSessions, revokeSession } from "../lib/api";
import type { SessionInfo } from "../types/auth";

interface SessionsModalProps {
  onClose: () => void;
}

export function SessionsModal({ onClose }: SessionsModalProps) {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchActiveSessions()
      .then((res) => {
        if (active) setSessions(res.sessions);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : "Failed to load sessions"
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

  const handleRevoke = async (sessionId: string) => {
    setRevokingId(sessionId);
    setError(null);
    try {
      await revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to revoke session"
      );
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-3xl border border-neutral-200/80 bg-white p-6 text-neutral-900 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">
              Active Sessions
            </h2>
            <p className="text-xs text-neutral-400">
              Devices currently signed into your account.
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

        {error && (
          <div className="mb-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}

        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-400">
            Loading sessions...
          </p>
        ) : sessions.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">
            No active sessions found.
          </p>
        ) : (
          <ul className="max-h-80 space-y-2.5 overflow-y-auto">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#F6F6F9] p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-neutral-900">
                      {session.deviceLabel}
                    </p>
                    {session.isCurrent && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        This device
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-neutral-400">
                    Last active:{" "}
                    {new Date(session.lastUsedAt).toLocaleString()}
                  </p>
                </div>

                {!session.isCurrent && (
                  <button
                    type="button"
                    disabled={revokingId === session.id}
                    onClick={() => handleRevoke(session.id)}
                    className="shrink-0 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-100 disabled:opacity-50"
                  >
                    {revokingId === session.id ? "Revoking..." : "Revoke"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
