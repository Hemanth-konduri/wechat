import type { AuthUser } from "../../types/auth";
import type { ChannelSummary, DecryptedStoryItem } from "../../types/community";
import type { E2EEStatusState } from "../../types/keys";
import type { ConversationSummary } from "../../types/messaging";
import type { ContactListItem } from "./ContactList";
import { ConversationList } from "./ConversationList";
import type { NavigationSection } from "./NavigationRail";
import { ChannelsPanel } from "./panels/ChannelsPanel";
import { ContactsPanel } from "./panels/ContactsPanel";
import { GroupsPanel } from "./panels/GroupsPanel";
import { NewChatPanel } from "./panels/NewChatPanel";
import { ProfilePanel } from "./panels/ProfilePanel";
import { SettingsPanel } from "./panels/SettingsPanel";
import { StoriesPanel } from "./panels/StoriesPanel";

interface DynamicPanelProps {
  activeNav: NavigationSection;
  mobileVisible: boolean;
  currentUser: AuthUser;
  e2eeStatus: E2EEStatusState;
  conversations: ConversationSummary[];
  contacts: ContactListItem[];
  lastPreviews: Record<string, string>;
  avatarMap?: Record<string, string>;
  activeConvId: string | null;
  selectedChannelId: string | null;
  selectedStoryId: string | null;
  searchFilter: string;
  isPreview?: boolean;
  groupsInitialMode?: "list" | "create";
  onChangeSearch: (value: string) => void;
  onSelectSection: (section: NavigationSection) => void;
  onSelectConversation: (convId: string) => void;
  onStartDirectChat: (contact: ContactListItem) => void;
  onConversationCreated: (conv: ConversationSummary) => void;
  onContactsUpdated: (contacts: ContactListItem[]) => void;
  onSelectChannel: (channel: ChannelSummary) => void;
  onSelectStory: (story: DecryptedStoryItem) => void;
  onNewGroup: () => void;
  onLogout: () => void;
  getTitle: (conv: ConversationSummary) => string;
}

export function DynamicPanel({
  activeNav,
  mobileVisible,
  currentUser,
  e2eeStatus,
  conversations,
  contacts,
  lastPreviews,
  avatarMap = {},
  activeConvId,
  selectedChannelId,
  selectedStoryId,
  searchFilter,
  isPreview = false,
  groupsInitialMode = "list",
  onChangeSearch,
  onSelectSection,
  onSelectConversation,
  onStartDirectChat,
  onConversationCreated,
  onContactsUpdated,
  onSelectChannel,
  onSelectStory,
  onNewGroup,
  onLogout,
  getTitle,
}: DynamicPanelProps) {
  return (
    <aside
      aria-label="Secondary navigation panel"
      className={`dynamic-panel ${
        mobileVisible ? "flex pb-16 md:pb-0" : "hidden md:flex"
      } flex-col`}
    >
      <div className="min-h-0 flex-1 overflow-hidden">
        {activeNav === "chats" && (
          <ConversationList
            currentUserId={currentUser.id}
            conversations={conversations}
            contacts={contacts}
            lastPreviews={lastPreviews}
            avatarMap={avatarMap}
            activeConvId={activeConvId}
            searchFilter={searchFilter}
            onChangeSearch={onChangeSearch}
            onSelectConversation={onSelectConversation}
            onStartDirectChat={onStartDirectChat}
            onNewChat={() => onSelectSection("new_chat")}
            onNewGroup={onNewGroup}
            onOpenContacts={() => onSelectSection("contacts")}
            getTitle={getTitle}
          />
        )}

        {activeNav === "contacts" && (
          <ContactsPanel
            contacts={contacts}
            avatarMap={avatarMap}
            isPreview={isPreview}
            onSelectContact={onStartDirectChat}
            onContactsUpdated={onContactsUpdated}
          />
        )}

        {activeNav === "groups" && (
          <GroupsPanel
            currentUserId={currentUser.id}
            conversations={conversations}
            contacts={contacts}
            lastPreviews={lastPreviews}
            avatarMap={avatarMap}
            activeConvId={activeConvId}
            isPreview={isPreview}
            initialMode={groupsInitialMode}
            onSelectConversation={onSelectConversation}
            onGroupCreated={onConversationCreated}
          />
        )}

        {activeNav === "channels" && (
          <ChannelsPanel
            selectedChannelId={selectedChannelId}
            isPreview={isPreview}
            onSelectChannel={onSelectChannel}
          />
        )}

        {activeNav === "stories" && (
          <StoriesPanel
            currentUserId={currentUser.id}
            currentUserName={currentUser.displayName}
            currentUserAvatarBlobId={currentUser.avatarBlobId}
            selectedStoryId={selectedStoryId}
            avatarMap={avatarMap}
            isPreview={isPreview}
            onSelectStory={onSelectStory}
          />
        )}

        {activeNav === "settings" && (
          <SettingsPanel
            currentUser={currentUser}
            avatarUrl={avatarMap[currentUser.id]}
            e2eeStatus={e2eeStatus}
            isPreview={isPreview}
            onOpenProfile={() => onSelectSection("profile")}
            onLogout={onLogout}
          />
        )}

        {activeNav === "profile" && (
          <ProfilePanel
            currentUser={currentUser}
            avatarUrl={avatarMap[currentUser.id]}
            e2eeStatus={e2eeStatus}
            isPreview={isPreview}
          />
        )}

        {activeNav === "new_chat" && (
          <NewChatPanel
            contacts={contacts}
            conversations={conversations}
            avatarMap={avatarMap}
            isPreview={isPreview}
            onBack={() => onSelectSection("chats")}
            onNewGroup={onNewGroup}
            onSelectContact={onStartDirectChat}
            onCreatedConversation={onConversationCreated}
          />
        )}
      </div>
    </aside>
  );
}
