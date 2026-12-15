import { Server } from "socket.io";
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from "../types/chat";

export type TypedSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

let ioInstance: TypedSocketServer | null = null;

export function setSocketServer(io: TypedSocketServer) {
  ioInstance = io;
}

export function getSocketServer(): TypedSocketServer | null {
  return ioInstance;
}
