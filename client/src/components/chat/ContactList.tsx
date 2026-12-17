import type { ContactEntry } from "../../types/social";
import { UserAvatar } from "./UserAvatar";

export interface ContactListItem extends ContactEntry {
  avatarUrl?: string | null;
}

interface ContactListProps {
  contacts: ContactListItem[];
  onStartDirectChat: (contact: ContactListItem) => void;
}

export function ContactList({ contacts, onStartDirectChat }: ContactListProps) {
  if (contacts.length === 0) return null;

  return (
    <section className="space-y-1">
      <div className="flex items-center justify-between px-2 py-1">
        <h3 className="text-[12px] font-semibold text-[#6D807C]">Contacts</h3>
        <span className="text-[11px] text-[#A1A1AA]">{contacts.length}</span>
      </div>
      <ul className="space-y-0.5">
        {contacts.map((contact) => {
          const name = contact.nickname || contact.displayName;
          return (
            <li key={contact.id}>
              <button
                type="button"
                onClick={() => onStartDirectChat(contact)}
                className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition duration-150 hover:bg-white/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#26756B]/40"
              >
                <UserAvatar
                  seed={contact.id}
                  name={name}
                  avatarBlobId={contact.avatarBlobId}
                  avatarUrl={contact.avatarUrl}
                  size="md"
                  isOnline={contact.isOnline}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium text-[#203C39]">
                    {name}
                  </p>
                  <p className="truncate text-[12px] text-[#6D807C]">
                    {contact.isOnline
                      ? "Online"
                      : contact.about || `@${contact.username}`}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
