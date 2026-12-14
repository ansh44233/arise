import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import { inviteCodeFrom } from '@/lib/invite';
import { isUserOnline } from '@/lib/realtime';
import { InvitePage, type InvitePreview } from '@/components/invite/InviteCard';

export const dynamic = 'force-dynamic';

async function load(raw: string): Promise<InvitePreview | null> {
  const code = inviteCodeFrom(decodeURIComponent(raw));
  if (!code) return null;
  const server = await prisma.server.findUnique({
    where: { inviteCode: code },
    select: { id: true, name: true, imageUrl: true, members: { select: { userId: true }, take: 5000 } },
  }).catch(() => null);
  if (!server) return null;
  return { code, serverId: server.id, name: server.name, imageUrl: server.imageUrl?.startsWith('data:') ? null : server.imageUrl, members: server.members.length, online: server.members.reduce((n, m) => n + (isUserOnline(m.userId) ? 1 : 0), 0) };
}

/** Link previews (WhatsApp, Discord, X, iMessage) show the realm's name and a card image. */
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const preview = await load((await params).code);
  if (!preview) return { title: 'Invite not found · Bimzi', robots: { index: false } };
  const title = `Join ${preview.name} on Bimzi`;
  const description = `${preview.members.toLocaleString()} member${preview.members === 1 ? '' : 's'}. Chat, voice and Go Live together in Veyra.`;
  return {
    title,
    description,
    robots: { index: false },
    openGraph: { title, description, type: 'website', siteName: 'Bimzi' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const preview = await load(code);
  return <InvitePage code={inviteCodeFrom(decodeURIComponent(code)) || code} initial={preview} />;
}
