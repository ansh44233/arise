import { NextResponse } from 'next/server';
import { openChannelRoom } from '@/lib/realtime';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { cleanChannelName, getServerAccess } from '@/lib/serverAccess';

type Ctx = { params: Promise<{ serverId: string }> };

// GET /api/servers/:id/channels - members only
export async function GET(req: Request, { params }: Ctx) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { serverId } = await params;
    const access = await getServerAccess(auth.userId, serverId);
    if (!access || !access.isMember) return NextResponse.json({ error: 'Realm not found' }, { status: 404 });

    const channels = await prisma.channel.findMany({ where: { serverId }, orderBy: { createdAt: 'asc' } });
    return NextResponse.json(channels);
  } catch (error) {
    console.error('Fetch channels error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/servers/:id/channels - { name, type: 'TEXT' | 'VOICE' } for owner, admins and MANAGE_CHANNELS
export async function POST(req: Request, { params }: Ctx) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { serverId } = await params;
    const access = await getServerAccess(auth.userId, serverId);
    if (!access || !access.isMember) return NextResponse.json({ error: 'Realm not found' }, { status: 404 });
    if (!access.canManageChannels) {
      return NextResponse.json({ error: 'You need the Manage Channels permission to add channels here.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const type = body.type === 'VOICE' ? 'VOICE' : 'TEXT';
    const name = cleanChannelName(body.name, type);
    if (!name) return NextResponse.json({ error: 'Channel name must be 1 to 40 characters.' }, { status: 400 });

    const count = await prisma.channel.count({ where: { serverId } });
    if (count >= 200) return NextResponse.json({ error: 'A realm can have up to 200 channels.' }, { status: 400 });

    const channel = await prisma.channel.create({ data: { name, type, serverId } });
    openChannelRoom(channel.id);
    return NextResponse.json(channel);
  } catch (error) {
    console.error('Create channel error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
