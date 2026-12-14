import { NextResponse } from 'next/server';
import { setRealmRooms } from '@/lib/realtime';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { cleanServerName, newInviteCode } from '@/lib/serverAccess';

// GET /api/servers - realms the user owns or has joined. New users start with none.
export async function GET(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const servers = await prisma.server.findMany({
      where: { OR: [{ ownerId: auth.userId }, { members: { some: { userId: auth.userId } } }] },
      include: { channels: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'asc' },
    });
    // Older realms were made before invite links existed: give them one so "Invite" always works.
    for (const srv of servers) {
      if (srv.inviteCode) continue;
      for (let i = 0; i < 3 && !srv.inviteCode; i++) {
        const code = newInviteCode();
        const done = await prisma.server.updateMany({ where: { id: srv.id, inviteCode: null }, data: { inviteCode: code } }).catch(() => ({ count: 0 }));
        if (done.count) srv.inviteCode = code;
        else srv.inviteCode = (await prisma.server.findUnique({ where: { id: srv.id }, select: { inviteCode: true } }))?.inviteCode ?? null;
      }
    }
    return NextResponse.json(servers);
  } catch (error) {
    console.error('Fetch servers error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/servers - { name, imageUrl? } creates a realm with #general and a voice channel
export async function POST(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const name = cleanServerName(body.name);
    if (!name) return NextResponse.json({ error: 'Realm name must be 2 to 48 characters.' }, { status: 400 });
    const imageUrl = typeof body.imageUrl === 'string' && body.imageUrl.length < 600_000 ? body.imageUrl : null;

    const owned = await prisma.server.count({ where: { ownerId: auth.userId } });
    if (owned >= 50) return NextResponse.json({ error: 'You can own up to 50 realms.' }, { status: 400 });

    const server = await prisma.server.create({
      data: {
        name,
        imageUrl,
        inviteCode: newInviteCode(),
        ownerId: auth.userId,
        channels: { create: [{ name: 'general', type: 'TEXT' }, { name: 'Tavern', type: 'VOICE' }] },
        members: { create: [{ userId: auth.userId }] },
      },
      include: { channels: { orderBy: { createdAt: 'asc' } } },
    });
    setRealmRooms(auth.userId, server.channels.map(c => c.id), true);
    return NextResponse.json(server);
  } catch (error) {
    console.error('Create server error:', error);
    return NextResponse.json({ error: 'Could not create the realm. If you just updated, run "npx prisma db push" on the server.' }, { status: 500 });
  }
}
