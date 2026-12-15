import { Router, Request, Response } from "express";
import { checkDbHealth } from "../db";
import { env } from "../config/env";

const healthRouter = Router();

healthRouter.get("/health", async (_req: Request, res: Response) => {
  if (!env.DATABASE_URL) {
    res.status(200).json({
      status: "ok",
      db: "unconfigured",
      timestamp: new Date().toISOString(),
    });
    return;
  }

  try {
    await checkDbHealth();
    res.status(200).json({
      status: "ok",
      db: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Database health check failed:", err);
    res.status(503).json({
      status: "degraded",
      db: "error",
      timestamp: new Date().toISOString(),
    });
  }
});

export default healthRouter;
