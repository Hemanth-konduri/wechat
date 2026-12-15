import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db } from "../db";
import { emailOtps } from "../db/schema";
import {
  generateNumericOtp,
  hashEmail,
  hashOtp,
  timingSafeEqualBuffers,
} from "../utils/crypto";

export const OTP_TTL_MS = 5 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_SENDS_PER_15M = 5;
const WINDOW_15M_MS = 15 * 60 * 1000;

export type OtpPurpose = "register" | "password_reset";

export class OtpError extends Error {
  statusCode: number;
  retryAfterSeconds?: number;
  constructor(
    message: string,
    statusCode = 400,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.statusCode = statusCode;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function issueEmailOtp(params: {
  email: string;
  purpose: OtpPurpose;
  payload?: Record<string, unknown>;
}): Promise<{
  id: string;
  code: string;
  expiresAt: Date;
  cooldownSeconds: number;
}> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const emailHash = hashEmail(normalizedEmail);
  const now = new Date();
  const windowStart = new Date(now.getTime() - WINDOW_15M_MS);

  const recentRows = await db
    .select({
      id: emailOtps.id,
      createdAt: emailOtps.createdAt,
      invalidatedAt: emailOtps.invalidatedAt,
    })
    .from(emailOtps)
    .where(
      and(
        eq(emailOtps.emailHash, emailHash),
        eq(emailOtps.purpose, params.purpose),
        gt(emailOtps.createdAt, windowStart)
      )
    )
    .orderBy(desc(emailOtps.createdAt));

  const latest = recentRows[0];
  if (latest && latest.invalidatedAt === null) {
    const elapsedMs = now.getTime() - latest.createdAt.getTime();
    if (elapsedMs < RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000)
      );
      throw new OtpError(
        `Please wait ${retryAfterSeconds}s before requesting another code.`,
        429,
        retryAfterSeconds
      );
    }
  }

  const activeWindowCount = recentRows.filter(
    (r) => r.invalidatedAt === null || now.getTime() - r.createdAt.getTime() < WINDOW_15M_MS
  ).length;
  if (activeWindowCount >= MAX_SENDS_PER_15M) {
    throw new OtpError(
      "Too many verification emails requested. Please try again in 15 minutes.",
      429,
      900
    );
  }

  const code = generateNumericOtp();
  const otpHash = hashOtp(normalizedEmail, params.purpose, code);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  const created = await db.transaction(async (tx) => {
    await tx
      .update(emailOtps)
      .set({ invalidatedAt: now })
      .where(
        and(
          eq(emailOtps.emailHash, emailHash),
          eq(emailOtps.purpose, params.purpose),
          isNull(emailOtps.usedAt),
          isNull(emailOtps.invalidatedAt)
        )
      );

    const [row] = await tx
      .insert(emailOtps)
      .values({
        email: normalizedEmail,
        emailHash,
        purpose: params.purpose,
        otpHash,
        payload: params.payload ?? null,
        expiresAt,
      })
      .returning();

    return row;
  });

  return {
    id: created.id,
    code,
    expiresAt,
    cooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
  };
}

export async function invalidateOtpById(otpId: string): Promise<void> {
  await db
    .update(emailOtps)
    .set({ invalidatedAt: new Date() })
    .where(eq(emailOtps.id, otpId));
}

export async function getLatestPendingRegisterPayload(
  email: string
): Promise<Record<string, unknown> | null> {
  const emailHash = hashEmail(email);
  const [row] = await db
    .select({ payload: emailOtps.payload })
    .from(emailOtps)
    .where(
      and(
        eq(emailOtps.emailHash, emailHash),
        eq(emailOtps.purpose, "register"),
        isNull(emailOtps.usedAt)
      )
    )
    .orderBy(desc(emailOtps.createdAt))
    .limit(1);

  return row?.payload ?? null;
}

export async function verifyEmailOtp(params: {
  email: string;
  purpose: OtpPurpose;
  code: string;
}): Promise<typeof emailOtps.$inferSelect> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const normalizedCode = params.code.trim();
  const emailHash = hashEmail(normalizedEmail);
  const now = new Date();

  const [latest] = await db
    .select()
    .from(emailOtps)
    .where(
      and(
        eq(emailOtps.emailHash, emailHash),
        eq(emailOtps.purpose, params.purpose),
        isNull(emailOtps.usedAt),
        isNull(emailOtps.invalidatedAt)
      )
    )
    .orderBy(desc(emailOtps.createdAt))
    .limit(1);

  if (!latest) {
    throw new OtpError(
      "No active verification code found. Please request a new code.",
      400
    );
  }

  if (latest.expiresAt.getTime() <= now.getTime()) {
    await db
      .update(emailOtps)
      .set({ invalidatedAt: now })
      .where(eq(emailOtps.id, latest.id));
    throw new OtpError(
      "Verification code has expired. Please request a new code.",
      400
    );
  }

  if (latest.attempts >= latest.maxAttempts) {
    await db
      .update(emailOtps)
      .set({ invalidatedAt: now })
      .where(eq(emailOtps.id, latest.id));
    throw new OtpError(
      "Too many incorrect attempts. Please request a new verification code.",
      429
    );
  }

  const candidateHash = hashOtp(
    normalizedEmail,
    params.purpose,
    normalizedCode
  );
  const matches = timingSafeEqualBuffers(candidateHash, latest.otpHash);

  if (!matches) {
    const nextAttempts = latest.attempts + 1;
    const exhausted = nextAttempts >= latest.maxAttempts;
    await db
      .update(emailOtps)
      .set({
        attempts: nextAttempts,
        invalidatedAt: exhausted ? now : null,
      })
      .where(eq(emailOtps.id, latest.id));

    const remaining = Math.max(0, latest.maxAttempts - nextAttempts);
    throw new OtpError(
      exhausted
        ? "Too many incorrect attempts. Please request a new code."
        : `Incorrect verification code. ${remaining} ${remaining === 1 ? "attempt" : "attempts"} remaining.`,
      exhausted ? 429 : 400
    );
  }

  const [consumed] = await db
    .update(emailOtps)
    .set({ usedAt: now })
    .where(
      and(
        eq(emailOtps.id, latest.id),
        isNull(emailOtps.usedAt),
        isNull(emailOtps.invalidatedAt)
      )
    )
    .returning();

  if (!consumed) {
    throw new OtpError(
      "Verification code has already been used. Please request a new code.",
      400
    );
  }

  return consumed;
}
