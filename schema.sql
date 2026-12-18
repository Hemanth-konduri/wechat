-- =====================================================================
-- E2EE Chat App - PostgreSQL schema (PostgreSQL 14+)
-- Principle: the server stores ONLY ciphertext + minimal metadata.
-- Private keys, plaintext messages and message keys never reach the DB.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS citext;    -- case-insensitive usernames

-- ---------- ENUMS ----------
CREATE TYPE visibility        AS ENUM ('everyone','contacts','nobody','except');
CREATE TYPE conv_type         AS ENUM ('direct','group');
CREATE TYPE member_role       AS ENUM ('owner','admin','member');
CREATE TYPE msg_kind          AS ENUM ('text','image','video','sticker','voice','file','folder',
                                       'location','live_location','poll','poll_vote',
                                       'event','event_rsvp','decision','system');
CREATE TYPE contact_status    AS ENUM ('pending','accepted','rejected');
CREATE TYPE report_status     AS ENUM ('open','reviewed','actioned','dismissed');
CREATE TYPE otp_purpose       AS ENUM ('register','password_reset');

-- ---------- USERS & AUTH ----------
CREATE TABLE users (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username          CITEXT NOT NULL UNIQUE
                    CHECK (username ~* '^[a-z0-9._]{3,24}$'),
  display_name      TEXT   NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 50),
  password_hash     TEXT   NOT NULL,                  -- argon2id / bcrypt hash only
  about             TEXT   CHECK (char_length(about) <= 140),
  avatar_blob_id    UUID,                             -- FK added below
  email             CITEXT UNIQUE,
  email_hash        BYTEA UNIQUE,                     -- keyed hash of email
  email_verified    BOOLEAN NOT NULL DEFAULT TRUE,
  failed_logins     SMALLINT NOT NULL DEFAULT 0,
  locked_until      TIMESTAMPTZ,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_appearance (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL DEFAULT 1,
  preferences JSONB NOT NULL
);

