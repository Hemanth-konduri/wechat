import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const nodeEnv = process.env.NODE_ENV || "development";
const jwtAccessSecret =
  process.env.JWT_ACCESS_SECRET || "dev-only-jwt-access-secret-change-me";
const ipHashSalt =
  process.env.IP_HASH_SALT || "dev-only-ip-hash-salt-change-me";
const otpSecret =
  process.env.OTP_SECRET || "dev-only-otp-hmac-secret-change-me";

if (nodeEnv === "production" && !process.env.JWT_ACCESS_SECRET) {
  throw new Error("JWT_ACCESS_SECRET must be set in production");
}
if (nodeEnv === "production" && !process.env.OTP_SECRET) {
  throw new Error("OTP_SECRET must be set in production");
}

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  // HTTP and Socket.IO must match the browser's serialized Origin (no path or trailing slash).
  CLIENT_URL: new URL(process.env.CLIENT_URL || "http://localhost:5173").origin,
  NODE_ENV: nodeEnv,
  DATABASE_URL: process.env.DATABASE_URL || "",
  DATABASE_ADMIN_URL: process.env.DATABASE_ADMIN_URL || "",
  JWT_ACCESS_SECRET: jwtAccessSecret,
  IP_HASH_SALT: ipHashSalt,
  OTP_SECRET: otpSecret,
  ACCESS_TOKEN_EXPIRES_IN: process.env.ACCESS_TOKEN_EXPIRES_IN || "15m",
  REFRESH_TOKEN_EXPIRES_DAYS:
    Number(process.env.REFRESH_TOKEN_EXPIRES_DAYS) || 30,
  COOKIE_SECURE: nodeEnv === "production",
  MEDIA_STORAGE_DIR: path.resolve(
    process.cwd(),
    process.env.MEDIA_STORAGE_DIR || "./uploads"
  ),
  PRIVACY_EMAIL: process.env.PRIVACY_EMAIL || "kondurihemanth62@gmail.com",
  BREVO_API_KEY: process.env.BREVO_API_KEY?.trim() || "",
  BREVO_FROM: process.env.BREVO_FROM?.trim() || "",
  RESEND_API_KEY: process.env.RESEND_API_KEY?.trim() || "",
  RESEND_FROM: process.env.RESEND_FROM?.trim() || "",
  SMTP_HOST: process.env.SMTP_HOST || "smtp.gmail.com",
  SMTP_PORT: Number(process.env.SMTP_PORT) || 465,
  SMTP_SECURE: process.env.SMTP_SECURE !== "false",
  SMTP_USER: process.env.SMTP_USER || "",
  SMTP_PASS: process.env.SMTP_PASS || "",
  SMTP_FROM: process.env.SMTP_FROM || "",
};

// Only bundled mobile origins and the configured web client may send credentialed requests.
export const clientOrigins = [env.CLIENT_URL, "https://localhost", "capacitor://localhost"];
