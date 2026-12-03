import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export const GET = withLoggedRoute(
  'SYSTEM_HEALTH_CHECK',
  async () => {
    const db = getDb();
    const result = await db.execute("SELECT datetime('now') as now, COUNT(*) as count FROM vehicles");
    return NextResponse.json({
      status: 'ok',
      timestamp: result.rows[0].now,
      vehicleCount: Number(result.rows[0].count),
    });
  },
  { source: 'system', target: 'health' }
);
