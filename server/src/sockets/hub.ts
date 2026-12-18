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

let onBlock: ((a: string, b: string) => void) | undefined;
export function onCallBlock(handler: (a: string, b: string) => void) {
  onBlock = handler;
}
export function endBlockedCalls(a: string, b: string) {
  onBlock?.(a,b);
}
