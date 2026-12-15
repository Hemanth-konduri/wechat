import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { env } from "./config/env";
import analyticsRouter from "./routes/analytics";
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

  app.set("trust proxy", 1);
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser());

  app.use("/api", healthRouter);
  app.use("/api/auth", authRouter);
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
