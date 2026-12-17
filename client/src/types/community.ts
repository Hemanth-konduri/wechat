import type { MediaAttachmentMeta, StoryMetadata } from "./messaging";

export interface StoryViewReceipt {
  viewerId: string;
  username: string;
  displayName: string;
  viewedAt: string;
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  mediaBlobId: string | null;
  captionCt: string | null;
  wrappedKey: string;
  createdAt: string;
  expiresAt: string;
  viewedAt: string | null;
  viewReceipts?: StoryViewReceipt[];
}

export interface DecryptedStoryItem extends StoryItem {
  decryptedCaption: string;
  decryptedMedia?: MediaAttachmentMeta;
  storyMeta?: StoryMetadata;
  decryptionError: boolean;
}

export interface ChannelSummary {
  id: string;
  ownerId: string;
  handle: string;
  name: string;
  description: string | null;
  iconBlobId: string | null;
  isPublic: boolean;
  createdAt: string;
  followerCount: number;
  isFollowing: boolean;
  muted: boolean;
  isAdmin: boolean;
  isOwner: boolean;
}

export interface ChannelPostItem {
  id: string;
  channelId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  body: string | null;
  mediaBlobId: string | null;
  createdAt: string;
  reactions: Record<string, number>;
  myReaction: string | null;
}

export interface UserAnalyticsDay {
  userId: string;
  day: string;
  messagesSent: number;
  messagesReceived: number;
  mediaSent: number;
  storiesPosted: number;
  storyViews: number;
  activeSeconds: number;
}

export interface UserAnalyticsResponse {
  analyticsEnabled: boolean;
  totals: {
    messagesSent: number;
    messagesReceived: number;
    mediaSent: number;
    storiesPosted: number;
    storyViews: number;
    activeSeconds: number;
  };
  days: UserAnalyticsDay[];
}

export interface ChannelAnalyticsDay {
  channelId: string;
  day: string;
  newFollowers: number;
  unfollows: number;
  postViews: number;
  reactions: number;
}

export interface ChannelAnalyticsResponse {
  totals: {
    newFollowers: number;
    unfollows: number;
    postViews: number;
    reactions: number;
  };
  days: ChannelAnalyticsDay[];
}

export interface ReportItem {
  id: string;
  reportedUserId: string | null;
  reportedUsername: string | null;
  channelId: string | null;
  channelHandle: string | null;
  reason: string;
  status: "open" | "reviewed" | "actioned" | "dismissed";
  createdAt: string;
}
