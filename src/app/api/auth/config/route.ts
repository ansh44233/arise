import { NextResponse } from 'next/server';
import { mailEnabled } from '@/lib/mailer';
import { PASSWORD_MIN } from '@/lib/accountRules';

export const dynamic = 'force-dynamic';

// GET /api/auth/config - what the sign-in screens should offer
export async function GET() {
  return NextResponse.json({ emailCodes: mailEnabled(), passwordMin: PASSWORD_MIN });
}
