import { startPostOffice } from "./services/postOffice";
import dns from "dns";
import http from "http";

dns.setDefaultResultOrder("ipv4first");
import { Server } from "socket.io";
import { createApp } from "./app";
import { env, clientOrigins } from "./config/env";
import { startCleanupJobs } from "./jobs/cleanup";
import { registerChatHandlers } from "./sockets/chatSocket";
import {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from "./types/chat";

const app = createApp();
const httpServer = http.createServer(app);

const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>(httpServer, {
  cors: {
    origin: clientOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

registerChatHandlers(io);
startCleanupJobs();
startPostOffice();

httpServer.listen(env.PORT, () => {
  console.log(`Server running on http://localhost:${env.PORT}`);
});
