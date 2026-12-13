import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';
import { getServerAccess } from '@/lib/serverAccess';

const userSelect = {
  id: true,
  username: true,
  avatarUrl: true,
  bannerUrl: true,
  about: true,
  badges: true,
  customStatus: true,
  pronouns: true,
  accentColor: true,
  className: true,
  displayName: true,
  profileFrame: true,
  xp: true,
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ serverId: string }> }
) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { serverId } = await params;
    const access = await getServerAccess(user.userId, serverId);
    if (!access || !access.isMember) return NextResponse.json({ error: 'Realm not found' }, { status: 404 });

    const server = await prisma.server.findUnique({
      where: { id: serverId },
      include: {
        owner: { select: userSelect },
        members: {
          include: {
            user: { select: userSelect },
          },
        },
      },
    });

    if (!server) {
      return NextResponse.json({ error: 'Server not found' }, { status: 404 });
    }

    const allMembers = server.members.map(m => m.user);
    if (server.owner && !allMembers.some(m => m.id === server.owner.id)) {
      allMembers.unshift(server.owner);
    }

    return NextResponse.json(allMembers);
  } catch (error) {
    console.error('Fetch server members error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
