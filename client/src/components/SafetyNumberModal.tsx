import { FormEvent, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { ApiError, lookupFingerprintByUsername } from "../lib/api";
import { computeSafetyNumber, fromBase64 } from "../lib/encoding";
import type { FingerprintLookupResponse } from "../types/keys";

interface SafetyNumberModalProps {
  onClose: () => void;
}

export function SafetyNumberModal({ onClose }: SafetyNumberModalProps) {
  const { e2eeStatus, resetDeviceKeys } = useAuth();
  const [targetUsername, setTargetUsername] = useState("");
  const [lookupResult, setLookupResult] =
    useState<FingerprintLookupResponse | null>(null);
  const [sharedSafetyNumber, setSharedSafetyNumber] = useState<string | null>(
    null
  );
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = targetUsername.trim().toLowerCase().replace(/^@/, "");
    if (!cleaned) return;

    setSearching(true);
    setLookupError(null);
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
      setLookupError(
        err instanceof ApiError ? err.message : "Unable to look up user"
      );
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-3xl border border-neutral-200/80 bg-white p-6 text-neutral-900 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">
              Security &amp; Verification
            </h2>
            <p className="text-xs text-neutral-400">
              Your device verification details.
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

        <div className="mb-5 rounded-2xl bg-[#F6F6F9] p-4">
          {e2eeStatus.state === "syncing" && (
            <p className="text-xs text-neutral-500">
              Loading...
            </p>
          )}

          {e2eeStatus.state === "ready" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
                  E2EE Ready
                </span>
                <span className="text-xs text-neutral-500">
                  One-time prekeys: {e2eeStatus.oneTimePrekeyCount}
                </span>
              </div>
              <p className="text-xs text-neutral-500">
                Your Identity Fingerprint:
              </p>
              <p className="break-all rounded-xl bg-white px-3.5 py-2.5 font-mono text-xs tracking-wider text-neutral-800 ring-1 ring-neutral-200/70">
                {e2eeStatus.fingerprint}
              </p>
            </div>
          )}

          {e2eeStatus.state === "missing_local_keys" && (
            <div className="space-y-3">
              <p className="text-xs text-amber-700">
                This account already has an identity key on the server (
                <span className="font-mono">{e2eeStatus.serverFingerprint}</span>
                ), but another device receives new encrypted messages. Switching here changes where future replies arrive. Messages and letters encrypted for the other device will remain there.
              </p>
              <button
                type="button"
                onClick={resetDeviceKeys}
                className="rounded-full bg-amber-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-amber-500"
              >
                Receive new messages on this device
              </button>
            </div>
          )}

          {e2eeStatus.state === "error" && (
            <div className="space-y-2">
              <p className="text-xs text-rose-600">{e2eeStatus.message}</p>
              <button
                type="button"
                onClick={resetDeviceKeys}
                className="rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-700 ring-1 ring-neutral-200 hover:bg-neutral-50"
              >
                Retry Key Generation
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleLookup} className="space-y-3">
          <label
            htmlFor="verify-username"
            className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400"
          >
            Verify Contact Safety Number
          </label>
          <div className="flex gap-2">
            <input
              id="verify-username"
              type="text"
              value={targetUsername}
              onChange={(e) => setTargetUsername(e.target.value)}
              placeholder="Enter username (e.g. alex.99)"
              className="flex-1 rounded-full border border-neutral-200 bg-[#F8F8FA] px-4 py-2 text-sm text-neutral-900 placeholder-neutral-400 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={searching}
              className="rounded-full bg-[#6E46FF] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#5E35F0] disabled:opacity-50"
            >
              {searching ? "Checking..." : "Verify"}
            </button>
          </div>
        </form>

        {lookupError && (
          <p className="mt-3 text-xs text-rose-600">{lookupError}</p>
        )}

        {lookupResult && (
          <div className="mt-4 space-y-2 rounded-2xl bg-[#F6F6F9] p-4">
            <p className="text-xs font-semibold text-neutral-900">
              {lookupResult.displayName}{" "}
              <span className="font-normal text-neutral-400">
                (@{lookupResult.username})
              </span>
            </p>
            {sharedSafetyNumber ? (
              <>
                <p className="text-xs text-neutral-500">
                  Shared Safety Number (compare out-of-band):
                </p>
                <p className="break-all rounded-xl bg-white px-3.5 py-2.5 font-mono text-xs tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                  {sharedSafetyNumber}
                </p>
              </>
            ) : (
              <>
                <p className="text-xs text-neutral-500">Their Fingerprint:</p>
                <p className="break-all rounded-xl bg-white px-3.5 py-2.5 font-mono text-xs tracking-wider text-neutral-800 ring-1 ring-neutral-200">
                  {lookupResult.fingerprint}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
