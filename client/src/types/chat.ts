import type { EncryptedMessageItem } from "./messaging";

export type CallMediaType = "audio" | "video";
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
  new_message: (message: EncryptedMessageItem) => void;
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
    sdp: RTCSessionDescriptionInit;
  }) => void;
  call_restart: (payload: {
    callId: string;
    fromUserId: string;
    sdp: RTCSessionDescriptionInit;
  }) => void;
  call_answer: (payload: {
    callId: string;
    fromUserId: string;
    sdp: RTCSessionDescriptionInit;
  }) => void;
  call_ice: (payload: {
    callId: string;
    fromUserId: string;
    candidate: RTCIceCandidateInit;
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
    sdp: RTCSessionDescriptionInit;
  }) => void;
  call_restart: (payload: {
    callId: string;
    targetUserId: string;
    sdp: RTCSessionDescriptionInit;
  }) => void;
  call_answer: (payload: {
    callId: string;
    targetUserId: string;
    sdp: RTCSessionDescriptionInit;
  }) => void;
  call_ice: (payload: {
    callId: string;
    targetUserId: string;
    candidate: RTCIceCandidateInit;
  }) => void;
  call_end: (payload: {
    callId: string;
    targetUserId: string;
    reason?: CallEndReason;
  }) => void;
}
