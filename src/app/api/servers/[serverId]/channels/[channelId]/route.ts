import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { cleanChannelName, getServerAccess } from '@/lib/serverAccess';
import { cleanSlowmode, cleanTopic } from '@/lib/chatRules';
import { emitToChannel } from '@/lib/realtime';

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

// PATCH - { name?, topic?, slowmodeSec? } renames a channel or changes its topic and slow mode
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const r = await load(req, params);
    if ('error' in r) return r.error;
    const body = await req.json().catch(() => ({}));
    const data: { name?: string; topic?: string | null; slowmodeSec?: number } = {};
    if (body.name !== undefined) {
      const name = cleanChannelName(body.name, r.channel.type === 'VOICE' ? 'VOICE' : 'TEXT');
      if (!name) return NextResponse.json({ error: 'Channel name must be 1 to 40 characters.' }, { status: 400 });
      data.name = name;
    }
    if (body.topic !== undefined) {
      const topic = cleanTopic(body.topic);
      if (topic === null) return NextResponse.json({ error: 'Topics can be up to 1024 characters.' }, { status: 400 });
      data.topic = topic || null;
    }
    if (body.slowmodeSec !== undefined) {
      const slow = cleanSlowmode(body.slowmodeSec);
      if (slow === null) return NextResponse.json({ error: 'Pick a slow mode from the list.' }, { status: 400 });
      data.slowmodeSec = slow;
    }
    if (!Object.keys(data).length) return NextResponse.json({ error: 'Nothing to change.' }, { status: 400 });
    const channel = await prisma.channel.update({ where: { id: r.channel.id }, data });
    emitToChannel(channel.id, 'channel-event', { channelId: channel.id, type: 'channel-updated', payload: { id: channel.id, name: channel.name, type: channel.type, topic: channel.topic, slowmodeSec: channel.slowmodeSec } });
    return NextResponse.json(channel);
  } catch (error) {
    console.error('Update channel error:', error);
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
