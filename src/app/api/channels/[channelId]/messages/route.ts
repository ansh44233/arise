import { beginSend, cleanNonce, priorSend } from '@/lib/sendOnce';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { messageUserSelect } from '@/lib/publicUser';
import { levelFromXp, messageXp } from '@/lib/progression';
import { shardsForLevels } from '@/lib/shop';
import { getChannelAccess, summarizeReactions } from '@/lib/channelAccess';
import { shortWait, slowmodeWait } from '@/lib/chatRules';
import { emitToChannel } from '@/lib/realtime';

const MAX_LEN = 4000;

const messageInclude = {
  user: { select: messageUserSelect },
  reactions: { select: { emoji: true, userId: true }, orderBy: { createdAt: 'asc' as const } },
  replyTo: { select: { id: true, content: true, fileUrl: true, user: { select: { id: true, username: true, displayName: true } } } },
  _count: { select: { threadReplies: true } },
};

type Shapeable = { reactions: { emoji: string; userId: string }[]; _count: { threadReplies: number } };

function shape<T extends Shapeable>(m: T) {
  const { _count, ...rest } = m;
  return { ...rest, reactions: summarizeReactions(m.reactions), threadCount: _count.threadReplies };
}

/**
 * Last 100 messages of a channel (thread replies left out), up to 50 matches for `?q=`,
 * or `?thread=<messageId>`: that message and its thread replies (members only).
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ channelId: string }> }
) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { channelId } = await params;
    const access = await getChannelAccess(auth.userId, channelId);
    if (!access) return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    if (!access.isMember) return NextResponse.json({ error: 'Not a member of this server' }, { status: 403 });

    const search = new URL(req.url).searchParams;
    const threadId = search.get('thread');
    if (threadId) {
      const parent = await prisma.message.findFirst({ where: { id: threadId, channelId, threadParentId: null }, include: messageInclude });
      if (!parent) return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
      const replies = await prisma.message.findMany({
        where: { threadParentId: threadId },
        include: messageInclude,
        orderBy: { createdAt: 'asc' },
        take: 200,
      });
      return NextResponse.json({ parent: shape(parent), replies: replies.map(shape) });
    }
    const q = search.get('q')?.trim().slice(0, 100);
    const messages = await prisma.message.findMany({
      where: q ? { channelId, content: { contains: q } } : { channelId, threadParentId: null },
      include: messageInclude,
      orderBy: { createdAt: 'desc' },
      take: q ? 50 : 100,
    });
    const shaped = messages.map(shape);
    return NextResponse.json(q ? shaped : shaped.reverse());
  } catch (error) {
    console.error('Fetch messages error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ channelId: string }> }
) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { channelId } = await params;
    const access = await getChannelAccess(auth.userId, channelId);
    if (!access) return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    if (!access.isMember) return NextResponse.json({ error: 'Not a member of this server' }, { status: 403 });

    if (access.timeoutUntil) {
      const left = Math.ceil((access.timeoutUntil.getTime() - Date.now()) / 1000);
      return NextResponse.json({ error: `You are timed out in this realm for ${shortWait(left)} more.` }, { status: 403 });
    }

    const { content, fileUrl, replyToId, threadParentId, nonce } = await req.json();
    // Same nonce again (double press, retry after a lost answer): hand back the message already saved.
    const onceKey = cleanNonce(nonce) ? `${auth.userId}:${nonce}` : null;
    const earlier = await priorSend(onceKey);
    if (earlier) return NextResponse.json(earlier);

    // Slow mode: members wait between messages; moderators are exempt.
    if (!access.canManageMessages) {
      const channel = await prisma.channel.findUnique({ where: { id: channelId }, select: { slowmodeSec: true } });
      if (channel && channel.slowmodeSec > 0) {
        const last = await prisma.message.findFirst({
          where: { channelId, userId: auth.userId },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        });
        const wait = slowmodeWait(last?.createdAt ?? null, channel.slowmodeSec, new Date());
        if (wait > 0) {
          return NextResponse.json({ error: `Slow mode is on. You can send again in ${shortWait(wait)}.`, retryAfter: wait }, { status: 429 });
        }
      }
    }

    // Replies and threads must point at a message in this same channel. A thread lives under a top-level message.
    let replyId: string | null = null;
    if (typeof replyToId === 'string' && replyToId) {
      const target = await prisma.message.findFirst({ where: { id: replyToId, channelId }, select: { id: true } });
      if (!target) return NextResponse.json({ error: 'The message you replied to is gone.' }, { status: 400 });
      replyId = target.id;
    }
    let threadId: string | null = null;
    if (typeof threadParentId === 'string' && threadParentId) {
      const parent = await prisma.message.findFirst({ where: { id: threadParentId, channelId, threadParentId: null }, select: { id: true } });
      if (!parent) return NextResponse.json({ error: 'That thread is gone.' }, { status: 400 });
      threadId = parent.id;
    }

    if (!content && !fileUrl) {
      return NextResponse.json({ error: 'Message content or file is required' }, { status: 400 });
    }
    if (typeof content === 'string' && content.length > MAX_LEN && !content.includes('data:image')) {
      return NextResponse.json({ error: `Messages are limited to ${MAX_LEN} characters` }, { status: 400 });
    }

    const send = beginSend(onceKey);
    if ('prior' in send) {
      const prior = await send.prior;
      return prior ? NextResponse.json(prior) : NextResponse.json({ error: 'Message not sent. Try again.' }, { status: 409 });
    }
    let message;
    try {
    message = await prisma.message.create({
      data: {
        content: content || '📎',
        fileUrl: typeof fileUrl === 'string' && (fileUrl.startsWith('/api/files/') || fileUrl.startsWith('data:image/')) ? fileUrl : null,
        userId: auth.userId,
        channelId,
        replyToId: replyId,
        threadParentId: threadId,
      },
      include: messageInclude,
    });
    } catch (e) {
      send.finish(null);
      throw e;
    }

    // Award chat XP. Failure here must never block the message itself.
    try {
      const xp = messageXp(content || '', { xpToday: auth.user.xpToday, xpDay: auth.user.xpDay, lastXpAt: auth.user.lastXpAt }, new Date());
      if (xp.gain > 0) {
        const updated = await prisma.user.update({
          where: { id: auth.userId },
          data: { xp: { increment: xp.gain }, xpToday: xp.xpToday, xpDay: xp.xpDay, lastXpAt: xp.lastXpAt },
          select: { xp: true },
        });
        message.user.xp = updated.xp;
        // Each new level pays out Shards for the shop.
        const reward = shardsForLevels(levelFromXp(updated.xp - xp.gain), levelFromXp(updated.xp));
        if (reward > 0) await prisma.user.update({ where: { id: auth.userId }, data: { shards: { increment: reward } } });
      }
    } catch (e) {
      console.error('XP award skipped:', e);
    }

    const out = shape(message);
    send.finish(out);
    emitToChannel(channelId, 'new-message', out);
    return NextResponse.json(out);
  } catch (error) {
    console.error('Create message error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
