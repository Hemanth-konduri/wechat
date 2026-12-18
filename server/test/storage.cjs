const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
Object.assign(process.env, {
  DATABASE_URL: "postgres://localhost:1/unused", B2_BUCKET_NAME:"test-only",
  B2_REGION:"us-west-004", B2_ENDPOINT:"s3.us-west-004.backblazeb2.com",
  B2_KEY_ID:"test", B2_APPLICATION_KEY:"test", B2_MAX_BYTES:"100",
});
const { b2, b2Config, B2Store, digest } = require("../dist/services/b2");
const { StorageFull, UploadBatch, readLetterFiles } = require("../dist/services/cloudMedia");

test("configuration accepts dashboard hosts and rejects partial or foreign endpoints", () => {
  assert.equal(b2Config({}),null);
  assert.equal(b2.config.endpoint,"https://s3.us-west-004.backblazeb2.com");
  assert.throws(() => b2Config({ B2_KEY_ID:"test" }));
  assert.throws(() => b2Config({...process.env,B2_ENDPOINT:"https://example.org"}));
});

test("public bucket cannot receive private files", async t => {
  const store = new B2Store(b2.config);
  t.mock.method(store.client,"send",async () => ({Grants:[{Grantee:{Type:"Group"}}]}));
  await assert.rejects(store.put(Buffer.from("hello"),"media"),/private B2 bucket/);
});

test("version-pinned storage preserves bytes and deletes the version, not just its name", async t => {
  const bytes = Buffer.from([0,1,255,23]);
  let stored;
  t.mock.method(b2.client,"send",async cmd => {
    switch (cmd.constructor.name) {
      case "GetBucketAclCommand": return {Grants:[{Grantee:{Type:"CanonicalUser"}}]};
      case "PutObjectCommand":
        stored = cmd.input;
        assert.equal(stored.ServerSideEncryption,"AES256");
        return {VersionId:"version"};
      case "GetObjectCommand":
        assert.equal(cmd.input.VersionId,"version");
        return {Body:Readable.from([bytes]),Metadata:stored.Metadata,ContentLength:bytes.length};
      case "DeleteObjectCommand":
        assert.equal(cmd.input.Key,stored.Key);
        assert.equal(cmd.input.VersionId,"version");
        stored = undefined;
        return {};
      default: assert.fail("Unexpected command");
    }
  });
  const row = await b2.put(bytes,"media");
  assert.deepEqual(await b2.read(row),bytes);
  await assert.rejects(b2.read({...row,digest:digest(Buffer.from("wrong"))}),/mismatch/);
  await b2.remove(row);
  assert.equal(stored,undefined);
});

test("enforces quota before upload and rolls back partial letter batches", async t => {
  const batch = new UploadBatch();
  const tx = {query:async () => ({rows:[{objects:1,bytes:90,pending:0}]})};
  const put = t.mock.method(b2,"put",async data => {
    if (data[0] === 1) throw Error("provider unavailable");
    return {object_key:"sample",version_id:"1",byte_count:data.length,digest:digest(data)};
  });
  const remove = t.mock.method(b2,"remove",async () => {});
  await assert.rejects(batch.store(tx,{media:"m"},[Buffer.alloc(11)]),StorageFull);
  assert.equal(put.mock.callCount(),0);
  await assert.rejects(batch.store(tx,{letter:"l"},[Buffer.from([0]),Buffer.from([1])]),/unavailable/);
  await batch.rollback(tx);
  assert.equal(remove.mock.callCount(),1);
});

test("letter reads preserve attachment order and legacy payloads", async t => {
  const values = [Buffer.from("a"),Buffer.from("b")];
  const expected = values.map(x => x.toString("base64"));
  t.mock.method(b2,"read",async row => values[row.position]);
  const rows = values.map((payload,position)=>({payload,position,bucket:b2.config.bucket}));
  assert.deepEqual(await readLetterFiles({query:async () => ({rows})},"id"),expected);
  assert.deepEqual(await readLetterFiles({query:async sql => ({rows:sql.includes("breev_objects")?[]:rows})},"id"),expected);
});
test("cleanup retries a failed version delete before removing the queue entry", async t => {
  const { pool } = require("../dist/db");
  const { purgeUnlinked } = require("../dist/services/cloudMedia");
  const object = {object_key:"example",version_id:"v1"};
  let pending = true;
  t.mock.method(pool, "query", async (sql, args) => {
    if (sql.includes("to_regclass")) return {rows:[{name:"letter_preferences"}]};
    if (sql.includes("SELECT * FROM breev_objects")) return {rows:pending ? [object] : []};
    if (sql.includes("DELETE FROM breev_objects")) {
      assert.deepEqual(args,["example","v1"]);
      pending = false;
    }
    return {rows:[]};
  });
  let attempts = 0;
  t.mock.method(b2,"remove",async () => {
    if (++attempts === 1) throw Error("temporary outage");
  });
  await assert.rejects(purgeUnlinked(),/temporary outage/);
  assert.equal(pending,true);
  await purgeUnlinked();
  assert.equal(pending,false);
  assert.equal(attempts,2);
});
