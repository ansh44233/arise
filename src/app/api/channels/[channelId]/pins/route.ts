import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { getChannelAccess } from '@/lib/channelAccess';
import { messageUserSelect } from '@/lib/publicUser';

export async function GET(req: Request, { params }: { params: Promise<{ channelId: string }> }) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { channelId } = await params;
  const access = await getChannelAccess(auth.userId, channelId);
  if (!access?.isMember) return NextResponse.json({ error: 'Not a member of this server' }, { status: 403 });
  const pins = await prisma.message.findMany({
    where: { channelId, pinned: true },
    include: { user: { select: messageUserSelect } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return NextResponse.json(pins);
}
