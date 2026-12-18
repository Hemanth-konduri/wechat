import { callItem } from "./chat/CallHistory";
import type { CallRecord } from "../types/chat";
import { useChatWrites, useWriteQueue } from "../hooks/useChatWrites";
import { refreshAuthSession } from "../lib/api";
import { Bree } from "./bree/Bree";
import { CallOverlay } from "./chat/CallOverlay";
import { SafetyNumberModal } from "./SafetyNumberModal";
import { useWebRtcCall } from "../hooks/useWebRtcCall";
import {lazy,startTransition,Suspense} from "react";
import {useLetters} from "./letters/useLetters";
import { ThemeProvider, ConversationSurface } from "./themes/ThemeProvider";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ApiError,
  createOrOpenDirectConversation,
  deleteEncryptedMessage,
  editEncryptedMessage,
  fetchContactsOverview,
  fetchConversationMessages,
  fetchConversations,
  fetchSettings,
  fetchStories,
  markConversationRead,
  markMessageRead,
  sendEncryptedMessage,
  setEncryptedReaction,
  toggleMessagePin,
  toggleMessageStar,
  updateConversationMembership,
} from "../lib/api";
import {
  decryptMessagePayload,
  decryptMessageReaction,
  decryptMessageText,
  encryptEditedPayload,
  encryptEditedText,
  encryptMessageForMembers,
  encryptMessageReaction,
  formatPayloadPreview,
} from "../lib/e2ee";
import { socket } from "../lib/socket";
import type { AuthUser } from "../types/auth";
import type {
  ChannelSummary,
  DecryptedStoryItem,
  StoryItem,
} from "../types/community";
import type { E2EEStatusState } from "../types/keys";
import type {
  ConversationSummary,
  DecryptedMessageItem,
  EncryptedMessageItem,
  MessageKind,
  MessagePlaintextPayload,
} from "../types/messaging";
import type { ReportPrefill } from "./ActivityModal";
import { ChatLayout } from "./chat/ChatLayout";
import type {
  ChatMessageItem,
  SharedFileEntry,
  SharedMediaEntry,
  StoryRailItem,
} from "./chat/chatTypes";
import type { ContactListItem } from "./chat/ContactList";
import { ConversationHeader } from "./chat/ConversationHeader";
import { ConversationInfo } from "./chat/ConversationInfo";
import { DynamicPanel } from "./chat/DynamicPanel";
import { EmptyConversation } from "./chat/EmptyConversation";
import { MessageComposer } from "./chat/MessageComposer";
import { MessageList } from "./chat/MessageList";
import {
  NavigationRail,
  type NavigationSection,
  type RailContactStory,
} from "./chat/NavigationRail";
import { ChannelHome, CreateChannelView } from "./chat/panels/CreateChannelView";
import { ChannelWorkspaceView } from "./chat/panels/ChannelWorkspaceView";
import { StoryHome } from "./chat/panels/StoryHome";
import type { StoryDraft } from "../lib/storyLibrary";
import { StoryComposerView } from "./chat/panels/StoryComposerView";
import { StoryWorkspaceView } from "./chat/panels/StoryWorkspaceView";
import { GroupInfoModal } from "./GroupInfoModal";
import { RichMessageModal } from "./RichMessageModal";

const Mailbox = lazy(()=>import("./letters/Mailbox"));

export interface DevPreviewBundle {
  conversations: ConversationSummary[];
  contacts: ContactListItem[];
  lastPreviews: Record<string, string>;
  messagesByConv: Record<string, ChatMessageItem[]>;
  stories: StoryRailItem[];
  avatars: Record<string, string>;
  attachments: SharedFileEntry[];
  sharedMedia: SharedMediaEntry[];
  initialConvId: string;
  initialPanel: "letters" | "contacts" | "info" | "channels" | "stories";
}

interface ChatWorkspaceProps {
  currentUser: AuthUser;
  accessToken: string;
  e2eeStatus: E2EEStatusState;
  activeSection?: NavigationSection;
  onSectionChange?: (section: NavigationSection) => void;
  devPreview?: DevPreviewBundle | null;
  onOpenActivity: (prefill?: ReportPrefill) => void;
  onOpenKeys: () => void;
  onLogout: () => void;
}

