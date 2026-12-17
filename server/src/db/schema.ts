import {
  bigint,
  bigserial,
  boolean,
  customType,
  date,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const citext = customType<{ data: string; driverData: string }>({
  dataType() {
    return "citext";
  },
});

export const visibilityEnum = pgEnum("visibility", [
  "everyone",
  "contacts",
  "nobody",
  "except",
]);

export const contactStatusEnum = pgEnum("contact_status", [
  "pending",
  "accepted",
  "rejected",
]);

export const reportStatusEnum = pgEnum("report_status", [
  "open",
  "reviewed",
  "actioned",
  "dismissed",
]);

export const otpPurposeEnum = pgEnum("otp_purpose", [
  "register",
  "password_reset",
]);

export const convTypeEnum = pgEnum("conv_type", ["direct", "group"]);

export const memberRoleEnum = pgEnum("member_role", [
  "owner",
  "admin",
  "member",
]);

export const msgKindEnum = pgEnum("msg_kind", [
  "text",
  "image",
  "video",
  "sticker",
  "voice",
  "file",
  "folder",
  "location",
  "live_location",
  "poll",
  "poll_vote",
  "event",
  "event_rsvp",
  "decision",
  "system",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: citext("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  about: text("about"),
  avatarBlobId: uuid("avatar_blob_id"),
  email: citext("email").unique(),
  emailHash: bytea("email_hash").unique(),
  emailVerified: boolean("email_verified").notNull().default(true),
  failedLogins: smallint("failed_logins").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const emailOtps = pgTable("email_otps", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: citext("email").notNull(),
  emailHash: bytea("email_hash").notNull(),
  purpose: otpPurposeEnum("purpose").notNull(),
  otpHash: bytea("otp_hash").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>(),
  attempts: smallint("attempts").notNull().default(0),
  maxAttempts: smallint("max_attempts").notNull().default(5),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  invalidatedAt: timestamp("invalidated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  refreshHash: bytea("refresh_hash").notNull().unique(),
  deviceLabel: text("device_label"),
  ipHash: bytea("ip_hash"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

export const privacySettings = pgTable("privacy_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  lastSeenVis: visibilityEnum("last_seen_vis").notNull().default("contacts"),
  onlineVis: visibilityEnum("online_vis").notNull().default("everyone"),
  profilePhotoVis: visibilityEnum("profile_photo_vis")
    .notNull()
    .default("everyone"),
  aboutVis: visibilityEnum("about_vis").notNull().default("contacts"),
  storiesVis: visibilityEnum("stories_vis").notNull().default("everyone"),
  groupsAddVis: visibilityEnum("groups_add_vis").notNull().default("everyone"),
  liveLocationVis: visibilityEnum("live_location_vis")
    .notNull()
    .default("contacts"),
  readReceipts: boolean("read_receipts").notNull().default(true),
  typingIndicator: boolean("typing_indicator").notNull().default(true),
  defaultDisappearSec: integer("default_disappear_sec"),
  analyticsEnabled: boolean("analytics_enabled").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  theme: text("theme").notNull().default("dark"),
  language: text("language").notNull().default("en"),
  enterToSend: boolean("enter_to_send").notNull().default(true),
  mediaAutodownload: jsonb("media_autodownload")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  notificationPrefs: jsonb("notification_prefs")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
});

export const presence = pgTable("presence", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
});

export const auditLog = pgTable("audit_log", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  event: text("event").notNull(),
  ipHash: bytea("ip_hash"),
  meta: jsonb("meta").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const identityKeys = pgTable("identity_keys", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  identityPub: bytea("identity_pub").notNull(),
  fingerprint: text("fingerprint").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const signedPrekeys = pgTable(
  "signed_prekeys",
  {
    id: bigint("id", { mode: "number" }).notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    publicKey: bytea("public_key").notNull(),
    signature: bytea("signature").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })]
);

export const oneTimePrekeys = pgTable(
  "one_time_prekeys",
  {
    id: bigint("id", { mode: "number" }).notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    publicKey: bytea("public_key").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })]
);

export const privacyExceptions = pgTable(
  "privacy_exceptions",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    setting: text("setting").notNull(),
    targetId: uuid("target_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    allow: boolean("allow").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.setting, table.targetId] }),
  ]
);

export const contacts = pgTable(
  "contacts",
  {
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    nickname: text("nickname"),
    status: contactStatusEnum("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.ownerId, table.contactId] })]
);

export const blocks = pgTable(
  "blocks",
  {
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.blockerId, table.blockedId] })]
);

export const conversations = pgTable("conversations", {
  id: uuid("id").defaultRandom().primaryKey(),
  type: convTypeEnum("type").notNull(),
  directKey: text("direct_key").unique(),
  createdBy: uuid("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const groupInfo = pgTable("group_info", {
  conversationId: uuid("conversation_id")
    .primaryKey()
    .references(() => conversations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  iconBlobId: uuid("icon_blob_id"),
  onlyAdminsPost: boolean("only_admins_post").notNull().default(false),
  onlyAdminsEdit: boolean("only_admins_edit").notNull().default(true),
  inviteHash: bytea("invite_hash").unique(),
  keyEpoch: integer("key_epoch").notNull().default(1),
});

export const conversationMembers = pgTable(
  "conversation_members",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRoleEnum("role").notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    leftAt: timestamp("left_at", { withTimezone: true }),
    mutedUntil: timestamp("muted_until", { withTimezone: true }),
    isPinned: boolean("is_pinned").notNull().default(false),
    isArchived: boolean("is_archived").notNull().default(false),
    disappearSec: integer("disappear_sec"),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.userId] })]
);

