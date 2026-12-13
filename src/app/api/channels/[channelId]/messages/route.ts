import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getUserFromRequest, getAuthenticatedUser } from '@/lib/auth';
import { messageUserSelect } from '@/lib/publicUser';
import { messageXp } from '@/lib/progression';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ channelId: string }> }
) {
  try {
    const { channelId } = await params;
    const messages = await prisma.message.findMany({
      where: { channelId },
      include: {
        user: { select: messageUserSelect },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return NextResponse.json(messages.reverse());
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
    const { content, fileUrl } = await req.json();

    if (!content && !fileUrl) {
      return NextResponse.json({ error: 'Message content or file is required' }, { status: 400 });
    }

    const message = await prisma.message.create({
      data: {
        content: content || '📎',
        fileUrl: fileUrl || null,
        userId: auth.userId,
        channelId,
      },
      include: {
        user: { select: messageUserSelect },
      },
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
      }
    } catch (e) {
      console.error('XP award skipped:', e);
    }

    return NextResponse.json(message);
  } catch (error) {
    console.error('Create message error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

