import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  ApiError,
  fetchMyAnalytics,
  fetchMyReports,
  submitReport,
} from "../lib/api";
import type { ReportItem, UserAnalyticsResponse } from "../types/community";

export interface ReportPrefill {
  reportedUserId?: string;
  reportedUsername?: string;
  evidenceText?: string;
}

interface ActivityModalProps {
  initialTab?: "activity" | "reports";
  initialReport?: ReportPrefill | null;
  onClose: () => void;
}

export function ActivityModal({
  initialTab = "activity",
  initialReport = null,
  onClose,
}: ActivityModalProps) {
  const [tab, setTab] = useState<"activity" | "reports">(initialTab);
  const [analytics, setAnalytics] = useState<UserAnalyticsResponse | null>(
    null
  );
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [targetUsername, setTargetUsername] = useState(
    initialReport?.reportedUsername || ""
  );
  const [reason, setReason] = useState("");
  const [evidenceText, setEvidenceText] = useState(
    initialReport?.evidenceText || ""
  );
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [analyticsRes, reportsRes] = await Promise.all([
        fetchMyAnalytics(30),
        fetchMyReports(),
      ]);
      setAnalytics(analyticsRes);
      setReports(reportsRes.reports);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load activity data"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const cleanedUsername = targetUsername
        .trim()
        .toLowerCase()
        .replace(/^@/, "");
      await submitReport({
        reportedUserId:
          initialReport?.reportedUserId &&
          cleanedUsername === initialReport.reportedUsername
            ? initialReport.reportedUserId
            : undefined,
        reportedUsername: cleanedUsername || undefined,
        reason: reason.trim(),
        evidenceText: evidenceText.trim() || undefined,
      });
      setReason("");
      setEvidenceText("");
      setSuccessMsg("Report submitted for safety review.");
      const updated = await fetchMyReports();
      setReports(updated.reports);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to submit report"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-3xl border border-neutral-200/80 bg-white p-6 text-neutral-900 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">
              Activity &amp; Safety
            </h2>
            <p className="text-xs text-neutral-400">
              Aggregate counts only (never message content) and user safety
              reports.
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

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-[#F5F5F7] p-1">
          <button
            type="button"
            onClick={() => setTab("activity")}
            className={`rounded-full py-2 text-xs font-semibold transition ${
              tab === "activity"
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            My Activity (30d)
          </button>
          <button
            type="button"
            onClick={() => setTab("reports")}
            className={`rounded-full py-2 text-xs font-semibold transition ${
              tab === "reports"
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            Safety Reports ({reports.length})
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="mb-3 rounded-2xl bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-700">
            {successMsg}
          </div>
        )}

        <div className="max-h-96 overflow-y-auto pr-1">
          {loading ? (
            <p className="py-10 text-center text-sm text-neutral-400">
              Loading...
            </p>
          ) : tab === "activity" && analytics ? (
            <div className="space-y-4">
              {!analytics.analyticsEnabled && (
                <div className="rounded-2xl bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-700">
                  Activity analytics is currently paused in Settings → Privacy.
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[
                  ["Messages Sent", analytics.totals.messagesSent],
                  ["Messages Received", analytics.totals.messagesReceived],
                  ["Media Sent", analytics.totals.mediaSent],
                  ["Stories Posted", analytics.totals.storiesPosted],
                  ["Story Views", analytics.totals.storyViews],
                  [
                    "Active Minutes",
                    Math.round(analytics.totals.activeSeconds / 60),
                  ],
                ].map(([label, val]) => (
                  <div
                    key={String(label)}
                    className="rounded-2xl bg-[#F6F6F9] p-3.5"
                  >
                    <p className="text-[11px] text-neutral-400">{label}</p>
                    <p className="mt-1 text-xl font-bold text-neutral-900">
                      {val}
                    </p>
                  </div>
                ))}
              </div>

              {analytics.days.length > 0 && (
                <div className="rounded-2xl bg-[#FAFAFC] p-4">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                    Daily Breakdown
                  </p>
                  <div className="space-y-1.5">
                    {analytics.days.map((d) => (
                      <div
                        key={d.day}
                        className="flex items-center justify-between text-xs text-neutral-700"
                      >
                        <span className="font-mono text-neutral-400">
                          {d.day}
                        </span>
                        <span>
                          {d.messagesSent} sent · {d.messagesReceived} recv ·{" "}
                          {Math.round(d.activeSeconds / 60)}m active
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <form onSubmit={handleSubmitReport} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-600">
                    Username to Report
                  </label>
                  <input
                    type="text"
                    value={targetUsername}
                    onChange={(e) => setTargetUsername(e.target.value)}
                    placeholder="e.g. spammer_01"
                    required
                    className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-600">
                    Reason
                  </label>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Describe the issue (min 5 characters)..."
                    required
                    minLength={5}
                    className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-600">
                    Optional Decrypted Evidence (voluntarily forwarded)
                  </label>
                  <textarea
                    rows={2}
                    value={evidenceText}
                    onChange={(e) => setEvidenceText(e.target.value)}
                    placeholder="Optional message text to include with your report"
                    className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-xs text-neutral-900"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-full bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  {submitting ? "Submitting..." : "Submit Safety Report"}
                </button>
              </form>

              <div className="border-t border-neutral-100 pt-4">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Submitted Reports
                </p>
                {reports.length === 0 ? (
                  <p className="text-xs text-neutral-400">
                    No reports submitted yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {reports.map((r) => (
                      <li
                        key={r.id}
                        className="rounded-2xl bg-[#FAFAFC] p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-neutral-900">
                            {r.reportedUsername
                              ? `@${r.reportedUsername}`
                              : r.channelHandle
                                ? `Channel @${r.channelHandle}`
                                : "Report"}
                          </span>
                          <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-neutral-600">
                            {r.status}
                          </span>
                        </div>
                        <p className="mt-1 text-neutral-700">{r.reason}</p>
                        <p className="mt-1 text-[10px] text-neutral-400">
                          {new Date(r.createdAt).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
