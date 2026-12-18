const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

test("login accepts the browser origin when CLIENT_URL has a trailing slash", async (t) => {
  const origin = "https://example.vercel.app";
  process.env.CLIENT_URL = origin + "/";
  process.env.DATABASE_URL = "postgres://localhost:1/unused";
  const { createApp } = require("../dist/app");
  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/api/auth/login";
  const check = await fetch(url, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,x-wechat-request",
    },
  });
  assert.equal(check.status, 204);
  assert.equal(check.headers.get("access-control-allow-origin"), origin);
  assert.equal(check.headers.get("access-control-allow-credentials"), "true");

  const login = (from) => fetch(url, {
    method: "POST",
    headers: { Origin: from, "Content-Type": "application/json", "X-WeChat-Request": "1" },
    body: "{}",
  });
  // Empty input should reach validation without querying a real account.
  for (const allowed of [origin, "https://localhost", "capacitor://localhost"]) {
    const response = await login(allowed);
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("access-control-allow-origin"), allowed);
  }
  assert.equal((await login("https://other.example")).status, 403);
});
