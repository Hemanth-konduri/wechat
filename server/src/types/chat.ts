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

export interface EncryptedMessagePayload {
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

export type CallMediaType = "audio" | "video";

export interface CallSdpPayload {
  type: "offer" | "answer" | "pranswer" | "rollback";
  sdp?: string;
}

export interface CallIceCandidatePayload {
  candidate?: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export type CallEndReason = "ended" | "declined" | "busy" | "missed";

export interface CallRecord {
  id: string;
  conversationId: string;
  caller: string;
  recipient: string;
  mediaType: "audio" | "video";
  outcome: "connected" | "missed" | "declined" | "busy" | "failed";
  seconds: number;
  createdAt: string;
  expiresAt: string | null;
}

export interface ServerToClientEvents {
  call_history: (row: CallRecord) => void;
  call_relay: (config: {urls:string[];username:string;credential:string;expires:number}) => void;
  letters_changed: (from?: string) => void;
  new_message: (message: EncryptedMessagePayload) => void;
  message_updated: (payload: {
    conversationId: string;
    messageId: string;
    ciphertext: string;
    editedAt: string;
  }) => void;
  message_deleted: (payload: {
    conversationId: string;
    messageId: string;
    deletedAt: string;
  }) => void;
  message_read: (payload: {
    conversationId: string;
    messageId: string;
    readerId: string;
    readAt: string;
  }) => void;
  message_reaction: (payload: {
    conversationId: string;
    messageId: string;
    userId: string;
    reactionCt: string | null;
  }) => void;
  conversation_updated: (payload: { conversationId: string }) => void;
  conversation_typing: (payload: {
    conversationId: string;
    userId: string;
    username: string;
    isTyping: boolean;
  }) => void;
  presence_update: (payload: {
    userId: string;
    isOnline: boolean;
    lastSeenAt: string | null;
  }) => void;
  sync_conversations: () => void;
  contacts_updated: () => void;
  themes_changed: () => void;
  card_changed: (messageId: string) => void;
  story_posted: (payload: { authorId: string; storyId: string }) => void;
  call_offer: (payload: {
    callId: string;
    conversationId: string;
    fromUserId: string;
    callerUsername?: string;
    callerName: string;
    callerAvatarBlobId?: string | null;
    mediaType: CallMediaType;
    sdp: CallSdpPayload;
  }) => void;
  call_restart: (payload: {
    callId: string;
    fromUserId: string;
    sdp: CallSdpPayload;
  }) => void;
  call_answer: (payload: {
    callId: string;
    fromUserId: string;
    sdp: CallSdpPayload;
  }) => void;
  call_ice: (payload: {
    callId: string;
    fromUserId: string;
    candidate: CallIceCandidatePayload;
  }) => void;
  call_end: (payload: {
    callId: string;
    fromUserId: string;
    reason?: CallEndReason;
  }) => void;
  call_unavailable: (payload: {
    callId: string;
    reason: "offline" | "blocked" | "not_member" | "busy" | "limited";
  }) => void;
}

export interface ClientToServerEvents {
  call_connected: (data: {callId:string}) => void;
  conversation_typing: (payload: {
    conversationId: string;
    isTyping: boolean;
  }) => void;
  call_offer: (payload: {
    callId: string;
    conversationId: string;
    targetUserId: string;
    callerName: string;
    callerAvatarBlobId?: string | null;
    mediaType: CallMediaType;
    sdp: CallSdpPayload;
  }) => void;
  call_restart: (payload: {
    callId: string;
    targetUserId: string;
    sdp: CallSdpPayload;
  }) => void;
  call_answer: (payload: {
    callId: string;
    targetUserId: string;
    sdp: CallSdpPayload;
  }) => void;
  call_ice: (payload: {
    callId: string;
    targetUserId: string;
    candidate: CallIceCandidatePayload;
  }) => void;
  call_end: (payload: {
    callId: string;
    targetUserId: string;
    reason?: CallEndReason;
  }) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  userId: string;
  sessionId: string;
  username: string;
}
