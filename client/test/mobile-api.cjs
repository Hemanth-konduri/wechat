const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");

// Bundle the actual client module with a stand-in for the native HTTP bridge.
// A WebView fetch would be blocked by the website-only origin on the server.
function loadApi(request) {
  const { outputFiles } = buildSync({
    entryPoints: [require.resolve("../src/lib/api.ts")],
    platform: "node", bundle: true, write: false, format: "cjs",
    external: ["@capacitor/core"],
    define: { "import.meta.env.VITE_API_URL": '"https://example.test"' },
  });
  const mod = {};
  const bridge = { Capacitor: { isNativePlatform: () => true }, CapacitorHttp: { request } };
  new Function("module", "require", "fetch", outputFiles[0].text)(
    mod, name => { assert.equal(name, "@capacitor/core"); return bridge; },
    () => assert.fail("Unexpected WebView fetch")
  );
  return mod.exports;
}

test("mobile chats, contacts and search use the native session including refresh", async () => {
  const routes = {
    "/api/conversations": { conversations: [{id:"one"}] },
    "/api/contacts": { contacts: [{id:"a"}, {id:"b"}] },
    "/api/contacts/search?q=a%20b": { users: [{id:"b"}] },
  };
  const api = loadApi(async ({url, headers}) => {
    const path = url.replace("https://example.test", "");
    if (path === "/api/auth/refresh") {
      assert.equal(headers["x-wechat-request"], "1");
      return {status:200, data:{accessToken:"new"}};
    }
    if (headers.authorization === "Bearer old") return {status:401, data:{}};
    assert.equal(headers.authorization, "Bearer new");
    assert.ok(routes[path]);
    return {status:200, data:routes[path]};
  });
  api.setApiAccessToken("old");
  assert.equal((await api.fetchConversations()).conversations.length, 1);
  assert.equal((await api.fetchContactsOverview()).contacts.length, 2);
  assert.equal((await api.searchUsers("a b")).users[0].id, "b");
});

test("native encrypted media preserves bytes and checksum", async () => {
  const api = loadApi(async ({data, dataType, responseType, method}) => {
    if (method === "POST") {
      assert.equal(dataType, "file");
      assert.equal(data, "AAH/");
      return {status:200, data:{id:"blob"}};
    }
    assert.equal(responseType, "arraybuffer");
    return {status:200, data:"AAH/", headers:{"X-Ciphertext-Sha256":"checksum"}};
  });
  const bytes = new Uint8Array([0, 1, 255]);
  const {id} = await api.uploadEncryptedMedia(bytes, "checksum");
  const file = await api.downloadEncryptedMedia(id);
  assert.deepEqual(new Uint8Array(file.buffer), bytes);
  assert.equal(file.sha256, "checksum");
});
