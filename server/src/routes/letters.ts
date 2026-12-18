import { b2 } from "../services/b2";
import { prepareCloud, UploadBatch, readLetterFiles, StorageFull } from "../services/cloudMedia";
import express, { Request, Response, Router } from "express";
import { z } from "zod";
import { pool } from "../db";
import { requireAuth } from "../middleware/auth";
import { createRateLimiter } from "../middleware/rateLimit";
import { hashPassword, verifyPassword, sha256Buffer } from "../utils/crypto";
import { preparePostOffice, deliver, notify } from "../services/postOffice";
import { isBlockedEitherWay } from "../services/privacy";

const router = Router();
const uuid = z.string().uuid();
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const cover = z.object({
  color,
  wax: color,
  pattern: z.number().int().min(0).max(7),
  seal: z.string().max(12),
  stamp: z.number().int().min(0).max(29),
  occasion: z.string().max(48),
  city: z.string().max(60),
  destination: z.string().max(60).optional(),
  when: z.string().max(90),
  lock: z.enum(["none", "pin", "question", "scratch"]),
  question: z.string().max(120),
  handwritten: z.boolean(),
  capsule: z.boolean(),
});
const encrypted = z
  .string()
  .min(32)
  .regex(/^[A-Za-z0-9+/]+=*$/);
const post = z.object({
  id: uuid,
  recipient: uuid,
  parent: uuid.nullable(),
  cover,
  arrive: z.string().datetime(),
  unlock: z.string().datetime(),
  answer: z.string().trim().max(120),
  body: encrypted.max(3000000),
  senderKey: encrypted.max(8192),
  recipientKey: encrypted.max(8192),
  files: z.array(encrypted).max(32),
});
const reactions = ["❤️", "😂", "🙏", "🥹", "🌻", "💌"];
const quota = { day: 3, week: 15, scheduled: 10, minutes: 30 };
const blocked = `NOT EXISTS(SELECT FROM blocks WHERE
  (blocker_id=l.sender AND blocked_id=l.recipient) OR (blocker_id=l.recipient AND blocked_id=l.sender))`;
const stats = `SELECT count(*)::int AS sent,
 count(*) FILTER(WHERE created>now()-interval '24 hours')::int AS daily,
 count(*) FILTER(WHERE created>now()-interval '7 days')::int AS weekly,
 count(*) FILTER(WHERE arrive>now() AND NOT cancelled)::int AS scheduled,
 bool_or(cover->>'occasion'='Birthday') birthday,bool_or(sender=recipient) self,
 bool_or(cover->>'capsule'='true') capsule,bool_or(cover->>'handwritten'='true') handwriting,
 EXISTS(SELECT FROM little_letters WHERE recipient=$1 AND parent IS NOT NULL AND delivered IS NOT NULL AND NOT cancelled) replied
 FROM little_letters WHERE sender=$1`;
function awards(s: {
  sent: number;
  birthday?: boolean;
  replied?: boolean;
  capsule?: boolean;
  self?: boolean;
  handwriting?: boolean;
}) {
  return [
    s.sent >= 1,
    s.birthday,
    s.sent >= 10,
    s.replied,
    s.capsule,
    s.self,
    s.handwriting,
    s.sent >= 50,
  ].map(Boolean);
}
class Stop extends Error {
  constructor(
    message: string,
    public code = 400,
  ) {
    super(message);
  }
}
function route(fn: (req: Request, res: Response, me: string) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await preparePostOffice();
      if (b2) await prepareCloud();
      await fn(req, res, req.auth!.userId);
    } catch (e) {
      if (e instanceof StorageFull) res.status(507).json({error:e.message});
      else if (e instanceof Stop) res.status(e.code).json({ error: e.message });
      else if (e instanceof z.ZodError)
        res.status(400).json({ error: "Check the envelope, attachment sizes and delivery details." });
      else {
        console.error("Post office error", (e as { code?: string }).code);
        res.status(500).json({ error: "The post office is unavailable. Please try again." });
      }
    }
  };
}
router.use(requireAuth);
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.use(createRateLimiter({ keyPrefix: "letters", maxRequests: 180, windowMs: 60000 }));
router.post(
  "/",
  createRateLimiter({ keyPrefix: "post-letter", maxRequests: 12, windowMs: 60000 }),
  express.json({ limit: "38mb" }),
);
router.use(express.json({ limit: "8kb" }));

