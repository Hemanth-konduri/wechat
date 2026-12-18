import { submitWithoutSession } from "./rights";
import { Request, Response, Router } from "express";
import { and, desc, eq, gt, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { env, clientOrigins } from "../config/env";
import { db, withUserTx } from "../db";
import {
  auditLog,
  emailOtps,
  presence,
  privacySettings,
  sessions,
  userSettings,
  users,
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import { createRateLimiter } from "../middleware/rateLimit";
import { EmailDeliveryError, sendOtpEmail } from "../services/mailer";
import {
  getLatestPendingRegisterPayload,
  invalidateOtpById,
  issueEmailOtp,
  OtpError,
  verifyEmailOtp,
} from "../services/otp";
import {
  createRefreshToken,
  hashEmail,
  hashIp,
  hashPassword,
  parseRefreshToken,
  signAccessToken,
  signResetToken,
  verifyPassword,
  verifyResetToken,
} from "../utils/crypto";
import {
  strongPasswordSchema,
  usernameSchema,
  validateUsernameFormat,
} from "../utils/validation";

const authRouter = Router();

const REFRESH_COOKIE_NAME = "wechat_refresh";
const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

const otpRequestRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  keyPrefix: "otp_req",
  message: "Too many verification email requests. Please try again shortly.",
});

const otpVerifyRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  keyPrefix: "otp_verify",
  message: "Too many verification attempts. Please try again shortly.",
});

const loginRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  keyPrefix: "login",
  message: "Too many sign-in attempts. Please wait a moment.",
});

const acceptance = z.object({
  termsAccepted: z.literal(true),
  serviceConsent: z.literal(true),
  termsVersion: z.literal("2026-12-17"),
  privacyVersion: z.literal("2026-12-17"),
}).strict();

authRouter.use((req,res,next)=>{
  res.set("Cache-Control","no-store");
  if(req.method!=="GET" && req.method!=="HEAD"){
    const origin=req.get("Origin");
    const local=env.NODE_ENV!=="production" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || "");
    if(origin ? !clientOrigins.includes(origin) && !local : req.get("X-WeChat-Request")!=="1"){
      res.status(403).json({error:"Request origin not allowed."});return;
    }
  }
  next();
});
authRouter.use(["/check-email","/check-username"],createRateLimiter({
  windowMs:60000,maxRequests:45,keyPrefix:"availability"
}));
authRouter.use("/refresh",createRateLimiter({windowMs:60000,maxRequests:60,keyPrefix:"refresh"}));
authRouter.use("/register/verify",(req,res,next)=>{
  if(!acceptance.safeParse(req.body?.acceptance).success){
    res.status(400).json({error:"Review the current Privacy Policy and Terms, then confirm both choices."});return;
  }
  next();
});

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(254, "Email address is too long");

const registerStartSchema = z.object({
  acceptance: acceptance.optional(),
  username: usernameSchema,
  displayName: z
    .string()
    .trim()
    .min(1, "Display name is required")
    .max(50, "Display name must be 50 characters or fewer"),
  email: emailSchema,
  password: strongPasswordSchema,
});

const verifyOtpSchema = z.object({
  email: emailSchema,
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code"),
  acceptance,
});

const loginSchema = z
  .object({
    acceptance: acceptance.optional(),
    identifier: z.string().trim().min(1).optional(),
    username: z.string().trim().min(1).optional(),
    password: z.string().min(1, "Password is required"),
  })
  .refine((d) => Boolean(d.identifier || d.username), {
    message: "Email or username is required",
  });

const resetPasswordSchema = z.object({
  resetToken: z.string().min(10),
  newPassword: strongPasswordSchema,
});

function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SECURE ? "none" as const : "lax" as const,
    path: "/api/auth",
    maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  };
}

function getDeviceLabel(req: Request): string {
  const customLabel = req.headers["x-device-label"];
  if (typeof customLabel === "string" && customLabel.trim()) {
    return customLabel.trim().slice(0, 100);
  }
  const ua = req.headers["user-agent"] || "Unknown device";
  return ua.slice(0, 120);
}

function serializeUser(user: {
  id: string;
  username: string;
  displayName: string;
  about: string | null;
  avatarBlobId: string | null;
  email?: string | null;
  createdAt: Date;
}) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    about: user.about,
    avatarBlobId: user.avatarBlobId,
    email: user.email ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

