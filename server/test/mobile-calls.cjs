const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { Server } = require("socket.io");
const { io: connect } = require("../../client/node_modules/socket.io-client");

test("presence and call routing across a phone and laptop", {timeout: 30000}, async t => {
  process.env.DATABASE_URL = "postgres://localhost:1/unused";
  const db = require("../dist/db");
  const records = [];
  t.mock.method(require("../dist/services/callHistory"), "saveCall", async row => { records.push(row); });
  const privacy = require("../dist/services/privacy");
  const crypto = require("../dist/utils/crypto");
  const {registerChatHandlers} = require("../dist/sockets/chatSocket");
  const {isUserOnline} = require("../dist/sockets/presence");
  t.mock.method(crypto, "verifyAccessToken", sub => ({sub, username:sub, sid:sub}));
  t.mock.method(privacy, "getUserPrivacySettings", async () => null);
  t.mock.method(privacy, "canViewSetting", async () => true);
  t.mock.method(db, "withUserTx", async () => 0);
  t.mock.method(db.db, "insert", () => ({values: () => ({onConflictDoUpdate:async () => {}})}));
  t.mock.method(db.db, "select", fields => ({
    from(){return this}, innerJoin(){return this},
    where(){
      if (fields.blockerId) return {limit:async () => []};
      if (fields.contactId) return [{contactId:"caller"}];
      if (fields.userId) return new Promise(resolve => setTimeout(() => resolve([{userId:"caller",name:"Real",handle:"real"},{userId:"11111111-1111-4111-8111-111111111111"}]), 40));
      return [];
    }
  }));

  const io = new Server();
  registerChatHandlers(io);
  const http = require("node:http").createServer();
  io.attach(http);
  http.listen(0, "127.0.0.1");
  await once(http,"listening");
  const clients = [];
  t.after(async () => {
    clients.forEach(c => c.disconnect());
    await io.close();
  });
  async function device(token) {
    const client = connect("http://127.0.0.1:"+http.address().port, {
      forceNew:true, auth:{token}, transports:["websocket"], reconnection:false
    });
    clients.push(client);
    await once(client, "connect");
    return client;
  }
  const caller = await device("caller");
  const online = once(caller,"presence_update");
  const phone = await device("11111111-1111-4111-8111-111111111111");
  assert.equal((await online)[0].isOnline,true);
  const laptop = await device("11111111-1111-4111-8111-111111111111");
  const order = [];
  phone.onAny(name => order.push(name));
  const ice = once(phone, "call_ice");
  const call = {callId:"first",targetUserId:"11111111-1111-4111-8111-111111111111",conversationId:"22222222-2222-4222-8222-222222222222"};
  const offer = once(phone,"call_offer");
  caller.emit("call_offer", {...call,callerName:"Forged",mediaType:"audio",sdp:{type:"offer",sdp:"offer"}});
  caller.emit("call_ice", {...call,candidate:{candidate:"test"}});
  await ice;
  assert.equal((await offer)[0].callerName,"Real");
  assert.deepEqual(order,["call_offer","call_ice"]);
  const stopped = once(laptop,"call_end");
  const answered = once(caller,"call_answer");
  phone.emit("call_answer",{...call,targetUserId:"caller",sdp:{type:"answer",sdp:"answer"}});
  await Promise.all([stopped,answered]);
  caller.emit("call_connected",{callId:call.callId});
  const retry = once(phone,"call_restart");
  caller.emit("call_restart",{...call,sdp:{type:"offer",sdp:"fresh"}});
  assert.equal((await retry)[0].sdp.sdp,"fresh");
  const response = once(caller,"call_restart");
  laptop.emit("call_restart",{...call,targetUserId:"caller",sdp:{type:"answer",sdp:"wrong device"}});
  phone.emit("call_restart",{...call,targetUserId:"caller",sdp:{type:"answer",sdp:"accepted"}});
  assert.equal((await response)[0].sdp.sdp,"accepted");
  const forwarded = once(caller,"call_ice");
  phone.emit("call_ice",{...call,targetUserId:"caller",candidate:{candidate:"new",sdpMid:"0",usernameFragment:"abcd"}});
  assert.equal((await forwarded)[0].candidate.usernameFragment,"abcd");
  const gone = once(io.sockets.sockets.get(laptop.id),"disconnect");
  laptop.disconnect();
  await gone;
  assert.equal(isUserOnline("11111111-1111-4111-8111-111111111111"),true);
  const logged = once(caller,"call_history");
  const ended = once(caller,"call_end");
  const offline = once(caller,"presence_update");
  phone.disconnect();
  await ended;
  const [entry] = await logged;
  assert.equal(entry.outcome,"connected");
  assert.equal(entry.mediaType,"audio");
  assert.equal(entry.caller,"caller");
  assert.equal(entry.recipient,call.targetUserId);
  assert.ok(entry.seconds >= 1);
  assert.deepEqual(records,[entry]);
  assert.equal((await offline)[0].isOnline,false);
  assert.equal(isUserOnline("11111111-1111-4111-8111-111111111111"),false);
  const missed = once(caller,"call_history");
  caller.emit("call_offer",{...call,callId:"second",mediaType:"video",sdp:{type:"offer",sdp:"offer"}});
  assert.equal((await missed)[0].outcome,"missed");
  const again = await device(call.targetUserId);
  const incoming = once(again,"call_offer");
  caller.emit("call_offer",{...call,callId:"third",mediaType:"video",sdp:{type:"offer",sdp:"offer"}});
  await incoming;
  const both = [once(caller,"call_history"),once(again,"call_history")];
  again.emit("call_end",{callId:"third",targetUserId:"caller",reason:"declined"});
  const [[out],[received]] = await Promise.all(both);
  assert.deepEqual(out,received);
  assert.equal(received.outcome,"declined");
  assert.equal(received.mediaType,"video");
  assert.equal(received.seconds,0);
  assert.equal(records.length,3);
});