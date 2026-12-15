import { Request, Response, Router } from "express";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, withUserTx } from "../db";
import { auditLog, channels, reports, users } from "../db/schema";
import { requireAuth } from "../middleware/auth";
import { hashIp } from "../utils/crypto";
import { usernameSchema } from "../utils/validation";

const reportsRouter = Router();

reportsRouter.use(requireAuth);

const createReportSchema = z
  .object({
    reportedUserId: z.string().uuid().optional(),
    reportedUsername: usernameSchema.optional(),
    channelId: z.string().uuid().optional(),
    reason: z.string().trim().min(5).max(1000),
    evidenceText: z.string().trim().max(4000).optional(),
  })
  .refine(
    (data) =>
      Boolean(data.reportedUserId || data.reportedUsername || data.channelId),
    { message: "Specify a user or channel to report" }
  );

reportsRouter.get("/mine", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  try {
    const rows = await db
      .select({
        id: reports.id,
        reportedUserId: reports.reportedUserId,
        channelId: reports.channelId,
        reason: reports.reason,
        status: reports.status,
        createdAt: reports.createdAt,
        reportedUsername: users.username,
        channelHandle: channels.handle,
      })
      .from(reports)
      .leftJoin(users, eq(users.id, reports.reportedUserId))
      .leftJoin(channels, eq(channels.id, reports.channelId))
      .where(eq(reports.reporterId, userId))
      .orderBy(desc(reports.createdAt))
      .limit(50);

    res.status(200).json({
      reports: rows.map((r) => ({
        id: r.id,
        reportedUserId: r.reportedUserId,
        reportedUsername: r.reportedUsername,
        channelId: r.channelId,
        channelHandle: r.channelHandle,
        reason: r.reason,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("Load reports error:", err);
    res.status(500).json({ error: "Unable to load submitted reports" });
  }
});

reportsRouter.post("/", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = createReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid report payload",
    });
    return;
  }

  const {
    reportedUserId,
    reportedUsername,
    channelId,
    reason,
    evidenceText,
  } = parsed.data;
  const ipHash = hashIp(req.ip);

  try {
    let resolvedUserId: string | null = reportedUserId ?? null;
    if (!resolvedUserId && reportedUsername) {
      const [u] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, reportedUsername))
        .limit(1);
      if (!u) {
        res.status(404).json({ error: "Reported user not found" });
        return;
      }
      resolvedUserId = u.id;
    }

    if (resolvedUserId === userId) {
      res.status(400).json({ error: "You cannot report yourself" });
      return;
    }

    const evidenceCt = evidenceText
      ? Buffer.from(evidenceText, "utf8")
      : null;

    const [created] = await db
      .insert(reports)
      .values({
        reporterId: userId,
        reportedUserId: resolvedUserId,
        channelId: channelId ?? null,
        reason,
        evidenceCt,
      })
      .returning();

    await withUserTx(userId, async (tx) => {
      await tx.insert(auditLog).values({
        userId,
        event: "report_submitted",
        ipHash,
        meta: {
          reportId: created.id,
          reportedUserId: resolvedUserId,
          channelId: channelId ?? null,
        },
      });
    });

    res.status(201).json({
      report: {
        id: created.id,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("Create report error:", err);
    res.status(500).json({ error: "Unable to submit report" });
  }
});

export default reportsRouter;
