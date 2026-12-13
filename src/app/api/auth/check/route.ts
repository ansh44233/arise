import { NextResponse } from 'next/server';
import { cleanUsername, findUserByEmail, usernameTaken } from '@/lib/accountRules';
import { normalizeEmail } from '@/lib/emailCodes';

// GET /api/auth/check?username=...&email=... - live availability for the sign-up form
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const out: { username?: 'ok' | 'taken' | 'invalid'; email?: 'ok' | 'taken' | 'invalid' } = {};
  const rawName = params.get('username');
  if (rawName !== null) {
    const u = cleanUsername(rawName);
    out.username = !u ? 'invalid' : (await usernameTaken(u)) ? 'taken' : 'ok';
  }
  const rawEmail = params.get('email');
  if (rawEmail !== null) {
    const e = normalizeEmail(rawEmail);
    out.email = !e ? 'invalid' : (await findUserByEmail(e)) ? 'taken' : 'ok';
  }
  return NextResponse.json(out);
}
