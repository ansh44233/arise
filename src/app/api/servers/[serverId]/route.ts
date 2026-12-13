import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { cleanServerName, getServerAccess, newInviteCode } from '@/lib/serverAccess';

type Ctx = { params: Promise<{ serverId: string }> };

// PATCH /api/servers/:id - { name?, imageUrl?, resetInvite? } for owner or admins
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { serverId } = await params;
    const access = await getServerAccess(auth.userId, serverId);
    if (!access) return NextResponse.json({ error: 'Realm not found' }, { status: 404 });
    if (!access.canManageServer) return NextResponse.json({ error: 'Only the realm owner or an admin can change this.' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const data: { name?: string; imageUrl?: string | null; inviteCode?: string } = {};
    if (body.name !== undefined) {
      const name = cleanServerName(body.name);
      if (!name) return NextResponse.json({ error: 'Realm name must be 2 to 48 characters.' }, { status: 400 });
      data.name = name;
    }
    if (body.imageUrl !== undefined) {
      data.imageUrl = typeof body.imageUrl === 'string' && body.imageUrl && body.imageUrl.length < 600_000 ? body.imageUrl : null;
    }
    if (body.resetInvite) data.inviteCode = newInviteCode();

    const server = await prisma.server.update({
      where: { id: serverId },
      data,
      include: { channels: { orderBy: { createdAt: 'asc' } } },
    });
    return NextResponse.json(server);
  } catch (error) {
    console.error('Update server error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE /api/servers/:id - the owner deletes the realm, anyone else leaves it
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { serverId } = await params;
    const access = await getServerAccess(auth.userId, serverId);
    if (!access) return NextResponse.json({ error: 'Realm not found' }, { status: 404 });

    if (access.isOwner) {
      await prisma.server.delete({ where: { id: serverId } });
      return NextResponse.json({ success: true, deleted: true });
    }
    if (!access.isMember) return NextResponse.json({ error: 'You are not in this realm.' }, { status: 404 });
    await prisma.serverMember.delete({ where: { serverId_userId: { serverId, userId: auth.userId } } });
    return NextResponse.json({ success: true, left: true });
  } catch (error) {
    console.error('Delete/leave server error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
