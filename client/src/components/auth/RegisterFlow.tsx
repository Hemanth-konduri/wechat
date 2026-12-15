import { FormEvent, useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import type { AppRoute } from "../../hooks/useAppRoute";
import {
  ApiError,
  checkEmailAvailability,
  checkUsernameAvailability,
  resendRegistrationOtp,
  startRegistration,
} from "../../lib/api";
import { BrandMark } from "./BrandMark";
import { OtpInput } from "./OtpInput";
import { PasswordInput } from "./PasswordInput";
import {
  evaluatePassword,
  PasswordStrengthMeter,
} from "./PasswordStrengthMeter";

interface RegisterFlowProps {
  onNavigate: (route: AppRoute) => void;
}

type UsernameStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "available" }
  | { state: "unavailable"; reason: string };

type EmailStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "available" }
  | { state: "unavailable"; reason: string };

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterFlow({ onNavigate }: RegisterFlowProps) {
  const { completeRegistration } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>({
    state: "idle",
  });
  const usernameSeqRef = useRef(0);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [emailStatus, setEmailStatus] = useState<EmailStatus>({ state: "idle" });
  const emailSeqRef = useRef(0);

  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const trimmed = username.trim().toLowerCase();
    if (!trimmed) {
      setUsernameStatus({ state: "idle" });
      return;
    }

    const seq = ++usernameSeqRef.current;
    setUsernameStatus({ state: "checking" });

    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(trimmed);
        if (seq !== usernameSeqRef.current) return;
        if (res.valid && res.available) {
          setUsernameStatus({ state: "available" });
        } else {
          setUsernameStatus({
            state: "unavailable",
            reason: res.reason || "Username is unavailable",
          });
        }
      } catch {
        if (seq !== usernameSeqRef.current) return;
        setUsernameStatus({
          state: "unavailable",
          reason: "Unable to verify username right now",
        });
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [username]);

  useEffect(() => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setEmailStatus({ state: "idle" });
      return;
    }
    if (!EMAIL_FORMAT_REGEX.test(trimmed)) {
      setEmailStatus({
        state: "unavailable",
        reason: "Enter a valid email address",
      });
      return;
    }

    const seq = ++emailSeqRef.current;
    setEmailStatus({ state: "checking" });

    const timer = window.setTimeout(async () => {
      try {
        const res = await checkEmailAvailability(trimmed);
        if (seq !== emailSeqRef.current) return;
        if (res.valid && res.available) {
          setEmailStatus({ state: "available" });
        } else {
          setEmailStatus({
            state: "unavailable",
            reason: res.reason || "Email address is already registered",
          });
        }
      } catch {
        if (seq !== emailSeqRef.current) return;
        setEmailStatus({ state: "idle" });
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const trimmedDisplayName = displayName.trim();
  const isStep1Valid =
    usernameStatus.state === "available" &&
    trimmedDisplayName.length >= 1 &&
    trimmedDisplayName.length <= 50;

  const passwordEval = evaluatePassword(password);
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;
  const isEmailFormatValid = EMAIL_FORMAT_REGEX.test(email.trim().toLowerCase());
  const isStep2Valid =
    isEmailFormatValid &&
    emailStatus.state !== "unavailable" &&
    emailStatus.state !== "checking" &&
    passwordEval.isStrongEnough &&
    passwordsMatch;

  const handleStep1Submit = (e: FormEvent) => {
    e.preventDefault();
    if (!isStep1Valid) return;
    setError(null);
    setStep(2);
  };

  const handleStep2Submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || !isStep2Valid) return;

    setError(null);
    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await startRegistration({
        username: username.trim().toLowerCase(),
        displayName: trimmedDisplayName,
        email: normalizedEmail,
        password,
      });
      setEmail(res.email);
      setOtp("");
      setCooldown(res.cooldownSeconds);
      setStep(3);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to send verification code. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || otp.length !== 6) return;

    setError(null);
    setSubmitting(true);
    try {
      await completeRegistration(email.trim().toLowerCase(), otp);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Verification failed. Please check the code and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await resendRegistrationOtp(email.trim().toLowerCase());
      setOtp("");
      setCooldown(res.cooldownSeconds);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to resend verification code."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col">
      <div className="mb-7 flex flex-col items-center text-center">
        <BrandMark />

        <div className="mt-5 flex items-center gap-1.5" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`h-1 rounded-full transition-all duration-300 motion-reduce:transition-none ${
                idx === step
                  ? "w-7 bg-[#161618]"
                  : idx < step
                    ? "w-4 bg-[#161618]/50"
                    : "w-4 bg-neutral-200"
              }`}
            />
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-2xl bg-rose-50 px-4 py-2.5 text-center text-xs font-medium text-rose-600"
        >
          {error}
        </div>
      )}

      {step === 1 && (
        <form
          key="reg-step-1"
          onSubmit={handleStep1Submit}
          className="auth-step-enter space-y-6"
          noValidate
        >
          <div className="text-center">
            <h1 className="text-[28px] font-bold tracking-tight text-neutral-950 sm:text-[32px]">
              Create Identity
            </h1>
            <p className="mt-1.5 text-xs text-neutral-400 sm:text-[13px]">
              Choose your unique username and display name
            </p>
          </div>

          <div className="space-y-5">
            <div>
              <label
                htmlFor="reg-username"
                className="block text-[11px] font-medium text-neutral-500"
              >
                Username
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center text-base text-neutral-400 sm:text-[15px]">
                  @
                </span>
                <input
                  id="reg-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="alex.99"
                  autoComplete="username"
                  autoFocus
                  maxLength={24}
                  className={`w-full border-0 border-b bg-transparent py-2.5 pl-5 pr-8 text-base text-neutral-900 placeholder-neutral-400 transition-colors duration-200 focus:outline-none sm:text-[15px] motion-reduce:transition-none ${
                    usernameStatus.state === "unavailable"
                      ? "border-rose-400 focus:border-rose-600"
                      : usernameStatus.state === "available"
                        ? "border-emerald-500 focus:border-emerald-600"
                        : "border-neutral-300 focus:border-[#161618]"
                  }`}
                />
                <div className="absolute inset-y-0 right-0 flex items-center">
                  {usernameStatus.state === "checking" && (
                    <span
                      aria-label="Checking username"
                      className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-800"
                    />
                  )}
                  {usernameStatus.state === "available" && (
                    <svg
                      width="17"
                      height="17"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-emerald-600"
                      aria-label="Username available"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </div>
              </div>
              {usernameStatus.state === "unavailable" ? (
                <p className="mt-1.5 text-xs text-rose-600">
                  {usernameStatus.reason}
                </p>
              ) : usernameStatus.state === "available" ? (
                <p className="mt-1.5 text-xs text-emerald-600">
                  Username is available
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] text-neutral-400">
                  Letters, numbers, underscores, and periods (3–24 chars)
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-display-name"
                className="block text-[11px] font-medium text-neutral-500"
              >
                Display Name
              </label>
              <input
                id="reg-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Alex Morgan"
                autoComplete="name"
                maxLength={50}
                required
                className="w-full border-0 border-b border-neutral-300 bg-transparent py-2.5 text-base text-neutral-900 placeholder-neutral-400 transition-colors duration-200 focus:border-[#161618] focus:outline-none sm:text-[15px] motion-reduce:transition-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!isStep1Valid}
            className="min-h-[46px] w-full rounded-full bg-[#161618] px-6 py-3.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#27272a] focus:outline-none focus:ring-4 focus:ring-neutral-900/15 disabled:cursor-not-allowed disabled:opacity-35 motion-reduce:transition-none"
          >
            Continue
          </button>
        </form>
      )}

      {step === 2 && (
        <form
          key="reg-step-2"
          onSubmit={handleStep2Submit}
          className="auth-step-enter space-y-6"
          noValidate
        >
          <div className="text-center">
            <h1 className="text-[28px] font-bold tracking-tight text-neutral-950 sm:text-[32px]">
              Credentials
            </h1>
            <p className="mt-1.5 text-xs text-neutral-400 sm:text-[13px]">
              Enter your email and set a strong password
            </p>
          </div>

          <div className="space-y-5">
            <div>
              <label
                htmlFor="reg-email"
                className="block text-[11px] font-medium text-neutral-500"
              >
                Email
              </label>
              <div className="relative">
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="hello.alex@gmail.com"
                  autoComplete="email"
                  autoFocus
                  required
                  className={`w-full border-0 border-b bg-transparent py-2.5 pr-8 text-base text-neutral-900 placeholder-neutral-400 transition-colors duration-200 focus:outline-none sm:text-[15px] motion-reduce:transition-none ${
                    emailStatus.state === "unavailable"
                      ? "border-rose-400 focus:border-rose-600"
                      : "border-neutral-300 focus:border-[#161618]"
                  }`}
                />
                {emailStatus.state === "checking" && (
                  <span className="absolute right-0 top-3 h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-800" />
                )}
              </div>
              {emailStatus.state === "unavailable" && (
                <p className="mt-1.5 text-xs text-rose-600">
                  {emailStatus.reason}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="block text-[11px] font-medium text-neutral-500"
              >
                Password
              </label>
              <PasswordInput
                id="reg-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                required
              />
              <PasswordStrengthMeter password={password} />
            </div>

            <div>
              <label
                htmlFor="reg-confirm-password"
                className="block text-[11px] font-medium text-neutral-500"
              >
                Confirm Password
              </label>
              <PasswordInput
                id="reg-confirm-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                hasError={
                  confirmPassword.length > 0 && password !== confirmPassword
                }
                required
              />
              {confirmPassword.length > 0 && password !== confirmPassword && (
                <p className="mt-1.5 text-xs text-rose-600">
                  Passwords do not match
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={!isStep2Valid || submitting}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#161618] px-6 py-3.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#27272a] focus:outline-none focus:ring-4 focus:ring-neutral-900/15 disabled:cursor-not-allowed disabled:opacity-35 motion-reduce:transition-none"
            >
              {submitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Sending code...
                </>
              ) : (
                "Continue"
              )}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setError(null);
                setStep(1);
              }}
              className="flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#f5f5f7] px-6 py-3 text-xs font-semibold text-neutral-700 transition-colors hover:bg-[#ebebf0]"
            >
              Back
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form
          key="reg-step-3"
          onSubmit={handleVerifyOtp}
          className="auth-step-enter space-y-6"
          noValidate
        >
          <div className="text-center">
            <h1 className="text-[28px] font-bold tracking-tight text-neutral-950 sm:text-[32px]">
              Verify Email
            </h1>
            <p className="mt-1.5 text-xs text-neutral-400 sm:text-[13px]">
              Code sent to{" "}
              <span className="font-medium text-neutral-700">{email}</span>
            </p>
          </div>

          <OtpInput
            value={otp}
            onChange={(next) => {
              setOtp(next);
              if (error) setError(null);
            }}
            disabled={submitting}
            hasError={Boolean(error)}
          />

          <button
            type="submit"
            disabled={submitting || otp.length !== 6}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#161618] px-6 py-3.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#27272a] focus:outline-none focus:ring-4 focus:ring-neutral-900/15 disabled:cursor-not-allowed disabled:opacity-35 motion-reduce:transition-none"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Verifying...
              </>
            ) : (
              "Verify Email"
            )}
          </button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              disabled={cooldown > 0 || submitting}
              onClick={() => void handleResendOtp()}
              className="font-semibold text-neutral-900 transition-colors hover:text-neutral-600 disabled:cursor-not-allowed disabled:text-neutral-400"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setError(null);
                setOtp("");
                setStep(2);
              }}
              className="font-medium text-neutral-400 transition-colors hover:text-neutral-900"
            >
              Change email
            </button>
          </div>
        </form>
      )}

      <p className="mt-10 text-center text-xs text-neutral-400">
        Already have an account?{" "}
        <button
          type="button"
          onClick={() => onNavigate("/login")}
          className="font-semibold text-neutral-900 transition-colors hover:text-neutral-600"
        >
          Log In
        </button>
      </p>
    </div>
  );
}
