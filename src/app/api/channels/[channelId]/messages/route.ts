import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { messageUserSelect } from '@/lib/publicUser';
import { levelFromXp, messageXp } from '@/lib/progression';
import { shardsForLevels } from '@/lib/shop';
import { getChannelAccess, summarizeReactions } from '@/lib/channelAccess';

const MAX_LEN = 4000;

const messageInclude = {
  user: { select: messageUserSelect },
  reactions: { select: { emoji: true, userId: true }, orderBy: { createdAt: 'asc' as const } },
};

type WithReactionRows<T> = T & { reactions: { emoji: string; userId: string }[] };

function shape<T extends object>(m: WithReactionRows<T>) {
  return { ...m, reactions: summarizeReactions(m.reactions) };
}

/** Last 100 messages of a channel, or up to 50 matches for `?q=` (members only). */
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

    const q = new URL(req.url).searchParams.get('q')?.trim().slice(0, 100);
    const messages = await prisma.message.findMany({
      where: q ? { channelId, content: { contains: q } } : { channelId },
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

    const { content, fileUrl } = await req.json();

    if (!content && !fileUrl) {
      return NextResponse.json({ error: 'Message content or file is required' }, { status: 400 });
    }
    if (typeof content === 'string' && content.length > MAX_LEN && !content.includes('data:image')) {
      return NextResponse.json({ error: `Messages are limited to ${MAX_LEN} characters` }, { status: 400 });
    }

    const message = await prisma.message.create({
      data: {
        content: content || '📎',
        fileUrl: fileUrl || null,
        userId: auth.userId,
        channelId,
      },
      include: messageInclude,
    });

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

    return NextResponse.json(shape(message));
  } catch (error) {
    console.error('Create message error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
