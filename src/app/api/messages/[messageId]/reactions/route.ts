import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { getChannelAccess, summarizeReactions } from '@/lib/channelAccess';
import { emitToChannel } from '@/lib/realtime';

/** Toggle your reaction `emoji` on a message. Returns the message's reactions after the change. */
export async function POST(req: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { messageId } = await params;
  const body = await req.json().catch(() => null);
  const emoji = typeof body?.emoji === 'string' ? body.emoji.trim() : '';
  // One emoji (may be several code points, e.g. flags or skin tones); no text.
  if (!emoji || emoji.length > 16 || /[A-Za-z0-9<>]/.test(emoji)) {
    return NextResponse.json({ error: 'Invalid emoji' }, { status: 400 });
  }
  const msg = await prisma.message.findUnique({ where: { id: messageId }, select: { channelId: true } });
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });
  const access = await getChannelAccess(auth.userId, msg.channelId);
  if (!access?.isMember) return NextResponse.json({ error: 'Not a member of this server' }, { status: 403 });

  const key = { messageId_userId_emoji: { messageId, userId: auth.userId, emoji } };
  const existing = await prisma.messageReaction.findUnique({ where: key });
  if (existing) await prisma.messageReaction.delete({ where: key });
  else await prisma.messageReaction.create({ data: { messageId, userId: auth.userId, emoji } });

  const rows = await prisma.messageReaction.findMany({ where: { messageId }, orderBy: { createdAt: 'asc' }, select: { emoji: true, userId: true } });
  const reactions = summarizeReactions(rows);
  emitToChannel(msg.channelId, 'channel-event', { channelId: msg.channelId, type: 'reactions-updated', payload: { messageId, reactions } });
  return NextResponse.json({ messageId, channelId: msg.channelId, reactions });
}
