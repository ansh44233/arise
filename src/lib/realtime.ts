/**
 * Live updates pushed by the API itself. server.js puts these helpers on globalThis (the API runs in the same process),
 * so a message reaches everyone even if the sender's own socket is reconnecting at that moment.
 */
interface Realtime {
  toChannel: (channelId: string, event: string, payload: unknown) => void;
  toUser: (userId: string, event: string, payload: unknown) => void;
  isOnline: (userId: string) => boolean;
  joinChannel: (channelId: string) => Promise<void>;
  joinUserRooms: (userId: string, channelIds: string[]) => void;
  leaveUserRooms: (userId: string, channelIds: string[]) => void;
}

const rt = (): Realtime | undefined => (globalThis as { __bimziRealtime?: Realtime }).__bimziRealtime;

export function emitToChannel(channelId: string, event: string, payload: unknown): void {
  try { rt()?.toChannel(channelId, event, payload); } catch (e) { console.error('realtime emit failed', e); }
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  try { rt()?.toUser(userId, event, payload); } catch (e) { console.error('realtime emit failed', e); }
}

/** After a channel is created, connected members start receiving its messages. */
export function openChannelRoom(channelId: string): void {
  void rt()?.joinChannel(channelId).catch(() => {});
}

/** A person joined (or left) a realm: their open sockets start (or stop) receiving its channels. */
export function setRealmRooms(userId: string, channelIds: string[], joined: boolean): void {
  try { (joined ? rt()?.joinUserRooms : rt()?.leaveUserRooms)?.(userId, channelIds); } catch { /* not running under server.js */ }
}

/** Whether a person has Bimzi open anywhere right now (false when not running under server.js). */
export function isUserOnline(userId: string): boolean {
  try { return Boolean(rt()?.isOnline(userId)); } catch { return false; }
}
