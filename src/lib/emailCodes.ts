import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import prisma from '@/lib/prisma';
export { normalizeEmail } from '@/lib/accountValidation';

export type CodePurpose = 'SIGNUP' | 'RESET';

export const CODE_TTL_MS = 10 * 60 * 1000;
export const RESEND_AFTER_MS = 60 * 1000;
export const MAX_SENDS_PER_HOUR = 5;
export const MAX_ATTEMPTS = 5;

const SECRET = process.env.JWT_SECRET || 'arise-secret-fresh-reset-2026';

export function hashCode(email: string, purpose: CodePurpose, code: string): string {
  return createHmac('sha256', SECRET).update(`${purpose}:${email}:${code}`).digest('hex');
}

export function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Seconds to wait before another code may be sent, or 0. Limits: one per minute, five per hour. */
export async function sendCooldown(email: string, purpose: CodePurpose, now = Date.now()): Promise<number> {
  const recent = await prisma.emailCode.findMany({
    where: { email, purpose, createdAt: { gt: new Date(now - 60 * 60 * 1000) } },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });
  if (recent.length >= MAX_SENDS_PER_HOUR) {
    const oldest = recent[recent.length - 1].createdAt.getTime();
    return Math.ceil((oldest + 60 * 60 * 1000 - now) / 1000);
  }
  if (recent.length && now - recent[0].createdAt.getTime() < RESEND_AFTER_MS) {
    return Math.ceil((recent[0].createdAt.getTime() + RESEND_AFTER_MS - now) / 1000);
  }
  return 0;
}

/** Stores a new code (older unused codes for the same email and purpose stop working). Returns the plain code. */
export async function issueCode(email: string, purpose: CodePurpose, payload?: string): Promise<string> {
  const code = newCode();
  await prisma.emailCode.updateMany({ where: { email, purpose }, data: { expiresAt: new Date(0) } });
  await prisma.emailCode.create({
    data: { email, purpose, codeHash: hashCode(email, purpose, code), payload, expiresAt: new Date(Date.now() + CODE_TTL_MS) },
  });
  // Housekeeping: drop rows older than a day.
  await prisma.emailCode.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
  return code;
}

export type CheckResult =
  | { ok: true; payload: string | null }
  | { ok: false; error: string };

/** Checks a code. A right code is used up; five wrong tries burn it. */
export async function checkCode(email: string, purpose: CodePurpose, code: unknown): Promise<CheckResult> {
  const clean = typeof code === 'string' ? code.replace(/\D/g, '') : '';
  if (clean.length !== 6) return { ok: false, error: 'Enter the 6-digit code from the email.' };
  const row = await prisma.emailCode.findFirst({
    where: { email, purpose, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });
  if (!row) return { ok: false, error: 'This code has expired. Ask for a new one.' };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, error: 'Too many wrong tries. Ask for a new code.' };
  const a = Buffer.from(row.codeHash, 'hex');
  const b = Buffer.from(hashCode(email, purpose, clean), 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await prisma.emailCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
    const left = MAX_ATTEMPTS - row.attempts - 1;
    return { ok: false, error: left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong tries. Ask for a new code.' };
  }
  await prisma.emailCode.update({ where: { id: row.id }, data: { expiresAt: new Date(0) } });
  return { ok: true, payload: row.payload };
}
