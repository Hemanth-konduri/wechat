import { and, eq, or, desc } from "drizzle-orm";
import { db, withUserTx } from "../db";
import {
  auditLog,
  blocks,
  contacts,
  presence,
  privacyExceptions,
  privacySettings,
} from "../db/schema";
import { isUserOnline } from "../sockets/presence";

export type VisibilityLevel = "everyone" | "contacts" | "nobody" | "except";

export type PrivacySettingKey =
  | "last_seen"
  | "online"
  | "profile_photo"
  | "about"
  | "stories"
  | "groups_add"
  | "live_location";

export type PrivacySettingsRow = typeof privacySettings.$inferSelect;

const SETTING_COLUMN_MAP: Record<
  PrivacySettingKey,
  keyof Pick<
    PrivacySettingsRow,
    | "lastSeenVis"
    | "onlineVis"
    | "profilePhotoVis"
    | "aboutVis"
    | "storiesVis"
    | "groupsAddVis"
    | "liveLocationVis"
  >
> = {
  last_seen: "lastSeenVis",
  online: "onlineVis",
  profile_photo: "profilePhotoVis",
  about: "aboutVis",
  stories: "storiesVis",
  groups_add: "groupsAddVis",
  live_location: "liveLocationVis",
};

export async function isBlockedEitherWay(
  userA: string,
  userB: string
): Promise<boolean> {
  if (userA === userB) return false;
  const rows = await db
    .select({ blockerId: blocks.blockerId })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerId, userA), eq(blocks.blockedId, userB)),
        and(eq(blocks.blockerId, userB), eq(blocks.blockedId, userA))
      )
    )
    .limit(1);

  return rows.length > 0;
}

export async function getUserPrivacySettings(
  userId: string
): Promise<PrivacySettingsRow | null> {
  return withUserTx(userId, async (tx) => {
    const [row] = await tx
      .select()
      .from(privacySettings)
      .where(eq(privacySettings.userId, userId))
      .limit(1);
    // Legacy accounts had analytics enabled by default. Require a recorded opt-in.
    if (row?.analyticsEnabled) {
      const [choice] = await tx.select({meta:auditLog.meta}).from(auditLog)
        .where(and(eq(auditLog.userId,userId),eq(auditLog.event,"analytics_choice")))
        .orderBy(desc(auditLog.id)).limit(1);
      row.analyticsEnabled = choice?.meta?.enabled === true;
    }
    return row ?? null;
  });
}

export async function isAcceptedContactOf(
  ownerId: string,
  potentialContactId: string
): Promise<boolean> {
  const [row] = await db
    .select({ ownerId: contacts.ownerId })
    .from(contacts)
    .where(
      and(
        eq(contacts.ownerId, ownerId),
        eq(contacts.contactId, potentialContactId),
        eq(contacts.status, "accepted")
      )
    )
    .limit(1);

  return Boolean(row);
}

export async function canViewSetting(
  viewerId: string,
  targetId: string,
  setting: PrivacySettingKey,
  cachedTargetPrivacy?: PrivacySettingsRow | null
): Promise<boolean> {
  if (viewerId === targetId) return true;

  const blocked = await isBlockedEitherWay(viewerId, targetId);
  if (blocked) return false;

  const settings =
    cachedTargetPrivacy !== undefined
      ? cachedTargetPrivacy
      : await getUserPrivacySettings(targetId);

  const column = SETTING_COLUMN_MAP[setting];
  const visibility: VisibilityLevel = settings
    ? settings[column]
    : setting === "online" ||
        setting === "stories" ||
        setting === "groups_add" ||
        setting === "profile_photo"
      ? "everyone"
      : "contacts";

  const exceptions = await db
    .select({
      targetId: privacyExceptions.targetId,
      allow: privacyExceptions.allow,
    })
    .from(privacyExceptions)
    .where(
      and(
        eq(privacyExceptions.userId, targetId),
        eq(privacyExceptions.setting, setting)
      )
    );

  const directException = exceptions.find((ex) => ex.targetId === viewerId);
  if (directException) {
    return directException.allow;
  }

  switch (visibility) {
    case "everyone":
      return true;
    case "nobody":
      return false;
    case "contacts":
      return isAcceptedContactOf(targetId, viewerId);
    case "except": {
      const hasAllowlist = exceptions.some((ex) => ex.allow);
      if (hasAllowlist) {
        return false;
      }
      return isAcceptedContactOf(targetId, viewerId);
    }
  }
}

export async function getVisibleProfileDetails(
  viewerId: string,
  targetUser: {
    id: string;
    username: string;
    displayName: string;
    about: string | null;
    avatarBlobId: string | null;
  }
) {
  const targetPrivacy = await getUserPrivacySettings(targetUser.id);

  const [canSeeOnline, canSeeLastSeen, canSeeAbout, canSeeAvatar] =
    await Promise.all([
      canViewSetting(viewerId, targetUser.id, "online", targetPrivacy),
      canViewSetting(viewerId, targetUser.id, "last_seen", targetPrivacy),
      canViewSetting(viewerId, targetUser.id, "about", targetPrivacy),
      canViewSetting(viewerId, targetUser.id, "profile_photo", targetPrivacy),
    ]);

  let lastSeenAt: string | null = null;
  if (canSeeLastSeen) {
    const [pres] = await db
      .select({ lastSeenAt: presence.lastSeenAt })
      .from(presence)
      .where(eq(presence.userId, targetUser.id))
      .limit(1);
    lastSeenAt = pres?.lastSeenAt ? pres.lastSeenAt.toISOString() : null;
  }

  return {
    id: targetUser.id,
    username: targetUser.username,
    displayName: targetUser.displayName,
    about: canSeeAbout ? targetUser.about : null,
    avatarBlobId: canSeeAvatar ? targetUser.avatarBlobId : null,
    isOnline: canSeeOnline ? isUserOnline(targetUser.id) : false,
    lastSeenAt,
  };
}
