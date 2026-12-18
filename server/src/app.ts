import breeRouter from "./routes/bree";
import lettersRouter from "./routes/letters";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { env, clientOrigins } from "./config/env";
import analyticsRouter from "./routes/analytics";
import rightsRouter from "./routes/rights";
import authRouter from "./routes/auth";
import channelsRouter from "./routes/channels";
import contactsRouter from "./routes/contacts";
import conversationsRouter from "./routes/conversations";
import healthRouter from "./routes/health";
import keysRouter from "./routes/keys";
import mediaRouter from "./routes/media";
import messagesRouter from "./routes/messages";
import reportsRouter from "./routes/reports";
import settingsRouter from "./routes/settings";
import storiesRouter from "./routes/stories";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // Only trust explicitly configured proxies that overwrite forwarding headers.
  app.set("trust proxy", process.env.TRUSTED_PROXIES || false);
  app.use((_req,res,next)=>{
    res.set({"X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer"});
    next();
  });
  app.use(
    cors({
      origin: clientOrigins,
      exposedHeaders: ["X-Ciphertext-Sha256"],
      credentials: true,
    })
  );
  // Each story carries a separate encrypted key for every viewer.
  app.use("/api/stories", express.json({ limit: "5mb" }));
  app.use("/api/settings/chat-themes", express.json({ limit: "3mb" }));
  app.use("/api/letters", lettersRouter);
  app.use("/api/bree", express.json({limit:"64kb"}), breeRouter);
  app.use(express.json());
  app.use(cookieParser());

  app.use("/api", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/privacy/requests", rightsRouter);
  app.use("/api/keys", keysRouter);
  app.use("/api/contacts", contactsRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/conversations", conversationsRouter);
  app.use("/api/messages", messagesRouter);
  app.use("/api/media", mediaRouter);
  app.use("/api/stories", storiesRouter);
  app.use("/api/channels", channelsRouter);
  app.use("/api/analytics", analyticsRouter);
  app.use("/api/reports", reportsRouter);

  return app;
}
