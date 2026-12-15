import { FormEvent, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import type { AppRoute } from "../../hooks/useAppRoute";
import { ApiError } from "../../lib/api";
import { BrandMark } from "./BrandMark";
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
    <div className="auth-step-enter flex flex-col">
      <div className="mb-8 flex flex-col items-center text-center">
        <BrandMark />
        <h1 className="mt-5 text-[28px] font-bold tracking-tight text-neutral-950 sm:text-[32px]">
          Welcome Back!
        </h1>
        <p className="mt-1.5 text-xs text-neutral-400 sm:text-[13px]">
          Enter Your Details Below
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

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <div>
          <label
            htmlFor="login-identifier"
            className="block text-[11px] font-medium text-neutral-500"
          >
            Email or Username
          </label>
          <input
            id="login-identifier"
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="hello.alex@gmail.com"
            autoComplete="username"
            autoFocus
            required
            className="w-full border-0 border-b border-neutral-300 bg-transparent py-2.5 text-base text-neutral-900 placeholder-neutral-400 transition-colors duration-200 focus:border-[#161618] focus:outline-none sm:text-[15px] motion-reduce:transition-none"
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-[11px] font-medium text-neutral-500"
          >
            Password
          </label>
          <PasswordInput
            id="login-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
            required
          />
        </div>

        <div className="flex items-center justify-end pt-0.5">
          <button
            type="button"
            onClick={() => onNavigate("/forgot-password")}
            className="text-xs font-medium text-neutral-400 transition-colors hover:text-neutral-900"
          >
            Forgot password?
          </button>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#161618] px-6 py-3.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#27272a] focus:outline-none focus:ring-4 focus:ring-neutral-900/15 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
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

      <p className="mt-10 text-center text-xs text-neutral-400">
        Don&apos;t have an account?{" "}
        <button
          type="button"
          onClick={() => onNavigate("/register")}
          className="font-semibold text-neutral-900 transition-colors hover:text-neutral-600"
        >
          Sign Up
        </button>
      </p>
    </div>
  );
}