authRouter.get("/check-username", async (req: Request, res: Response) => {
  const raw = typeof req.query.username === "string" ? req.query.username : "";
  const format = validateUsernameFormat(raw);
  if (!format.valid) {
    res.status(200).json({
      valid: false,
      available: false,
      reason: format.reason,
    });
    return;
  }

  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, format.normalized))
      .limit(1);

    const available = existing.length === 0;
    res.status(200).json({
      valid: true,
      available,
      reason: available ? undefined : "This username is already taken",
    });
  } catch (err) {
    console.error("Username check error:", err);
    res.status(500).json({ error: "Unable to check username availability" });
  }
});

authRouter.post("/check-email", async (req: Request, res: Response) => {
  const parsed = z.object({ email: emailSchema }).safeParse(req.body);
  if (!parsed.success) {
    res.status(200).json({
      valid: false,
      available: false,
      reason: parsed.error.issues[0]?.message || "Enter a valid email address",
    });
    return;
  }

  const normalizedEmail = parsed.data.email;
  const emailHash = hashEmail(normalizedEmail);

  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(
        or(eq(users.email, normalizedEmail), eq(users.emailHash, emailHash))
      )
      .limit(1);

    const available = existing.length === 0;
    res.status(200).json({
      valid: true,
      available,
      reason: available
        ? undefined
        : "An account with this email address already exists",
    });
  } catch (err) {
    console.error("Email check error:", err);
    res.status(500).json({ error: "Unable to check email availability" });
  }
});

authRouter.post(
  "/register/start",
  otpRequestRateLimit,
  async (req: Request, res: Response) => {
    const parsed = registerStartSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid registration data",
      });
      return;
    }

    const { username, displayName, email, password } = parsed.data;
    const emailHash = hashEmail(email);

    try {
      const [existingUser] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, username))
        .limit(1);

      if (existingUser) {
        res.status(409).json({ error: "This username is already taken" });
        return;
      }

      const [existingEmail] = await db
        .select({ id: users.id })
        .from(users)
        .where(or(eq(users.email, email), eq(users.emailHash, emailHash)))
        .limit(1);

      if (existingEmail) {
        res.status(409).json({
          error: "An account with this email address already exists",
        });
        return;
      }

      const passwordHash = await hashPassword(password);
      const issued = await issueEmailOtp({
        email,
        purpose: "register",
        payload: {
          username,
          displayName,
          passwordHash,
          acceptance: parsed.data.acceptance,
          acceptedAt: new Date().toISOString(),
        },
      });

      try {
        await sendOtpEmail({
          to: email,
          purpose: "register",
          displayName,
          code: issued.code,
        });
      } catch (mailErr) {
        await invalidateOtpById(issued.id);
        throw mailErr;
      }

      res.status(200).json({
        ok: true,
        email,
        expiresInSeconds: 300,
        cooldownSeconds: issued.cooldownSeconds,
      });
    } catch (err) {
      if (err instanceof OtpError) {
        res.status(err.statusCode).json({
          error: err.message,
          retryAfterSeconds: err.retryAfterSeconds,
        });
        return;
      }
      if (err instanceof EmailDeliveryError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error("Register start error:", err);
      res.status(500).json({ error: "Unable to start registration" });
    }
  }
);