export const messages = pgTable("messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  senderId: uuid("sender_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  clientMsgId: uuid("client_msg_id").notNull(),
  kind: msgKindEnum("kind").notNull(),
  ciphertext: bytea("ciphertext").notNull(),
  keyEpoch: integer("key_epoch").notNull().default(1),
  mediaBlobId: uuid("media_blob_id"),
  replyToId: uuid("reply_to_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  editedAt: timestamp("edited_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
});

export const messageRecipients = pgTable(
  "message_recipients",
  {
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    wrappedKey: bytea("wrapped_key").notNull(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.messageId, table.recipientId] })]
);

export const messageReactions = pgTable(
  "message_reactions",
  {
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reactionCt: bytea("reaction_ct").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.messageId, table.userId] })]
);

export const starredMessages = pgTable(
  "starred_messages",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.messageId] })]
);

export const pinnedMessages = pgTable(
  "pinned_messages",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    pinnedBy: uuid("pinned_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    pinnedAt: timestamp("pinned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.messageId] })]
);

export const mediaBlobs = pgTable("media_blobs", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  storagePath: text("storage_path").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  ciphertextSha256: bytea("ciphertext_sha256").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const stories = pgTable("stories", {
  id: uuid("id").defaultRandom().primaryKey(),
  authorId: uuid("author_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  mediaBlobId: uuid("media_blob_id").references(() => mediaBlobs.id, {
    onDelete: "set null",
  }),
  captionCt: bytea("caption_ct"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const storyViewers = pgTable(
  "story_viewers",
  {
    storyId: uuid("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
    viewerId: uuid("viewer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    wrappedKey: bytea("wrapped_key").notNull(),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.storyId, table.viewerId] })]
);

export const channels = pgTable("channels", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  handle: citext("handle").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  iconBlobId: uuid("icon_blob_id").references(() => mediaBlobs.id, {
    onDelete: "set null",
  }),
  isPublic: boolean("is_public").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const channelAdmins = pgTable(
  "channel_admins",
  {
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.channelId, table.userId] })]
);

export const channelFollowers = pgTable(
  "channel_followers",
  {
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    muted: boolean("muted").notNull().default(false),
    followedAt: timestamp("followed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.channelId, table.userId] })]
);

export const channelPosts = pgTable("channel_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  channelId: uuid("channel_id")
    .notNull()
    .references(() => channels.id, { onDelete: "cascade" }),
  authorId: uuid("author_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  body: text("body"),
  mediaBlobId: uuid("media_blob_id").references(() => mediaBlobs.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const channelReactions = pgTable(
  "channel_reactions",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => channelPosts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
  },
  (table) => [primaryKey({ columns: [table.postId, table.userId] })]
);

export const analyticsDaily = pgTable(
  "analytics_daily",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    messagesSent: integer("messages_sent").notNull().default(0),
    messagesReceived: integer("messages_received").notNull().default(0),
    mediaSent: integer("media_sent").notNull().default(0),
    storiesPosted: integer("stories_posted").notNull().default(0),
    storyViews: integer("story_views").notNull().default(0),
    activeSeconds: integer("active_seconds").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })]
);

export const channelAnalyticsDaily = pgTable(
  "channel_analytics_daily",
  {
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    newFollowers: integer("new_followers").notNull().default(0),
    unfollows: integer("unfollows").notNull().default(0),
    postViews: integer("post_views").notNull().default(0),
    reactions: integer("reactions").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.channelId, table.day] })]
);

export const reports = pgTable("reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  reporterId: uuid("reporter_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  reportedUserId: uuid("reported_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  channelId: uuid("channel_id").references(() => channels.id, {
    onDelete: "set null",
  }),
  reason: text("reason").notNull(),
  evidenceCt: bytea("evidence_ct"),
  status: reportStatusEnum("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
