import { Router } from "express";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db, withUserTx } from "../db";
import { getSocketServer } from "../sockets/hub";


export const cardVisibility = z.enum(["private", "totals", "names"]);
let setup: Promise<void> | undefined;
export function ensureCards() {
  setup ??= (async () => {
    const check = await db.execute(sql`SELECT to_regclass('chat_answers') AS name`);
    if (!check.rows[0]?.name) await db.execute(sql`
CREATE TABLE IF NOT EXISTS chat_cards (
  message_id UUID PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  visibility TEXT NOT NULL CHECK (visibility IN ('private','totals','names')),
  revision INTEGER NOT NULL DEFAULT 0,
  closed BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE IF NOT EXISTS chat_answers (
  message_id UUID NOT NULL REFERENCES chat_cards(message_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ciphertext TEXT NOT NULL,
  author_key TEXT,
  voter_key TEXT,
  PRIMARY KEY (message_id, user_id)
);
    `);
  })().catch(err => { setup = undefined; throw err; });
  return setup;
}

export class CardConflict extends Error {}

const encoded = z.string().min(4).max(8192).base64();
const ballot = z.object({
  ciphertext: encoded, authorKey: encoded.optional(), voterKey: encoded.optional(),
});
export const cardRoutes = Router();
cardRoutes.route("/:id/responses").all(async (req,res) => {
  const { userId } = req.auth!;
  const id = z.string().uuid().safeParse(req.params.id);
  const write = req.method === "POST";
  const answer = ballot.safeParse(req.body);
  if (!id.success || (write && !answer.success) || (!write && req.method !== "GET")) {
    res.status(400).json({ error: "Invalid card request" });
    return;
  }
  const messageId = id.data;
  try {
    await ensureCards();
    const state = await withUserTx(userId, async tx => {
      const {rows:[card]} = await tx.execute<{
        author:string; visibility:string; closed:boolean; revision:number; conversation:string;
      }>(sql`
        SELECT m.sender_id AS author, m.conversation_id AS conversation, c.visibility,c.closed,c.revision
        FROM chat_cards c JOIN messages m ON m.id=c.message_id
        JOIN conversation_members cm ON cm.conversation_id=m.conversation_id
        JOIN message_recipients r ON r.message_id=m.id AND r.recipient_id=cm.user_id
        WHERE c.message_id=${messageId} AND cm.user_id=${userId} AND cm.left_at IS NULL
        AND m.deleted_at IS NULL AND (m.expires_at IS NULL OR m.expires_at > now())
        FOR UPDATE OF c
      `);
      if (!card) return;
      const owner = userId === card.author;
      const privateMode = card.visibility === "private";
      if (write && answer.success) {
        if (owner || card.closed) throw new CardConflict();
        const {ciphertext,authorKey,voterKey} = answer.data;
        if (privateMode && (!authorKey || !voterKey)) return;
        const active = await tx.execute(sql`SELECT 1 FROM conversation_members
          WHERE conversation_id=${card.conversation} AND user_id=${card.author} AND left_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM blocks WHERE (blocker_id=${userId} AND blocked_id=${card.author})
            OR (blocker_id=${card.author} AND blocked_id=${userId}))`);
        if (!active.rows.length) return;
        await tx.execute(sql`INSERT INTO chat_answers(message_id,user_id,ciphertext,author_key,voter_key)
          VALUES(${messageId},${userId},${ciphertext},${authorKey ?? null},${voterKey ?? null})
          ON CONFLICT(message_id,user_id) DO UPDATE SET ciphertext=excluded.ciphertext,
            author_key=excluded.author_key,voter_key=excluded.voter_key`);
        await tx.execute(sql`UPDATE chat_cards SET revision=revision+1 WHERE message_id=${messageId}`);
        card.revision++;
      }
      const names = owner || card.visibility === "names";
      const rows = await tx.execute(sql`
        SELECT a.ciphertext, a.user_id=${userId} AS mine,
          CASE WHEN ${names} THEN u.display_name END AS name,
          CASE WHEN ${privateMode} THEN CASE WHEN ${owner} THEN a.author_key ELSE a.voter_key END END AS key
        FROM chat_answers a JOIN users u ON u.id=a.user_id
        WHERE a.message_id=${messageId} AND (${owner || !privateMode} OR a.user_id=${userId})
        ORDER BY random()
      `);
      const notify = write && !privateMode ? (await tx.execute<{id:string}>(sql`
        SELECT user_id AS id FROM conversation_members WHERE conversation_id=${card.conversation} AND left_at IS NULL
      `)).rows.map(r => r.id) : [card.author,userId];
      return { notify, data: { closed: card.closed, revision: owner ? card.revision : 0, responses: rows.rows } };
    });
    if (!state) { res.status(404).json({error:"Card unavailable"}); return; }
    if (write) for (const id of state.notify) getSocketServer()?.to("user:"+id).emit("card_changed", messageId);
    res.set("Cache-Control","no-store").json(state.data);
  } catch (err) {
    if (err instanceof CardConflict) { res.status(409).json({error:"This card is closed to responses."}); return; }
    console.error("Card response error",err);
    res.status(500).json({error:"Unable to load card responses"});
  }
});
