import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BCRYPT_ROUNDS = 12;

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  username: string;
}

export interface ResetTokenPayload {
  sub: string;
  otpId: string;
  email: string;
  purpose: "password_reset";
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  hash: string,
  password: string
): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

export function sha256Buffer(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function hashEmail(email: string): Buffer {
  return crypto
    .createHmac("sha256", env.OTP_SECRET)
    .update(email.trim().toLowerCase(), "utf8")
    .digest();
}

export function generateNumericOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(
  email: string,
  purpose: "register" | "password_reset",
  code: string
): Buffer {
  return crypto
    .createHmac("sha256", env.OTP_SECRET)
    .update(`${email.trim().toLowerCase()}:${purpose}:${code.trim()}`, "utf8")
    .digest();
}

export function timingSafeEqualBuffers(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashIp(ip: string | undefined): Buffer | null {
  if (!ip) return null;
  return sha256Buffer(`${env.IP_HASH_SALT}:${ip}`);
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {algorithms:["HS256"]});
  if (
    typeof decoded !== "object" ||
    decoded === null ||
    typeof decoded.sub !== "string" ||
    typeof decoded.sid !== "string" ||
    typeof decoded.username !== "string"
  ) {
    throw new Error("Invalid access token payload");
  }
  return {
    sub: decoded.sub,
    sid: decoded.sid,
    username: decoded.username,
  };
}

export function signResetToken(
  payload: Omit<ResetTokenPayload, "purpose">
): string {
  return jwt.sign(
    { ...payload, purpose: "password_reset" },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "10m" }
  );
}

export function verifyResetToken(token: string): ResetTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {algorithms:["HS256"]});
  if (
    typeof decoded !== "object" ||
    decoded === null ||
    decoded.purpose !== "password_reset" ||
    typeof decoded.sub !== "string" ||
    typeof decoded.otpId !== "string" ||
    typeof decoded.email !== "string"
  ) {
    throw new Error("Invalid reset token");
  }
  return {
    sub: decoded.sub,
    otpId: decoded.otpId,
    email: decoded.email,
    purpose: "password_reset",
  };
}

export function createRefreshToken(userId: string): {
  token: string;
  hash: Buffer;
} {
  const secret = crypto.randomBytes(32).toString("hex");
  const token = `${userId}.${secret}`;
  return {
    token,
    hash: sha256Buffer(token),
  };
}

export function parseRefreshToken(
  token: string | undefined
): { userId: string; hash: Buffer } | null {
  if (!token) return null;
  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0) return null;

  const userId = token.slice(0, dotIndex);
  const secret = token.slice(dotIndex + 1);
  if (!UUID_REGEX.test(userId) || secret.length < 32) {
    return null;
  }

  return {
    userId,
    hash: sha256Buffer(token),
  };
}