router.get(
  "/",
  route(async (_req, res, me) => {
    const { rows } = await pool.query(
      `
   SELECT l.id,l.sender,l.recipient,l.created,l.arrive,l.unlock,l.delivered,l.parent,l.cover,l.reaction,
    CASE WHEN l.recipient=$1 OR l.receipt THEN l.opened END AS opened,
    a.display_name AS "fromName",b.display_name AS "toName",k.collection
   FROM little_letters l JOIN users a ON a.id=l.sender JOIN users b ON b.id=l.recipient
   LEFT JOIN letter_keepsakes k ON k.owner=$1 AND k.letter_id=l.id
   WHERE NOT l.cancelled AND (l.sender=$1 OR (l.recipient=$1 AND l.delivered IS NOT NULL AND ${blocked}))
   ORDER BY l.created DESC`,
      [me],
    );
    const s = (await pool.query(stats, [me])).rows[0];
    const prefs = await pool.query("SELECT audience FROM letter_preferences WHERE owner=$1", [me]);
    res.json({
      letters: rows,
      awards: awards(s),
      daily: s.daily,
      weekly: s.weekly,
      audience: prefs.rows[0]?.audience ?? "friends",
      now: Date.now(),
    });
  }),
);
router.post(
  "/preferences",
  route(async (req, res, me) => {
    const value = z.enum(["friends", "contacts", "nobody"]).parse(req.body?.audience);
    await pool.query(
      "INSERT INTO letter_preferences VALUES($1,$2) ON CONFLICT(owner) DO UPDATE SET audience=$2",
      [me, value],
    );
    res.json({ ok: true });
  }),
);
const secret = (value: string) =>
  sha256Buffer(value.trim().normalize("NFKC").toLowerCase()).toString("hex");
