import nodemailer, { Transporter } from "nodemailer";
import { env } from "../config/env";

export class EmailDeliveryError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
  }
}

let cachedTransporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!env.SMTP_USER || !env.SMTP_PASS) {
    throw new EmailDeliveryError(
      "Email delivery is not configured. Please contact support.",
      503
    );
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      connectionTimeout: 7000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      dnsTimeout: 5000,
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
  }

  return cachedTransporter;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderOtpEmailHtml(params: {
  title: string;
  greeting: string;
  bodyText: string;
  code: string;
  footerText: string;
}): string {
  const digits = escapeHtml(params.code);
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#f8f9fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:36px 32px;">
            <tr>
              <td style="padding-bottom:24px;">
                <span style="display:inline-block;font-size:15px;font-weight:700;letter-spacing:-0.02em;color:#111827;">Breev</span>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:10px;">
                <h1 style="margin:0;font-size:22px;font-weight:600;letter-spacing:-0.02em;color:#111827;">${escapeHtml(params.title)}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:24px;font-size:14px;line-height:1.6;color:#4b5563;">
                <p style="margin:0 0 12px 0;">${escapeHtml(params.greeting)}</p>
                <p style="margin:0;">${escapeHtml(params.bodyText)}</p>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding-bottom:24px;">
                <div style="display:inline-block;background-color:#f4f4f5;border:1px solid #e4e4e7;border-radius:12px;padding:16px 28px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:30px;font-weight:700;letter-spacing:0.28em;color:#111827;">
                  ${digits}
                </div>
              </td>
            </tr>
            <tr>
              <td style="font-size:12px;line-height:1.6;color:#6b7280;border-top:1px solid #f3f4f6;padding-top:18px;">
                <p style="margin:0 0 6px 0;">This verification code expires in <strong>5 minutes</strong> and can only be used once.</p>
                <p style="margin:0;">${escapeHtml(params.footerText)}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendOtpEmail(params: {
  to: string;
  purpose: "register" | "password_reset";
  displayName?: string;
  code: string;
}): Promise<void> {
  const greetingName = params.displayName ? `Hi ${params.displayName},` : "Hi,";

  const isRegister = params.purpose === "register";
  const subject = isRegister
    ? `${params.code} is your Breev verification code`
    : `${params.code} is your Breev password reset code`;

  const html = renderOtpEmailHtml({
    title: isRegister ? "Verify your email address" : "Reset your password",
    greeting: greetingName,
    bodyText: isRegister
      ? "Enter the 6-digit verification code below to finish creating your Breev account."
      : "Enter the 6-digit verification code below to verify your identity and set a new password.",
    code: params.code,
    footerText: isRegister
      ? "If you did not try to create an account, you can safely ignore this email."
      : "If you did not request a password reset, you can safely ignore this email.",
  });

  const text = isRegister
    ? `${greetingName}\n\nYour Breev verification code is: ${params.code}\nThis code expires in 5 minutes.\n`
    : `${greetingName}\n\nYour Breev password reset code is: ${params.code}\nThis code expires in 5 minutes.\n`;

  await deliver({ to: params.to, subject, text, html });
}

function parseSender(raw: string): { name: string; email: string } {
  const match = raw.match(/^(.*?)<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].trim() || "Breev",
      email: match[2].trim(),
    };
  }
  return { name: "Breev", email: raw.trim() };
}

async function deliver(message: { to: string; subject: string; text: string; html?: string }) {
  const useBrevo = Boolean(env.BREVO_API_KEY);
  const useResend = !useBrevo && Boolean(env.RESEND_API_KEY);
  const provider = useBrevo ? "brevo" : useResend ? "resend" : "smtp";
  try {
    if (useBrevo) {
      const fromRaw = env.BREVO_FROM || env.SMTP_USER;
      if (!fromRaw) {
        throw new EmailDeliveryError("Email delivery is not configured. Please contact support.", 503);
      }
      const sender = parseSender(fromRaw);
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        redirect: "error",
        headers: {
          "api-key": env.BREVO_API_KEY,
          "Content-Type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          sender,
          to: [{ email: message.to }],
          subject: message.subject,
          textContent: message.text,
          ...(message.html ? { htmlContent: message.html } : {}),
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        console.error("Email provider rejected delivery", { provider: "brevo", status: response.status });
        throw new EmailDeliveryError("Email delivery failed. Please try again later.");
      }
      return;
    }

    if (useResend) {
      if (!env.RESEND_FROM) {
        throw new EmailDeliveryError("Email delivery is not configured. Please contact support.", 503);
      }
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        redirect: "error",
        headers: {
          Authorization: "Bearer " + env.RESEND_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from: env.RESEND_FROM, ...message }),
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        console.error("Email provider rejected delivery", {provider: "resend", status: response.status});
        throw new EmailDeliveryError("Email delivery failed. Please try again later.");
      }
      return;
    }

    const result = await getTransporter().sendMail({
      from: env.SMTP_FROM || "Breev <" + env.SMTP_USER + ">",
      ...message,
    });
    if (!result.accepted?.length) throw new EmailDeliveryError("The email provider declined delivery.");
  } catch (err) {
    if (err instanceof EmailDeliveryError) throw err;
    const { code, name, responseCode } = err as NodeJS.ErrnoException & { responseCode?: number };
    // Do not log message bodies, addresses, OTPs or credentials.
    console.error("Email delivery failed", { provider, code, name, responseCode });
    if (code === "ETIMEDOUT" || name === "TimeoutError") {
      throw new EmailDeliveryError("The email service timed out. Please request a new code in a minute.", 504);
    }
    throw new EmailDeliveryError("The email service is unavailable. Please try again later.", 503);
  }
}

/** The review inbox receives a reference only. Request details stay in the authenticated queue. */
export async function notifyPrivacyTeam(reference:string) {
  await deliver({
    to:env.PRIVACY_EMAIL,
    subject:"New Breev privacy request",
    text:`A privacy request is awaiting review. Look up reference ${reference} in the privacy_requests queue.`,
  });
}
