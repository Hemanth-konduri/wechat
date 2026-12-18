// Run from server after npm run build. Use a dedicated disposable local PostgreSQL database.
const url = new URL(process.env.LETTERS_TEST_DATABASE_URL);
if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.protocol !== "postgresql:")
  throw Error("Use local test PostgreSQL");
process.env.DATABASE_URL = url.toString();
process.env.NODE_ENV = "test";
// Never connect the disposable DB fixture to a developer's real bucket.
for (const key of ["B2_REGION","B2_ENDPOINT","B2_BUCKET_NAME","B2_APPLICATION_KEY","B2_KEY_ID"]) process.env[key] = "";
process.env.JWT_ACCESS_SECRET = require("crypto").randomUUID();
const { randomUUID: id } = require("crypto"),
  assert = require("node:assert/strict");
const ns = "test_" + id().replaceAll("-", "");
process.env.PGOPTIONS = "-c search_path=" + ns;
const { pool } = require("../dist/db"),
  { createApp } = require("../dist/app"),
  { signAccessToken } = require("../dist/utils/crypto"),
  { deliver } = require("../dist/services/postOffice");
const server = createApp().listen(0, "127.0.0.1", async () => {
  try {
    const q = async (s, a) => (await pool.query(s, a)).rows;
    await q("create schema " + ns);
    await q("set search_path=" + ns);
    await q(
      "create table users(id uuid primary key,display_name text,is_active boolean default true);create table blocks(blocker_id uuid,blocked_id uuid);create table contacts(owner_id uuid,contact_id uuid,status text);create table conversations(id uuid,type text);create table conversation_members(conversation_id uuid,user_id uuid,left_at timestamp);create table privacy_settings(user_id uuid,read_receipts boolean)",
    );
    const people = [id(), id(), id()];
    for (const a of people) await q("insert into users(id,display_name) values ($1,'test')", [a]);
    await q("insert into contacts values($1,$2,'accepted')", people.slice(0, 2));
    async function call(i, path = "", body, status = 200) {
      const r = await fetch("http://127.0.0.1:" + server.address().port + "/api/letters" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + signAccessToken({ sub: people[i], sid: id(), username: "test" }),
        },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      assert.equal(r.status, status, path + " " + r.status + " " + data.error);
      return data;
    }
    const now = new Date().toISOString(),
      future = new Date(Date.now() + 600000).toISOString(),
      key = Buffer.alloc(70).toString("base64");
    const msg = {
      id: id(),
      recipient: people[1],
      parent: null,
      arrive: future,
      unlock: future,
      cover: {
        color: "#eeeeee",
        seal: "A",
        pattern: 0,
        stamp: 1,
        wax: "#eeeeee",
        occasion: "Hello",
        city: "",
        when: "",
        question: "",
        lock: "pin",
        handwritten: false,
        capsule: false,
      },
      answer: "5623",
      body: key,
      files: [key],
      senderKey: key,
      recipientKey: key,
    };
    const path = "/" + msg.id + "/";
    await call(0, "", msg, 201);
    assert.equal((await call(1)).letters.length, 0);
    await call(1, path + "read", {}, 404);
    await call(0, "", { ...msg, id: id() }, 429);
    await q("update little_letters set arrive=now()-interval '2 seconds'");
    await Promise.all([deliver(), deliver()]);
    const row = (await call(1)).letters[0];
    assert.equal(row.body, undefined);
    assert.equal(row.answer, undefined);
    await call(1, path + "read", {}, 403);
    await call(2, path + "read", {}, 404);
    await q("update little_letters set unlock=now()");
    await call(1, path + "read", { answer: "bad" }, 403);
    const content = await call(1, path + "read", { answer: "5623" });
    assert.equal(content.files[0], key);
    await call(1, path + "open", { answer: "5623" });
    await call(1, path + "react", { reaction: "❤️" });
    await call(1, path + "save", { collection: "Love" });
    assert.equal((await call(0)).letters[0].opened, null);
    assert.equal((await call(1)).letters[0].collection, "Love");
    const capsule = {
      ...msg,
      id: id(),
      recipient: people[0],
      arrive: now,
      cover: { ...msg.cover, capsule: true },
    };
    await call(0, "", capsule, 201);
    await call(0, "/" + capsule.id + "/read", {}, 403);
    await call(1, "/preferences", { audience: "nobody" });
    await call(0, "", { ...msg, id: id() }, 403);
    const can = { ...msg, id: id(), recipient: people[0] };
    await call(1, "", can, 201);
    await call(1, "/" + can.id + "/cancel", {});
    await call(1, "/" + can.id + "/read", {}, 404);
    console.log(
      "PASS: delivery race, privacy, rate limits, PIN, self-capsule, files, reactions, keepsakes, cancellation",
    );
  } catch (e) {
    console.error(e.message, e.cause?.message);
    process.exitCode = 1;
  } finally {
    server.close();
    await pool.end();
  }
});
