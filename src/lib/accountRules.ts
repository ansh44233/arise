import prisma from '@/lib/prisma';

export { PASSWORD_MIN, cleanUsername, passwordProblem } from '@/lib/accountValidation';

export async function usernameTaken(username: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM User WHERE LOWER(username) = LOWER(${username}) LIMIT 1`;
  return rows.length > 0;
}

export async function findUserByEmail(email: string) {
  const rows = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM User WHERE LOWER(email) = LOWER(${email}) LIMIT 1`;
  return rows.length ? prisma.user.findUnique({ where: { id: rows[0].id } }) : null;
}

/** Login accepts an email or a username. */
export async function findUserByLogin(login: string) {
  const clean = login.trim();
  if (clean.includes('@') && !clean.startsWith('@')) return findUserByEmail(clean);
  const name = clean.replace(/^@/, '');
  const rows = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM User WHERE LOWER(username) = LOWER(${name}) LIMIT 1`;
  return rows.length ? prisma.user.findUnique({ where: { id: rows[0].id } }) : null;
}

/** Fields the browser keeps about the signed-in user. */
export function sessionUser(u: {
  id: string; email: string; username: string; avatarUrl: string | null; bannerUrl: string | null;
  about: string | null; className: string | null; xp: number; displayName: string | null;
}) {
  return {
    id: u.id, email: u.email, username: u.username, avatarUrl: u.avatarUrl, bannerUrl: u.bannerUrl,
    about: u.about, className: u.className, xp: u.xp, displayName: u.displayName,
  };
}
