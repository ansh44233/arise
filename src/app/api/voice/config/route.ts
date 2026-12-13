import { NextResponse } from 'next/server';
import { livekitEnv } from '@/lib/voice/livekitEnv';

export const dynamic = 'force-dynamic';

export async function GET() {
  const env = livekitEnv();
  return NextResponse.json(env ? { provider: 'livekit', url: env.url } : { provider: 'mesh' });
}
