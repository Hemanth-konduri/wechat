import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "./api";
import { decryptMessagePayload, encryptEditedPayload, encryptMessageForMembers } from "./e2ee";
import { socket } from "./socket";
import type { DecryptedMessageItem } from "../types/messaging";

type Entry = { mine: boolean; name: string | null; indexes: number[] };
type State = { closed: boolean; revision: number; entries: Entry[]; unreadable: number };
type Wire = {
  closed: boolean; revision: number;
  responses: { ciphertext: string; key: string | null; name: string | null; mine: boolean }[];
};

export function useCardResponses(message: DecryptedMessageItem, userId: string, size: number) {
  const { id, senderId, wrappedKey } = message;
  const visibility = message.decryptedPayload?.visibility;
  const multiple = !!message.decryptedPayload?.poll?.allowMultiple;
  const demo = import.meta.env.DEV && wrappedKey === "preview";
  const path = "/api/messages/" + id + "/responses";
  const [state, setState] = useState<State | null>(() => demo ? {
    closed: false, revision: 0, unreadable: 0, entries: id === "sample-plans" ? ["Eleanor Pena","Dustin Lane","Esther Henry","Lucas Bennett"].map((name,i) => ({mine:false,name,indexes:[i < 3 ? 0 : 1]})) : [],
  } : null);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);

  const refresh = useCallback(async (body?: string) => {
    if (demo || !wrappedKey) return;
    const sequence = ++request.current;
    try {
      const data = await apiFetch<Wire>(path, body ? {method:"POST",body} : {});
      const rows = await Promise.all(data.responses.map(async row => {
        try {
          const {answer} = await decryptMessagePayload(userId, row.key ? "" : id, row.ciphertext, row.key ?? wrappedKey);
          if (answer?.id !== id || !Array.isArray(answer.indexes)) return null;
          const indexes = [...new Set(answer.indexes)];
          if ((!multiple && indexes.length > 1) || indexes.some(i => !Number.isInteger(i) || i < 0 || i >= size)) return null;
          return { mine: row.mine, name: row.name, indexes };
        } catch { return null; }
      }));
      if (sequence !== request.current) return;
      const entries = rows.filter((r): r is Entry => !!r);
      setState({closed:data.closed, revision:data.revision, entries, unreadable:rows.length-entries.length});
      setFailed(false);
    } catch (err) {
      if (sequence === request.current && !body) setFailed(true);
      if (body) throw err;
    }
  }, [demo, wrappedKey, path, id, userId, size, multiple]);

  useEffect(() => {
    if (demo) return;
    const load = () => { void refresh(); };
    const changed = (target:string) => { if (id === target) load(); };
    load();
    socket.on("card_changed", changed);
    socket.on("connect", load);
    return () => {
      ++request.current;
      socket.off("card_changed", changed);
      socket.off("connect", load);
    };
  }, [demo, refresh, id]);

  async function respond(indexes: number[]) {
    if (!wrappedKey || senderId === userId || !state || state.closed) return;
    if (demo) {
      setState({...state,entries:[...state.entries.filter(e => !e.mine),{mine:true,name:"You",indexes}]});
      return;
    }
    const payload = { text:"", answer:{id,indexes} };
    if (visibility === "private") {
      const {ciphertext, recipients} = await encryptMessageForMembers(payload, [senderId,userId], userId);
      const key = (member:string) => recipients.find(r => r.recipientId === member)?.wrappedKey;
      await refresh(JSON.stringify({ciphertext,authorKey:key(senderId),voterKey:key(userId)}));
    } else {
      const ciphertext = await encryptEditedPayload(userId,id,wrappedKey,payload);
      await refresh(JSON.stringify({ciphertext}));
    }
  }
  return { state, respond, failed, refresh };
}
