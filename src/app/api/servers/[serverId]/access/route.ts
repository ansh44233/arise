import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import { getServerAccess } from '@/lib/serverAccess';

/** What the signed-in user may do in this realm, so the app shows only the tools that will work. */
export async function GET(req: Request, { params }: { params: Promise<{ serverId: string }> }) {
  const user = getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { serverId } = await params;
  const access = await getServerAccess(user.userId, serverId);
  if (!access || !access.isMember) return NextResponse.json({ error: 'Realm not found' }, { status: 404 });
  return NextResponse.json(access);
}
