import { NextResponse } from 'next/server';
import { comparePassword, signToken } from '@/lib/auth';
import { findUserByLogin, sessionUser } from '@/lib/accountRules';

// Simple in-memory brake on password guessing: 10 failures per login name per 15 minutes.
const failures = (globalThis as unknown as { loginFailures?: Map<string, number[]> }).loginFailures || new Map<string, number[]>();
(globalThis as unknown as { loginFailures?: Map<string, number[]> }).loginFailures = failures;
const WINDOW_MS = 15 * 60 * 1000;

// POST /api/auth/login - { login (email or username), password }; also accepts { email, password }
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const login = typeof body.login === 'string' ? body.login : typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!login.trim() || !password) return NextResponse.json({ error: 'Enter your email or username and your password.' }, { status: 400 });

    const key = login.trim().toLowerCase();
    const now = Date.now();
    const recent = (failures.get(key) || []).filter(t => now - t < WINDOW_MS);
    if (recent.length >= 10) {
      return NextResponse.json({ error: 'Too many wrong tries. Wait 15 minutes or reset your password.' }, { status: 429 });
    }

    const user = await findUserByLogin(login);
    if (!user || !(await comparePassword(password, user.password))) {
      failures.set(key, [...recent, now]);
      return NextResponse.json({ error: 'That email/username or password is not right.' }, { status: 401 });
    }
    failures.delete(key);

    const token = signToken({ userId: user.id, username: user.username });
    return NextResponse.json({ token, user: sessionUser(user) });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
  }
}
