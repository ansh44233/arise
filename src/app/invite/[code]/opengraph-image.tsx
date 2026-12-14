import { ImageResponse } from 'next/og';
import prisma from '@/lib/prisma';
import { inviteCodeFrom } from '@/lib/invite';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Bimzi realm invite';

/** The picture chat apps show under a pasted invite link. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const code = inviteCodeFrom(decodeURIComponent((await params).code));
  const server = code
    ? await prisma.server.findUnique({ where: { inviteCode: code }, select: { name: true, _count: { select: { members: true } } } }).catch(() => null)
    : null;
  const name = server?.name || 'Invite not found';
  const members = server?._count.members ?? 0;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '72px 88px', background: 'linear-gradient(150deg, #0a0d1f 0%, #171d3d 60%, #2a2160 100%)', color: '#eceffd' }}>
        <div style={{ display: 'flex', fontSize: 34, color: '#d9b56a', letterSpacing: 2 }}>BIMZI</div>
        <div style={{ display: 'flex', marginTop: 48, fontSize: 36, color: '#a3abd6' }}>{server ? 'You have been invited to join' : 'This link does not work'}</div>
        <div style={{ display: 'flex', marginTop: 12, fontSize: 84, fontWeight: 800, lineHeight: 1.05 }}>{name.slice(0, 40)}</div>
        {server && (
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 36, fontSize: 34, color: '#a3abd6' }}>
            <div style={{ width: 18, height: 18, borderRadius: 9, background: '#3ddc97', marginRight: 14 }} />
            {`${members.toLocaleString()} member${members === 1 ? '' : 's'}`}
          </div>
        )}
      </div>
    ),
    size,
  );
}
