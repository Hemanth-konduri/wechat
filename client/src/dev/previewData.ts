import type {
  ChatMessageItem,
  SharedFileEntry,
  SharedMediaEntry,
  StoryRailItem,
} from "../components/chat/chatTypes";
import type { ContactListItem } from "../components/chat/ContactList";
import type { AuthUser } from "../types/auth";
import type { ConversationSummary } from "../types/messaging";

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

function makeAvatar(
  bg1: string,
  bg2: string,
  skin: string,
  hair: string,
  shirt: string
): string {
  return svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#g)"/>
      <circle cx="60" cy="46" r="22" fill="${skin}"/>
      <path d="M38 45c0-16 10-26 22-26s22 10 22 26c-4-9-11-13-22-13s-18 4-22 13Z" fill="${hair}"/>
      <path d="M22 120c4-24 18-36 38-36s34 12 38 36Z" fill="${shirt}"/>
    </svg>
  `);
}

function makeGroupEmblem(): string {
  return svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <rect width="120" height="120" fill="#FEF7E6"/>
      <polygon points="34,88 52,32 88,68" fill="#8B5CF6"/>
      <polygon points="34,88 46,52 68,74" fill="#F59E0B"/>
      <circle cx="80" cy="34" r="6" fill="#EF4444"/>
      <circle cx="94" cy="48" r="4" fill="#10B981"/>
      <circle cx="66" cy="24" r="4" fill="#3B82F6"/>
    </svg>
  `);
}

function makePartyScene(
  bg: string,
  glow1: string,
  glow2: string,
  beams: string
): string {
  return svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
      <defs>
        <radialGradient id="a" cx="30%" cy="30%" r="65%">
          <stop offset="0%" stop-color="${glow1}" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="b" cx="75%" cy="65%" r="60%">
          <stop offset="0%" stop-color="${glow2}" stop-opacity="0.9"/>
          <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="400" height="260" fill="${bg}"/>
      <rect width="400" height="260" fill="url(#a)"/>
      <rect width="400" height="260" fill="url(#b)"/>
      ${beams}
      <path d="M0 260v-48c18-16 32 4 46-6 14-10 22-34 36-22 14 12 20 32 34 18 14-14 26-38 40-18 14 20 22 30 38 14 16-16 26-36 42-16 16 20 24 30 40 16 16-14 28-32 44-12 16 20 28 24 44 10 16-14 26-2 36 8v50Z" fill="#090714" opacity="0.86"/>
    </svg>
  `);
}

export const PREVIEW_AVATARS: Record<string, string> = {
  "user-morris": makeAvatar("#E5E7EB", "#CBD5E1", "#F3C6A5", "#1F2937", "#334155"),
  "user-dustin": makeAvatar("#FDE68A", "#FCA5A5", "#E9B493", "#3B2F2F", "#1E293B"),
  "user-eleanor": makeAvatar("#DDD6FE", "#C4B5FD", "#F5CBA7", "#4A2C2A", "#6D28D9"),
  "user-theresa": makeAvatar("#BAE6FD", "#7DD3FC", "#F3C6A5", "#92400E", "#0F172A"),
  "user-ted": makeAvatar("#FECDD3", "#FDA4AF", "#D9A07E", "#111827", "#312E81"),
  "user-esther": makeAvatar("#D1FAE5", "#A7F3D0", "#F6D0B1", "#78350F", "#1F2937"),
  "user-eduardo": makeAvatar("#E0E7FF", "#C7D2FE", "#E2AC88", "#18181B", "#4C1D95"),
  "user-priya": makeAvatar("#FCE7F3", "#FBCFE8", "#C6865C", "#1F2937", "#7C3AED"),
  "user-lucas": makeAvatar("#E2E8F0", "#CBD5E1", "#F2C6A0", "#451A03", "#0F766E"),
  "conv-party-group": makeGroupEmblem(),
  "conv-design-team": svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#ECFDF5"/><circle cx="60" cy="60" r="28" fill="#10B981"/><path d="M48 60h24M60 48v24" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>`
  ),
  "conv-music-club": svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#18181B"/><circle cx="60" cy="60" r="26" fill="none" stroke="#8B5CF6" stroke-width="6"/><circle cx="60" cy="60" r="10" fill="#F4F4F5"/></svg>`
  ),
};