CREATE TABLE email_otps (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email             CITEXT NOT NULL,
  email_hash        BYTEA NOT NULL,
  purpose           otp_purpose NOT NULL,
  otp_hash          BYTEA NOT NULL,
  payload           JSONB,
  attempts          SMALLINT NOT NULL DEFAULT 0,
  max_attempts      SMALLINT NOT NULL DEFAULT 5,
  expires_at        TIMESTAMPTZ NOT NULL,
  used_at           TIMESTAMPTZ,
  invalidated_at    TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON email_otps(email_hash, purpose, created_at DESC);

CREATE TABLE sessions (                               -- one row per logged-in device/browser
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_hash      BYTEA NOT NULL UNIQUE,            -- SHA-256 of refresh token, never the token
  device_label      TEXT,
  ip_hash           BYTEA,                            -- hashed, not raw IP
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL,
  revoked_at        TIMESTAMPTZ
);
CREATE INDEX ON sessions(user_id) WHERE revoked_at IS NULL;

-- ---------- E2EE PUBLIC KEYS (private keys NEVER stored here) ----------
CREATE TABLE identity_keys (
  user_id           UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  identity_pub      BYTEA NOT NULL,                   -- long-term public key
  fingerprint       TEXT  NOT NULL,                   -- for safety-number screen
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE signed_prekeys (
  id                BIGINT NOT NULL,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key        BYTEA NOT NULL,
  signature         BYTEA NOT NULL,                   -- signed with identity key
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

CREATE TABLE one_time_prekeys (                       -- consumed once, then deleted
  id                BIGINT NOT NULL,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key        BYTEA NOT NULL,
  PRIMARY KEY (user_id, id)
);

-- ---------- PRIVACY & SETTINGS ----------
CREATE TABLE privacy_settings (
  user_id               UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_seen_vis         visibility NOT NULL DEFAULT 'contacts',
  online_vis            visibility NOT NULL DEFAULT 'everyone',  -- 'nobody' = hide online status
  profile_photo_vis     visibility NOT NULL DEFAULT 'everyone',
  about_vis             visibility NOT NULL DEFAULT 'contacts',
  stories_vis           visibility NOT NULL DEFAULT 'everyone',
  groups_add_vis        visibility NOT NULL DEFAULT 'everyone',  -- who can add me to groups
  live_location_vis     visibility NOT NULL DEFAULT 'contacts',
  read_receipts         BOOLEAN NOT NULL DEFAULT TRUE,
  typing_indicator      BOOLEAN NOT NULL DEFAULT TRUE,
  default_disappear_sec INTEGER CHECK (default_disappear_sec IS NULL OR default_disappear_sec > 0),
  analytics_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- "Everyone except..." / "Only share with..." lists
CREATE TABLE privacy_exceptions (
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  setting           TEXT NOT NULL CHECK (setting IN
                    ('last_seen','online','profile_photo','about','stories','groups_add','live_location')),
  target_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  allow             BOOLEAN NOT NULL,                 -- TRUE = always allow, FALSE = always deny
  PRIMARY KEY (user_id, setting, target_id)
);

CREATE TABLE user_settings (                          -- non-privacy preferences
  user_id           UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme             TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark','light','system')),
  language          TEXT NOT NULL DEFAULT 'en',
  enter_to_send     BOOLEAN NOT NULL DEFAULT TRUE,
  media_autodownload JSONB NOT NULL DEFAULT '{}'::jsonb,
  notification_prefs JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- Presence is kept in memory/Redis while connected; only last-seen is persisted
CREATE TABLE presence (
  user_id           UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_seen_at      TIMESTAMPTZ
);

-- ---------- SOCIAL GRAPH ----------
CREATE TABLE contacts (
  owner_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contact_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nickname          TEXT,
  status            contact_status NOT NULL DEFAULT 'pending',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, contact_id),
  CHECK (owner_id <> contact_id)
);

CREATE TABLE blocks (
  blocker_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

-- ---------- CONVERSATIONS ----------
CREATE TABLE conversations (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type              conv_type NOT NULL,
  direct_key        TEXT UNIQUE,                      -- 'minUUID:maxUUID' prevents duplicate 1:1 chats
  created_by        UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((type = 'direct') = (direct_key IS NOT NULL))
);

CREATE TABLE group_info (
  conversation_id   UUID PRIMARY KEY REFERENCES conversations(id) ON DELETE CASCADE,
  name              TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  description       TEXT CHECK (char_length(description) <= 500),
  icon_blob_id      UUID,
  only_admins_post  BOOLEAN NOT NULL DEFAULT FALSE,
  only_admins_edit  BOOLEAN NOT NULL DEFAULT TRUE,
  invite_hash       BYTEA UNIQUE,                     -- hash of invite link token
  key_epoch         INTEGER NOT NULL DEFAULT 1        -- bumps on member removal (key rotation)
);

CREATE TABLE IF NOT EXISTS chat_call_history (
  id UUID PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  caller UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('audio','video')),
  outcome TEXT NOT NULL CHECK (outcome IN ('connected','missed','declined','busy','failed')),
  seconds INTEGER NOT NULL CHECK (seconds >= 0),
  created_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS chat_call_history_recent ON chat_call_history(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS chat_call_history_expiry ON chat_call_history(expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE conversation_members (
  conversation_id   UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role              member_role NOT NULL DEFAULT 'member',
  joined_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at           TIMESTAMPTZ,
  muted_until       TIMESTAMPTZ,
  is_pinned         BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived       BOOLEAN NOT NULL DEFAULT FALSE,
  disappear_sec     INTEGER CHECK (disappear_sec IS NULL OR disappear_sec > 0),
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX ON conversation_members(user_id) WHERE left_at IS NULL;

-- ---------- ENCRYPTED MEDIA ----------
CREATE TABLE media_blobs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  storage_path      TEXT NOT NULL,                    -- encrypted file on disk / object store
  size_bytes        BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 104857600),
  ciphertext_sha256 BYTEA NOT NULL,                   -- integrity check of the encrypted file
  expires_at        TIMESTAMPTZ,                      -- stories / disappearing media
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE users      ADD FOREIGN KEY (avatar_blob_id) REFERENCES media_blobs(id) ON DELETE SET NULL;
ALTER TABLE group_info ADD FOREIGN KEY (icon_blob_id)   REFERENCES media_blobs(id) ON DELETE SET NULL;

-- ---------- MESSAGES (ciphertext only) ----------
CREATE TABLE messages (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id   UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_msg_id     UUID NOT NULL,                    -- idempotency: stops duplicate sends
  kind              msg_kind NOT NULL,                -- coarse type only (needed for routing/limits)
  ciphertext        BYTEA NOT NULL,                   -- encrypted body, never readable by server
  key_epoch         INTEGER NOT NULL DEFAULT 1,
  media_blob_id     UUID REFERENCES media_blobs(id) ON DELETE SET NULL,
  reply_to_id       UUID REFERENCES messages(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  edited_at         TIMESTAMPTZ,
  deleted_at        TIMESTAMPTZ,                      -- "delete for everyone" tombstone
  expires_at        TIMESTAMPTZ,                      -- disappearing messages
  UNIQUE (sender_id, client_msg_id)
);
CREATE INDEX ON messages(conversation_id, created_at DESC);
CREATE INDEX ON messages(expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS chat_cards (
  message_id UUID PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  visibility TEXT NOT NULL CHECK (visibility IN ('private','totals','names')),
  revision INTEGER NOT NULL DEFAULT 0,
  closed BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE IF NOT EXISTS chat_answers (
  message_id UUID NOT NULL REFERENCES chat_cards(message_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ciphertext TEXT NOT NULL,
  author_key TEXT,
  voter_key TEXT,
  PRIMARY KEY (message_id, user_id)
);

-- Per-recipient envelope (wrapped message key) + delivery/read receipts
CREATE TABLE message_recipients (
  message_id        UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  recipient_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wrapped_key       BYTEA NOT NULL,                   -- message key encrypted to recipient's public key
  delivered_at      TIMESTAMPTZ,
  read_at           TIMESTAMPTZ,
  PRIMARY KEY (message_id, recipient_id)
);
CREATE INDEX ON message_recipients(recipient_id) WHERE delivered_at IS NULL;  -- offline queue

-- Reactions, stars, pins are small encrypted-or-plain metadata
CREATE TABLE message_reactions (
  message_id        UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reaction_ct       BYTEA NOT NULL,                   -- encrypted emoji
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

CREATE TABLE starred_messages (
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message_id        UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, message_id)
);

CREATE TABLE pinned_messages (
  conversation_id   UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  message_id        UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  pinned_by         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pinned_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, message_id)
);

-- NOTE: polls, votes, events, RSVPs, decisions and live locations are all
-- messages (kind = poll / poll_vote / event / ...). Their content is inside
-- ciphertext, and each client tallies results locally. No extra tables needed,
-- so the server never learns questions, options or votes.

-- ---------- STORIES / UPDATES (24h) ----------
CREATE TABLE stories (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_blob_id     UUID REFERENCES media_blobs(id) ON DELETE SET NULL,
  caption_ct        BYTEA,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL DEFAULT now() + interval '24 hours'
);
CREATE INDEX ON stories(expires_at);

CREATE TABLE story_viewers (                          -- allowed viewers + view receipts
  story_id          UUID NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  viewer_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wrapped_key       BYTEA NOT NULL,                   -- story key encrypted per viewer
  viewed_at         TIMESTAMPTZ,
  PRIMARY KEY (story_id, viewer_id)
);

CREATE TABLE IF NOT EXISTS story_responses (
  story_id UUID NOT NULL,
  viewer_id UUID NOT NULL,
  liked BOOLEAN NOT NULL DEFAULT FALSE,
  vote SMALLINT CHECK (vote IN (0, 1)),
  PRIMARY KEY (story_id, viewer_id),
  FOREIGN KEY (story_id, viewer_id) REFERENCES story_viewers(story_id, viewer_id) ON DELETE CASCADE
);

-- ---------- CHANNELS (public broadcast, intentionally NOT E2EE) ----------
CREATE TABLE channels (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  handle            CITEXT NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9_]{3,32}$'),
  name              TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  description       TEXT CHECK (char_length(description) <= 500),
  icon_blob_id      UUID REFERENCES media_blobs(id) ON DELETE SET NULL,
  is_public         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE channel_admins (
  channel_id        UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (channel_id, user_id)
);

CREATE TABLE channel_followers (
  channel_id        UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  muted             BOOLEAN NOT NULL DEFAULT FALSE,
  followed_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_id, user_id)
);

CREATE TABLE channel_posts (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id        UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  author_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body              TEXT,
  media_blob_id     UUID REFERENCES media_blobs(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);
CREATE INDEX ON channel_posts(channel_id, created_at DESC);

CREATE TABLE channel_reactions (
  post_id           UUID NOT NULL REFERENCES channel_posts(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji             TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id)
);

-- ---------- ANALYTICS (counts only, never content) ----------
CREATE TABLE analytics_daily (                        -- powers the user's own "activity" screen
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day               DATE NOT NULL,
  messages_sent     INTEGER NOT NULL DEFAULT 0,
  messages_received INTEGER NOT NULL DEFAULT 0,
  media_sent        INTEGER NOT NULL DEFAULT 0,
  stories_posted    INTEGER NOT NULL DEFAULT 0,
  story_views       INTEGER NOT NULL DEFAULT 0,
  active_seconds    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE channel_analytics_daily (                -- for channel owners
  channel_id        UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  day               DATE NOT NULL,
  new_followers     INTEGER NOT NULL DEFAULT 0,
  unfollows         INTEGER NOT NULL DEFAULT 0,
  post_views        INTEGER NOT NULL DEFAULT 0,
  reactions         INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (channel_id, day)
);

-- ---------- SAFETY & AUDIT ----------
CREATE TABLE reports (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  channel_id        UUID REFERENCES channels(id) ON DELETE SET NULL,
  reason            TEXT NOT NULL,
  evidence_ct       BYTEA,                            -- reporter voluntarily forwards decrypted msg
  status            report_status NOT NULL DEFAULT 'open',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (                              -- security events, append-only
  id                BIGSERIAL PRIMARY KEY,
  user_id           UUID REFERENCES users(id) ON DELETE SET NULL,
  event             TEXT NOT NULL,                    -- login_ok, login_fail, password_change, session_revoked...
  ip_hash           BYTEA,
  meta              JSONB,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- ROW LEVEL SECURITY (defence in depth) ----------
-- The app sets:  SET LOCAL app.user_id = '<uuid>';  on every request.
ALTER TABLE messages            ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_recipients  ENABLE ROW LEVEL SECURITY;
ALTER TABLE privacy_settings    ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions            ENABLE ROW LEVEL SECURITY;

CREATE POLICY msg_member_read ON messages FOR SELECT USING (
  EXISTS (SELECT 1 FROM conversation_members m
          WHERE m.conversation_id = messages.conversation_id
            AND m.user_id = current_setting('app.user_id')::uuid
            AND m.left_at IS NULL));

CREATE POLICY msg_member_insert ON messages FOR INSERT WITH CHECK (
  sender_id = current_setting('app.user_id')::uuid
  AND EXISTS (SELECT 1 FROM conversation_members m
              WHERE m.conversation_id = messages.conversation_id
                AND m.user_id = current_setting('app.user_id')::uuid
                AND m.left_at IS NULL));

CREATE POLICY msg_sender_update ON messages FOR UPDATE USING (
  sender_id = current_setting('app.user_id')::uuid
) WITH CHECK (
  sender_id = current_setting('app.user_id')::uuid
);

CREATE POLICY recipient_own ON message_recipients FOR ALL USING (
  recipient_id = current_setting('app.user_id')::uuid
  OR EXISTS (SELECT 1 FROM messages x WHERE x.id = message_id
             AND x.sender_id = current_setting('app.user_id')::uuid));

CREATE POLICY privacy_own ON privacy_settings FOR ALL USING (
  user_id = current_setting('app.user_id')::uuid);

CREATE POLICY sessions_own ON sessions FOR ALL USING (
  user_id = current_setting('app.user_id')::uuid);

-- ---------- LEAST-PRIVILEGE DB ROLE ----------
-- CREATE ROLE chat_app LOGIN PASSWORD '...';
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO chat_app;
-- REVOKE UPDATE, DELETE ON audit_log FROM chat_app;      -- keep the log append-only

-- ---------- CLEANUP JOBS (run every minute / hour with node-cron) ----------
-- DELETE FROM messages WHERE expires_at < now();
-- DELETE FROM stories  WHERE expires_at < now();
-- DELETE FROM media_blobs WHERE expires_at < now();      -- also delete the file from disk
-- DELETE FROM sessions WHERE expires_at < now() OR revoked_at < now() - interval '30 days';

CREATE TABLE IF NOT EXISTS privacy_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('delete','withdraw','access','correct','grievance','nominate')),
  details TEXT NOT NULL DEFAULT '' CHECK (length(details)<=1000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','reviewing','completed','declined')),
  response TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS privacy_one_open
  ON privacy_requests(user_id,kind) WHERE status IN ('pending','reviewing');
CREATE INDEX IF NOT EXISTS analytics_choice_by_user ON audit_log(user_id, id DESC) WHERE event='analytics_choice';

-- Little Letters
CREATE TABLE IF NOT EXISTS little_letters (
 id uuid PRIMARY KEY,
 sender uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 recipient uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 parent uuid REFERENCES little_letters(id) ON DELETE SET NULL,
 created timestamptz NOT NULL DEFAULT now(), arrive timestamptz NOT NULL,
 unlock timestamptz NOT NULL, delivered timestamptz, opened timestamptz,
 cancelled boolean NOT NULL DEFAULT false, receipt boolean NOT NULL DEFAULT false,
 cover jsonb NOT NULL, body text NOT NULL, sender_key text NOT NULL, recipient_key text NOT NULL,
 answer text, failures integer DEFAULT 0, retry_at timestamptz, reaction text,
 CHECK (unlock >= arrive)
);
CREATE INDEX IF NOT EXISTS letters_out ON little_letters(sender, created DESC);
CREATE INDEX IF NOT EXISTS letters_in ON little_letters(recipient, arrive DESC);
CREATE INDEX IF NOT EXISTS letters_due ON little_letters(arrive) WHERE delivered IS NULL AND NOT cancelled;
CREATE TABLE IF NOT EXISTS letter_attachments (
 letter_id uuid REFERENCES little_letters(id) ON DELETE CASCADE,
 position integer, payload bytea NOT NULL, PRIMARY KEY(letter_id,position)
);
CREATE TABLE IF NOT EXISTS letter_keepsakes (
 letter_id uuid REFERENCES little_letters(id) ON DELETE CASCADE,
 owner uuid REFERENCES users(id) ON DELETE CASCADE,
 collection text NOT NULL, PRIMARY KEY(letter_id,owner)
);
CREATE TABLE IF NOT EXISTS letter_preferences (
 owner uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 audience text NOT NULL DEFAULT 'friends' CHECK(audience IN ('friends','contacts','nobody'))
);
