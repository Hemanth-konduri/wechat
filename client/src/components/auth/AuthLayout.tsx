import type { ReactNode } from "react";
import { Heart, KeyRound, Mail, MessageCircleMore, UserPlus } from "lucide-react";
import { AUTH_STICKERS, type AuthVisualVariant } from "../../config/authMedia";
import { BrandMark } from "./BrandMark";
import "./auth.css";

const symbols = {
  login: MessageCircleMore,
  register: UserPlus,
  reset: KeyRound,
  verify: Mail,
};

interface AuthLayoutProps {
  variant: AuthVisualVariant;
  step?: number;
  children: ReactNode;
}

export function AuthLayout({ variant, step, children }: AuthLayoutProps) {
  const SymbolIcon = symbols[variant];
  return (
    <main className="auth-page">
      <div className="auth-scene">
        <BrandMark />
        <div className="auth-content">
          <div className="auth-art" aria-hidden="true">
            <svg className="auth-clouds" viewBox="0 0 500 300" fill="white">
              <path d="M18 88q0-23 24-21c4-36 59-42 68 1q29-4 31 20Z" />
              <path d="M355 172q0-17 21-17c6-38 52-34 59-6q29-9 34 23Z" />
            </svg>
            <div className="auth-figure">
              <span className="auth-heart"><Heart size={25} fill="currentColor" /></span>
              <span className="auth-bubble"><SymbolIcon size={32} /></span>
              <img key={variant} className="auth-step-enter" src={AUTH_STICKERS[variant]} alt="" />
            </div>
          </div>
          <section className="auth-card" aria-labelledby="auth-title">
            {step && (
              <div className="auth-progress" aria-label={`Step ${step} of 3`} role="group">
                <span>Step {step} of 3</span>
                {[1, 2, 3].map((n) => (
                  <i key={n} data-complete={n <= step} />
                ))}
              </div>
            )}
            {children}
          </section>
        </div>
      </div>
    </main>
  );
}