export const PREVIEW_USER: AuthUser = {
  id: "user-morris",
  username: "morris_miles",
  displayName: "Morris Miles",
  about: "Organizing weekend events & building private communities",
  avatarBlobId: null,
  email: "morris@wechat.app",
  createdAt: "2026-01-12T10:00:00.000Z",
};

export const PREVIEW_CONTACTS: ContactListItem[] = [
  {
    id: "user-dustin",
    username: "dustin_lane",
    displayName: "Dustin Lane",
    about: "Product designer · always online",
    avatarBlobId: null,
    avatarUrl: PREVIEW_AVATARS["user-dustin"],
    isOnline: true,
    lastSeenAt: null,
    nickname: null,
    addedAt: "2026-02-01T10:00:00.000Z",
  },
  {
    id: "user-eleanor",
    username: "eleanor_pena",
    displayName: "Eleanor Pena",
    about: "Photographer & DJ",
    avatarBlobId: null,
    avatarUrl: PREVIEW_AVATARS["user-eleanor"],
    isOnline: true,
    lastSeenAt: null,
    nickname: null,
    addedAt: "2026-02-02T10:00:00.000Z",
  },
  {
    id: "user-theresa",
    username: "theresa_warren",
    displayName: "Theresa Warren",
    about: "Sound engineer",
    avatarBlobId: null,
    avatarUrl: PREVIEW_AVATARS["user-theresa"],
    isOnline: false,
    lastSeenAt: "2026-12-15T08:40:00.000Z",
    nickname: null,
    addedAt: "2026-02-03T10:00:00.000Z",
  },
  {
    id: "user-ted",
    username: "ted_richards",
    displayName: "Ted Richards",
    about: "Backend architecture",
    avatarBlobId: null,
    avatarUrl: PREVIEW_AVATARS["user-ted"],
    isOnline: false,
    lastSeenAt: "2026-12-15T07:20:00.000Z",
    nickname: null,
    addedAt: "2026-02-04T10:00:00.000Z",
  },
  {
    id: "user-esther",
    username: "esther_henry",
    displayName: "Esther Henry",
    about: "Visual arts & coffee",
    avatarBlobId: null,
    avatarUrl: PREVIEW_AVATARS["user-esther"],
    isOnline: true,
    lastSeenAt: null,
    nickname: null,
    addedAt: "2026-02-05T10:00:00.000Z",
  },
  {
    id: "user-eduardo",
    username: "eduardo_nguyen",
    displayName: "Eduardo Nguyen",
    about: "Video production",
    avatarBlobId: null,
    avatarUrl: PREVIEW_AVATARS["user-eduardo"],
    isOnline: false,
    lastSeenAt: "2026-12-14T22:15:00.000Z",
    nickname: null,
    addedAt: "2026-02-06T10:00:00.000Z",
  },
  {
    id: "user-priya",
    username: "priya_sharma",
    displayName: "Priya Sharma",
    about: "Community lead",
    avatarBlobId: null,
    avatarUrl: PREVIEW_AVATARS["user-priya"],
    isOnline: true,
    lastSeenAt: null,
    nickname: null,
    addedAt: "2026-02-07T10:00:00.000Z",
  },
  {
    id: "user-lucas",
    username: "lucas_bennett",
    displayName: "Lucas Bennett",
    about: "Lighting & live visuals",
    avatarBlobId: null,
    avatarUrl: PREVIEW_AVATARS["user-lucas"],
    isOnline: false,
    lastSeenAt: "2026-12-15T06:50:00.000Z",
    nickname: null,
    addedAt: "2026-02-08T10:00:00.000Z",
  },
];

export const PREVIEW_STORIES: StoryRailItem[] = [
  {
    authorId: "user-eleanor",
    authorUsername: "eleanor_pena",
    authorDisplayName: "Eleanor Pena",
    avatarUrl: PREVIEW_AVATARS["user-eleanor"],
    hasUnseen: true,
    isOnline: true,
    unreadCount: 2,
    conversationId: "conv-direct-eleanor",
  },
  {
    authorId: "user-dustin",
    authorUsername: "dustin_lane",
    authorDisplayName: "Dustin Lane",
    avatarUrl: PREVIEW_AVATARS["user-dustin"],
    hasUnseen: true,
    isOnline: true,
    conversationId: "conv-direct-dustin",
  },
  {
    authorId: "user-esther",
    authorUsername: "esther_henry",
    authorDisplayName: "Esther Henry",
    avatarUrl: PREVIEW_AVATARS["user-esther"],
    hasUnseen: true,
    isOnline: true,
    conversationId: "conv-direct-esther",
  },
  {
    authorId: "user-theresa",
    authorUsername: "theresa_warren",
    authorDisplayName: "Theresa Warren",
    avatarUrl: PREVIEW_AVATARS["user-theresa"],
    hasUnseen: false,
    isOnline: false,
    conversationId: "conv-direct-theresa",
  },
  {
    authorId: "user-eduardo",
    authorUsername: "eduardo_nguyen",
    authorDisplayName: "Eduardo Nguyen",
    avatarUrl: PREVIEW_AVATARS["user-eduardo"],
    hasUnseen: false,
    isOnline: false,
  },
];

