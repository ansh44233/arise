import { NextResponse } from 'next/server';
import { setRealmRooms } from '@/lib/realtime';
import prisma from '@/lib/prisma';
import { inviteCodeFrom } from '@/lib/invite';
import { getAuthenticatedUser } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { inviteCode } = await req.json();
    if (!inviteCode) {
      return NextResponse.json({ error: 'Invite code is required' }, { status: 400 });
    }

    // Clean up code if full URL was pasted
    const cleanCode = typeof inviteCode === 'string' ? (inviteCodeFrom(inviteCode) || inviteCode.trim()) : '';
    if (!cleanCode) return NextResponse.json({ error: 'Invite code is required' }, { status: 400 });

    // Find server by inviteCode or by ID
    const server = await prisma.server.findFirst({
      where: {
        OR: [
          { inviteCode: cleanCode },
          { id: cleanCode },
        ],
      },
      include: { channels: true },
    });

    if (!server) {
      return NextResponse.json({ error: 'Invalid invite code or server not found' }, { status: 404 });
    }

    const banned = await prisma.serverBan.findUnique({ where: { serverId_userId: { serverId: server.id, userId: auth.userId } } });
    if (banned) return NextResponse.json({ error: 'You are banned from this realm.' }, { status: 403 });

    // Add user as server member if not already
    try {
      await prisma.serverMember.create({
        data: {
          serverId: server.id,
          userId: auth.userId,
        },
      });
    } catch {
      /* Already a member */
    }
    setRealmRooms(auth.userId, server.channels.map(c => c.id), true);

    return NextResponse.json(server);
  } catch (error) {
    console.error('Join server error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

