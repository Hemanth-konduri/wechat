import { Request, Response, Router } from "express";
import { and, desc, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import {
  analyticsDaily,
  channelAdmins,
  channelAnalyticsDaily,
  channels,
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import { recordUserAnalytics } from "../services/analytics";
import { getUserPrivacySettings } from "../services/privacy";

const analyticsRouter = Router();

analyticsRouter.use(requireAuth);

analyticsRouter.get("/me", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 90);
  const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  try {
    const [privacy, rows] = await Promise.all([
      getUserPrivacySettings(userId),
      db
        .select()
        .from(analyticsDaily)
        .where(
          and(
            eq(analyticsDaily.userId, userId),
            gte(analyticsDaily.day, sinceDate)
          )
        )
        .orderBy(desc(analyticsDaily.day)),
    ]);

    const totals = rows.reduce(
      (acc, r) => ({
        messagesSent: acc.messagesSent + r.messagesSent,
        messagesReceived: acc.messagesReceived + r.messagesReceived,
        mediaSent: acc.mediaSent + r.mediaSent,
        storiesPosted: acc.storiesPosted + r.storiesPosted,
        storyViews: acc.storyViews + r.storyViews,
        activeSeconds: acc.activeSeconds + r.activeSeconds,
      }),
      {
        messagesSent: 0,
        messagesReceived: 0,
        mediaSent: 0,
        storiesPosted: 0,
        storyViews: 0,
        activeSeconds: 0,
      }
    );

    res.status(200).json({
      analyticsEnabled: privacy ? privacy.analyticsEnabled : true,
      totals,
      days: rows,
    });
  } catch (err) {
    console.error("Load user analytics error:", err);
    res.status(500).json({ error: "Unable to load analytics" });
  }
});

analyticsRouter.post("/heartbeat", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = z
    .object({ seconds: z.number().int().min(1).max(120).default(60) })
    .safeParse(req.body ?? {});

  const seconds = parsed.success ? parsed.data.seconds : 60;
  await recordUserAnalytics(userId, { activeSeconds: seconds });
  res.status(200).json({ ok: true });
});

analyticsRouter.get(
  "/channels/:channelId",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.channelId);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid channel ID" });
      return;
    }

    const channelId = parsedId.data;
    const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 90);
    const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    try {
      const [ch] = await db
        .select({ ownerId: channels.ownerId })
        .from(channels)
        .where(eq(channels.id, channelId))
        .limit(1);

      if (!ch) {
        res.status(404).json({ error: "Channel not found" });
        return;
      }

      if (ch.ownerId !== userId) {
        const [adm] = await db
          .select({ userId: channelAdmins.userId })
          .from(channelAdmins)
          .where(
            and(
              eq(channelAdmins.channelId, channelId),
              eq(channelAdmins.userId, userId)
            )
          )
          .limit(1);
        if (!adm) {
          res.status(403).json({ error: "Only channel admins can view insights" });
          return;
        }
      }

      const rows = await db
        .select()
        .from(channelAnalyticsDaily)
        .where(
          and(
            eq(channelAnalyticsDaily.channelId, channelId),
            gte(channelAnalyticsDaily.day, sinceDate)
          )
        )
        .orderBy(desc(channelAnalyticsDaily.day));

      const totals = rows.reduce(
        (acc, r) => ({
          newFollowers: acc.newFollowers + r.newFollowers,
          unfollows: acc.unfollows + r.unfollows,
          postViews: acc.postViews + r.postViews,
          reactions: acc.reactions + r.reactions,
        }),
        { newFollowers: 0, unfollows: 0, postViews: 0, reactions: 0 }
      );

      res.status(200).json({ totals, days: rows });
    } catch (err) {
      console.error("Load channel analytics error:", err);
      res.status(500).json({ error: "Unable to load channel analytics" });
    }
  }
);

export default analyticsRouter;