authRouter.post(
  "/register/resend",
  otpRequestRateLimit,
  async (req: Request, res: Response) => {
    const parsed = z.object({ email: emailSchema }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Enter a valid email address",
      });
      return;
    }

    const email = parsed.data.email;
    const emailHash = hashEmail(email);

    try {
      const [existingEmail] = await db
        .select({ id: users.id })
        .from(users)
        .where(or(eq(users.email, email), eq(users.emailHash, emailHash)))
        .limit(1);

      if (existingEmail) {
        res.status(409).json({
          error: "This email address is already registered",
        });
        return;
      }

      const pendingPayload = await getLatestPendingRegisterPayload(email);
      if (
        !pendingPayload ||
        typeof pendingPayload.username !== "string" ||
        typeof pendingPayload.displayName !== "string" ||
        typeof pendingPayload.passwordHash !== "string"
      ) {
        res.status(400).json({
          error:
            "Registration session expired. Go back and enter your credentials again.",
        });
        return;
      }

      const issued = await issueEmailOtp({
        email,
        purpose: "register",
        payload: pendingPayload,
      });

      try {
        await sendOtpEmail({
          to: email,
          purpose: "register",
          displayName: pendingPayload.displayName,
          code: issued.code,
        });
      } catch (mailErr) {
        await invalidateOtpById(issued.id);
        throw mailErr;
      }

      res.status(200).json({
        ok: true,
        expiresInSeconds: 300,
        cooldownSeconds: issued.cooldownSeconds,
      });
    } catch (err) {
      if (err instanceof OtpError) {
        res.status(err.statusCode).json({
          error: err.message,
          retryAfterSeconds: err.retryAfterSeconds,
        });
        return;
      }
      if (err instanceof EmailDeliveryError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error("Register resend error:", err);
      res.status(500).json({ error: "Unable to resend verification code" });
    }
  }
);

authRouter.post(
  "/register/verify",
  otpVerifyRateLimit,
  async (req: Request, res: Response) => {
    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid verification input",
      });
      return;
    }

    const { email, otp } = parsed.data;
    const emailHash = hashEmail(email);
    const ipHash = hashIp(req.ip);
    const deviceLabel = getDeviceLabel(req);

    try {
      const consumedOtp = await verifyEmailOtp({
        email,
        purpose: "register",
        code: otp,
      });

      const payload = consumedOtp.payload;
      if (
        !payload ||
        typeof payload.username !== "string" ||
        typeof payload.displayName !== "string" ||
        typeof payload.passwordHash !== "string"
      ) {
        res.status(400).json({
          error: "Pending registration details missing. Please start again.",
        });
        return;
      }

      const { username, displayName, passwordHash } = payload;

      const [existingUser] = await db
        .select({ id: users.id })
        .from(users)
        .where(
          or(
            eq(users.username, username),
            eq(users.email, email),
            eq(users.emailHash, emailHash)
          )
        )
        .limit(1);

      if (existingUser) {
        res.status(409).json({
          error: "Username or email was registered while verifying. Please sign in or choose another.",
        });
        return;
      }

      const [createdUser] = await db
        .insert(users)
        .values({
          username,
          displayName,
          passwordHash,
          email,
          emailHash,
          emailVerified: true,
        })
        .returning();

      const { token: refreshToken, hash: refreshHash } = createRefreshToken(
        createdUser.id
      );
      const expiresAt = new Date(
        Date.now() + env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000
      );

      const session = await withUserTx(createdUser.id, async (tx) => {
        await tx.insert(privacySettings).values({
          userId: createdUser.id,
          analyticsEnabled: false,
          profilePhotoVis: "everyone",
          storiesVis: "everyone",
        });
        await tx.insert(userSettings).values({ userId: createdUser.id });
        await tx.insert(presence).values({
          userId: createdUser.id,
          lastSeenAt: new Date(),
        });

        const [newSession] = await tx
          .insert(sessions)
          .values({
            userId: createdUser.id,
            refreshHash,
            deviceLabel,
            ipHash,
            expiresAt,
          })
          .returning();

        await tx.insert(auditLog).values({
          userId: createdUser.id,
          event: "register_ok",
          ipHash,
          meta: { sessionId: newSession.id, deviceLabel, emailVerified: true, acceptance: parsed.data.acceptance, acceptedAt: new Date().toISOString() },
        });

        return newSession;
      });

      const accessToken = signAccessToken({
        sub: createdUser.id,
        sid: session.id,
        username: createdUser.username,
      });

      res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
      res.status(201).json({
        accessToken,
        user: serializeUser(createdUser),
      });
    } catch (err) {
      if (err instanceof OtpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "23505"
      ) {
        res.status(409).json({
          error: "Username or email address is already registered",
        });
        return;
      }
      console.error("Register verify error:", err);
      res.status(500).json({ error: "Unable to complete registration" });
    }
  }
);

