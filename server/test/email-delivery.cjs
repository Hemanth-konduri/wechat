const test = require("node:test");
const assert = require("node:assert/strict");

process.env.DATABASE_URL = "postgres://localhost:1/unused";
process.env.RESEND_API_KEY = "test-key";
process.env.RESEND_FROM = "Breev <verify@example.test>";
const { env } = require("../dist/config/env");
const { sendOtpEmail } = require("../dist/services/mailer");
const otp = { to: "test@example.test", purpose: "register", code: "123456" };

test("registration uses the configured HTTPS provider", async t => {
  const send = t.mock.method(global, "fetch", async () => new Response('{"id":"test"}'));
  await sendOtpEmail(otp);
  const [url, options] = send.mock.calls[0].arguments;
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(options.headers.Authorization, "Bearer test-key");
  assert.equal(JSON.parse(options.body).to, otp.to);
  assert.ok(JSON.parse(options.body).text.includes(otp.code));
  assert.ok(options.signal);
});

test("failure and timeout never report a successful delivery", async t => {
  t.mock.method(console, "error", () => {});
  const send = t.mock.method(global, "fetch", async () => new Response("", {status:403}));
  await assert.rejects(sendOtpEmail(otp), {statusCode:502});
  send.mock.mockImplementation(async () => { throw new DOMException("timeout", "TimeoutError"); });
  await assert.rejects(sendOtpEmail(otp), {statusCode:504});
  assert.equal(send.mock.callCount(), 2);
});

test("SMTP fallback has timeouts and surfaces connection failure", async t => {
  env.RESEND_API_KEY = "";
  env.SMTP_USER = "test@example.test";
  env.SMTP_PASS = "test";
  t.mock.method(console, "error", () => {});
  const transport = t.mock.method(require("nodemailer"), "createTransport", () => ({
    sendMail: async () => { throw Object.assign(new Error("timeout"), {code:"ETIMEDOUT"}); },
  }));
  await assert.rejects(sendOtpEmail(otp), {statusCode:504});
  assert.equal(transport.mock.calls[0].arguments[0].connectionTimeout, 7000);
});
