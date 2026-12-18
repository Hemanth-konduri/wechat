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
  loadingConversations?: boolean;
  loadFailure: string | null;
  onRetryLoad: () => void;
  contacts: ContactListItem[];
  lastPreviews: Record<string, string>;
  avatarMap?: Record<string, string>;
  activeConvId: string | null;
  selectedChannel: ChannelSummary | null;
  onCreateChannel: () => void;
  selectedStoryId: string | null;
  searchFilter: string;
  isPreview?: boolean;
  groupsInitialMode?: "list" | "create";
  stories: DecryptedStoryItem[];
  storiesLoading: boolean;
  storiesError: string | null;
  onChangeSearch: (value: string) => void;
  onSelectSection: (section: NavigationSection) => void;
  onSelectConversation: (convId: string) => void;
  onStartDirectChat: (contact: ContactListItem) => void;
  onConversationCreated: (conv: ConversationSummary) => void;
  onContactsUpdated: (contacts: ContactListItem[]) => void;
  onSelectChannel: (channel: ChannelSummary) => void;
  onSelectStory: (
    story: DecryptedStoryItem,
    authorStories: DecryptedStoryItem[]
  ) => void;
  onManageStories: () => void;
  onCreateStory: (mode: "media" | "text" | "voice") => void;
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
  loadingConversations = false,
  contacts,
  loadFailure,
  onRetryLoad,
  lastPreviews,
  avatarMap = {},
  activeConvId,
  selectedChannel,
  onCreateChannel,
  selectedStoryId,
  searchFilter,
  isPreview = false,
  groupsInitialMode = "list",
  stories,
  storiesLoading,
  storiesError,
  onChangeSearch,
  onSelectSection,
  onSelectConversation,
  onStartDirectChat,
  onConversationCreated,
  onContactsUpdated,
  onSelectChannel,
  onSelectStory,
  onManageStories,
  onCreateStory,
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
            loading={loadingConversations}
            loadFailure={loadFailure}
            onRetryLoad={onRetryLoad}
            contacts={contacts}
            lastPreviews={lastPreviews}
            avatarMap={avatarMap}
            activeConvId={activeConvId}
            searchFilter={searchFilter}
            isPreview={isPreview}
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
            loading={loadingConversations}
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
            selectedChannel={selectedChannel}
            onCreate={onCreateChannel}
            isPreview={isPreview}
            onSelectChannel={onSelectChannel}
          />
        )}

        {activeNav === "stories" && (
          <StoriesPanel
            currentUserId={currentUser.id}
            currentUserName={currentUser.displayName}
            currentUserAvatarBlobId={currentUser.avatarBlobId}
            contacts={contacts}
            selectedStoryId={selectedStoryId}
            avatarMap={avatarMap}
            stories={stories}
            loading={storiesLoading}
            error={storiesError}
            onSelectStory={onSelectStory}
            onManageStories={onManageStories}
            onCreateStory={onCreateStory}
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