function authenticate(requestOnly:boolean) {
 return async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Credentials are required",
    });
    return;
  }

  const rawIdentifier = (parsed.data.identifier || parsed.data.username || "")
    .trim()
    .toLowerCase();
  const { password } = parsed.data;
  const ipHash = hashIp(req.ip);
  const deviceLabel = getDeviceLabel(req);

  try {
    const looksLikeEmail = rawIdentifier.includes("@");
    const [user] = await db
      .select()
      .from(users)
      .where(
        looksLikeEmail
          ? or(
              eq(users.email, rawIdentifier),
              eq(users.emailHash, hashEmail(rawIdentifier))
            )
          : eq(users.username, rawIdentifier)
      )
      .limit(1);

    if (!user || !user.isActive) {
      res.status(401).json({ error: "Invalid email/username or password" });
      return;
    }

    if (!user.emailVerified) {
      res.status(403).json({
        error: "Please verify your email address before signing in.",
      });
      return;
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      res.status(423).json({
        error: "Account temporarily locked due to failed logins. Try again later.",
      });
      return;
    }

    const validPassword = await verifyPassword(user.passwordHash, password);
    if (!validPassword) {
      const nextFailures = user.failedLogins + 1;
      const shouldLock = nextFailures >= MAX_FAILED_LOGINS;

      await db
        .update(users)
        .set({
          failedLogins: nextFailures,
          lockedUntil: shouldLock
            ? new Date(Date.now() + LOCK_DURATION_MS)
            : null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));

      await withUserTx(user.id, async (tx) => {
        await tx.insert(auditLog).values({
          userId: user.id,
          event: shouldLock ? "account_locked" : "login_fail",
          ipHash,
          meta: { failedLogins: nextFailures },
        });
      });

      res.status(shouldLock ? 423 : 401).json({
        error: shouldLock
          ? "Too many failed attempts. Account locked for 15 minutes."
          : "Invalid email/username or password",
      });
      return;
    }

    if(requestOnly){
      await submitWithoutSession(res,user.id,req.body);
      return;
    }
    const { token: refreshToken, hash: refreshHash } = createRefreshToken(
      user.id
    );
    const expiresAt = new Date(
      Date.now() + env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000
    );

    const [updatedUser] = await db
      .update(users)
      .set({
        failedLogins: 0,
        lockedUntil: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    const session = await withUserTx(user.id, async (tx) => {
      const [newSession] = await tx
        .insert(sessions)
        .values({
          userId: user.id,
          refreshHash,
          deviceLabel,
          ipHash,
          expiresAt,
        })
        .returning();

      await tx.insert(auditLog).values({
        userId: user.id,
        event: "login_ok",
        ipHash,
        meta: { sessionId: newSession.id, deviceLabel, acceptance: parsed.data.acceptance, acceptedAt: new Date().toISOString() },
      });

      return newSession;
    });

    const accessToken = signAccessToken({
      sub: updatedUser.id,
      sid: session.id,
      username: updatedUser.username,
    });

    res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
    res.status(200).json({
      accessToken,
      user: serializeUser(updatedUser),
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Unable to sign in" });
  }
 };
}
authRouter.post("/login",loginRateLimit,authenticate(false));
authRouter.post("/privacy-request",loginRateLimit,authenticate(true));

authRouter.post(
  "/forgot-password/start",
  otpRequestRateLimit,
  async (req: Request, res: Response) => {
    const parsed = z.object({ email: emailSchema }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Enter a valid email address",
      });
      return;
    }

    const email = parsed.data.email;
    const emailHash = hashEmail(email);

    try {
      const [user] = await db
        .select({
          id: users.id,
          displayName: users.displayName,
          isActive: users.isActive,
        })
        .from(users)
        .where(or(eq(users.email, email), eq(users.emailHash, emailHash)))
        .limit(1);

      if (!user || !user.isActive) {
        res.json({ok:true, email, expiresInSeconds:300, cooldownSeconds:60});
        return;
      }

      const issued = await issueEmailOtp({
        email,
        purpose: "password_reset",
        payload: { userId: user.id },
      });

      try {
        await sendOtpEmail({
          to: email,
          purpose: "password_reset",
          displayName: user.displayName,
          code: issued.code,
        });
      } catch (mailErr) {
        await invalidateOtpById(issued.id);
        throw mailErr;
      }

      res.status(200).json({
        ok: true,
        email,
        expiresInSeconds: 300,
        cooldownSeconds: issued.cooldownSeconds,
      });
    } catch (err) {
      if (err instanceof OtpError) {
        res.status(err.statusCode).json({
          error: err.message,
          retryAfterSeconds: err.retryAfterSeconds,
        });
        return;
      }
      if (err instanceof EmailDeliveryError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error("Forgot password start error:", err);
      res.status(500).json({ error: "Unable to send password reset code" });
    }
  }
);

authRouter.post(
  "/forgot-password/verify",
  otpVerifyRateLimit,
  async (req: Request, res: Response) => {
    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid verification code",
      });
      return;
    }

    const { email, otp } = parsed.data;

    try {
      const consumedOtp = await verifyEmailOtp({
        email,
        purpose: "password_reset",
        code: otp,
      });

      const userId =
        consumedOtp.payload && typeof consumedOtp.payload.userId === "string"
          ? consumedOtp.payload.userId
          : null;

      if (!userId) {
        res.status(400).json({ error: "Invalid password reset session" });
        return;
      }

      const resetToken = signResetToken({
        sub: userId,
        otpId: consumedOtp.id,
        email,
      });

      res.status(200).json({ ok: true, resetToken });
    } catch (err) {
      if (err instanceof OtpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error("Forgot password verify error:", err);
      res.status(500).json({ error: "Unable to verify reset code" });
    }
  }
);

