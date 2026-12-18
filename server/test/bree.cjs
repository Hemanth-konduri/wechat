// Run after building the server. All Gemini requests are intercepted locally.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
process.env.JWT_ACCESS_SECRET = "local-bree-test-only";
process.env.GEMINI_API_KEY = "";
const { signAccessToken } = require("../dist/utils/crypto");
const router = require("../dist/routes/bree").default;

test("Bree validates private input and limits Gemini to text and stationery", async (t) => {
  const server = express().use(express.json(), router).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const request = global.fetch;
  const token = signAccessToken({ sub: "test", sid: "test", username: "test" });
  const call = (body, auth = true) =>
    request("http://127.0.0.1:" + server.address().port + "/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(auth ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
  const chat = { mode: "chat", prompt: "Hello", history: [] };
  const design = {
    theme: 2,
    font: 1,
    ink: 0,
    envelope: 0,
    wax: 0,
    pattern: 1,
    stamp: 1,
    seal: 2,
    decoration: 3,
  };
  let reply = "Hello!",
    sent;
  t.mock.method(global, "fetch", async (url, opts) => {
    assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
    assert.equal(opts.headers["x-goog-api-key"], "mock");
    sent = JSON.parse(opts.body);
    return Response.json({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: reply }] } }],
    });
  });
  assert.equal((await call(chat, false)).status, 401);
  assert.equal((await call(chat)).status, 503);
  process.env.GEMINI_API_KEY = "mock";
  assert.deepEqual(await (await call(chat)).json(), { text: "Hello!" });
  const letter = { mode: "letter", prompt: "hello", theme: 0 };
  assert.equal((await call({ ...letter, answer: "secret" })).status, 400);
  reply = JSON.stringify({ ...design, text: "Dear Sam", recipient: "ignored" });
  assert.deepEqual(await (await call(letter)).json(), { ...design, text: "Dear Sam" });
  assert.equal(sent.generationConfig.responseMimeType, "application/json");
  assert.deepEqual(await (await call({ ...letter, mode: "design", text: "PRIVATE" })).json(), design);
  assert.ok(!JSON.stringify(sent).includes("PRIVATE"));
  assert.deepEqual(await (await call({ ...letter, mode: "rewrite", text: "Original" })).json(), {
    text: "Dear Sam",
  });
  reply = JSON.stringify({ ...design, text: "bad", stamp: 99 });
  assert.equal((await call(letter)).status, 502);
  reply = "invalid JSON";
  assert.equal((await call(letter)).status, 502);
});
