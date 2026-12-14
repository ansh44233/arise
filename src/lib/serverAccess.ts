import prisma from '@/lib/prisma';

export interface ServerAccess {
  isOwner: boolean;
  isMember: boolean;
  canManageChannels: boolean;
  canManageServer: boolean;
  /** Kick, ban and time out members (owner, ADMIN or MODERATE_MEMBERS). */
  canModerate: boolean;
}

/** What `userId` may do in `serverId`, or null when the server does not exist. */
export async function getServerAccess(userId: string, serverId: string): Promise<ServerAccess | null> {
  const server = await prisma.server.findUnique({ where: { id: serverId }, select: { ownerId: true } });
  if (!server) return null;
  if (server.ownerId === userId) {
    return { isOwner: true, isMember: true, canManageChannels: true, canManageServer: true, canModerate: true };
  }
  const member = await prisma.serverMember.findUnique({
    where: { serverId_userId: { serverId, userId } },
    select: { role: { select: { permissions: true } } },
  });
  const perms = (member?.role?.permissions || '').split(',');
  const admin = perms.includes('ADMIN');
  return {
    isOwner: false,
    isMember: Boolean(member),
    canManageChannels: admin || perms.includes('MANAGE_CHANNELS'),
    canManageServer: admin,
    canModerate: admin || perms.includes('MODERATE_MEMBERS'),
  };
}

/** Lowercase, dash-separated channel name like Discord: "Raid Plans!" becomes "raid-plans". */
export function cleanChannelName(raw: unknown, type: 'TEXT' | 'VOICE'): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/^#/, '');
  const name = type === 'TEXT'
    ? trimmed.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_\-ऀ-ॿ]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '')
    : trimmed.replace(/\s+/g, ' ');
  if (!name || name.length > 40) return null;
  return name;
}

/** Trimmed server name of 2 to 48 characters, or null. */
export function cleanServerName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/\s+/g, ' ');
  return name.length >= 2 && name.length <= 48 ? name : null;
}

/** Random 8 character invite code without look-alike characters. */
export function newInviteCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 8; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
