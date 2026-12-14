import { beginSend, cleanNonce, priorSend } from '@/lib/sendOnce';
import { NextResponse } from 'next/server';
import { emitToUser } from '@/lib/realtime';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';

const userSelect = {
  id: true,
  username: true,
  email: true,
  avatarUrl: true,
  bannerUrl: true,
  about: true,
  badges: true,
  customStatus: true,
  pronouns: true,
  accentColor: true,
  className: true,
  displayName: true,
  profileFrame: true,
  xp: true,
};

// GET /api/dms?targetUserId=xxx - Get or create conversation & messages
export async function GET(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const targetUserId = searchParams.get('targetUserId');

    if (!targetUserId) {
      // List all active conversations for the user
      const conversations = await prisma.directConversation.findMany({
        where: {
          OR: [{ userOneId: auth.userId }, { userTwoId: auth.userId }],
        },
        include: {
          userOne: { select: userSelect },
          userTwo: { select: userSelect },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });
      return NextResponse.json(conversations);
    }

    // Get or create conversation with targetUserId
    let conversation = await prisma.directConversation.findFirst({
      where: {
        OR: [
          { userOneId: auth.userId, userTwoId: targetUserId },
          { userOneId: targetUserId, userTwoId: auth.userId },
        ],
      },
      include: {
        userOne: { select: userSelect },
        userTwo: { select: userSelect },
        messages: {
          include: {
            sender: { select: userSelect },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!conversation) {
      conversation = await prisma.directConversation.create({
        data: {
          userOneId: auth.userId,
          userTwoId: targetUserId,
        },
        include: {
          userOne: { select: userSelect },
          userTwo: { select: userSelect },
          messages: {
            include: {
              sender: { select: userSelect },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
    }

    return NextResponse.json(conversation);
  } catch (error) {
    console.error('Fetch DMs error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/dms - Send direct message
export async function POST(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { conversationId, content, fileUrl, nonce } = await req.json();
    const onceKey = cleanNonce(nonce) ? `${auth.userId}:${nonce}` : null;
    const earlier = await priorSend(onceKey);
    if (earlier) return NextResponse.json(earlier);
    if (!conversationId || (!content && !fileUrl)) {
      return NextResponse.json({ error: 'Missing conversationId, content or file' }, { status: 400 });
    }

    // Only the two people in a conversation can post in it.
    const conversation = await prisma.directConversation.findFirst({
      where: { id: String(conversationId), OR: [{ userOneId: auth.userId }, { userTwoId: auth.userId }] },
      select: { id: true, userOneId: true, userTwoId: true },
    });
    if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    if (typeof content === 'string' && content.length > 4000) {
      return NextResponse.json({ error: 'Messages are limited to 4000 characters' }, { status: 400 });
    }
    const safeFile = typeof fileUrl === 'string' && (fileUrl.startsWith('/api/files/') || fileUrl.startsWith('data:image/')) ? fileUrl : null;

    const send = beginSend(onceKey);
    if ('prior' in send) {
      const prior = await send.prior;
      return prior ? NextResponse.json(prior) : NextResponse.json({ error: 'Message not sent. Try again.' }, { status: 409 });
    }
    let message;
    try {
    message = await prisma.directMessage.create({
      data: {
        conversationId: conversation.id,
        senderId: auth.userId,
        content: typeof content === 'string' && content ? content : '📎',
        fileUrl: safeFile,
      },
      include: {
        sender: { select: userSelect },
      },
    });
    } catch (e) {
      send.finish(null);
      throw e;
    }
    send.finish(message);

    // Both people get it live, on every device they have open.
    for (const uid of new Set([conversation.userOneId, conversation.userTwoId])) emitToUser(uid, 'new-dm', { conversationId: conversation.id, message });
    return NextResponse.json(message);
  } catch (error) {
    console.error('Send DM error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
