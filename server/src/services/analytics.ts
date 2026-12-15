import { sql } from "drizzle-orm";
import { db } from "../db";
import { analyticsDaily, channelAnalyticsDaily } from "../db/schema";
import { getUserPrivacySettings } from "./privacy";

export interface UserAnalyticsIncrements {
  messagesSent?: number;
  messagesReceived?: number;
  mediaSent?: number;
  storiesPosted?: number;
  storyViews?: number;
  activeSeconds?: number;
}

export interface ChannelAnalyticsIncrements {
  newFollowers?: number;
  unfollows?: number;
  postViews?: number;
  reactions?: number;
}

function todayDateIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function recordUserAnalytics(
  userId: string,
  increments: UserAnalyticsIncrements
): Promise<void> {
  try {
    const privacy = await getUserPrivacySettings(userId);
    if (privacy && !privacy.analyticsEnabled) {
      return;
    }

    const day = todayDateIso();
    const msgSent = increments.messagesSent ?? 0;
    const msgRecv = increments.messagesReceived ?? 0;
    const media = increments.mediaSent ?? 0;
    const stories = increments.storiesPosted ?? 0;
    const views = increments.storyViews ?? 0;
    const active = increments.activeSeconds ?? 0;

    if (
      msgSent === 0 &&
      msgRecv === 0 &&
      media === 0 &&
      stories === 0 &&
      views === 0 &&
      active === 0
    ) {
      return;
    }

    await db
      .insert(analyticsDaily)
      .values({
        userId,
        day,
        messagesSent: msgSent,
        messagesReceived: msgRecv,
        mediaSent: media,
        storiesPosted: stories,
        storyViews: views,
        activeSeconds: active,
      })
      .onConflictDoUpdate({
        target: [analyticsDaily.userId, analyticsDaily.day],
        set: {
          messagesSent: sql`${analyticsDaily.messagesSent} + ${msgSent}`,
          messagesReceived: sql`${analyticsDaily.messagesReceived} + ${msgRecv}`,
          mediaSent: sql`${analyticsDaily.mediaSent} + ${media}`,
          storiesPosted: sql`${analyticsDaily.storiesPosted} + ${stories}`,
          storyViews: sql`${analyticsDaily.storyViews} + ${views}`,
          activeSeconds: sql`${analyticsDaily.activeSeconds} + ${active}`,
        },
      });
  } catch (err) {
    console.error("Record user analytics error:", err);
  }
}

export async function recordChannelAnalytics(
  channelId: string,
  increments: ChannelAnalyticsIncrements
): Promise<void> {
  try {
    const day = todayDateIso();
    const newFollowers = increments.newFollowers ?? 0;
    const unfollows = increments.unfollows ?? 0;
    const postViews = increments.postViews ?? 0;
    const reactions = increments.reactions ?? 0;

    if (
      newFollowers === 0 &&
      unfollows === 0 &&
      postViews === 0 &&
      reactions === 0
    ) {
      return;
    }

    await db
      .insert(channelAnalyticsDaily)
      .values({
        channelId,
        day,
        newFollowers,
        unfollows,
        postViews,
        reactions,
      })
      .onConflictDoUpdate({
        target: [channelAnalyticsDaily.channelId, channelAnalyticsDaily.day],
        set: {
          newFollowers: sql`${channelAnalyticsDaily.newFollowers} + ${newFollowers}`,
          unfollows: sql`${channelAnalyticsDaily.unfollows} + ${unfollows}`,
          postViews: sql`${channelAnalyticsDaily.postViews} + ${postViews}`,
          reactions: sql`${channelAnalyticsDaily.reactions} + ${reactions}`,
        },
      });
  } catch (err) {
    console.error("Record channel analytics error:", err);
  }
}
