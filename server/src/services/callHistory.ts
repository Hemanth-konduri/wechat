import { pool } from "../db";
import type { CallRecord } from "../types/chat";

let ready: Promise<void> | undefined;
async function ensureHistory() {
  ready ??= pool.query(`CREATE TABLE IF NOT EXISTS chat_call_history (
  id UUID PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  caller UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('audio','video')),
  outcome TEXT NOT NULL CHECK (outcome IN ('connected','missed','declined','busy','failed')),
  seconds INTEGER NOT NULL CHECK (seconds >= 0),
  created_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS chat_call_history_recent ON chat_call_history(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS chat_call_history_expiry ON chat_call_history(expires_at) WHERE expires_at IS NOT NULL;`).then(() => {
    const purge = () => void pool.query("DELETE FROM chat_call_history WHERE expires_at <= now()")
      .catch(() => console.error("Could not clean up expired call history"));
    purge();
    setInterval(purge, 3600000).unref();
  }).catch(error => { ready = undefined; throw error; });
  return ready;
}

export async function saveCall(row: CallRecord) {
  await ensureHistory();
  await pool.query(`INSERT INTO chat_call_history
    (id,conversation_id,caller,recipient,media_type,outcome,seconds,created_at,expires_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,
    [row.id,row.conversationId,row.caller,row.recipient,row.mediaType,row.outcome,row.seconds,row.createdAt,row.expiresAt]);
}

export async function recentCalls(conversationId:string, userId:string, before:Date | null, limit:number) {
  await ensureHistory();
  const res = await pool.query<CallRecord>(`SELECT id, conversation_id AS "conversationId", caller,
    recipient, media_type AS "mediaType", outcome, seconds, created_at AS "createdAt", expires_at AS "expiresAt"
    FROM chat_call_history WHERE conversation_id=$1 AND (caller=$2 OR recipient=$2)
    AND (expires_at IS NULL OR expires_at>now()) AND ($3::timestamptz IS NULL OR created_at<$3)
    ORDER BY created_at DESC LIMIT $4`, [conversationId,userId,before,limit]);
  return res.rows;
}
