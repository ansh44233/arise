import { NextResponse } from 'next/server';
import { AccessToken, TrackSource } from 'livekit-server-sdk';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { livekitEnv } from '@/lib/voice/livekitEnv';

export const dynamic = 'force-dynamic';

/** Room name shared by two people, the same whoever calls. */
function dmRoom(a: string, b: string): string {
  return `dm_${[a, b].sort().join('_')}`;
}

/** LiveKit token for a 1:1 call. Only friends, or people who already have a DM together, can call. */
export async function GET(req: Request) {
  const env = livekitEnv();
  if (!env) return NextResponse.json({ error: 'LiveKit is not configured' }, { status: 503 });
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const peerId = new URL(req.url).searchParams.get('peerId') || '';
  if (!peerId || peerId === auth.userId) return NextResponse.json({ error: 'peerId required' }, { status: 400 });

  const [friend, convo] = await Promise.all([
    prisma.friendship.findFirst({
      where: { status: 'ACCEPTED', OR: [{ senderId: auth.userId, receiverId: peerId }, { senderId: peerId, receiverId: auth.userId }] },
      select: { id: true },
    }),
    prisma.directConversation.findFirst({
      where: { OR: [{ userOneId: auth.userId, userTwoId: peerId }, { userOneId: peerId, userTwoId: auth.userId }] },
      select: { id: true },
    }),
  ]);
  if (!friend && !convo) return NextResponse.json({ error: 'You can only call friends or people you have messaged.' }, { status: 403 });

  const { user } = auth;
  const room = dmRoom(user.id, peerId);
  const at = new AccessToken(env.apiKey, env.apiSecret, {
    identity: user.id,
    name: user.displayName || user.username,
    ttl: '6h',
    metadata: JSON.stringify({ avatarUrl: user.avatarUrl || null, className: user.className || null }),
  });
  at.addGrant({
    room,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    canPublishSources: [TrackSource.MICROPHONE, TrackSource.CAMERA, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO],
  });
  return NextResponse.json({ token: await at.toJwt(), url: env.url, room });
}