export const PREVIEW_CONVERSATIONS: ConversationSummary[] = [
  {
    id: "conv-party-group",
    type: "group",
    createdAt: "2026-11-01T10:00:00.000Z",
    membership: {
      role: "owner",
      mutedUntil: null,
      isPinned: true,
      isArchived: false,
      disappearSec: null,
    },
    peer: null,
    group: {
      name: "After-quarantine party group",
      description: "Photos, setlists, and meetup coordination",
      iconBlobId: null,
      onlyAdminsPost: false,
      onlyAdminsEdit: true,
      keyEpoch: 1,
    },
    members: [
      {
        userId: "user-morris",
        username: "morris_miles",
        displayName: "Morris Miles",
        role: "owner",
      },
      {
        userId: "user-dustin",
        username: "dustin_lane",
        displayName: "Dustin Lane",
        role: "member",
      },
      {
        userId: "user-eleanor",
        username: "eleanor_pena",
        displayName: "Eleanor Pena",
        role: "member",
      },
      {
        userId: "user-theresa",
        username: "theresa_warren",
        displayName: "Theresa Warren",
        role: "member",
      },
      {
        userId: "user-ted",
        username: "ted_richards",
        displayName: "Ted Richards",
        role: "member",
      },
      {
        userId: "user-esther",
        username: "esther_henry",
        displayName: "Esther Henry",
        role: "member",
      },
      {
        userId: "user-eduardo",
        username: "eduardo_nguyen",
        displayName: "Eduardo Nguyen",
        role: "member",
      },
      {
        userId: "user-priya",
        username: "priya_sharma",
        displayName: "Priya Sharma",
        role: "admin",
      },
      {
        userId: "user-lucas",
        username: "lucas_bennett",
        displayName: "Lucas Bennett",
        role: "member",
      },
      {
        userId: "user-alex",
        username: "alex_rivera",
        displayName: "Alex Rivera",
        role: "member",
      },
    ],
    lastMessage: {
      id: "msg-4",
      senderId: "user-eleanor",
      kind: "image",
      ciphertext: "",
      wrappedKey: null,
      deletedAt: null,
      createdAt: "2026-12-15T11:19:00.000Z",
    },
    unreadCount: 0,
  },
  {
    id: "conv-direct-eleanor",
    type: "direct",
    createdAt: "2026-12-01T10:00:00.000Z",
    membership: {
      role: "member",
      mutedUntil: null,
      isPinned: true,
      isArchived: false,
      disappearSec: null,
    },
    peer: {
      id: "user-eleanor",
      username: "eleanor_pena",
      displayName: "Eleanor Pena",
      about: "Photographer & DJ",
      avatarBlobId: null,
      isOnline: true,
      lastSeenAt: null,
      nickname: null,
    },
    group: null,
    members: [
      {
        userId: "user-morris",
        username: "morris_miles",
        displayName: "Morris Miles",
        role: "member",
      },
      {
        userId: "user-eleanor",
        username: "eleanor_pena",
        displayName: "Eleanor Pena",
        role: "member",
      },
    ],
    lastMessage: {
      id: "msg-e-1",
      senderId: "user-eleanor",
      kind: "text",
      ciphertext: "",
      wrappedKey: null,
      deletedAt: null,
      createdAt: "2026-12-15T11:05:00.000Z",
    },
    unreadCount: 2,
  },
  {
    id: "conv-music-club",
    type: "group",
    createdAt: "2026-11-15T10:00:00.000Z",
    membership: {
      role: "admin",
      mutedUntil: null,
      isPinned: false,
      isArchived: false,
      disappearSec: null,
    },
    peer: null,
    group: {
      name: "Weekend soundcheck",
      description: "Audio gear & playlists",
      iconBlobId: null,
      onlyAdminsPost: false,
      onlyAdminsEdit: true,
      keyEpoch: 1,
    },
    members: [
      {
        userId: "user-morris",
        username: "morris_miles",
        displayName: "Morris Miles",
        role: "admin",
      },
      {
        userId: "user-theresa",
        username: "theresa_warren",
        displayName: "Theresa Warren",
        role: "owner",
      },
    ],
    lastMessage: {
      id: "msg-m-1",
      senderId: "user-theresa",
      kind: "text",
      ciphertext: "",
      wrappedKey: null,
      deletedAt: null,
      createdAt: "2026-12-15T10:42:00.000Z",
    },
    unreadCount: 1,
  },
  {
    id: "conv-direct-dustin",
    type: "direct",
    createdAt: "2026-12-03T10:00:00.000Z",
    membership: {
      role: "member",
      mutedUntil: null,
      isPinned: false,
      isArchived: false,
      disappearSec: null,
    },
    peer: {
      id: "user-dustin",
      username: "dustin_lane",
      displayName: "Dustin Lane",
      about: "Product designer",
      avatarBlobId: null,
      isOnline: true,
      lastSeenAt: null,
      nickname: null,
    },
    group: null,
    members: [
      {
        userId: "user-morris",
        username: "morris_miles",
        displayName: "Morris Miles",
        role: "member",
      },
      {
        userId: "user-dustin",
        username: "dustin_lane",
        displayName: "Dustin Lane",
        role: "member",
      },
    ],
    lastMessage: {
      id: "msg-d-1",
      senderId: "user-dustin",
      kind: "text",
      ciphertext: "",
      wrappedKey: null,
      deletedAt: null,
      createdAt: "2026-12-15T09:30:00.000Z",
    },
    unreadCount: 0,
  },
  {
    id: "conv-direct-esther",
    type: "direct",
    createdAt: "2026-12-05T10:00:00.000Z",
    membership: {
      role: "member",
      mutedUntil: null,
      isPinned: false,
      isArchived: false,
      disappearSec: null,
    },
    peer: {
      id: "user-esther",
      username: "esther_henry",
      displayName: "Esther Henry",
      about: "Visual arts & coffee",
      avatarBlobId: null,
      isOnline: true,
      lastSeenAt: null,
      nickname: null,
    },
    group: null,
    members: [
      {
        userId: "user-morris",
        username: "morris_miles",
        displayName: "Morris Miles",
        role: "member",
      },
      {
        userId: "user-esther",
        username: "esther_henry",
        displayName: "Esther Henry",
        role: "member",
      },
    ],
    lastMessage: {
      id: "msg-es-1",
      senderId: "user-morris",
      kind: "text",
      ciphertext: "",
      wrappedKey: null,
      deletedAt: null,
      createdAt: "2026-12-14T18:10:00.000Z",
    },
    unreadCount: 0,
  },
  {
    id: "conv-direct-theresa",
    type: "direct",
    createdAt: "2026-11-20T10:00:00.000Z",
    membership: {
      role: "member",
      mutedUntil: null,
      isPinned: false,
      isArchived: false,
      disappearSec: null,
    },
    peer: {
      id: "user-theresa",
      username: "theresa_warren",
      displayName: "Theresa Warren",
      about: "Sound engineer",
      avatarBlobId: null,
      isOnline: false,
      lastSeenAt: "2026-12-15T08:40:00.000Z",
      nickname: null,
    },
    group: null,
    members: [
      {
        userId: "user-morris",
        username: "morris_miles",
        displayName: "Morris Miles",
        role: "member",
      },
      {
        userId: "user-theresa",
        username: "theresa_warren",
        displayName: "Theresa Warren",
        role: "member",
      },
    ],
    lastMessage: {
      id: "msg-t-1",
      senderId: "user-theresa",
      kind: "text",
      ciphertext: "",
      wrappedKey: null,
      deletedAt: null,
      createdAt: "2026-12-14T15:20:00.000Z",
    },
    unreadCount: 0,
  },
];

