import { pool } from "../db";
import { getSocketServer } from "../sockets/hub";

let setup: Promise<void> | undefined;
export function preparePostOffice() {
  return (setup ??= (async () => {
    const check = await pool.query("SELECT to_regclass('letter_preferences') AS name");
    if (!check.rows[0].name)
      await pool.query(`CREATE TABLE IF NOT EXISTS little_letters (
 id uuid PRIMARY KEY,
 sender uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 recipient uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 parent uuid REFERENCES little_letters(id) ON DELETE SET NULL,
 created timestamptz NOT NULL DEFAULT now(), arrive timestamptz NOT NULL,
 unlock timestamptz NOT NULL, delivered timestamptz, opened timestamptz,
 cancelled boolean NOT NULL DEFAULT false, receipt boolean NOT NULL DEFAULT false,
 cover jsonb NOT NULL, body text NOT NULL, sender_key text NOT NULL, recipient_key text NOT NULL,
 answer text, failures integer DEFAULT 0, retry_at timestamptz, reaction text,
 CHECK (unlock >= arrive)
);
CREATE INDEX IF NOT EXISTS letters_out ON little_letters(sender, created DESC);
CREATE INDEX IF NOT EXISTS letters_in ON little_letters(recipient, arrive DESC);
CREATE INDEX IF NOT EXISTS letters_due ON little_letters(arrive) WHERE delivered IS NULL AND NOT cancelled;
CREATE TABLE IF NOT EXISTS letter_attachments (
 letter_id uuid REFERENCES little_letters(id) ON DELETE CASCADE,
 position integer, payload bytea NOT NULL, PRIMARY KEY(letter_id,position)
);
CREATE TABLE IF NOT EXISTS letter_keepsakes (
 letter_id uuid REFERENCES little_letters(id) ON DELETE CASCADE,
 owner uuid REFERENCES users(id) ON DELETE CASCADE,
 collection text NOT NULL, PRIMARY KEY(letter_id,owner)
);
CREATE TABLE IF NOT EXISTS letter_preferences (
 owner uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 audience text NOT NULL DEFAULT 'friends' CHECK(audience IN ('friends','contacts','nobody'))
);`);
  })().catch((e) => {
    setup = undefined;
    throw e;
  }));
}

export function notify(owner: string, from?: string) {
  getSocketServer()
    ?.to("user:" + owner)
    .emit("letters_changed", from);
}

// PostgreSQL is the durable queue. Only the worker claiming a due row sends its notification.
export async function deliver() {
  await preparePostOffice();
  const { rows } = await pool.query(`
    WITH due AS (
      SELECT id FROM little_letters WHERE arrive<=now() AND delivered IS NULL AND NOT cancelled
      ORDER BY arrive LIMIT 100 FOR UPDATE SKIP LOCKED
    )
    UPDATE little_letters l SET delivered=now(), cancelled=(
      EXISTS(SELECT FROM blocks WHERE (blocker_id=l.sender AND blocked_id=l.recipient)
        OR (blocker_id=l.recipient AND blocked_id=l.sender)) OR
      (l.sender<>l.recipient AND EXISTS (SELECT FROM letter_preferences p WHERE p.owner=l.recipient AND
        (p.audience='nobody' OR (p.audience='contacts' AND NOT EXISTS
          (SELECT FROM contacts WHERE owner_id=l.recipient AND contact_id=l.sender AND status='accepted')))))
    ) FROM due WHERE l.id=due.id
    RETURNING l.sender,l.recipient,l.cancelled,(SELECT display_name FROM users WHERE id=l.sender) AS name`);
  for (const row of rows) {
    if (!row.cancelled) notify(row.recipient, row.name);
    if (row.sender !== row.recipient) notify(row.sender);
  }
}
export function startPostOffice() {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await deliver();
    } catch {
      console.warn("Letter delivery unavailable. Check the database and Little Letters migration.");
    } finally {
      busy = false;
    }
  };
  void tick();
  setInterval(tick, 15000).unref();
}
