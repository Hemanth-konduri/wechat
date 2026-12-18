const {test} = require("node:test");
const assert = require("node:assert/strict");
const {transformSync} = require("esbuild");
const {readFileSync} = require("node:fs");
const tick = () => new Promise(resolve => setImmediate(resolve));

// Deterministic hook slots let each test delay individual network operations.
function fixture(api) {
  let cursor = 0;
  const slots = [];
  const react = {
    useMemo: fn => fn(),
    useCallback: fn => fn,
    useEffect(fn) { const i = cursor++; if (!slots[i]) { slots[i] = true; fn(); } },
    useRef(initial) { const i=cursor++; return slots[i] ??= {current:initial}; },
    useState(initial) {
      const i=cursor++;
      if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
      return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }];
    }
  };
  const e2ee = {
    encryptMessageForMembers: async payload => ({ciphertext:"encrypted-" + payload.text,recipients:[]}),
    encryptEditedPayload: async (_user,_id,_key,payload) => JSON.stringify(payload),
    decryptMessagePayload: async (_user,_id,body) => JSON.parse(body),
    formatPayloadPreview: p => p.text,
  };
  const modules = {react,"../lib/api":api,"./api":api,"../lib/e2ee":e2ee,"./e2ee":e2ee,
    "../lib/mediaCrypto":{}, "./socket":{socket:{on(){},off(){}}}};
  function load(file) {
    const {code} = transformSync(readFileSync(require.resolve(file),"utf8"), {
      loader:"ts", format:"cjs", define:{"import.meta.env.DEV":"false"}
    });
    const mod = {};
    new Function("module","require",code)(mod, name => modules[name]);
    return mod.exports;
  }
  const hooks = modules["../hooks/useChatWrites"] = load("../src/hooks/useChatWrites.ts");
  const {useCardResponses} = load("../src/lib/useCardResponses.ts");
  const current = {current:"chat"};
  let saved = [];
  return {
    current, saved:()=>saved,
    render() {
      cursor=0;
      return hooks.useChatWrites({id:"me"},current.current,current,saved,fn=>{saved=fn(saved)},()=>{});
    },
    card() {
      cursor=0;
      return useCardResponses({id:"poll",senderId:"creator",wrappedKey:"key",
        decryptedPayload:{visibility:"totals"}}, "me", 2);
    }
  };
}
const chat = {id:"chat",members:[{userId:"me"}]};
test("queued replies appear immediately, preserve order and never cross chats", async () => {
  const waiters=[];
  const f=fixture({sendEncryptedMessage: env=>new Promise(resolve=>waiters.push(() =>
    resolve({message:{...env,id:env.clientMsgId,senderId:"me"}})))});
  const {send}=f.render();
  send(chat,"text",{text:"one"},"original");
  send(chat,"text",{text:"two"});
  assert.deepEqual(f.render().messages.map(m=>m.decryptedText),["one","two"]);
  assert.equal(f.render().messages[0].replyToId,"original");
  await tick();
  assert.equal(waiters.length,1);
  waiters.shift()();
  await tick();
  assert.deepEqual(f.render().messages.map(m=>!!m.pending),[false,true]);
  f.current.current="other";
  waiters.shift()();
  await tick();
  assert.deepEqual(f.render().messages,[]);
  assert.equal(f.saved().length,1);
});
test("failed message retries once with the same encrypted envelope",async()=>{
  const attempts=[];
  const f=fixture({sendEncryptedMessage:async env=>{
    attempts.push(env);
    if(attempts.length===1) throw Error("offline");
    return {message:{...env,id:"ok",senderId:"me"}};
  }});
  f.render().send(chat,"text",{text:"hello"});
  await tick();
  const [failed]=f.render().messages;
  assert.equal(failed.sendError,"offline");
  failed.retry();failed.retry();
  await tick();
  assert.equal(attempts.length,2);
  assert.equal(attempts[0],attempts[1]);
  assert.equal(f.render().messages.length,1);
  assert.equal(f.render().messages[0].id,"ok");
});
test("card selection is instant and reverts to the confirmed choice on failure",async()=>{
  let reject;
  const f=fixture({apiFetch:async (_path,opts)=>opts.body ? new Promise((_,r)=>reject=r) :
    {closed:false,revision:1,responses:[{mine:true,ciphertext:JSON.stringify({answer:{id:"poll",indexes:[0]}})}]}});
  f.card();await tick();
  const result=f.card().respond([1]);
  assert.deepEqual(f.card().state.entries[0].indexes,[1]);
  await tick();
  reject(Error("closed"));
  await assert.rejects(result,/closed/);
  assert.deepEqual(f.card().state.entries[0].indexes,[0]);
});