router.post(
  "/",
  route(async (req, res, me) => {
    const v = post.parse(req.body);
    const { recipient: to, cover: c } = v;
    const now = Date.now(),
      arrive = Math.max(now, Date.parse(v.arrive)),
      unlock = Math.max(arrive, Date.parse(v.unlock));
    if (!Number.isFinite(unlock) || unlock > now + 3660 * 86400000)
      throw new Stop("Choose a delivery within ten years.");
    if (c.capsule && unlock <= arrive) throw new Stop("Select a future opening date.");
    if (
      (c.lock === "pin" && !/^\d{4,12}$/.test(v.answer)) ||
      (c.lock === "question" && (!c.question.trim() || !v.answer))
    )
      throw new Stop("Add a valid secret.");
    const files = v.files.map((x) => Buffer.from(x, "base64"));
    if (
      files.reduce((n, x) => n + x.length - 29, 0) > 25 * 1024 * 1024 ||
      files.some((f) => f.length <= 29)
    )
      throw new Stop("Attachments can total up to 25 MB.");
    if (me !== to) {
      const allowed = await pool.query(
        `SELECT 1 FROM users u LEFT JOIN letter_preferences p ON p.owner=u.id
     WHERE u.id=$2 AND u.is_active AND coalesce(p.audience,'friends')<>'nobody' AND (
      EXISTS(SELECT FROM contacts WHERE owner_id=$2 AND contact_id=$1 AND status='accepted')
      OR (coalesce(p.audience,'friends')='friends' AND (
       EXISTS(SELECT FROM contacts WHERE owner_id=$1 AND contact_id=$2 AND status='accepted')
       OR EXISTS(SELECT FROM conversations c JOIN conversation_members a ON a.conversation_id=c.id
        JOIN conversation_members b ON b.conversation_id=c.id WHERE c.type='direct' AND a.user_id=$1 AND b.user_id=$2
        AND a.left_at IS NULL AND b.left_at IS NULL))))`,
        [me, to],
      );
      if (!allowed.rowCount || (await isBlockedEitherWay(me, to)))
        throw new Stop("This mailbox is not accepting letters from you.", 403);
    }
    const hash = ["pin", "question"].includes(c.lock) ? await hashPassword(secret(v.answer)) : null;
    const tx = await pool.connect();
    const batch = new UploadBatch();
    try {
      await tx.query("BEGIN");
      await tx.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [me]);
      const previous = await tx.query("SELECT sender FROM little_letters WHERE id=$1", [v.id]);
      if (previous.rows[0]?.sender === me) {
        await tx.query("ROLLBACK");
        res.json({ id: v.id });
        return;
      }
      const s = (await tx.query(stats, [me])).rows[0];
      if (s.daily >= quota.day || s.weekly >= quota.week)
        throw new Stop("Your stamps refill after 24 hours or 7 days. Save this letter as a draft.", 429);
      if (arrive > now && s.scheduled >= quota.scheduled)
        throw new Stop("You already have ten letters scheduled.");
      if (c.stamp >= 22 && !awards(s)[c.stamp - 22]) throw new Stop("This stamp is still locked.");
      if (
        (
          await tx.query(
            "SELECT 1 FROM little_letters WHERE sender=$1 AND recipient=$2 AND created>now()-$3*interval '1 minute'",
            [me, to, quota.minutes],
          )
        ).rowCount
      )
        throw new Stop("Wait 30 minutes between letters to the same person.", 429);
      if (
        v.parent &&
        !(
          await tx.query(
            "SELECT 1 FROM little_letters WHERE id=$1 AND sender=$2 AND recipient=$3 AND opened IS NOT NULL AND NOT cancelled",
            [v.parent, to, me],
          )
        ).rowCount
      )
        throw new Stop("The original letter is unavailable.");
      await tx.query(
        `INSERT INTO little_letters(id,sender,recipient,parent,arrive,unlock,cover,body,sender_key,recipient_key,answer)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          v.id,
          me,
          to,
          v.parent,
          new Date(arrive),
          new Date(unlock),
          c,
          v.body,
          v.senderKey,
          v.recipientKey,
          hash,
        ],
      );
      if (b2) await batch.store(tx, { letter: v.id }, files);
      else for (const [i, file] of files.entries())
        await tx.query("INSERT INTO letter_attachments VALUES($1,$2,$3)", [v.id, i, file]);
      await batch.commit(tx);
    } catch (e) {
      await batch.rollback(tx);
      throw e;
    } finally {
      tx.release();
    }
    if (arrive <= now) await deliver().catch(() => {});
    else notify(me);
    res.status(201).json({ id: v.id });
  }),
);

router.post(
  "/:id/:action",
  route(async (req, res, me) => {
    const id = uuid.parse(req.params.id),
      action = req.params.action;
    const tx = await pool.connect();
    let ping = "";
    try {
      await tx.query("BEGIN");
      await tx.query("SELECT set_config('app.user_id',$1,true)", [me]);
      const l = (
        await tx.query(
          `SELECT l.*,unlock<=now() unlocked,retry_at>now() waiting FROM little_letters l
      WHERE id=$1 AND NOT cancelled AND (sender=$2 OR (recipient=$2 AND delivered IS NOT NULL AND ${blocked})) FOR UPDATE`,
          [id, me],
        )
      ).rows[0];
      if (!l) throw new Stop("Letter unavailable.", 404);
      if (action === "react" && l.sender === me && l.recipient !== me)
        throw new Stop("Only the recipient can react.", 403);
      const receiving = me === l.recipient;
      let result: unknown = { ok: true };
      if (action === "cancel") {
        if (
          l.sender !== me ||
          l.delivered ||
          !(
            await tx.query(
              "UPDATE little_letters SET cancelled=true,body='',sender_key='',recipient_key='',answer=null WHERE id=$1 AND arrive>now()",
              [id],
            )
          ).rowCount
        )
          throw new Stop("This letter can no longer be cancelled.");
        await tx.query("DELETE FROM letter_attachments WHERE letter_id=$1", [id]);
      } else {
        if (receiving && (!l.delivered || !l.unlocked))
          throw new Stop("Still sealed until delivery and opening time.", 403);
        if (action === "read" || action === "open") {
          if (receiving && !l.opened && l.answer) {
            if (l.waiting) throw new Stop("Try again in 15 minutes.", 429);
            const answer = z
              .string()
              .max(120)
              .parse(req.body?.answer ?? "");
            if (!(await verifyPassword(l.answer, secret(answer)))) {
              await tx.query(
                `UPDATE little_letters SET failures=(failures+1)%5,retry_at=CASE WHEN failures>=4 THEN now()+interval '15 minutes' END WHERE id=$1`,
                [id],
              );
              await tx.query("COMMIT");
              res.status(403).json({
                error:
                  l.failures >= 4
                    ? "Too many attempts. Wait 15 minutes."
                    : "That secret does not match.",
              });
              return;
            }
          }
          if (action === "open" && receiving && !l.opened) {
            const receipt =
              (await tx.query("SELECT read_receipts FROM privacy_settings WHERE user_id=$1", [me]))
                .rows[0]?.read_receipts === true;
            await tx.query("UPDATE little_letters SET opened=now(),receipt=$2,answer=null WHERE id=$1", [
              id,
              receipt,
            ]);
            if (receipt) ping = l.sender;
          }
          if (action === "read") {
            result = {
              body: l.body,
              key: receiving ? l.recipient_key : l.sender_key,
              files: await readLetterFiles(tx, id),
            };
          }
        } else if (action === "save" && (!receiving || l.opened)) {
          const name = z.string().trim().max(40).parse(req.body?.collection);
          if (name)
            await tx.query(
              "INSERT INTO letter_keepsakes VALUES($1,$2,$3) ON CONFLICT(letter_id,owner) DO UPDATE SET collection=$3",
              [id, me, name],
            );
          else await tx.query("DELETE FROM letter_keepsakes WHERE letter_id=$1 AND owner=$2", [id, me]);
        } else if (
          action === "react" &&
          receiving &&
          l.opened &&
          reactions.includes(req.body?.reaction)
        ) {
          await tx.query("UPDATE little_letters SET reaction=$2 WHERE id=$1", [id, req.body.reaction]);
          ping = l.sender;
        } else throw new Stop("Action unavailable.", 403);
      }
      await tx.query("COMMIT");
      if (ping && ping !== me) notify(ping);
      if (action !== "read") notify(me);
      res.json(result);
    } catch (e) {
      await tx.query("ROLLBACK");
      throw e;
    } finally {
      tx.release();
    }
  }),
);
export default router;
