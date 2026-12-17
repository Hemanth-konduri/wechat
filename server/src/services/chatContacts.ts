import { sql } from "drizzle-orm";
import { withUserTx, type DbTx } from "../db";
import { contacts } from "../db/schema";

// Contact ownership is directional. Receiving an unsolicited chat must never
// give its sender access to the recipient's contacts-only information.
export async function syncChatContacts(
  tx: DbTx,
  ownerId: string,
  conversationId?: string
) {
  const result = await tx.execute(sql`
    INSERT INTO contacts (owner_id, contact_id, status)
    SELECT mine.user_id, peer.user_id, 'accepted'
    FROM conversation_members mine
    JOIN conversations c ON c.id = mine.conversation_id AND c.type = 'direct'
    JOIN conversation_members peer ON peer.conversation_id = c.id
      AND peer.user_id <> mine.user_id AND peer.left_at IS NULL
    JOIN users u ON u.id = peer.user_id AND u.is_active = true
    WHERE mine.user_id = ${ownerId} AND mine.left_at IS NULL
      ${conversationId ? sql`AND c.id = ${conversationId}` : sql.empty()}
      AND NOT EXISTS (
        SELECT 1 FROM contacts saved
        WHERE (saved.owner_id = mine.user_id AND saved.contact_id = peer.user_id)
           OR (saved.owner_id = peer.user_id AND saved.contact_id = mine.user_id
               AND saved.status <> 'accepted')
      )
      AND NOT EXISTS (
        SELECT 1 FROM blocks b
        WHERE (b.blocker_id = mine.user_id AND b.blocked_id = peer.user_id)
           OR (b.blocker_id = peer.user_id AND b.blocked_id = mine.user_id)
      )
      AND (c.created_by = mine.user_id OR EXISTS (
        SELECT 1 FROM messages m
        WHERE m.conversation_id = c.id AND m.sender_id = mine.user_id
      ))
    ON CONFLICT (owner_id, contact_id) DO NOTHING
  `);
  return (result.rowCount ?? 0) > 0;
}

export function backfillChatContacts(ownerId: string) {
  return withUserTx(ownerId, (tx) => syncChatContacts(tx, ownerId));
}

// Keep an explicit opt-out so opening Contacts cannot undo a removal or block.
export async function dismissContact(tx: DbTx, ownerId: string, contactId: string) {
  await tx.insert(contacts)
    .values([
      { ownerId, contactId, status: "rejected" },
      { ownerId: contactId, contactId: ownerId, status: "rejected" },
    ])
    .onConflictDoUpdate({
      target: [contacts.ownerId, contacts.contactId],
      set: { status: "rejected", nickname: null },
    });
}
