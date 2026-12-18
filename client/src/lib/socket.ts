import { API_BASE, currentAccessToken } from "./api";
import { io, Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "../types/chat";

const RAW_SERVER_URL = (
  import.meta.env.VITE_SERVER_URL ||
  API_BASE ||
  ""
).trim();
const SERVER_URL = RAW_SERVER_URL || undefined;

export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
  SERVER_URL,
  {
    autoConnect: false,
    tryAllTransports: true,
    auth: (done) => done({token:currentAccessToken()}),
    transports: ["websocket", "polling"],
  }
);

let relay: Parameters<ServerToClientEvents["call_relay"]>[0] | undefined;
socket.on("call_relay", config => { relay = config; });
socket.on("disconnect", () => { relay = undefined; });
export function currentRelay(): RTCIceServer | undefined {
  if (!relay || relay.expires <= Date.now()/1000) return;
  const { urls,username,credential } = relay;
  return {urls,username,credential};
}
