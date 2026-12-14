import { NextResponse } from 'next/server';
import { AccessToken, TrackSource } from 'livekit-server-sdk';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { getChannelAccess } from '@/lib/channelAccess';
import { livekitEnv } from '@/lib/voice/livekitEnv';

export const dynamic = 'force-dynamic';

/** Issues a short-lived LiveKit token for one voice channel, only to members of the channel's server. */
export async function GET(req: Request) {
  const env = livekitEnv();
  if (!env) return NextResponse.json({ error: 'LiveKit is not configured' }, { status: 503 });

  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const channelId = new URL(req.url).searchParams.get('channelId') || '';
  if (!channelId) return NextResponse.json({ error: 'channelId required' }, { status: 400 });

  const channel = await prisma.channel.findUnique({ where: { id: channelId }, select: { type: true } });
  if (!channel || channel.type !== 'VOICE') return NextResponse.json({ error: 'Voice channel not found' }, { status: 404 });

  const access = await getChannelAccess(auth.user.id, channelId);
  if (!access?.isMember) return NextResponse.json({ error: 'Not a member of this server' }, { status: 403 });
  if (access.timeoutUntil) return NextResponse.json({ error: 'You are timed out in this realm.' }, { status: 403 });

  const { user } = auth;
  const at = new AccessToken(env.apiKey, env.apiSecret, {
    identity: user.id,
    name: user.username,
    ttl: '6h',
    metadata: JSON.stringify({ avatarUrl: user.avatarUrl || null, className: user.className || null }),
  });
  at.addGrant({
    room: `ch_${channelId}`,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    canPublishSources: [TrackSource.MICROPHONE, TrackSource.CAMERA, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO],
  });

  return NextResponse.json({ token: await at.toJwt(), url: env.url, room: `ch_${channelId}` });
}
