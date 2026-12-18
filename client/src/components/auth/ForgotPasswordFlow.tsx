import { FormEvent, useEffect, useState } from "react";
import type { AppRoute } from "../../hooks/useAppRoute";
import {
  ApiError,
  resetPasswordWithToken,
  startForgotPassword,
  verifyForgotPasswordOtp,
} from "../../lib/api";
import { AuthLayout } from "./AuthLayout";
import { OtpInput } from "./OtpInput";
import { PasswordInput } from "./PasswordInput";
import {
  evaluatePassword,
  PasswordStrengthMeter,
} from "./PasswordStrengthMeter";

interface ForgotPasswordFlowProps {
  onNavigate: (route: AppRoute) => void;
}

export function ForgotPasswordFlow({
  onNavigate,
}: ForgotPasswordFlowProps) {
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
      onNavigate("/auth/login");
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
    <AuthLayout variant={step === 2 ? "verify" : "reset"} step={step < 4 ? step : undefined}>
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
          className="auth-step-enter"
          noValidate
        >
          <div className="auth-heading">
            <h1 id="auth-title">Forgot your password?</h1>
            <p className="auth-subtitle">
              Enter your account email and we’ll send a reset code.
            </p>
          </div>

          <div>
            <label htmlFor="fp-email" className="auth-label">
              Email
            </label>
            <input
              id="fp-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="email"
              autoFocus
              required
              className="auth-input"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !email.trim()}
            className="auth-primary"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Sending code...
              </>
            ) : (
              "Send reset code"
            )}
          </button>
        </form>
      )}

      {step === 2 && (
        <form
          key="fp-step-2"
          onSubmit={handleVerifyOtp}
          className="auth-step-enter"
          noValidate
        >
          <div className="auth-heading">
            <h1 id="auth-title">Check your email</h1>
            <p className="auth-subtitle">
              If an account exists, enter the six-digit code sent to{" "}
              <span className="auth-link">{email}</span>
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
            className="auth-primary"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Verifying...
              </>
            ) : (
              "Verify code"
            )}
          </button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              disabled={cooldown > 0 || submitting}
              onClick={() => void handleResend()}
              className="auth-link"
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
              className="auth-link"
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
          className="auth-step-enter"
          noValidate
        >
          <div className="auth-heading">
            <h1 id="auth-title">Choose a new password</h1>
            <p className="auth-subtitle">
              Use a password you haven’t used before.
            </p>
          </div>

          <div className="auth-fields">
            <div>
              <label htmlFor="fp-new-password" className="auth-label">
                New password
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
              <label htmlFor="fp-confirm-password" className="auth-label">
                Confirm new password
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
            className="auth-primary"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Updating...
              </>
            ) : (
              "Reset password"
            )}
          </button>
        </form>
      )}

      {step === 4 && (
        <div className="auth-step-enter flex flex-col items-center space-y-4 text-center">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-[#26756B]">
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
            <h1 id="auth-title">Password updated</h1>
            <p className="auth-subtitle">
              Taking you back to the login page…
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("/auth/login")}
            className="auth-primary"
          >
            Back to login
          </button>
        </div>
      )}

      {step !== 4 && (
        <p className="auth-footer">
          Remembered your password?{" "}
          <button
            type="button"
            onClick={() => onNavigate("/auth/login")}
            className="auth-link"
          >
            Log in
          </button>
        </p>
      )}
    </AuthLayout>
  );
}
