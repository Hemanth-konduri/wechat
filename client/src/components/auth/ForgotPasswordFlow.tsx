import { FormEvent, useEffect, useState } from "react";
import type { AppRoute } from "../../hooks/useAppRoute";
import {
  ApiError,
  resetPasswordWithToken,
  startForgotPassword,
  verifyForgotPasswordOtp,
} from "../../lib/api";
import { BrandMark } from "./BrandMark";
import { OtpInput } from "./OtpInput";
import { PasswordInput } from "./PasswordInput";
import {
  evaluatePassword,
  PasswordStrengthMeter,
} from "./PasswordStrengthMeter";

interface ForgotPasswordFlowProps {
  onNavigate: (route: AppRoute) => void;
}

export function ForgotPasswordFlow({ onNavigate }: ForgotPasswordFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step !== 4) return;
    const timer = window.setTimeout(() => {
      onNavigate("/login");
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [step, onNavigate]);

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const normalized = email.trim().toLowerCase();
    if (!normalized) return;

    setError(null);
    setSubmitting(true);
    try {
      const res = await startForgotPassword(normalized);
      setEmail(res.email);
      setOtp("");
      setCooldown(res.cooldownSeconds);
      setStep(2);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to send password reset code."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await startForgotPassword(email.trim().toLowerCase());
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

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || otp.length !== 6) return;

    setError(null);
    setSubmitting(true);
    try {
      const res = await verifyForgotPasswordOtp({
        email: email.trim().toLowerCase(),
        otp,
      });
      setResetToken(res.resetToken);
      setStep(3);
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

  const passwordEval = evaluatePassword(newPassword);
  const canReset =
    passwordEval.isStrongEnough &&
    confirmPassword.length > 0 &&
    newPassword === confirmPassword;

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || !canReset) return;

    setError(null);
    setSubmitting(true);
    try {
      await resetPasswordWithToken({
        resetToken,
        newPassword,
      });
      setStep(4);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to reset password. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col">
      <div className="mb-8 flex justify-center">
        <BrandMark />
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
          key="fp-step-1"
          onSubmit={handleRequestOtp}
          className="auth-step-enter space-y-6"
          noValidate
        >
          <div className="text-center">
            <h1 className="text-[28px] font-bold tracking-tight text-neutral-950 sm:text-[32px]">
              Forgot Password?
            </h1>
            <p className="mt-1.5 text-xs text-neutral-400 sm:text-[13px]">
              Enter your registered email to receive a reset code
            </p>
          </div>

          <div>
            <label
              htmlFor="fp-email"
              className="block text-[11px] font-medium text-neutral-500"
            >
              Email
            </label>
            <input
              id="fp-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="hello.alex@gmail.com"
              autoComplete="email"
              autoFocus
              required
              className="w-full border-0 border-b border-neutral-300 bg-transparent py-2.5 text-base text-neutral-900 placeholder-neutral-400 transition-colors duration-200 focus:border-[#161618] focus:outline-none sm:text-[15px] motion-reduce:transition-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !email.trim()}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#161618] px-6 py-3.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#27272a] focus:outline-none focus:ring-4 focus:ring-neutral-900/15 disabled:cursor-not-allowed disabled:opacity-35 motion-reduce:transition-none"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Sending code...
              </>
            ) : (
              "Send Reset Code"
            )}
          </button>
        </form>
      )}

      {step === 2 && (
        <form
          key="fp-step-2"
          onSubmit={handleVerifyOtp}
          className="auth-step-enter space-y-6"
          noValidate
        >
          <div className="text-center">
            <h1 className="text-[28px] font-bold tracking-tight text-neutral-950 sm:text-[32px]">
              Verify Code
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
              "Verify Code"
            )}
          </button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              disabled={cooldown > 0 || submitting}
              onClick={() => void handleResend()}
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
                setStep(1);
              }}
              className="font-medium text-neutral-400 transition-colors hover:text-neutral-900"
            >
              Change email
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form
          key="fp-step-3"
          onSubmit={handleResetPassword}
          className="auth-step-enter space-y-6"
          noValidate
        >
          <div className="text-center">
            <h1 className="text-[28px] font-bold tracking-tight text-neutral-950 sm:text-[32px]">
              New Password
            </h1>
            <p className="mt-1.5 text-xs text-neutral-400 sm:text-[13px]">
              Create a strong new password below
            </p>
          </div>

          <div className="space-y-5">
            <div>
              <label
                htmlFor="fp-new-password"
                className="block text-[11px] font-medium text-neutral-500"
              >
                New Password
              </label>
              <PasswordInput
                id="fp-new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                autoFocus
                required
              />
              <PasswordStrengthMeter password={newPassword} />
            </div>

            <div>
              <label
                htmlFor="fp-confirm-password"
                className="block text-[11px] font-medium text-neutral-500"
              >
                Confirm New Password
              </label>
              <PasswordInput
                id="fp-confirm-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                hasError={
                  confirmPassword.length > 0 && newPassword !== confirmPassword
                }
                required
              />
              {confirmPassword.length > 0 && newPassword !== confirmPassword && (
                <p className="mt-1.5 text-xs text-rose-600">
                  Passwords do not match
                </p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !canReset}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#161618] px-6 py-3.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#27272a] focus:outline-none focus:ring-4 focus:ring-neutral-900/15 disabled:cursor-not-allowed disabled:opacity-35 motion-reduce:transition-none"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Updating...
              </>
            ) : (
              "Reset Password"
            )}
          </button>
        </form>
      )}

      {step === 4 && (
        <div className="auth-step-enter flex flex-col items-center space-y-4 text-center">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-neutral-950">
              Password Updated
            </h1>
            <p className="mt-1.5 text-xs text-neutral-400">
              Redirecting you to Log in...
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("/login")}
            className="mt-2 rounded-full bg-[#161618] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#27272a]"
          >
            Go to Log In
          </button>
        </div>
      )}

      {step !== 4 && (
        <p className="mt-10 text-center text-xs text-neutral-400">
          Remembered your password?{" "}
          <button
            type="button"
            onClick={() => onNavigate("/login")}
            className="font-semibold text-neutral-900 transition-colors hover:text-neutral-600"
          >
            Log In
          </button>
        </p>
      )}
    </div>
  );
}
