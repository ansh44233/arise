/**
 * LiveKit settings from the server environment, or null when voice should use the built-in peer-to-peer mesh.
 * LIVEKIT_URL may be left empty or set to "auto": browsers then reach LiveKit through this app at /lk
 * (see livekit-proxy.js), so no separate domain is needed.
 */
export function livekitEnv(): { url: string; apiKey: string; apiSecret: string } | null {
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  if (!apiKey || !apiSecret) return null;
  const url = process.env.LIVEKIT_URL?.trim() || 'auto';
  return { url, apiKey, apiSecret };
}

/** Turns the configured URL into one the browser can open; "auto" means this site's own /lk path. */
export function resolveLivekitUrl(url: string): string {
  if (url !== 'auto' || typeof window === 'undefined') return url;
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.host}/lk`;
}
