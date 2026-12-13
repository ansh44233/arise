import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';

// Never includes email: these users are other people.
const userSelect = {
  id: true,
  username: true,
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

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

// GET /api/friends - friends plus incoming and outgoing requests
export async function GET(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return unauthorized();

    const friendships = await prisma.friendship.findMany({
      where: { OR: [{ senderId: auth.userId }, { receiverId: auth.userId }] },
      include: { sender: { select: userSelect }, receiver: { select: userSelect } },
      orderBy: { createdAt: 'desc' },
    });

    const friends = friendships
      .filter((f) => f.status === 'ACCEPTED')
      .map((f) => ({ ...(f.senderId === auth.userId ? f.receiver : f.sender), friendshipId: f.id }));
    const pendingReceived = friendships.filter((f) => f.status === 'PENDING' && f.receiverId === auth.userId);
    const pendingSent = friendships.filter((f) => f.status === 'PENDING' && f.senderId === auth.userId);

    return NextResponse.json({ friends, pendingReceived, pendingSent });
  } catch (error) {
    console.error('Fetch friends error:', error);
    return NextResponse.json({ error: 'Could not load friends. If you just updated, run "npx prisma db push" on the server.' }, { status: 500 });
  }
}

/** Finds a user by exact username (case-insensitive, optional leading @) or exact email. */
async function findTarget(query: string) {
  const clean = query.trim().replace(/^@/, '');
  if (!clean) return null;
  if (clean.includes('@')) {
    const rows = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM User WHERE LOWER(email) = LOWER(${clean}) LIMIT 1`;
    if (rows.length) return prisma.user.findUnique({ where: { id: rows[0].id }, select: userSelect });
  }
  const exact = await prisma.user.findFirst({ where: { username: clean }, select: userSelect });
  if (exact) return exact;
  // SQLite has no case-insensitive mode in Prisma, so compare in SQL with LOWER().
  const rows = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM User WHERE LOWER(username) = LOWER(${clean}) LIMIT 1`;
  if (!rows.length) return null;
  return prisma.user.findUnique({ where: { id: rows[0].id }, select: userSelect });
}

// POST /api/friends - send a request by { username } or { userId }
export async function POST(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return unauthorized();

    const body = await req.json().catch(() => ({}));
    const username = typeof body.username === 'string' ? body.username : '';
    const userId = typeof body.userId === 'string' ? body.userId : '';
    if (!username.trim() && !userId) {
      return NextResponse.json({ error: 'Type a username to send a request.' }, { status: 400 });
    }

    const targetUser = userId
      ? await prisma.user.findUnique({ where: { id: userId }, select: userSelect })
      : await findTarget(username);
    if (!targetUser) {
      const shown = username.trim().replace(/^@/, '');
      return NextResponse.json({ error: `No one in Veyra is called "${shown}". Check the spelling, usernames are exact.` }, { status: 404 });
    }
    if (targetUser.id === auth.userId) {
      return NextResponse.json({ error: 'That is you. Send the request to someone else.' }, { status: 400 });
    }

    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { senderId: auth.userId, receiverId: targetUser.id },
          { senderId: targetUser.id, receiverId: auth.userId },
        ],
      },
    });

    if (existing) {
      if (existing.status === 'ACCEPTED') {
        return NextResponse.json({ error: `You and ${targetUser.username} are already friends.` }, { status: 409 });
      }
      // They already asked you: sending back means yes.
      if (existing.receiverId === auth.userId) {
        const friendship = await prisma.friendship.update({
          where: { id: existing.id },
          data: { status: 'ACCEPTED' },
          include: { sender: { select: userSelect }, receiver: { select: userSelect } },
        });
        return NextResponse.json({ success: true, accepted: true, friendship, targetUser });
      }
      return NextResponse.json({ error: `Your request to ${targetUser.username} is still waiting.` }, { status: 409 });
    }

    const friendship = await prisma.friendship.create({
      data: { senderId: auth.userId, receiverId: targetUser.id, status: 'PENDING' },
      include: { sender: { select: userSelect }, receiver: { select: userSelect } },
    });

    return NextResponse.json({ success: true, accepted: false, friendship, targetUser });
  } catch (error) {
    console.error('Send friend request error:', error);
    return NextResponse.json({ error: 'Could not send the request. If you just updated, run "npx prisma db push" on the server.' }, { status: 500 });
  }
}

// PUT /api/friends - { friendshipId, action: 'ACCEPT' | 'REJECT' }
// Only the receiver can accept. Either side can reject, which removes the request.
export async function PUT(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return unauthorized();

    const { friendshipId, action } = await req.json().catch(() => ({}));
    if (!friendshipId || (action !== 'ACCEPT' && action !== 'REJECT')) {
      return NextResponse.json({ error: 'Missing friendshipId or action' }, { status: 400 });
    }

    const friendship = await prisma.friendship.findUnique({ where: { id: friendshipId } });
    if (!friendship || (friendship.receiverId !== auth.userId && friendship.senderId !== auth.userId)) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    }
    const otherUserId = friendship.senderId === auth.userId ? friendship.receiverId : friendship.senderId;

    if (action === 'ACCEPT') {
      if (friendship.receiverId !== auth.userId || friendship.status !== 'PENDING') {
        return NextResponse.json({ error: 'Only the person who received the request can accept it.' }, { status: 403 });
      }
      const updated = await prisma.friendship.update({
        where: { id: friendshipId },
        data: { status: 'ACCEPTED' },
        include: { sender: { select: userSelect }, receiver: { select: userSelect } },
      });
      return NextResponse.json({ updated, otherUserId });
    }

    await prisma.friendship.delete({ where: { id: friendshipId } });
    return NextResponse.json({ success: true, otherUserId });
  } catch (error) {
    console.error('Update friendship error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE /api/friends?userId=... - remove a friend or cancel a request with that user
export async function DELETE(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return unauthorized();
    const otherUserId = new URL(req.url).searchParams.get('userId');
    if (!otherUserId) return NextResponse.json({ error: 'userId is required' }, { status: 400 });

    const { count } = await prisma.friendship.deleteMany({
      where: {
        OR: [
          { senderId: auth.userId, receiverId: otherUserId },
          { senderId: otherUserId, receiverId: auth.userId },
        ],
      },
    });
    if (!count) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ success: true, otherUserId });
  } catch (error) {
    console.error('Remove friend error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
