import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { cleanChannelName, getServerAccess } from '@/lib/serverAccess';

type Ctx = { params: Promise<{ serverId: string; channelId: string }> };

async function load(req: Request, params: Ctx['params']) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const { serverId, channelId } = await params;
  const access = await getServerAccess(auth.userId, serverId);
  if (!access || !access.isMember) return { error: NextResponse.json({ error: 'Realm not found' }, { status: 404 }) };
  if (!access.canManageChannels) {
    return { error: NextResponse.json({ error: 'You need the Manage Channels permission.' }, { status: 403 }) };
  }
  const channel = await prisma.channel.findFirst({ where: { id: channelId, serverId } });
  if (!channel) return { error: NextResponse.json({ error: 'Channel not found' }, { status: 404 }) };
  return { channel, serverId };
}

// PATCH - { name } renames a channel
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const r = await load(req, params);
    if ('error' in r) return r.error;
    const body = await req.json().catch(() => ({}));
    const name = cleanChannelName(body.name, r.channel.type === 'VOICE' ? 'VOICE' : 'TEXT');
    if (!name) return NextResponse.json({ error: 'Channel name must be 1 to 40 characters.' }, { status: 400 });
    const channel = await prisma.channel.update({ where: { id: r.channel.id }, data: { name } });
    return NextResponse.json(channel);
  } catch (error) {
    console.error('Rename channel error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - removes a channel and its messages; the last channel cannot be removed
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const r = await load(req, params);
    if ('error' in r) return r.error;
    const count = await prisma.channel.count({ where: { serverId: r.serverId } });
    if (count <= 1) return NextResponse.json({ error: 'A realm needs at least one channel.' }, { status: 400 });
    await prisma.channel.delete({ where: { id: r.channel.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete channel error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
