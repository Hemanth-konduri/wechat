const onlineSocketsByUser = new Map<string, Set<string>>();

export function markSocketOnline(userId: string, socketId: string): boolean {
  let sockets = onlineSocketsByUser.get(userId);
  const wasOffline = !sockets || sockets.size === 0;
  if (!sockets) {
    sockets = new Set();
    onlineSocketsByUser.set(userId, sockets);
  }
  sockets.add(socketId);
  return wasOffline;
}

export function markSocketOffline(userId: string, socketId: string): boolean {
  const sockets = onlineSocketsByUser.get(userId);
  if (!sockets) return false;

  sockets.delete(socketId);
  if (sockets.size === 0) {
    onlineSocketsByUser.delete(userId);
    return true;
  }
  return false;
}

export function isUserOnline(userId: string): boolean {
  const sockets = onlineSocketsByUser.get(userId);
  return Boolean(sockets && sockets.size > 0);
}

export function getOnlineUserIds(): string[] {
  return Array.from(onlineSocketsByUser.keys());
}
