export const AUTH_STICKERS = {
  login: "/auth/Login.svg",
  register: "/auth/Create-account.svg",
  reset: "/auth/Reset-password.svg",
  verify: "/auth/Verify-password.svg",
} as const;

export type AuthVisualVariant = keyof typeof AUTH_STICKERS;
