/**
 * Exactly-once sending. The client tags each message with a nonce; a repeat of the same nonce
 * from the same person (double Enter, a retry after a lost response) gets the first result back
 * instead of creating a second message. Kept in memory for ten minutes; one server process.
 */
type Entry = { at: number; result: Promise<unknown | null> };
const TTL_MS = 10 * 60 * 1000;
const MAX = 5000;
const store: Map<string, Entry> = ((globalThis as Record<string, unknown>).__bimziSendOnce as Map<string, Entry>) || new Map();
(globalThis as Record<string, unknown>).__bimziSendOnce = store;

/** A usable nonce: short printable text, or null. */
export function cleanNonce(value: unknown): string | null {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(value) ? value : null;
}

function prune(now: number) {
  if (store.size < MAX) return;
  for (const [k, v] of store) if (now - v.at > TTL_MS || store.size >= MAX) store.delete(k);
}

/**
 * Starts a send. Returns `{ prior }` when this nonce was already sent (the earlier result, or null
 * if that attempt failed), else `{ finish }` to call with the saved message (or null on failure).
 */
export function beginSend(key: string | null, now = Date.now()): { prior: Promise<unknown | null> } | { finish: (result: unknown | null) => void } {
  if (!key) return { finish: () => {} };
  const hit = store.get(key);
  if (hit && now - hit.at < TTL_MS) return { prior: hit.result };
  prune(now);
  let finish: (result: unknown | null) => void = () => {};
  const result = new Promise<unknown | null>(res => { finish = res; });
  const entry = { at: now, result };
  store.set(key, entry);
  return {
    finish: (value) => {
      if (value === null && store.get(key) === entry) store.delete(key); // a failed try may be retried
      finish(value);
    },
  };
}

/** The result of an earlier send with this key, if there was one that worked. */
export async function priorSend(key: string | null, now = Date.now()): Promise<unknown | null> {
  if (!key) return null;
  const hit = store.get(key);
  if (!hit || now - hit.at >= TTL_MS) return null;
  return hit.result;
}
