import { FormEvent, useState } from "react";
import type { MessageKind, MessagePlaintextPayload } from "../types/messaging";

interface RichMessageModalProps {
  onClose: () => void;
  onSend: (
    kind: MessageKind,
    payload: MessagePlaintextPayload
  ) => Promise<void>;
}

type RichTab = "poll" | "event" | "decision" | "location";

export function RichMessageModal({ onClose, onSend }: RichMessageModalProps) {
  const [tab, setTab] = useState<RichTab>("poll");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);

  const [eventTitle, setEventTitle] = useState("");
  const [eventStartsAt, setEventStartsAt] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [eventDescription, setEventDescription] = useState("");

  const [decisionTitle, setDecisionTitle] = useState("");
  const [decisionOutcome, setDecisionOutcome] = useState("");
  const [decisionRationale, setDecisionRationale] = useState("");

  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [locLabel, setLocLabel] = useState("");
  const [isLive, setIsLive] = useState(false);
  const [liveMinutes, setLiveMinutes] = useState(15);

  const handleUseBrowserLocation = () => {
    setError(null);
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
      },
      (geoErr) => {
        setError(geoErr.message || "Unable to access current location");
      }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (tab === "poll") {
        const cleanedOptions = options.map((o) => o.trim()).filter(Boolean);
        if (!question.trim() || cleanedOptions.length < 2) {
          throw new Error("Enter a question and at least 2 options.");
        }
        await onSend("poll", {
          text: "",
          poll: {
            question: question.trim(),
            options: cleanedOptions,
            allowMultiple,
          },
        });
      } else if (tab === "event") {
        if (!eventTitle.trim() || !eventStartsAt) {
          throw new Error("Event title and date/time are required.");
        }
        await onSend("event", {
          text: "",
          event: {
            title: eventTitle.trim(),
            startsAt: new Date(eventStartsAt).toISOString(),
            location: eventLocation.trim() || undefined,
            description: eventDescription.trim() || undefined,
          },
        });
      } else if (tab === "decision") {
        if (!decisionTitle.trim() || !decisionOutcome.trim()) {
          throw new Error("Decision title and outcome are required.");
        }
        await onSend("decision", {
          text: "",
          decision: {
            title: decisionTitle.trim(),
            outcome: decisionOutcome.trim(),
            rationale: decisionRationale.trim() || undefined,
          },
        });
      } else {
        const parsedLat = Number(lat);
        const parsedLng = Number(lng);
        if (
          !Number.isFinite(parsedLat) ||
          !Number.isFinite(parsedLng) ||
          parsedLat < -90 ||
          parsedLat > 90 ||
          parsedLng < -180 ||
          parsedLng > 180
        ) {
          throw new Error(
            "Enter valid latitude (-90..90) and longitude (-180..180)."
          );
        }

        if (isLive) {
          const expiresAt = new Date(
            Date.now() + liveMinutes * 60 * 1000
          ).toISOString();
          await onSend("live_location", {
            text: "",
            liveLocation: {
              lat: parsedLat,
              lng: parsedLng,
              label: locLabel.trim() || undefined,
              expiresAt,
            },
          });
        } else {
          await onSend("location", {
            text: "",
            location: {
              lat: parsedLat,
              lng: parsedLng,
              label: locLabel.trim() || undefined,
            },
          });
        }
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send encrypted card"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-3xl border border-neutral-200/80 bg-white p-6 text-neutral-900 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">
              Encrypted Interactive Card
            </h2>
            <p className="text-xs text-neutral-400">
              All content is end-to-end encrypted inside message ciphertext.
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

        <div className="mb-4 grid grid-cols-4 gap-1 rounded-full bg-[#F5F5F7] p-1">
          {(
            [
              ["poll", "Poll"],
              ["event", "Event"],
              ["decision", "Decision"],
              ["location", "Location"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === "poll" && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">
                  Question
                </label>
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Where should we meet?"
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-neutral-600">
                  Options
                </label>
                {options.map((opt, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) =>
                        setOptions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? e.target.value : item
                          )
                        )
                      }
                      placeholder={`Option ${idx + 1}`}
                      className="flex-1 rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-1.5 text-sm text-neutral-900 focus:border-[#6E46FF] focus:bg-white focus:outline-none"
                    />
                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setOptions((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="rounded-xl border border-neutral-200 px-2.5 text-xs text-neutral-500 hover:bg-neutral-50"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {options.length < 8 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => [...prev, ""])}
                    className="text-xs font-semibold text-[#6E46FF] hover:text-[#5E35F0]"
                  >
                    + Add option
                  </button>
                )}
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5 text-xs font-medium text-neutral-700">
                <span>Allow multiple choices</span>
                <input
                  type="checkbox"
                  checked={allowMultiple}
                  onChange={(e) => setAllowMultiple(e.target.checked)}
                  className="h-4 w-4 accent-[#6E46FF]"
                />
              </label>
            </>
          )}

          {tab === "event" && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">
                  Event Title
                </label>
                <input
                  type="text"
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="Sprint Kickoff"
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">
                  Starts At
                </label>
                <input
                  type="datetime-local"
                  value={eventStartsAt}
                  onChange={(e) => setEventStartsAt(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">
                  Location (optional)
                </label>
                <input
                  type="text"
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  placeholder="Room B / Video Call"
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={eventDescription}
                  onChange={(e) => setEventDescription(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                />
              </div>
            </>
          )}

          {tab === "decision" && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">
                  Decision Title
                </label>
                <input
                  type="text"
                  value={decisionTitle}
                  onChange={(e) => setDecisionTitle(e.target.value)}
                  placeholder="Database Provider"
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">
                  Outcome
                </label>
                <input
                  type="text"
                  value={decisionOutcome}
                  onChange={(e) => setDecisionOutcome(e.target.value)}
                  placeholder="Approved: Use Neon PostgreSQL"
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">
                  Rationale (optional)
                </label>
                <textarea
                  rows={2}
                  value={decisionRationale}
                  onChange={(e) => setDecisionRationale(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                />
              </div>
            </>
          )}

          {tab === "location" && (
            <>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleUseBrowserLocation}
                  className="rounded-full bg-[#F2EEFF] px-3.5 py-1.5 text-xs font-semibold text-[#6E46FF] hover:bg-[#E4DCFF]"
                >
                  Use My Current Location
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-600">
                    Latitude
                  </label>
                  <input
                    type="text"
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    placeholder="37.7749"
                    className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-600">
                    Longitude
                  </label>
                  <input
                    type="text"
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    placeholder="-122.4194"
                    className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">
                  Label (optional)
                </label>
                <input
                  type="text"
                  value={locLabel}
                  onChange={(e) => setLocLabel(e.target.value)}
                  placeholder="Coffee Shop"
                  className="w-full rounded-xl border border-neutral-200 bg-[#F8F8FA] px-3.5 py-2 text-sm text-neutral-900"
                />
              </div>
              <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5 text-xs font-medium text-neutral-700">
                <span>Share as Live Location</span>
                <input
                  type="checkbox"
                  checked={isLive}
                  onChange={(e) => setIsLive(e.target.checked)}
                  className="h-4 w-4 accent-[#6E46FF]"
                />
              </label>
              {isLive && (
                <div className="flex items-center justify-between rounded-2xl bg-[#F5F5F7] px-3.5 py-2 text-xs text-neutral-700">
                  <span>Live duration</span>
                  <select
                    value={liveMinutes}
                    onChange={(e) => setLiveMinutes(Number(e.target.value))}
                    className="rounded-xl border border-neutral-200 bg-white px-2 py-1 text-xs text-neutral-900"
                  >
                    <option value={15}>15 minutes</option>
                    <option value={60}>1 hour</option>
                    <option value={480}>8 hours</option>
                  </select>
                </div>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-[#6E46FF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#5E35F0] disabled:opacity-50"
          >
            {submitting ? "Encrypting & Sending..." : "Send Encrypted Card"}
          </button>
        </form>
      </div>
    </div>
  );
}