authRouter.post(
  "/forgot-password/reset",
  otpVerifyRateLimit,
  async (req: Request, res: Response) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid password reset data",
      });
      return;
    }

    const { resetToken, newPassword } = parsed.data;
    const ipHash = hashIp(req.ip);

    let tokenPayload;
    try {
      tokenPayload = verifyResetToken(resetToken);
    } catch {
      res.status(401).json({
        error: "Password reset session expired. Please request a new code.",
      });
      return;
    }

    try {
      const passwordHash = await hashPassword(newPassword);

      const changed = await withUserTx(tokenPayload.sub, async (tx) => {
        const [used] = await tx.update(emailOtps).set({ invalidatedAt:new Date() })
          .where(and(eq(emailOtps.id, tokenPayload.otpId), eq(emailOtps.purpose,"password_reset"),
            eq(emailOtps.emailHash,hashEmail(tokenPayload.email)),isNull(emailOtps.invalidatedAt))).returning({id:emailOtps.id});
        if (!used) return false;
        await tx
        .update(users)
        .set({
          passwordHash,
          failedLogins: 0,
          lockedUntil: null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, tokenPayload.sub));

        await tx
          .update(sessions)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(sessions.userId, tokenPayload.sub),
              isNull(sessions.revokedAt)
            )
          );

        await tx.insert(auditLog).values({
          userId: tokenPayload.sub,
          event: "password_reset_ok",
          ipHash,
          meta: { otpId: tokenPayload.otpId },
        });
        return true;
      });
      if (!changed) {res.status(401).json({error:"Request a new password reset code."});return;}

      res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/auth" });
      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Forgot password reset error:", err);
      res.status(500).json({ error: "Unable to reset password" });
    }
  }
);

authRouter.post("/refresh", async (req: Request, res: Response) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const parsedToken = parseRefreshToken(rawToken);
  if (!parsedToken) {
    res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/auth" });
    res.status(401).json({ error: "No valid refresh session" });
    return;
  }

  const ipHash = hashIp(req.ip);
  const now = new Date();

  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, parsedToken.userId))
      .limit(1);

    if (!user || !user.isActive || !user.emailVerified) {
      res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/auth" });
      res.status(401).json({ error: "Account unavailable" });
      return;
    }

    const rotated = await withUserTx(user.id, async (tx) => {
      const [existingSession] = await tx
        .select()
        .from(sessions)
        .where(
          and(
            eq(sessions.userId, user.id),
            eq(sessions.refreshHash, parsedToken.hash),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, now)
          )
        )
        .limit(1).for("update");

      if (!existingSession) {
        return null;
      }

      const nextRefresh = createRefreshToken(user.id);
      const nextExpiresAt = new Date(
        Date.now() + env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000
      );

      await tx
        .update(sessions)
        .set({
          refreshHash: nextRefresh.hash,
          lastUsedAt: now,
          expiresAt: nextExpiresAt,
          ipHash,
        })
        .where(eq(sessions.id, existingSession.id));

      return {
        sessionId: existingSession.id,
        refreshToken: nextRefresh.token,
      };
    });

    if (!rotated) {
      res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/auth" });
      res.status(401).json({ error: "Refresh session expired or revoked" });
      return;
    }

    const accessToken = signAccessToken({
      sub: user.id,
      sid: rotated.sessionId,
      username: user.username,
    });

    res.cookie(
      REFRESH_COOKIE_NAME,
      rotated.refreshToken,
      refreshCookieOptions()
    );
    res.status(200).json({
      accessToken,
      user: serializeUser(user),
    });
  } catch (err) {
    console.error("Refresh error:", err);
    res.status(500).json({ error: "Unable to refresh session" });
  }
});