export function ChatWorkspace({
  currentUser,
  accessToken,
  e2eeStatus,
  activeSection,
  onSectionChange,
  devPreview = null,
  onOpenActivity,
  onOpenKeys,
  onLogout,
}: ChatWorkspaceProps) {
  const isPreview = Boolean(import.meta.env.DEV && devPreview);
  const lastConvStorageKey = `wechat:lastConv:${currentUser.id}`;

  const [isSocketConnected, setIsSocketConnected] = useState(
    isPreview ? true : socket.connected
  );
  const [conversations, setConversations] = useState<ConversationSummary[]>(
    () => (isPreview && devPreview ? devPreview.conversations : [])
  );
  const [chatLoadFailed, setChatLoadFailed] = useState(false);
  const [contactLoadFailed, setContactLoadFailed] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(!isPreview);
  const [contacts, setContacts] = useState<ContactListItem[]>(() =>
    isPreview && devPreview ? devPreview.contacts : []
  );
  const [stories, setStories] = useState<DecryptedStoryItem[]>(() => {
    if (!devPreview) return [];
    const examples = [currentUser, ...devPreview.stories.slice(0, 3).map((item) => ({
      id: item.authorId, username: item.authorUsername, displayName: item.authorDisplayName,
    }))];
    return examples.map((user, i) => ({
      id: "sample-" + i, authorId: user.id, authorUsername: user.username, authorDisplayName: user.displayName,
      createdAt: new Date(Date.now() - (i + 1) * 3600000).toISOString(),
      expiresAt: new Date(Date.now() + (23 - i) * 3600000).toISOString(),
      wrappedKey: "", captionCt: null, mediaBlobId: null, decryptionError: false,
      viewedAt: i === 0 || i === 3 ? new Date().toISOString() : null,
      decryptedCaption: ["Morning light and a fresh sketchbook ☀️", "Where should we meet?", "A little music for the weekend 🎶", "See you at sunset!"][i],
      storyMeta: { mode: "text", duration: 12,
        bgColor: i === 1 ? "linear-gradient(150deg, #e28a60, #a04749)" : undefined,
        poll: i === 1 ? { question: "Saturday plans", options: ["Beach", "Park"] } : undefined },
    }));
  });
  const [storiesLoading, setStoriesLoading] = useState(!isPreview);
  const [storiesError, setStoriesError] = useState<string | null>(null);
  const [lastPreviews, setLastPreviews] = useState<Record<string, string>>(() =>
    isPreview && devPreview ? devPreview.lastPreviews : {}
  );

  const [activeConvId, setActiveConvId] = useState<string | null>(() => {
    if (isPreview && devPreview) return devPreview.initialConvId;
    try {
      return localStorage.getItem(lastConvStorageKey);
    } catch {
      return null;
    }
  });

  const [activeNav, setActiveNav] = useState<NavigationSection>(
    devPreview?.initialPanel === "letters"
      ? "letters"
      : devPreview?.initialPanel === "stories"
        ? "stories"
        : devPreview?.initialPanel === "channels"
          ? "channels"
          : activeSection ?? "chats"
  );

  useEffect(() => {
    if (!isPreview && activeSection && activeSection !== activeNav) {
      setActiveNav(activeSection);
    }
  }, [activeSection, isPreview]);
  const people = useMemo(()=>{
    const peers=conversations.flatMap(conv=>conv.type==="direct"&&conv.peer?[conv.peer]:[]);
    return [...new Map([currentUser,...contacts,...peers].map(p=>[p.id,p])).values()];
  },[currentUser,contacts,conversations]);
  const mail=useLetters(currentUser,people,isPreview);
  const [startWithBree, setStartWithBree] = useState(false);
  const lettersActive=activeNav==="letters";
  const [showDeviceSetup, setShowDeviceSetup] = useState(false);
  const [groupsInitialMode, setGroupsInitialMode] = useState<"list" | "create">(
    "list"
  );
  const [infoDrawerOpen, setInfoDrawerOpen] = useState(false);
  const [storiesRefreshKey, setStoriesRefreshKey] = useState(0);
  const [workspaceView, setWorkspaceView] = useState<
    | { type: "chat" }
    | {
        type: "story";
        story: DecryptedStoryItem;
        authorStories: DecryptedStoryItem[];
      }
    | { type: "story_home" }
    | { type: "story_create"; mode: "media" | "text" | "voice"; draft?: StoryDraft; editing?: DecryptedStoryItem }
    | { type: "channel_create" }
    | { type: "channel"; channel: ChannelSummary }
  >({ type: "chat" });

  const [searchFilter, setSearchFilter] = useState("");
  const [messageSearchQuery, setMessageSearchQuery] = useState("");
  const [enterToSend, setEnterToSend] = useState(true);

  const [savedMessages, setMessages] = useState<ChatMessageItem[]>(() =>
    isPreview && devPreview
      ? devPreview.messagesByConv[devPreview.initialConvId] ?? []
      : []
  );
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [typingByConv, setTypingByConv] = useState<Record<string, string[]>>(
    {}
  );
  const [selectedMsgActionsId, setSelectedMsgActionsId] = useState<
    string | null
  >(null);

  const [composerText, setComposerText] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [replyTo, setReplyTo] = useState<ChatMessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessageItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [cardMenu, setCardMenu] = useState<{ anchor: DOMRect; conversationId: string } | null>(null);
  const currentChat = useRef(activeConvId);
  useEffect(() => { currentChat.current = activeConvId; setCardMenu(null); }, [activeConvId]);

  const { messages, send: enqueue, drafts } = useChatWrites(currentUser, activeConvId, currentChat,
    savedMessages, setMessages, (id,text) => setLastPreviews(prev => ({ ...prev, [id]:text })));
  const visibleRef = useRef(messages);
  visibleRef.current = messages;
  function showReaction(id: string, userId: string, emoji?: string) {
    setMessages(prev => prev.map(m => {
      if (m.id !== id || m.deletedAt) return m;
      const rest = m.decryptedReactions.filter(r => r.userId !== userId);
      return {...m, decryptedReactions: emoji ? [...rest,{userId,emoji}] : rest};
    }));
  }
  const queueAction = useWriteQueue();
  const reactionEvents = useRef(new Map<string, symbol>());
  const reactionWrites = useRef(new Map<string, { confirmed?: string; desired?: string; sequence: number }>());
  useEffect(() => {
    const expiry = savedMessages.reduce((next,m) => m.callRecord?.expiresAt
      ? Math.min(next, Date.parse(m.callRecord.expiresAt)) : next, Infinity);
    if (!Number.isFinite(expiry)) return;
    const timer = window.setTimeout(() => {
      setMessages(prev => prev.filter(m => !m.callRecord?.expiresAt || Date.parse(m.callRecord.expiresAt) > Date.now()));
    }, Math.min(2147483647, Math.max(0,expiry - Date.now())));
    return () => clearTimeout(timer);
  }, [savedMessages]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const decryptItem = useCallback(
    async (item: EncryptedMessageItem): Promise<ChatMessageItem> => {
      if (item.deletedAt) {
        return {
          ...item,
          decryptedText: "This message was deleted",
          decryptionError: false,
          decryptedReactions: [],
        };
      }

      if (!item.wrappedKey) {
        return {
          ...item,
          decryptedText: "Message unavailable",
          decryptionError: true,
          decryptedReactions: [],
        };
      }

      try {
        const payload = await decryptMessagePayload(
          currentUser.id,
          item.id,
          item.ciphertext,
          item.wrappedKey
        );

        const decryptedReactions = await Promise.all(
          item.reactions.map(async (r) => {
            try {
              const emoji = await decryptMessageReaction(
                currentUser.id,
                item.id,
                item.wrappedKey!,
                r.reactionCt
              );
              return { userId: r.userId, emoji };
            } catch {
              return { userId: r.userId, emoji: "•" };
            }
          })
        );

        return {
          ...item,
          decryptedText: payload.text || formatPayloadPreview(payload),
          decryptedMedia: payload.media,
          decryptedPayload: payload,
          decryptionError: false,
          decryptedReactions,
        };
      } catch {
        return {
          ...item,
          decryptedText: "Message unavailable on this device",
          decryptionError: true,
          decryptedReactions: [],
        };
      }
    },
    [currentUser.id]
  );

  const loadConversations = useCallback(async () => {
    if (isPreview) return;
    try {
      const res = await fetchConversations();
      setChatLoadFailed(false);
      setConversations(res.conversations);

      setActiveConvId((prev) => {
        if (!prev) return null;
        return res.conversations.some((c) => c.id === prev) ? prev : null;
      });

      const previewEntries = await Promise.all(
        res.conversations.map(async (conv) => {
          if (!conv.lastMessage) return [conv.id, "No messages yet"] as const;
          if (conv.lastMessage.deletedAt) {
            return [conv.id, "This message was deleted"] as const;
          }
          if (!conv.lastMessage.wrappedKey) {
            return [conv.id, "New message"] as const;
          }
          try {
            const text = await decryptMessageText(
              currentUser.id,
              conv.lastMessage.id,
              conv.lastMessage.ciphertext,
              conv.lastMessage.wrappedKey
            );
            return [conv.id, text] as const;
          } catch {
            return [conv.id, "New message"] as const;
          }
        })
      );
      setLastPreviews(Object.fromEntries(previewEntries));
    } catch {
      setChatLoadFailed(true);
    } finally {
      setLoadingConversations(false);
    }
  }, [currentUser.id, isPreview]);

  const loadContacts = useCallback(() => {
    void fetchContactsOverview()
      .then((res) => {
        setContacts(res.contacts);
        setContactLoadFailed(false);
      })
      .catch(() => setContactLoadFailed(true));
  }, []);

  useEffect(() => {
    if (isPreview) return;
    void loadConversations();
    loadContacts();

    fetchSettings()
      .then((res) => {
        if (res.preferences) {
          setEnterToSend(res.preferences.enterToSend);
        }
      })
      .catch(() => undefined);
  }, [isPreview, loadContacts, loadConversations]);

  const decryptStory = useCallback(
    async (item: StoryItem): Promise<DecryptedStoryItem> => {
      if (!item.captionCt) {
        return {
          ...item,
          decryptedCaption: "",
          decryptionError: false,
        };
      }
      try {
        const payload = await decryptMessagePayload(
          currentUser.id,
          `story-${item.id}`,
          item.captionCt,
          item.wrappedKey
        );
        return {
          ...item,
          decryptedCaption: payload.text,
          decryptedMedia: payload.media,
          storyMeta: payload.storyMeta,
          decryptionError: false,
        };
      } catch {
        return {
          ...item,
          decryptedCaption: "Story unavailable",
          decryptionError: true,
        };
      }
    },
    [currentUser.id]
  );

  useEffect(() => {
    if (isPreview) return;
    let stale = false;
    fetchStories()
      .then(({ stories }) => Promise.all(stories.map(decryptStory)))
      .then((items) => {
        if (stale) return;
        setStories(items);
        setStoriesError(null);
      })
      .catch(() => {
        if (!stale) setStoriesError("Unable to load stories");
      })
      .finally(() => {
        if (!stale) setStoriesLoading(false);
      });
    return () => { stale = true; };
  }, [decryptStory, isPreview, storiesRefreshKey]);

  useEffect(() => {
    if (!stories.length) return;
    const expires = Math.min(...stories.map((item) => Date.parse(item.expiresAt)));
    const timer = window.setTimeout(() => {
      setStories((items) => items.filter((item) => Date.parse(item.expiresAt) > Date.now()));
    }, Math.max(0, expires - Date.now()));
    return () => window.clearTimeout(timer);
  }, [stories]);

  useEffect(() => {
    setWorkspaceView((view) => {
      if (view.type !== "story") return view;
      const authorStories = stories.filter((item) => item.authorId === view.story.authorId).reverse();
      const story = authorStories.find((item) => item.id === view.story.id);
      if (!story) return { type: "chat" };
      return { ...view, story, authorStories };
    });
  }, [stories]);

  const handleStoryViewed = useCallback((id: string) => {
    const viewedAt = new Date().toISOString();
    setStories((items) => items.map((item) => item.id === id ? { ...item, viewedAt } : item));
  }, []);

  useEffect(() => {
    if (isPreview) return;
    try {
      if (activeConvId) {
        localStorage.setItem(lastConvStorageKey, activeConvId);
      } else {
        localStorage.removeItem(lastConvStorageKey);
      }
    } catch {
      // ignore storage errors
    }
  }, [activeConvId, isPreview, lastConvStorageKey]);

  useEffect(() => {
    setMessageSearchQuery("");
    setComposerText("");
    setReplyTo(null);
    setEditingMsg(null);
    setSelectedFiles([]);
    setInfoDrawerOpen(false);
    setSelectedMsgActionsId(null);

    if (!activeConvId) {
      setMessages([]);
      return;
    }

    if (isPreview && devPreview) {
      setMessages(devPreview.messagesByConv[activeConvId] ?? []);
      return;
    }

    let cancelled = false;
    setMessages([]);
    setLoadingMessages(true);
    setError(null);

    fetchConversationMessages(activeConvId)
      .then(async (res) => {
        if (cancelled) return;
        const decrypted = await Promise.all(res.messages.map(decryptItem));
        for (const row of res.calls ?? []) decrypted.push(callItem(row, currentUser.id));
        decrypted.sort((a,b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
        if (cancelled) return;
        setMessages(prev => {
          const known = new Set(decrypted.map(m => m.id));
          return decrypted.concat(prev.filter(m => m.conversationId === activeConvId && !known.has(m.id)));
        });

        const unreadIncoming = res.messages.filter(
          (m) => m.senderId !== currentUser.id && !m.deletedAt
        );
        const latestIncoming = unreadIncoming[unreadIncoming.length - 1];
        const markReadPromise = latestIncoming
          ? markMessageRead(latestIncoming.id)
          : markConversationRead(activeConvId);

        void markReadPromise
          .then(() => latestIncoming ? markConversationRead(activeConvId) : undefined)
          .then(() => {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === activeConvId ? { ...c, unreadCount: 0 } : c
              )
            );
          })
          .catch(() => undefined);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : "Failed to load messages"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeConvId, currentUser.id, decryptItem, devPreview, isPreview]);

  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.kind === "poll_vote" || last.kind === "event_rsvp") return;
    messagesEndRef.current?.scrollIntoView({ behavior: last.pending ? "instant" : "smooth" });
  }, [messages.length, activeConvId]);

  useEffect(() => {
    if (isPreview) return;

    setIsSocketConnected(socket.connected);
    if (!socket.connected) {
      socket.connect();
    }

    const onConnect = () => {
      attemptedRefresh = false;
      setIsSocketConnected(true);
      setStoriesRefreshKey((key) => key + 1);
      void loadConversations();
      void loadContacts();
    };
    const onDisconnect = () => setIsSocketConnected(false);
    let active = true;
    let attemptedRefresh = false;
    const onConnectionError = async (error: Error) => {
      setIsSocketConnected(false);
      if (!attemptedRefresh && error.message.startsWith("Unauthorized:")) {
        attemptedRefresh = true;
        const refreshed = await refreshAuthSession();
        if (refreshed && active) socket.connect();
        else attemptedRefresh = false;
      }
    };
    const resume = () => {
      if (document.hidden || !navigator.onLine) return;
      if (!socket.connected) socket.connect();
      else {
        void loadContacts();
        void loadConversations();
      }
    };
    socket.on("connect_error", onConnectionError);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("breev-resume", resume);

    const onCallHistory = (row: CallRecord) => {
      if (row.caller !== currentUser.id && row.recipient !== currentUser.id) return;
      const entry = callItem(row,currentUser.id);
      if (currentChat.current === row.conversationId) {
        setMessages(prev => prev.some(m => m.id === entry.id) ? prev : [...prev, entry]);
      }
      setLastPreviews(prev => ({...prev,[row.conversationId]:entry.decryptedText}));
    };
    const onNewMessage = async (rawMsg: EncryptedMessageItem) => {
      const dec = await decryptItem(rawMsg);
      setLastPreviews((prev) => ({
        ...prev,
        [rawMsg.conversationId]: dec.decryptedText,
      }));

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === rawMsg.conversationId);
        if (!exists) {
          void loadConversations();
          return prev;
        }
        return prev.map((c) =>
          c.id === rawMsg.conversationId
            ? {
                ...c,
                lastMessage: {
                  id: rawMsg.id,
                  senderId: rawMsg.senderId,
                  kind: rawMsg.kind,
                  ciphertext: rawMsg.ciphertext,
                  wrappedKey: rawMsg.wrappedKey,
                  deletedAt: rawMsg.deletedAt,
                  createdAt: rawMsg.createdAt,
                },
                unreadCount:
                  rawMsg.conversationId === activeConvId ||
                  rawMsg.senderId === currentUser.id
                    ? c.unreadCount
                    : c.unreadCount + 1,
              }
            : c
        );
      });

      if (rawMsg.conversationId === currentChat.current) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === dec.id)) return prev;
          return [...prev, dec];
        });
        if (rawMsg.senderId !== currentUser.id) {
          void markMessageRead(rawMsg.id);
        }
      }
    };

    const onMessageUpdated = async ({
      conversationId,
      messageId,
      ciphertext,
      editedAt,
    }: {
      conversationId: string;
      messageId: string;
      ciphertext: string;
      editedAt: string;
    }) => {
      if (conversationId !== activeConvId) {
        void loadConversations();
        return;
      }
      setMessages((prev) => {
        const target = prev.find((m) => m.id === messageId);
        if (!target || !target.wrappedKey) return prev;
        void decryptMessagePayload(
          currentUser.id,
          messageId,
          ciphertext,
          target.wrappedKey
        ).then((payload) => {
          setMessages((cur) =>
            cur.map((m) =>
              m.id === messageId
                ? {
                    ...m,
                    ciphertext,
                    editedAt,
                    decryptedText:
                      payload.text || formatPayloadPreview(payload),
                    decryptedPayload: payload,
                  }
                : m
            )
          );
        });
        return prev;
      });
    };

    const onMessageDeleted = ({
      conversationId,
      messageId,
      deletedAt,
    }: {
      conversationId: string;
      messageId: string;
      deletedAt: string;
    }) => {
      if (conversationId === activeConvId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  deletedAt,
                  decryptedText: "This message was deleted",
                  decryptedReactions: [],
                }
              : m
          )
        );
      }
      void loadConversations();
    };

    const onMessageRead = ({
      conversationId,
      messageId,
    }: {
      conversationId: string;
      messageId: string;
    }) => {
      if (conversationId !== activeConvId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, readCount: m.readCount + 1 } : m
        )
      );
    };

    const onMessageReaction = async ({
      conversationId,
      messageId,
      userId,
      reactionCt,
    }: {
      conversationId: string;
      messageId: string;
      userId: string;
      reactionCt: string | null;
    }) => {
      if (conversationId !== activeConvId) return;
      const own = userId === currentUser.id;
      if (own && reactionWrites.current.has(messageId)) return;
      const key = messageId + ":" + userId;
      const event = Symbol();
      reactionEvents.current.set(key, event);
      const target = visibleRef.current.find(m => m.id === messageId);
      try {
        if (!target?.wrappedKey) return;
        const emoji = reactionCt
          ? await decryptMessageReaction(currentUser.id, messageId, target.wrappedKey, reactionCt)
          : undefined;
        if (reactionEvents.current.get(key) !== event || (own && reactionWrites.current.has(messageId))) return;
        showReaction(messageId, userId, emoji);
      } catch {
        // Keep the last readable reaction.
      } finally {
        if (reactionEvents.current.get(key) === event) reactionEvents.current.delete(key);
      }
    };

    const onConversationUpdated = () => {
      void loadConversations();
    };

    const onConversationTyping = ({
      conversationId,
      username,
      isTyping,
    }: {
      conversationId: string;
      username: string;
      isTyping: boolean;
    }) => {
      setTypingByConv((prev) => {
        const list = prev[conversationId] || [];
        const nextList = isTyping
          ? list.includes(username)
            ? list
            : [...list, username]
          : list.filter((u) => u !== username);
        return { ...prev, [conversationId]: nextList };
      });
    };

    const onPresenceUpdate = ({
      userId,
      isOnline,
      lastSeenAt,
    }: {
      userId: string;
      isOnline: boolean;
      lastSeenAt: string | null;
    }) => {
      setConversations((prev) =>
        prev.map((conv) =>
          conv.peer && conv.peer.id === userId
            ? { ...conv, peer: { ...conv.peer, isOnline, lastSeenAt } }
            : conv
        )
      );
      setContacts((prev) =>
        prev.map((c) =>
          c.id === userId ? { ...c, isOnline, lastSeenAt } : c
        )
      );
    };

    const onSyncConversations = () => {
      void loadConversations();
    };

    const onStoryPosted = () => {
      setStoriesRefreshKey((k) => k + 1);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("call_history", onCallHistory);
    socket.on("new_message", onNewMessage);
    socket.on("message_updated", onMessageUpdated);
    socket.on("message_deleted", onMessageDeleted);
    socket.on("message_read", onMessageRead);
    socket.on("message_reaction", onMessageReaction);
    socket.on("conversation_updated", onConversationUpdated);
    socket.on("conversation_typing", onConversationTyping);
    socket.on("presence_update", onPresenceUpdate);
    socket.on("sync_conversations", onSyncConversations);
    socket.on("contacts_updated", loadContacts);
    socket.on("story_posted", onStoryPosted);

    return () => {
      active = false;
      socket.off("connect_error", onConnectionError);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("breev-resume", resume);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("call_history", onCallHistory);
      socket.off("new_message", onNewMessage);
      socket.off("message_updated", onMessageUpdated);
      socket.off("message_deleted", onMessageDeleted);
      socket.off("message_read", onMessageRead);
      socket.off("message_reaction", onMessageReaction);
      socket.off("conversation_updated", onConversationUpdated);
      socket.off("conversation_typing", onConversationTyping);
      socket.off("presence_update", onPresenceUpdate);
      socket.off("sync_conversations", onSyncConversations);
      socket.off("contacts_updated", loadContacts);
      socket.off("story_posted", onStoryPosted);
    };
  }, [
    accessToken,
    activeConvId,
    currentUser.id,
    decryptItem,
    isPreview,
    loadContacts,
    loadConversations,
  ]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  const getConversationTitle = useCallback((conv: ConversationSummary) => {
    if (conv.type === "group") {
      return conv.group?.name || "Unnamed Group";
    }
    return (
      conv.peer?.nickname ||
      conv.peer?.displayName ||
      conv.peer?.username ||
      "Direct Chat"
    );
  }, []);

  const totalUnreadCount = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [conversations]
  );

  const contactById = useMemo(
    () => new Map(contacts.map((c) => [c.id, c])),
    [contacts]
  );

  const hasUnseenStories = useMemo(() => {
    return stories.some(
      (s) =>
        s.authorId !== currentUser.id &&
        !s.viewedAt
    );
  }, [currentUser.id, devPreview, isPreview, stories]);

  const railContactStories = useMemo<RailContactStory[]>(() => {
    const map = new Map<string, RailContactStory>();
    for (const s of stories) {
      const own = s.authorId === currentUser.id;
      const contact = contactById.get(s.authorId);
      const existing = map.get(s.authorId);
      const isUnseen = !own && !s.viewedAt;
      map.set(s.authorId, {
        authorId: s.authorId,
        authorDisplayName:
          own ? currentUser.displayName : contact?.nickname || contact?.displayName || s.authorDisplayName,
        avatarBlobId: own ? currentUser.avatarBlobId : contact?.avatarBlobId,
        avatarUrl: isPreview && devPreview ? devPreview.avatars[s.authorId] : undefined,
        hasUnseen: existing ? existing.hasUnseen || isUnseen : isUnseen,
      });
    }
    const priority = (item: RailContactStory) =>
      item.authorId === currentUser.id ? 0 : item.hasUnseen ? 1 : 2;
    return Array.from(map.values()).sort((a, b) => priority(a) - priority(b));
  }, [contactById, currentUser, devPreview, isPreview, stories]);

  const handleOpenContactStory = (authorId: string) => {
    const authorStories = stories.filter((item) => item.authorId === authorId).reverse();
    if (!authorStories.length) return;
    setActiveNav("stories");
    setWorkspaceView({
      type: "story",
      story: authorStories.find((item) => !item.viewedAt) ?? authorStories[0],
      authorStories,
    });
  };

  const derivedAttachments = useMemo<SharedFileEntry[]>(() => {
    if (isPreview && devPreview && activeConvId === "conv-party-group") {
      return devPreview.attachments;
    }
    const out: SharedFileEntry[] = [];
    for (const msg of messages) {
      if (msg.deletedAt || !msg.decryptedMedia) continue;
      const mime = msg.decryptedMedia.mimeType;
      if (
        !mime.startsWith("image/") &&
        !mime.startsWith("video/") &&
        !mime.startsWith("audio/")
      ) {
        out.push({
          id: msg.id,
          fileName: msg.decryptedMedia.fileName,
          sizeBytes: msg.decryptedMedia.sizeBytes,
          mimeType: mime,
          createdAt: msg.createdAt,
          media: msg.decryptedMedia,
        });
      }
    }
    return out;
  }, [activeConvId, devPreview, isPreview, messages]);

  const derivedSharedMedia = useMemo<SharedMediaEntry[]>(() => {
    if (isPreview && devPreview && activeConvId === "conv-party-group") {
      return devPreview.sharedMedia;
    }
    const out: SharedMediaEntry[] = [];
    for (const msg of messages) {
      if (msg.deletedAt || !msg.decryptedMedia) continue;
      const mime = msg.decryptedMedia.mimeType;
      if (mime.startsWith("image/") || mime.startsWith("video/")) {
        out.push({
          id: msg.id,
          fileName: msg.decryptedMedia.fileName,
          mimeType: mime,
          createdAt: msg.createdAt,
          media: msg.decryptedMedia,
        });
      }
    }
    return out;
  }, [activeConvId, devPreview, isPreview, messages]);

  const avatarMap = useMemo(() => {
    if (isPreview && devPreview) return devPreview.avatars;
    return {};
  }, [devPreview, isPreview]);

  const rtcCall = useWebRtcCall({
    currentUser,
    socket,
    isPreview,
    avatarMap,
  });

  const presenceMap = useMemo(() => {
    const map: Record<string, { isOnline: boolean; subtitle?: string }> = {};
    for (const c of contacts) {
      map[c.id] = {
        isOnline: c.isOnline,
        subtitle: c.isOnline ? "Online" : "last seen recently",
      };
    }
    map[currentUser.id] = {
      isOnline: isSocketConnected,
      subtitle: isSocketConnected ? "Online" : "last seen recently",
    };
    return map;
  }, [contacts, currentUser.id, isSocketConnected]);

  const emitTyping = (isTyping: boolean) => {
    if (!activeConvId || isPreview) return;
    socket.emit("conversation_typing", {
      conversationId: activeConvId,
      isTyping,
    });
  };

  const handleComposerChange = (value: string) => {
    setComposerText(value);
    if (editingMsg || isPreview) return;

    emitTyping(true);
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      emitTyping(false);
    }, 1200);
  };

  const sendSingleFile = async (
    file: File,
    caption: string,
    replyTargetId: string | null
  ) => {
    if (!activeConversation) return;
    if (isPreview) {
      const url = URL.createObjectURL(file);
      const isImg = file.type.startsWith("image/");
      const isVoice = file.type.startsWith("audio/");
      const previewMsg: ChatMessageItem = {
        id: `preview-${Date.now()}-${Math.random()}`,
        conversationId: activeConversation.id,
        senderId: currentUser.id,
        senderUsername: currentUser.username,
        senderDisplayName: currentUser.displayName,
        senderAvatarUrl: avatarMap[currentUser.id],
        clientMsgId: crypto.randomUUID(),
        kind: isImg ? "image" : isVoice ? "voice" : "file",
        ciphertext: "",
        wrappedKey: "preview",
        keyEpoch: 1,
        mediaBlobId: null,
        replyToId: replyTargetId,
        createdAt: new Date().toISOString(),
        editedAt: null,
        deletedAt: null,
        expiresAt: null,
        reactions: [],
        isStarred: false,
        isPinned: false,
        deliveredCount: 1,
        readCount: 0,
        decryptedText: caption || file.name,
        decryptionError: false,
        decryptedReactions: [],
        previewImages: isImg
          ? [{ id: String(Date.now()), fileName: file.name, url }]
          : undefined,
        previewVoice: isVoice ? { durationSec: 12 } : undefined,
      };
      setMessages((prev) => [...prev, previewMsg]);
      return;
    }

    await enqueue(activeConversation, "file", {text:caption}, replyTargetId, file);
  };

  const submitMessage = async () => {
    if (!activeConversation) return;
    const trimmed = composerText.trim();
    if (!trimmed && selectedFiles.length === 0) return;

    setError(null);
    emitTyping(false);
    const target = replyTo?.id ?? null;
    setComposerText("");
    setReplyTo(null);
    setSelectedFiles([]);
    setEditingMsg(null);
    if (editingMsg) {
      const original = editingMsg;
      const editedAt = new Date().toISOString();
      setMessages(prev => prev.map(m => m.id === original.id ? {...m, editedAt, decryptedText:trimmed} : m));
      if (isPreview) return;
      try {
        if (!original.wrappedKey) throw new Error("Cannot edit without the local key");
        const ciphertext = await encryptEditedText(currentUser.id, original.id, original.wrappedKey, trimmed);
        const result = await editEncryptedMessage(original.id, ciphertext);
        setMessages(prev => prev.map(m => m.id === original.id && m.editedAt === editedAt
          ? {...m, ciphertext, editedAt:result.editedAt} : m));
      } catch {
        setMessages(prev => prev.map(m => m.id === original.id && m.editedAt === editedAt
          ? {...m, editedAt:original.editedAt, decryptedText:original.decryptedText} : m));
        setError("Edit failed. The original message was kept.");
      }
      return;
    }
    if (selectedFiles.length) {
      selectedFiles.forEach((file,i) => void sendSingleFile(file, i ? "" : trimmed, i ? null : target));
    } else {
      await sendRichMessage("text", {text:trimmed}, target);
    }
  };

  const handleSendVoiceFile = async (file: File) => {
    setReplyTo(null);
    await sendSingleFile(file, "", replyTo?.id ?? null);
  };

  const sendRichMessage = async (
    kind: MessageKind,
    payload: MessagePlaintextPayload,
    replyToId: string | null = null
  ) => {
    if (!activeConversation) throw new Error("Open a conversation to send this card.");
    if (isPreview) {
      const item: ChatMessageItem = {
        id: `preview-${Date.now()}-${Math.random()}`,
        conversationId: activeConversation.id,
        senderId: currentUser.id,
        senderUsername: currentUser.username,
        senderDisplayName: currentUser.displayName,
        senderAvatarUrl: avatarMap[currentUser.id],
        clientMsgId: crypto.randomUUID(),
        kind,
        ciphertext: "",
        wrappedKey: "preview",
        keyEpoch: 1,
        mediaBlobId: null,
        replyToId,
        createdAt: new Date().toISOString(),
        editedAt: null,
        deletedAt: null,
        expiresAt: null,
        reactions: [],
        isStarred: false,
        isPinned: false,
        deliveredCount: 1,
        readCount: 0,
        decryptedText: payload.text || formatPayloadPreview(payload),
        decryptedPayload: payload,
        decryptionError: false,
        decryptedReactions: [],
      };
      setMessages(prev => [...prev, item]);
      setLastPreviews(prev => ({ ...prev, [item.conversationId]: item.decryptedText }));
      return;
    }
    setError(null);
    return enqueue(activeConversation, kind, payload, replyToId);
  };

  const handleUpdateLiveLocation = async (msg: DecryptedMessageItem) => {
    const pin = msg.decryptedPayload?.liveLocation;
    if (!pin || !msg.wrappedKey || msg.senderId !== currentUser.id) return;
    if (!navigator.geolocation) throw new Error("Location is unavailable in this browser.");
    const { coords } = await new Promise<GeolocationPosition>((resolve,reject) =>
      navigator.geolocation.getCurrentPosition(resolve, err => reject(new Error(err.message)), { timeout: 12000 })
    );
    if (currentChat.current !== msg.conversationId || Date.parse(pin.expiresAt) <= Date.now()) {
      throw new Error("This pin can no longer be updated.");
    }
    const decryptedPayload = {
      text: "",
      liveLocation: { ...pin, lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)) },
    };
    const ciphertext = isPreview ? "" : await encryptEditedPayload(currentUser.id, msg.id, msg.wrappedKey, decryptedPayload);
    const editedAt = isPreview ? new Date().toISOString() : (await editEncryptedMessage(msg.id, ciphertext)).editedAt;
    setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, ciphertext, editedAt, decryptedPayload } : m));
  };

  const handleReaction = async (msg: ChatMessageItem, emoji: string) => {
    const {id, wrappedKey} = msg;
    if (!wrappedKey) return;
    setSelectedMsgActionsId(null);
    const mine = msg.decryptedReactions.find(r => r.userId === currentUser.id)?.emoji;
    const write = reactionWrites.current.get(id) ?? { confirmed:mine, desired:mine, sequence:0 };
    const next = write.desired === emoji ? undefined : emoji;
    reactionEvents.current.delete(id + ":" + currentUser.id);
    showReaction(id, currentUser.id, next);
    if (isPreview) return;
    reactionWrites.current.set(id, write);
    write.desired = next;
    const sequence = ++write.sequence;
    await queueAction("reaction:" + id, async () => {
      if (sequence !== write.sequence) return;
      try {
        const ciphertext = next ? await encryptMessageReaction(currentUser.id, id, wrappedKey, next) : null;
        await setEncryptedReaction(id, ciphertext);
        write.confirmed = next;
      } catch (error) {
        if (sequence === write.sequence) setError(error instanceof ApiError ? error.message : "Unable to update reaction");
      } finally {
        if (sequence === write.sequence) {
          reactionWrites.current.delete(id);
          showReaction(id, currentUser.id, write.confirmed);
        }
      }
    });
  };

  const handleDeleteMessage = async (msg: ChatMessageItem) => {
    if (isPreview) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                deletedAt: new Date().toISOString(),
                decryptedText: "This message was deleted",
                decryptedReactions: [],
              }
            : m
        )
      );
      return;
    }
    try {
      const res = await deleteEncryptedMessage(msg.id);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                deletedAt: res.deletedAt,
                decryptedText: "This message was deleted",
                decryptedReactions: [],
              }
            : m
        )
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to delete message"
      );
    }
  };

  const flagWrites = useRef(new Map<string,{confirmed:boolean; revision:number}>());
  function toggleFlag(msg: ChatMessageItem, field: "isStarred" | "isPinned") {
    const key = field + msg.id;
    const next = !msg[field];
    const apply = (value:boolean) => setMessages(prev => prev.map(m => m.id === msg.id ? {...m,[field]:value} : m));
    apply(next);
    if (isPreview) return;
    const state = flagWrites.current.get(key) ?? {confirmed:msg[field],revision:0};
    flagWrites.current.set(key,state);
    const revision = ++state.revision;
    void queueAction(key, async () => {
      try {
        await (field === "isPinned" ? toggleMessagePin : toggleMessageStar)(msg.id,next);
        state.confirmed = next;
      } catch {
        if (revision === state.revision) setError("Unable to update message");
      } finally {
        if (revision === state.revision) {
          flagWrites.current.delete(key);
          apply(state.confirmed);
        }
      }
    });
  }
  const handleToggleStar = (msg: ChatMessageItem) => toggleFlag(msg,"isStarred");
  const handleTogglePin = (msg: ChatMessageItem) => toggleFlag(msg,"isPinned");

  const handleToggleConvFlag = async (
    conv: ConversationSummary,
    field: "isPinned" | "isArchived"
  ) => {
    if (isPreview) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conv.id
            ? {
                ...c,
                membership: {
                  ...c.membership,
                  [field]: !c.membership[field],
                },
              }
            : c
        )
      );
      return;
    }
    try {
      const res = await updateConversationMembership(conv.id, {
        [field]: !conv.membership[field],
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === conv.id ? res.conversation : c))
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to update conversation"
      );
    }
  };

  const handleToggleConvMute = async (conv: ConversationSummary) => {
    const currentlyMuted = Boolean(
      conv.membership.mutedUntil &&
        new Date(conv.membership.mutedUntil).getTime() > Date.now()
    );
    const nextMutedUntil = currentlyMuted
      ? null
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    if (isPreview) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conv.id
            ? {
                ...c,
                membership: { ...c.membership, mutedUntil: nextMutedUntil },
              }
            : c
        )
      );
      return;
    }

    try {
      const res = await updateConversationMembership(conv.id, {
        mutedUntil: nextMutedUntil,
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === conv.id ? res.conversation : c))
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to update mute setting"
      );
    }
  };

  const handleStartDirectChat = async (contact: ContactListItem) => {
    const existing = conversations.find(
      (c) => c.type === "direct" && c.peer?.id === contact.id
    );
    if (existing) {
      setActiveConvId(existing.id);
      setWorkspaceView({ type: "chat" });
      return;
    }
    if (isPreview) return;

    try {
      const res = await createOrOpenDirectConversation({
        targetUserId: contact.id,
      });
      setConversations((prev) =>
        prev.some((c) => c.id === res.conversation.id)
          ? prev
          : [res.conversation, ...prev]
      );
      setActiveConvId(res.conversation.id);
      setWorkspaceView({ type: "chat" });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to start direct chat"
      );
    }
  };

  const handleSelectConversation = (convId: string) => {
    setActiveConvId(convId);
    setWorkspaceView({ type: "chat" });
    setInfoDrawerOpen(false);
  };

  const handleToggleInfoPanel = () => {
    if (!activeConversation) return;
    setInfoDrawerOpen((prev) => !prev);
  };

  const handleSelectSection = (section: NavigationSection) => {
    if (section !== "groups") {
      setGroupsInitialMode("list");
    }
    setStartWithBree(false);
    if (section === "bree" || section === "letters" || lettersActive || section === "channels" || activeNav === "channels" || section === "stories" || activeNav === "stories") {
      setWorkspaceView({ type: "chat" });
      setInfoDrawerOpen(false);
    }
    if (section === "letters") startTransition(() => setActiveNav(section));
    else setActiveNav(section);
    onSectionChange?.(section);
  };

  const activeTyping = activeConvId ? typingByConv[activeConvId] || [] : [];

  const hasMainWorkspaceTarget =
    workspaceView.type === "story" ||
    workspaceView.type === "story_create" ||
    workspaceView.type === "story_home" ||
    workspaceView.type === "channel" ||
    workspaceView.type === "channel_create" ||
    (activeNav !== "channels" && activeNav !== "stories" && Boolean(activeConversation));

  const leftRail = (
    <NavigationRail
      currentUser={currentUser}
      currentUserAvatarUrl={avatarMap[currentUser.id]}
      isSocketConnected={isSocketConnected}
      activeNav={activeNav}
      letterCount={mail.unread}
      totalUnreadCount={totalUnreadCount}
      hasUnseenStories={hasUnseenStories}
      contactStories={railContactStories}
      activeStoryAuthorId={
        workspaceView.type === "story" ? workspaceView.story.authorId : null
      }
      onSelectNav={handleSelectSection}
      onSelectContactStory={(authorId) => void handleOpenContactStory(authorId)}
    />
  );

  const dynamicPanel = (
    <DynamicPanel
      activeNav={activeNav}
      mobileVisible={!hasMainWorkspaceTarget}
      currentUser={currentUser}
      e2eeStatus={e2eeStatus}
      conversations={conversations}
      loadingConversations={loadingConversations}
      loadFailure={chatLoadFailed ? "Couldn't load chats." : contactLoadFailed ? "Couldn't load contacts." : null}
      onRetryLoad={() => {
        setLoadingConversations(true);
        void loadConversations();
        loadContacts();
      }}
      contacts={contacts}
      lastPreviews={{...lastPreviews,...drafts}}
      avatarMap={avatarMap}
      activeConvId={activeConvId}
      selectedChannel={workspaceView.type === "channel" ? workspaceView.channel : null}
      onCreateChannel={() => setWorkspaceView({ type: "channel_create" })}
      selectedStoryId={
        workspaceView.type === "story" ? workspaceView.story.id : null
      }
      searchFilter={searchFilter}
      isPreview={isPreview}
      groupsInitialMode={groupsInitialMode}
      stories={stories}
      storiesLoading={storiesLoading}
      storiesError={storiesError}
      onChangeSearch={setSearchFilter}
      onSelectSection={handleSelectSection}
      onSelectConversation={handleSelectConversation}
      onStartDirectChat={(c) => void handleStartDirectChat(c)}
      onConversationCreated={(conv) => {
        setConversations((prev) =>
          prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]
        );
        setActiveConvId(conv.id);
        setWorkspaceView({ type: "chat" });
        setActiveNav("chats");
      }}
      onContactsUpdated={setContacts}
      onSelectChannel={(channel) =>
        setWorkspaceView({ type: "channel", channel })
      }
      onSelectStory={(story, authorStories) =>
        setWorkspaceView({ type: "story", story, authorStories })
      }
      onManageStories={() => setWorkspaceView({ type: "story_home" })}
      onCreateStory={(mode) =>
        setWorkspaceView({ type: "story_create", mode })
      }
      onNewGroup={() => {
        setGroupsInitialMode("create");
        setActiveNav("groups");
      }}
      onLogout={onLogout}
      getTitle={getConversationTitle}
    />
  );

  const chatWorkspace = (
    <main
      aria-label="Conversation workspace"
      className={`chat-workspace ${
        !hasMainWorkspaceTarget ? "hidden md:flex" : "flex"
      } flex-col`}
    >
      {workspaceView.type === "story_create" ? (
        <StoryComposerView
          key={workspaceView.editing?.id ?? workspaceView.draft?.id ?? workspaceView.mode}
          initialMode={workspaceView.mode}
          currentUserId={currentUser.id}
          contacts={contacts}
          editing={workspaceView.editing}
          draft={workspaceView.draft}
          isPreview={isPreview}
          onClose={() => setWorkspaceView({ type: "story_home" })}
          onPublished={() => setStoriesRefreshKey((k) => k + 1)}
        />
      ) : workspaceView.type === "story" ? (
        <StoryWorkspaceView
          key={workspaceView.story.id}
          story={workspaceView.story}
          onEdit={(editing) => setWorkspaceView({ type: "story_create", mode: editing.storyMeta?.mode ?? (editing.decryptedMedia ? "media" : "text"), editing })}
          authorStories={workspaceView.authorStories}
          currentUserId={currentUser.id}
          avatarUrl={avatarMap[workspaceView.story.authorId]}
          isPreview={isPreview}
          onClose={() => setWorkspaceView({ type: "chat" })}
          onViewed={handleStoryViewed}
          onDeleted={(storyId) => {
            setStories((prev) => prev.filter((s) => s.id !== storyId));
            setStoriesRefreshKey((k) => k + 1);
          }}
          onReplyToStory={async (authorId, _username, _displayName, reply) => {
            const convRes = await createOrOpenDirectConversation({
              targetUserId: authorId,
            });
            const targetConv = convRes.conversation;
            setConversations((prev) =>
              prev.some((c) => c.id === targetConv.id)
                ? prev
                : [targetConv, ...prev]
            );
            const memberIds = Array.from(
              new Set([currentUser.id, ...targetConv.members.map((m) => m.userId)])
            );
            const encrypted = await encryptMessageForMembers(
              { text: `Replied to story: ${reply}` },
              memberIds,
              currentUser.id
            );
            await sendEncryptedMessage({
              conversationId: targetConv.id,
              clientMsgId: crypto.randomUUID(),
              kind: "text",
              ciphertext: encrypted.ciphertext,
              recipients: encrypted.recipients,
            });
          }}
        />
      ) : activeNav === "stories" || workspaceView.type === "story_home" ? (
        <StoryHome
          owner={currentUser.id}
          stories={stories.filter((s) => s.authorId === currentUser.id)}
          onBack={() => setWorkspaceView({ type: "chat" })}
          onCreate={(mode, draft) => setWorkspaceView({ type: "story_create", mode, draft })}
          onOpen={(story) => setWorkspaceView({ type: "story", story, authorStories: stories.filter(item => item.authorId === story.authorId).reverse() })}
          onEdit={(editing) => setWorkspaceView({ type: "story_create", mode: editing.storyMeta?.mode ?? (editing.decryptedMedia ? "media" : "text"), editing })}
        />
      ) : workspaceView.type === "channel_create" ? (
        <CreateChannelView
          isPreview={isPreview}
          onBack={() => setWorkspaceView({ type: "chat" })}
          onCreated={(channel) => setWorkspaceView({ type: "channel", channel })}
        />
      ) : workspaceView.type === "channel" ? (
        <ChannelWorkspaceView
          key={workspaceView.channel.id}
          channel={workspaceView.channel}
          isPreview={isPreview}
          onBack={() => setWorkspaceView({ type: "chat" })}
          onChannelUpdated={(updated) =>
            setWorkspaceView({ type: "channel", channel: updated })
          }
        />
      ) : activeNav === "channels" ? (
        <ChannelHome onCreate={() => setWorkspaceView({ type: "channel_create" })} />
      ) : !activeConversation ? (
        <div className="h-full w-full">
          <EmptyConversation onNewChat={() => handleSelectSection("new_chat")} />
        </div>
      ) : (
        <ConversationSurface>
          <ConversationHeader
            conversation={activeConversation}
            title={getConversationTitle(activeConversation)}
            avatarUrl={
              activeConversation.peer
                ? avatarMap[activeConversation.peer.id]
                : avatarMap[activeConversation.id]
            }
            activeTyping={activeTyping}
            showInfoPanel={infoDrawerOpen}
            searchQuery={messageSearchQuery}
            onSearchQueryChange={setMessageSearchQuery}
            onBack={() => {
              setActiveConvId(null);
              setInfoDrawerOpen(false);
            }}
            onToggleInfoPanel={handleToggleInfoPanel}
            onTogglePin={() =>
              void handleToggleConvFlag(activeConversation, "isPinned")
            }
            onToggleArchive={() =>
              void handleToggleConvFlag(activeConversation, "isArchived")
            }
            onOpenGroupModal={() => setShowGroupInfo(true)}
            onOpenKeys={onOpenKeys}
            onStartCall={(mediaType) =>
              rtcCall.startCall({
                conversation: activeConversation,
                title: getConversationTitle(activeConversation),
                avatarUrl: activeConversation.peer
                  ? avatarMap[activeConversation.peer.id]
                  : avatarMap[activeConversation.id],
                mediaType,
              })
            }
            onReportPeer={
              activeConversation.type === "direct" && activeConversation.peer
                ? () =>
                    onOpenActivity({
                      reportedUserId: activeConversation.peer!.id,
                      reportedUsername: activeConversation.peer!.username,
                    })
                : undefined
            }
          />

          <div className="flex min-h-0 flex-col">
            {error && (
              <div className="mx-4 mt-3 rounded-xl bg-rose-50 px-4 py-2 text-xs font-medium text-rose-600 sm:mx-7 lg:mx-9">
                {error}
              </div>
            )}

            <MessageList
              messages={messages}
              allMessages={messages}
              currentUserId={currentUser.id}
              currentUserName={currentUser.displayName}
              currentUserAvatarBlobId={currentUser.avatarBlobId}
              currentUserAvatarUrl={avatarMap[currentUser.id]}
              peerAvatarBlobId={activeConversation.peer?.avatarBlobId}
              avatarBlobIdByUserId={Object.fromEntries(
                activeConversation.members.map((m) => [
                  m.userId,
                  m.avatarBlobId ?? null,
                ])
              )}
              isGroup={activeConversation.type === "group"}
              loading={loadingMessages}
              searchQuery={messageSearchQuery}
              activeTyping={activeTyping}
              selectedMsgActionsId={selectedMsgActionsId}
              messagesEndRef={messagesEndRef}
              onSelectMsgActionsId={setSelectedMsgActionsId}
              onReaction={(msg, emoji) => void handleReaction(msg, emoji)}
              onReply={(msg) => {
                setEditingMsg(null);
                setReplyTo(msg);
              }}
              onEdit={(msg) => {
                setReplyTo(null);
                setEditingMsg(msg);
                setComposerText(msg.decryptedText);
              }}
              onDelete={(msg) => void handleDeleteMessage(msg)}
              onToggleStar={(msg) => void handleToggleStar(msg)}
              onTogglePin={(msg) => void handleTogglePin(msg)}
              onReport={(msg) =>
                onOpenActivity({
                  reportedUserId: msg.senderId,
                  reportedUsername: msg.senderUsername,
                  evidenceText: msg.decryptedText,
                })
              }
              onSendRichMessage={sendRichMessage}
              onUpdateLiveLocation={handleUpdateLiveLocation}
            />
          </div>

          {!isPreview && e2eeStatus.state === "missing_local_keys" && (
            <button type="button" onClick={() => setShowDeviceSetup(true)}
              className="mx-4 mb-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              You can send here. Replies go to your original device. Tap to review device setup.
            </button>
          )}
          {!isPreview && e2eeStatus.state === "error" && (
            <button
              type="button"
              className="mx-4 mb-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"
              onClick={() => setShowDeviceSetup(true)}
            >
              Chat connection paused. Tap to reconnect this device.
            </button>
          )}
          <MessageComposer
            composerText={composerText}
            selectedFiles={selectedFiles}
            replyTo={replyTo}
            editingMsg={editingMsg}
            sending={false}
            disabled={!isPreview && e2eeStatus.state !== "ready" && e2eeStatus.state !== "missing_local_keys"}
            enterToSend={enterToSend}
            onChangeText={handleComposerChange}
            onPickFiles={(files) => {
              setEditingMsg(null);
              setSelectedFiles((prev) => [...prev, ...files]);
            }}
            onRemoveFile={(index) =>
              setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index))
            }
            onClearReplyOrEdit={() => {
              setReplyTo(null);
              setEditingMsg(null);
              setComposerText("");
            }}
            onOpenRichModal={anchor => setCardMenu({ anchor, conversationId: activeConversation.id })}
            onSendVoiceFile={handleSendVoiceFile}
            onSendSticker={(sticker) =>
              void sendRichMessage("sticker", {
                text: sticker.label,
                sticker,
              })
            }
            onSubmit={() => void submitMessage()}
          />

          {/* Slide-over Conversation Info Drawer inside main workspace */}
          {infoDrawerOpen && (
            <div className="absolute inset-0 z-30 flex justify-end">
              <div
                className="absolute inset-0 bg-black/15"
                onClick={() => setInfoDrawerOpen(false)}
              />
              <aside className="menu-pop relative z-10 h-full w-full max-w-[340px] border-l border-[#ECECEF] bg-white p-5 shadow-lg">
                <ConversationInfo
                  conversation={activeConversation}
                  title={getConversationTitle(activeConversation)}
                  avatarUrl={
                    activeConversation.peer
                      ? avatarMap[activeConversation.peer.id]
                      : avatarMap[activeConversation.id]
                  }
                  attachments={derivedAttachments}
                  sharedMedia={derivedSharedMedia}
                  avatarMap={avatarMap}
                  presenceMap={presenceMap}
                  onBackToContacts={() => setInfoDrawerOpen(false)}
                  onToggleMute={() =>
                    void handleToggleConvMute(activeConversation)
                  }
                  onTogglePin={() =>
                    void handleToggleConvFlag(activeConversation, "isPinned")
                  }
                  onOpenGroupModal={() => setShowGroupInfo(true)}
                  onOpenKeys={onOpenKeys}
                />
              </aside>
            </div>
          )}
        </ConversationSurface>
      )}
    </main>
  );

  return (
    <>
      <ThemeProvider key={currentUser.id} userId={currentUser.id} demo={isPreview}
        chatId={activeConversation?.id} chatName={activeConversation ? getConversationTitle(activeConversation) : ""}
        share={theme => sendRichMessage("text",{ text:"Chat theme · "+theme.name,themeInvite:theme })}>
      <Suspense fallback={<div className="p-6">Opening the post office…</div>}>
      {activeNav==="bree" ? <Bree preview={isPreview} back={()=>handleSelectSection("chats")} letters={()=>{handleSelectSection("letters");setStartWithBree(true)}}/> : lettersActive ? (
        <div className="letter-world">
          <Mailbox startWithBree={startWithBree} state={mail} leave={() => handleSelectSection("chats")} />
        </div>
      ) : (
      <ChatLayout
        leftRail={leftRail}
        dynamicPanel={dynamicPanel}
        chatWorkspace={chatWorkspace}
        letterCount={mail.unread}
        showMobileBottomNav={!hasMainWorkspaceTarget}
        activeNav={activeNav}
        totalUnreadCount={totalUnreadCount}
        hasUnseenStories={hasUnseenStories}
        onSelectSection={handleSelectSection}
      />
      )}
      </Suspense>

      {mail.notification&&<button role="status" className="letter-notification" onClick={()=>{handleSelectSection("letters");mail.toast("")}}>{mail.notification}</button>}
      </ThemeProvider>
      {showDeviceSetup && <SafetyNumberModal onClose={() => setShowDeviceSetup(false)} />}
      {showGroupInfo && activeConversation && (
        <GroupInfoModal
          conversation={activeConversation}
          currentUserId={currentUser.id}
          onClose={() => setShowGroupInfo(false)}
          onUpdated={(updated) => {
            setConversations((prev) =>
              prev.map((c) => (c.id === updated.id ? updated : c))
            );
          }}
          onLeftGroup={(convId) => {
            setConversations((prev) => prev.filter((c) => c.id !== convId));
            if (activeConvId === convId) setActiveConvId(null);
          }}
        />
      )}

      {cardMenu && activeConversation?.id === cardMenu.conversationId && (
        <RichMessageModal
          anchor={cardMenu.anchor}
          onClose={() => setCardMenu(null)}
          onSend={sendRichMessage}
        />
      )}

      <CallOverlay
        call={{...rtcCall.call,
          peerAvatarBlobId: conversations.find(c => c.peer?.id === rtcCall.call.peerId)?.peer?.avatarBlobId ?? rtcCall.call.peerAvatarBlobId,
        }}
        localStream={rtcCall.localStream}
        remoteStream={rtcCall.remoteStream}
        elapsedSeconds={rtcCall.elapsedSeconds}
        onAccept={(audioOnly) => void rtcCall.acceptCall(audioOnly)}
        onReaction={rtcCall.react}
        onReport={() => onOpenActivity({
          reportedUserId: rtcCall.call.peerId,
          reportedUsername: rtcCall.call.peerUsername ?? conversations.find(c => c.peer?.id === rtcCall.call.peerId)?.peer?.username,
        })}
        onDecline={rtcCall.declineCall}
        onEnd={rtcCall.endCall}
        onToggleMute={rtcCall.toggleMute}
        onToggleCamera={rtcCall.toggleCamera}
        onFlipCamera={() => void rtcCall.flipCamera()}
      />
    </>
  );
}
