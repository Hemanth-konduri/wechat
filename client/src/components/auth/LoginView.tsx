import { FormEvent, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import type { AppRoute } from "../../hooks/useAppRoute";
import { ApiError } from "../../lib/api";
import { AuthLayout } from "./AuthLayout";
import { PasswordInput } from "./PasswordInput";

interface LoginViewProps {
  onNavigate: (route: AppRoute) => void;
}

export function LoginView({ onNavigate }: LoginViewProps) {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      setError("Enter your email or username and password.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await login(trimmed, password);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to sign in. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout variant="login">
      <div className="auth-heading">
        <h1 id="auth-title">Welcome back!</h1>
        <p className="auth-subtitle">
          Log in to pick up where you left off.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-2xl bg-rose-50 px-4 py-2.5 text-center text-xs font-medium text-rose-600"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-step-enter" noValidate>
        <div>
          <label htmlFor="login-identifier" className="auth-label">
            Email or username
          </label>
          <input
            id="login-identifier"
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="name@example.com"
            autoComplete="username"
            autoFocus
            required
            className="auth-input"
          />
        </div>

        <div>
          <div className="auth-label-row">
            <label htmlFor="login-password">Password</label>
            <button type="button" onClick={() => onNavigate("/auth/forgot-password")}>
              Forgot password?
            </button>
          </div>
          <PasswordInput
            id="login-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
            required
          />
        </div>


        <button
          type="submit"
          disabled={submitting}
          className="auth-primary"
        >
          {submitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              Signing in...
            </>
          ) : (
            "Log in"
          )}
        </button>
      </form>

      <p className="auth-footer">
        Don&apos;t have an account?{" "}
        <button
          type="button"
          onClick={() => onNavigate("/auth/register")}
          className="auth-link"
        >
          Create account
        </button>
      </p>
    </AuthLayout>
  );
}
