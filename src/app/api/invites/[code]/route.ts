import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { inviteCodeFrom } from '@/lib/invite';
import { isUserOnline } from '@/lib/realtime';

/** Public preview of an invite: what the card shows before someone joins. No private data. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = inviteCodeFrom((await params).code);
  if (!code) return NextResponse.json({ error: 'That invite is not valid.' }, { status: 404 });
  const server = await prisma.server.findUnique({
    where: { inviteCode: code },
    select: { id: true, name: true, imageUrl: true, createdAt: true, members: { select: { userId: true }, take: 5000 } },
  });
  if (!server) return NextResponse.json({ error: 'This invite has expired or the realm is gone.' }, { status: 404 });
  const online = server.members.reduce((n, m) => n + (isUserOnline(m.userId) ? 1 : 0), 0);
  return NextResponse.json(
    { code, serverId: server.id, name: server.name, imageUrl: server.imageUrl, members: server.members.length, online },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
