import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { getChannelAccess } from '@/lib/channelAccess';
import { emitToChannel } from '@/lib/realtime';

const MAX_LEN = 4000;

/** Edit your own message. */
export async function PATCH(req: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { messageId } = await params;
  const body = await req.json().catch(() => null);
  const content = typeof body?.content === 'string' ? body.content.trim() : '';
  if (!content) return NextResponse.json({ error: 'Message cannot be empty' }, { status: 400 });
  if (content.length > MAX_LEN) return NextResponse.json({ error: `Messages are limited to ${MAX_LEN} characters` }, { status: 400 });

  const msg = await prisma.message.findUnique({ where: { id: messageId }, select: { userId: true } });
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });
  if (msg.userId !== auth.userId) return NextResponse.json({ error: 'You can only edit your own messages' }, { status: 403 });

  const updated = await prisma.message.update({
    where: { id: messageId },
    data: { content, editedAt: new Date() },
    select: { id: true, content: true, editedAt: true, channelId: true },
  });
  emitToChannel(updated.channelId, 'channel-event', { channelId: updated.channelId, type: 'message-edited', payload: { id: updated.id, content: updated.content, editedAt: updated.editedAt } });
  return NextResponse.json(updated);
}

/** Delete your own message, or any message if you can manage messages in that server. */
export async function DELETE(req: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { messageId } = await params;
  const msg = await prisma.message.findUnique({ where: { id: messageId }, select: { userId: true, channelId: true } });
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });
  if (msg.userId !== auth.userId) {
    const access = await getChannelAccess(auth.userId, msg.channelId);
    if (!access?.canManageMessages) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  }
  await prisma.message.delete({ where: { id: messageId } });
  emitToChannel(msg.channelId, 'channel-event', { channelId: msg.channelId, type: 'message-deleted', payload: { id: messageId } });
  return NextResponse.json({ id: messageId, channelId: msg.channelId, deleted: true });
}
