import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { getChannelAccess } from '@/lib/channelAccess';
import { emitToChannel } from '@/lib/realtime';

const MAX_PINS = 50;

/** Pin or unpin a message (server owner, ADMIN or MANAGE_MESSAGES). */
export async function POST(req: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { messageId } = await params;
  const msg = await prisma.message.findUnique({ where: { id: messageId }, select: { channelId: true, pinned: true } });
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });
  const access = await getChannelAccess(auth.userId, msg.channelId);
  if (!access?.canManageMessages) return NextResponse.json({ error: 'You need Manage Messages to pin' }, { status: 403 });
  if (!msg.pinned) {
    const count = await prisma.message.count({ where: { channelId: msg.channelId, pinned: true } });
    if (count >= MAX_PINS) return NextResponse.json({ error: `A channel can have at most ${MAX_PINS} pins` }, { status: 400 });
  }
  const updated = await prisma.message.update({ where: { id: messageId }, data: { pinned: !msg.pinned }, select: { id: true, pinned: true, channelId: true } });
  emitToChannel(updated.channelId, 'channel-event', { channelId: updated.channelId, type: 'pin-updated', payload: { id: updated.id, pinned: updated.pinned } });
  return NextResponse.json(updated);
}
