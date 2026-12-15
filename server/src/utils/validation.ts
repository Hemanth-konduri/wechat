import { z } from "zod";

export const USERNAME_REGEX = /^[a-z0-9._]{3,24}$/;

export function validateUsernameFormat(raw: string): {
  normalized: string;
  valid: boolean;
  reason?: string;
} {
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 24) {
    return {
      normalized,
      valid: false,
      reason: "Username must be 3 to 24 characters",
    };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      normalized,
      valid: false,
      reason: "Use only letters, numbers, underscores, and periods",
    };
  }
  if (normalized.startsWith(".") || normalized.endsWith(".")) {
    return {
      normalized,
      valid: false,
      reason: "Username cannot start or end with a period",
    };
  }
  if (normalized.includes("..")) {
    return {
      normalized,
      valid: false,
      reason: "Username cannot contain consecutive periods",
    };
  }
  return { normalized, valid: true };
}

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((val, ctx) => {
    const check = validateUsernameFormat(val);
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: check.reason || "Invalid username",
      });
    }
  });

export const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be 128 characters or fewer")
  .refine((val) => /[a-z]/.test(val), "Include at least one lowercase letter")
  .refine((val) => /[A-Z]/.test(val), "Include at least one uppercase letter")
  .refine((val) => /[0-9]/.test(val), "Include at least one number");