authRouter.post("/logout", async (req: Request, res: Response) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const parsedToken = parseRefreshToken(rawToken);
  const ipHash = hashIp(req.ip);

  try {
    if (parsedToken) {
      await withUserTx(parsedToken.userId, async (tx) => {
        const revoked = await tx
          .update(sessions)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(sessions.userId, parsedToken.userId),
              eq(sessions.refreshHash, parsedToken.hash),
              isNull(sessions.revokedAt)
            )
          )
          .returning({ id: sessions.id });

        if (revoked.length > 0) {
          await tx.insert(auditLog).values({
            userId: parsedToken.userId,
            event: "logout",
            ipHash,
            meta: { sessionId: revoked[0].id },
          });
        }
      });
    }
  } catch (err) {
    console.error("Logout error:", err);
  } finally {
    res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/auth" });
  }

  res.status(200).json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req: Request, res: Response) => {
  const auth = req.auth!;
  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, auth.userId))
      .limit(1);

    if (!user || !user.isActive || !user.emailVerified) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    res.status(200).json({ user: serializeUser(user) });
  } catch (err) {
    console.error("Fetch me error:", err);
    res.status(500).json({ error: "Unable to fetch user profile" });
  }
});

authRouter.get(
  "/sessions",
  requireAuth,
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    try {
      const activeSessions = await withUserTx(auth.userId, async (tx) => {
        return tx
          .select({
            id: sessions.id,
            deviceLabel: sessions.deviceLabel,
            createdAt: sessions.createdAt,
            lastUsedAt: sessions.lastUsedAt,
            expiresAt: sessions.expiresAt,
          })
          .from(sessions)
          .where(
            and(
              eq(sessions.userId, auth.userId),
              isNull(sessions.revokedAt),
              gt(sessions.expiresAt, new Date())
            )
          )
          .orderBy(desc(sessions.lastUsedAt));
      });

      res.status(200).json({
        sessions: activeSessions.map((s) => ({
          id: s.id,
          deviceLabel: s.deviceLabel || "Unknown device",
          createdAt: s.createdAt.toISOString(),
          lastUsedAt: s.lastUsedAt.toISOString(),
          expiresAt: s.expiresAt.toISOString(),
          isCurrent: s.id === auth.sessionId,
        })),
      });
    } catch (err) {
      console.error("Fetch sessions error:", err);
      res.status(500).json({ error: "Unable to fetch active sessions" });
    }
  }
);

authRouter.delete(
  "/sessions/:id",
  requireAuth,
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const sessionId = req.params.id;
    const ipHash = hashIp(req.ip);

    const parsedId = z.string().uuid().safeParse(sessionId);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid session ID" });
      return;
    }

    try {
      const revoked = await withUserTx(auth.userId, async (tx) => {
        const rows = await tx
          .update(sessions)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(sessions.id, parsedId.data),
              eq(sessions.userId, auth.userId),
              isNull(sessions.revokedAt)
            )
          )
          .returning({ id: sessions.id });

        if (rows.length > 0) {
          await tx.insert(auditLog).values({
            userId: auth.userId,
            event: "session_revoked",
            ipHash,
            meta: { sessionId: rows[0].id },
          });
        }

        return rows;
      });

      if (revoked.length === 0) {
        res.status(404).json({ error: "Active session not found" });
        return;
      }

      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Revoke session error:", err);
      res.status(500).json({ error: "Unable to revoke session" });
    }
  }
);

export default authRouter;
