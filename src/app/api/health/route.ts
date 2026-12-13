import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// GET /api/health - is the app up and is the database schema current?
// "schema": false means someone forgot "npx prisma db push" after an update.
export async function GET() {
  let db = false;
  let schema = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    db = true;
    // Columns added by recent updates. Selecting them fails if the schema is old.
    await prisma.user.findFirst({ select: { id: true, displayName: true, profileFrame: true, bannerPreset: true } });
    schema = true;
  } catch { /* reported below */ }
  const ok = db && schema;
  return NextResponse.json({ ok, db, schema }, { status: ok ? 200 : 503 });
}
