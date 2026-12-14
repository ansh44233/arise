import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { getServerAccess } from '@/lib/serverAccess';
import { cleanTimeout } from '@/lib/chatRules';
import { emitToUser, setRealmRooms } from '@/lib/realtime';

type Ctx = { params: Promise<{ serverId: string }> };

async function moderator(req: Request, params: Ctx['params']) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const { serverId } = await params;
  const access = await getServerAccess(auth.userId, serverId);
  if (!access || !access.isMember) return { error: NextResponse.json({ error: 'Realm not found' }, { status: 404 }) };
  if (!access.canModerate) return { error: NextResponse.json({ error: 'You need the Moderate Members permission.' }, { status: 403 }) };
  return { auth, serverId, access };
}

// GET - banned users and members currently timed out
export async function GET(req: Request, { params }: Ctx) {
  try {
    const r = await moderator(req, params);
    if ('error' in r) return r.error;
    const bans = await prisma.serverBan.findMany({ where: { serverId: r.serverId }, orderBy: { createdAt: 'desc' } });
    const users = await prisma.user.findMany({
      where: { id: { in: bans.map(b => b.userId) } },
      select: { id: true, username: true, displayName: true, avatarUrl: true },
    });
    const byId = new Map(users.map(u => [u.id, u]));
    const timeouts = await prisma.serverMember.findMany({
      where: { serverId: r.serverId, timeoutUntil: { gt: new Date() } },
      select: { userId: true, timeoutUntil: true },
    });
    return NextResponse.json({
      bans: bans.map(b => ({ userId: b.userId, reason: b.reason, createdAt: b.createdAt, user: byId.get(b.userId) || null })),
      timeouts,
    });
  } catch (error) {
    console.error('Moderation list error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - { action: 'kick' | 'ban' | 'unban' | 'timeout' | 'untimeout', userId, minutes?, reason? }
export async function POST(req: Request, { params }: Ctx) {
  try {
    const r = await moderator(req, params);
    if ('error' in r) return r.error;
    const body = await req.json().catch(() => ({}));
    const { action, userId } = body as { action?: string; userId?: string };
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) || null : null;
    if (typeof userId !== 'string' || !userId) return NextResponse.json({ error: 'Pick a member.' }, { status: 400 });
    if (userId === r.auth.userId) return NextResponse.json({ error: 'You cannot do that to yourself.' }, { status: 400 });

    const server = await prisma.server.findUnique({ where: { id: r.serverId }, select: { ownerId: true } });
    if (server?.ownerId === userId) return NextResponse.json({ error: 'The realm owner cannot be moderated.' }, { status: 403 });
    // Only the owner can act on admins.
    const target = await prisma.serverMember.findUnique({
      where: { serverId_userId: { serverId: r.serverId, userId } },
      select: { role: { select: { permissions: true } } },
    });
    if (!r.access.isOwner && (target?.role?.permissions || '').split(',').includes('ADMIN')) {
      return NextResponse.json({ error: 'Only the realm owner can moderate admins.' }, { status: 403 });
    }

    const realmChannels = async () => (await prisma.channel.findMany({ where: { serverId: r.serverId }, select: { id: true } })).map(c => c.id);
    switch (action) {
      case 'kick':
        if (!target) return NextResponse.json({ error: 'That user is not in this realm.' }, { status: 404 });
        await prisma.serverMember.delete({ where: { serverId_userId: { serverId: r.serverId, userId } } });
        setRealmRooms(userId, await realmChannels(), false);
        emitToUser(userId, 'realm-moderated', { serverId: r.serverId, action: 'kick' });
        return NextResponse.json({ success: true });
      case 'ban':
        await prisma.$transaction([
          prisma.serverMember.deleteMany({ where: { serverId: r.serverId, userId } }),
          prisma.serverBan.upsert({
            where: { serverId_userId: { serverId: r.serverId, userId } },
            create: { serverId: r.serverId, userId, byId: r.auth.userId, reason },
            update: { reason, byId: r.auth.userId },
          }),
        ]);
        setRealmRooms(userId, await realmChannels(), false);
        emitToUser(userId, 'realm-moderated', { serverId: r.serverId, action: 'ban' });
        return NextResponse.json({ success: true });
      case 'unban':
        await prisma.serverBan.deleteMany({ where: { serverId: r.serverId, userId } });
        return NextResponse.json({ success: true });
      case 'timeout': {
        const minutes = cleanTimeout(body.minutes);
        if (!minutes) return NextResponse.json({ error: 'Pick a time-out length from the list.' }, { status: 400 });
        if (!target) return NextResponse.json({ error: 'That user is not in this realm.' }, { status: 404 });
        const until = new Date(Date.now() + minutes * 60_000);
        await prisma.serverMember.update({ where: { serverId_userId: { serverId: r.serverId, userId } }, data: { timeoutUntil: until } });
        emitToUser(userId, 'realm-moderated', { serverId: r.serverId, action: 'timeout' });
        return NextResponse.json({ success: true, timeoutUntil: until });
      }
      case 'untimeout':
        await prisma.serverMember.updateMany({ where: { serverId: r.serverId, userId }, data: { timeoutUntil: null } });
        return NextResponse.json({ success: true });
      default:
        return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }
  } catch (error) {
    console.error('Moderation error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
