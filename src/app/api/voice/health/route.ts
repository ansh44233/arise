import { NextResponse } from 'next/server';
import { livekitEnv } from '@/lib/voice/livekitEnv';

export const dynamic = 'force-dynamic';

/** GET /api/voice/health - is the voice server up? Used to explain a failed join in plain words. */
export async function GET() {
  const env = livekitEnv();
  if (!env) return NextResponse.json({ provider: 'mesh', ok: true });
  if (env.url !== 'auto') return NextResponse.json({ provider: 'livekit', ok: true, external: true });
  const port = parseInt(process.env.LIVEKIT_LOCAL_PORT || '7880', 10);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(2000) });
    return NextResponse.json({ provider: 'livekit', ok: res.ok });
  } catch {
    return NextResponse.json({ provider: 'livekit', ok: false });
  }
}