export const PREVIEW_LAST_PREVIEWS: Record<string, string> = {
  "conv-party-group": "Eleanor sent 5 photos from the party",
  "conv-direct-eleanor": "Uploading the raw concert shots now!",
  "conv-music-club": "Mix stems are ready for tonight",
  "conv-direct-dustin": "See you at the 8 PM meeting!",
  "conv-direct-esther": "Let's finalize the poster palette",
  "conv-direct-theresa": "Audio levels look clean",
};

const PARTY_GALLERY = [
  {
    id: "img-1",
    fileName: "stage-red-lights.jpg",
    url: makePartyScene(
      "#130720",
      "#EF4444",
      "#8B5CF6",
      '<path d="M80 0L160 220M220 0L140 220" stroke="#F87171" stroke-width="18" opacity="0.22"/>'
    ),
  },
  {
    id: "img-2",
    fileName: "dj-turntable.jpg",
    url: makePartyScene(
      "#0B1024",
      "#6366F1",
      "#EC4899",
      '<circle cx="170" cy="145" r="48" fill="#1E1B4B" stroke="#8B5CF6" stroke-width="5"/><circle cx="265" cy="150" r="38" fill="#1E1B4B" stroke="#38BDF8" stroke-width="4"/>'
    ),
  },
  {
    id: "img-3",
    fileName: "crowd-orange-lights.jpg",
    url: makePartyScene(
      "#1F0D09",
      "#F97316",
      "#DB2777",
      '<circle cx="120" cy="70" r="24" fill="#FDBA74" opacity="0.55"/><circle cx="280" cy="95" r="32" fill="#F472B6" opacity="0.4"/>'
    ),
  },
  {
    id: "img-4",
    fileName: "neon-violet-stage.jpg",
    url: makePartyScene(
      "#11082A",
      "#A855F7",
      "#3B82F6",
      '<path d="M50 0L190 260M350 0L210 260" stroke="#C084FC" stroke-width="24" opacity="0.24"/>'
    ),
  },
  {
    id: "img-5",
    fileName: "blue-confetti-crowd.jpg",
    url: makePartyScene(
      "#09152E",
      "#38BDF8",
      "#8B5CF6",
      '<circle cx="95" cy="60" r="8" fill="#BAE6FD"/><circle cx="220" cy="45" r="6" fill="#DDD6FE"/><circle cx="310" cy="80" r="9" fill="#93C5FD"/>'
    ),
  },
];

