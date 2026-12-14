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
  if (typeof window === 'undefined') return url;
  const own = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/lk`;
  if (!url || url === 'auto') return own;
  // An https page may not open ws:// or a bare IP (the browser blocks it as insecure), so use this site's /lk instead.
  if (window.location.protocol === 'https:' && (/^(ws|http):\/\//i.test(url) || /^wss?:\/\/(\d{1,3}\.){3}\d{1,3}(:\d+)?/i.test(url))) return own;
  return url;
}
