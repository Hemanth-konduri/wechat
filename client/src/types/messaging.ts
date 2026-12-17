export type MessageKind =
  | "text"
  | "image"
  | "video"
  | "sticker"
  | "voice"
  | "file"
  | "folder"
  | "location"
  | "live_location"
  | "poll"
  | "poll_vote"
  | "event"
  | "event_rsvp"
  | "decision"
  | "system";

export interface MediaAttachmentMeta {
  blobId: string;
  key: string;
  sha256: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
}

export type CardVisibility = "private" | "totals" | "names";
export type CardResult = {
  id: string;
  revision: number;
  type: "poll" | "event" | "decision";
  title: string;
  options: string[];
  counts: number[];
  total: number;
};

export interface PollPayload {
  question: string;
  options: string[];
  allowMultiple: boolean;
}

export interface PollVotePayload {
  pollMessageId: string;
  optionIndexes: number[];
}

export interface EventPayload {
  title: string;
  startsAt: string;
  location?: string;
  description?: string;
}

export interface EventRsvpPayload {
  eventMessageId: string;
  status: "going" | "maybe" | "declined";
}

export interface DecisionPayload {
  title: string;
  outcome: string;
  rationale?: string;
}

export interface LocationPayload {
  lat: number;
  lng: number;
  label?: string;
}

export interface LiveLocationPayload extends LocationPayload {
  expiresAt: string;
}

export interface StoryOverlayLayer {
  id: string;
  type: "text" | "sticker";
  content: string;
  svgUrl?: string;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  scale?: number;
  angle?: number;
  color?: string;
  bgPill?: boolean;
  fontStyle?: "sans" | "serif" | "display" | "mono";
}

export interface StoryMetadata {
  duration?: number;
  editedAt?: string;
  repliesOff?: boolean;
  reveal?: boolean;
  fit?: "cover" | "contain";
  poll?: { question: string; options: [string, string] };
  link?: string;
  question?: string;
  countdown?: string;
  drawings?: { points: { x: number; y: number }[]; color: string; size: number }[];
  mode: "text" | "media" | "voice";
  bgColor?: string;
  fontStyle?: "sans" | "serif" | "display" | "mono";
  heading?: string;
  overlayText?: string;
  layers?: StoryOverlayLayer[];
  filter?: "none" | "warm" | "cool" | "bw" | "vivid" | "vintage";
  brightness?: number;
  contrast?: number;
  saturation?: number;
  rotation?: number;
  videoTrimStart?: number;
  videoTrimEnd?: number;
  voiceDurationSec?: number;
  voicePeaks?: number[];
  musicId?: string;
  musicTitle?: string;
}

export interface StickerPayload {
  id: string;
  label: string;
  svgUrl: string;
}

export interface MessagePlaintextPayload {
  text: string;
  media?: MediaAttachmentMeta;
  sticker?: StickerPayload;
  storyMeta?: StoryMetadata;
  themeInvite?: import("../components/themes/catalog").Theme;
  visibility?: CardVisibility;
  result?: CardResult;
  answer?: { id: string; indexes: number[] };
  poll?: PollPayload;
  pollVote?: PollVotePayload;
  event?: EventPayload;
  eventRsvp?: EventRsvpPayload;
  decision?: DecisionPayload;
  location?: LocationPayload;
  liveLocation?: LiveLocationPayload;
}

export interface ConversationMember {
  userId: string;
  username: string;
  displayName: string;
  role: "owner" | "admin" | "member";
  avatarBlobId?: string | null;
}

export interface ConversationSummary {
  id: string;
  type: "direct" | "group";
  createdAt: string;
  membership: {
    role: "owner" | "admin" | "member";
    mutedUntil: string | null;
    isPinned: boolean;
    isArchived: boolean;
    disappearSec: number | null;
  };
  peer: {
    id: string;
    username: string;
    displayName: string;
    about: string | null;
    avatarBlobId: string | null;
    isOnline: boolean;
    lastSeenAt: string | null;
    nickname: string | null;
  } | null;
  group: {
    name: string;
    description: string | null;
    iconBlobId: string | null;
    onlyAdminsPost: boolean;
    onlyAdminsEdit: boolean;
    keyEpoch: number;
  } | null;
  members: ConversationMember[];
  lastMessage: {
    id: string;
    senderId: string;
    kind: MessageKind;
    ciphertext: string;
    wrappedKey: string | null;
    deletedAt: string | null;
    createdAt: string;
  } | null;
  unreadCount: number;
}

export interface EncryptedMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  clientMsgId: string;
  kind: MessageKind;
  ciphertext: string;
  wrappedKey: string | null;
  keyEpoch: number;
  mediaBlobId: string | null;
  replyToId: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  expiresAt: string | null;
  reactions: Array<{ userId: string; reactionCt: string }>;
  isStarred: boolean;
  isPinned: boolean;
  deliveredCount: number;
  readCount: number;
}

export interface DecryptedMessageItem extends EncryptedMessageItem {
  decryptedText: string;
  decryptedMedia?: MediaAttachmentMeta;
  decryptedPayload?: MessagePlaintextPayload;
  decryptionError: boolean;
  decryptedReactions: Array<{ userId: string; emoji: string }>;
}