export const PREVIEW_MESSAGES_BY_CONV: Record<string, ChatMessageItem[]> = {
  "conv-party-group": [
    {
      id: "msg-1",
      conversationId: "conv-party-group",
      senderId: "user-morris",
      senderUsername: "morris_miles",
      senderDisplayName: "Morris Miles",
      senderAvatarUrl: PREVIEW_AVATARS["user-morris"],
      senderRoleLabel: "Group leader",
      clientMsgId: "c1",
      kind: "text",
      ciphertext: "",
      wrappedKey: "preview",
      keyEpoch: 1,
      mediaBlobId: null,
      replyToId: null,
      createdAt: "2026-12-15T09:12:00.000Z",
      editedAt: null,
      deletedAt: null,
      expiresAt: null,
      reactions: [],
      isStarred: false,
      isPinned: false,
      deliveredCount: 9,
      readCount: 8,
      decryptedText:
        "Hey guys!\nDon't forget that we have a meeting today at 8",
      decryptionError: false,
      decryptedReactions: [],
    },
    {
      id: "msg-2",
      conversationId: "conv-party-group",
      senderId: "user-dustin",
      senderUsername: "dustin_lane",
      senderDisplayName: "Dustin Lane",
      senderAvatarUrl: PREVIEW_AVATARS["user-dustin"],
      clientMsgId: "c2",
      kind: "text",
      ciphertext: "",
      wrappedKey: "preview",
      keyEpoch: 1,
      mediaBlobId: null,
      replyToId: null,
      createdAt: "2026-12-15T11:18:00.000Z",
      editedAt: null,
      deletedAt: null,
      expiresAt: null,
      reactions: [],
      isStarred: false,
      isPinned: false,
      deliveredCount: 9,
      readCount: 9,
      decryptedText:
        "@Eleanor Pena can you send photos from our previous party, pls? 😉",
      decryptionError: false,
      decryptedReactions: [],
    },
    {
      id: "msg-3",
      conversationId: "conv-party-group",
      senderId: "user-eleanor",
      senderUsername: "eleanor_pena",
      senderDisplayName: "Eleanor Pena",
      senderAvatarUrl: PREVIEW_AVATARS["user-eleanor"],
      clientMsgId: "c3",
      kind: "voice",
      ciphertext: "",
      wrappedKey: "preview",
      keyEpoch: 1,
      mediaBlobId: null,
      replyToId: null,
      createdAt: "2026-12-15T11:19:00.000Z",
      editedAt: null,
      deletedAt: null,
      expiresAt: null,
      reactions: [],
      isStarred: false,
      isPinned: false,
      deliveredCount: 9,
      readCount: 9,
      decryptedText: "",
      decryptionError: false,
      decryptedReactions: [],
      previewVoice: {
        durationSec: 105,
      },
    },
    {
      id: "msg-4",
      conversationId: "conv-party-group",
      senderId: "user-eleanor",
      senderUsername: "eleanor_pena",
      senderDisplayName: "Eleanor Pena",
      senderAvatarUrl: PREVIEW_AVATARS["user-eleanor"],
      clientMsgId: "c4",
      kind: "image",
      ciphertext: "",
      wrappedKey: "preview",
      keyEpoch: 1,
      mediaBlobId: null,
      replyToId: null,
      createdAt: "2026-12-15T11:19:30.000Z",
      editedAt: null,
      deletedAt: null,
      expiresAt: null,
      reactions: [],
      isStarred: false,
      isPinned: false,
      deliveredCount: 9,
      readCount: 9,
      decryptedText: "",
      decryptionError: false,
      decryptedReactions: [{ userId: "user-dustin", emoji: "🔥" }],
      previewImages: PARTY_GALLERY,
    },
  ],
  "conv-direct-eleanor": [
    {
      id: "msg-e-1",
      conversationId: "conv-direct-eleanor",
      senderId: "user-eleanor",
      senderUsername: "eleanor_pena",
      senderDisplayName: "Eleanor Pena",
      senderAvatarUrl: PREVIEW_AVATARS["user-eleanor"],
      clientMsgId: "ce1",
      kind: "text",
      ciphertext: "",
      wrappedKey: "preview",
      keyEpoch: 1,
      mediaBlobId: null,
      replyToId: null,
      createdAt: "2026-12-15T11:05:00.000Z",
      editedAt: null,
      deletedAt: null,
      expiresAt: null,
      reactions: [],
      isStarred: false,
      isPinned: false,
      deliveredCount: 1,
      readCount: 0,
      decryptedText: "Uploading the raw concert shots now!",
      decryptionError: false,
      decryptedReactions: [],
    },
  ],
};

