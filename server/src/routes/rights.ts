import { notifyPrivacyTeam } from "../services/mailer";
import { Router, Response } from "express";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withUserTx } from "../db";
import { users } from "../db/schema";
import { requireAuth } from "../middleware/auth";
import { createRateLimiter } from "../middleware/rateLimit";
import { verifyPassword } from "../utils/crypto";

const router = Router();
const request = z.object({
  kind: z.enum(["delete","withdraw","access","correct","grievance","nominate"]),
  details: z.string().trim().max(1000),
  password: z.string().min(1).max(256),
  confirmed: z.literal(true),
}).strict();

let ready: Promise<void> | undefined;
async function prepareQueue() {
  const {rows} = await db.execute(sql`SELECT to_regclass('privacy_requests') AS name`);
  if (!rows[0]?.name) await db.execute(sql`CREATE TABLE IF NOT EXISTS privacy_requests (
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
`);
}

router.use(requireAuth);
router.use(async(req,res,next)=>{
  const {userId,sessionId}=req.auth!;
  try {
    const live=await withUserTx(userId,tx=>tx.execute(sql`SELECT id FROM sessions WHERE id=${sessionId}
      AND user_id=${userId} AND revoked_at IS NULL AND expires_at>now()`));
    if(!live.rows.length){res.status(401).json({error:"Please sign in again."});return;}
    next();
  } catch {res.status(503).json({error:"Could not confirm your session."})}
});
router.use((_req,res,next)=>{
  res.set("Cache-Control","no-store");
  ready ??= prepareQueue().catch(err=>{ready=undefined;throw err});
  ready.then(()=>next(),()=>res.status(503).json({error:"Privacy requests are temporarily unavailable."}));
});
router.get("/",async(req,res)=>{
  const {userId}=req.auth!;
  try {
    const result=await withUserTx(userId,tx=>tx.execute(sql`
      SELECT id,kind,status,created_at,response FROM privacy_requests
      WHERE user_id=${userId} ORDER BY created_at DESC LIMIT 30`));
    res.json(result.rows);
  } catch {res.status(503).json({error:"Could not load requests."})}
});

router.post("/",createRateLimiter({keyPrefix:"rights",maxRequests:8,windowMs:15*60000}),
  async(req,res)=>{
    const parsed=request.safeParse(req.body);
    if(!parsed.success){res.status(400).json({error:"Check your request and confirm before sending."});return}
    const {userId,sessionId}=req.auth!;
    const {kind,password,details}=parsed.data;
    try {
      const [user]=await db.select({hash:users.passwordHash,active:users.isActive}).from(users).where(eq(users.id,userId));
      if(!user?.active || !await verifyPassword(user.hash,password)){
        res.status(403).json({error:"Check your current password."});return;
      }
      await saveRequest(res,userId,parsed.data,sessionId);
    } catch {res.status(503).json({error:"Could not submit your request. Check its status before retrying."})}
  });
export default router;

async function saveRequest(res:Response,userId:string,{kind,details}:z.infer<typeof request>,sessionId?:string){
      const saved=await withUserTx(userId,async tx=>{
        if(sessionId){
        const active=await tx.execute(sql`SELECT id FROM sessions WHERE id=${sessionId} AND user_id=${userId}
          AND revoked_at IS NULL AND expires_at>now() FOR UPDATE`);
        if(!active.rows.length)return null;
        }
        const result=await tx.execute(sql`INSERT INTO privacy_requests(user_id,kind,details)
          VALUES(${userId},${kind},${details}) ON CONFLICT DO NOTHING RETURNING id,kind,status,created_at,response`);
        return result.rows[0];
      });
      if(saved===null){res.status(403).json({error:"Sign in again before submitting."});return}
      if(!saved){res.status(409).json({error:"You already have an open request of this type."});return}
      res.status(201).json(saved);
      void notifyPrivacyTeam(String(saved.id)).catch(()=>console.warn("Privacy notification failed. Review the pending queue."));

}

// Called only after the same password and account lockout checks as login.
export async function submitWithoutSession(res:Response,userId:string,body:unknown){
  const parsed=request.extend({username:z.string().trim().min(1).max(64)}).safeParse(body);
  if(!parsed.success){res.status(400).json({error:"Check your request and confirm before sending."});return}
  ready ??= prepareQueue().catch(err=>{ready=undefined;throw err});
  await ready;
  await saveRequest(res,userId,parsed.data);
}
