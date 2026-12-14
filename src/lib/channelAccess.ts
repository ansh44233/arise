import prisma from '@/lib/prisma';

export interface ChannelAccess {
  serverId: string;
  isMember: boolean;
  canManageMessages: boolean;
  /** Set while a moderator has timed this member out. */
  timeoutUntil: Date | null;
}

/** Membership and moderation rights of a user in the server that owns `channelId`, or null if the channel does not exist. */
export async function getChannelAccess(userId: string, channelId: string): Promise<ChannelAccess | null> {
  const channel = await prisma.channel.findUnique({
    where: { id: channelId },
    select: { serverId: true, server: { select: { ownerId: true } } },
  });
  if (!channel) return null;
  if (channel.server.ownerId === userId) return { serverId: channel.serverId, isMember: true, canManageMessages: true, timeoutUntil: null };
  const member = await prisma.serverMember.findUnique({
    where: { serverId_userId: { serverId: channel.serverId, userId } },
    select: { timeoutUntil: true, role: { select: { permissions: true } } },
  });
  const perms = (member?.role?.permissions || '').split(',');
  const until = member?.timeoutUntil && member.timeoutUntil.getTime() > Date.now() ? member.timeoutUntil : null;
  return {
    serverId: channel.serverId,
    isMember: Boolean(member),
    canManageMessages: perms.includes('ADMIN') || perms.includes('MANAGE_MESSAGES') || perms.includes('MODERATE_MEMBERS'),
    timeoutUntil: until,
  };
}

export interface ReactionSummary { emoji: string; userIds: string[] }

/** Groups reaction rows into one entry per emoji, in first-used order. */
export function summarizeReactions(rows: { emoji: string; userId: string }[]): ReactionSummary[] {
  const map = new Map<string, string[]>();
  for (const r of rows) {
    const list = map.get(r.emoji) || [];
    list.push(r.userId);
    map.set(r.emoji, list);
  }
  return [...map.entries()].map(([emoji, userIds]) => ({ emoji, userIds }));
}