export const PREVIEW_ATTACHMENTS: SharedFileEntry[] = [
  {
    id: "att-1",
    fileName: "Very important file.pdf",
    sizeBytes: 7969177,
    mimeType: "application/pdf",
    createdAt: "2026-12-15T11:15:00.000Z",
  },
  {
    id: "att-2",
    fileName: "Some file.doc",
    sizeBytes: 7969177,
    mimeType: "application/msword",
    createdAt: "2026-12-15T11:15:00.000Z",
  },
  {
    id: "att-3",
    fileName: "List of something.txt",
    sizeBytes: 7969177,
    mimeType: "text/plain",
    createdAt: "2026-12-15T11:15:00.000Z",
  },
  {
    id: "att-4",
    fileName: "Party schedule.pdf",
    sizeBytes: 2457600,
    mimeType: "application/pdf",
    createdAt: "2026-12-14T16:40:00.000Z",
  },
  {
    id: "att-5",
    fileName: "Venue checklist.txt",
    sizeBytes: 128400,
    mimeType: "text/plain",
    createdAt: "2026-12-14T14:20:00.000Z",
  },
];

export const PREVIEW_SHARED_MEDIA: SharedMediaEntry[] = PARTY_GALLERY.map(
  (img) => ({
    id: img.id,
    fileName: img.fileName,
    mimeType: "image/jpeg",
    createdAt: "2026-12-15T11:19:30.000Z",
    previewUrl: img.url,
  })
);

const party = PREVIEW_MESSAGES_BY_CONV["conv-party-group"];
export const CARD_PREVIEW: ChatMessageItem[] = [
  {
    ...party[1], id:"sample-vote", kind:"poll", decryptedText:"Which day works best?",
    decryptedPayload: {text:"",visibility:"private",poll:{question:"Which day works best?",options:["Saturday","Sunday"],allowMultiple:false}},
  },
  {
    ...party[0], id:"sample-plans",kind:"event",decryptedText:"Picnic in the park",createdAt:party[2].createdAt,
    decryptedPayload:{text:"",visibility:"totals",event:{title:"Picnic in the park",startsAt:"2027-03-20T08:30:00Z",location:"Meet by the fountain"}},
  },
];
