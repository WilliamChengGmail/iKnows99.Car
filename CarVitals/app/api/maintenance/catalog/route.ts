import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/** 取得系統啟用中之維修項目與零件品項主檔（供所有已登入車主建單選用） */
export const GET = withLoggedRoute(
  'MAINTENANCE_CATALOG_LIST',
  async () => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const db = getDb();
    const [svcRes, partRes] = await Promise.all([
      db.execute(
        `SELECT id, service_name, category, COALESCE(vehicle_type, 'all') as vehicle_type, default_notes, sort_order
         FROM maintenance_service_catalog
         WHERE is_active = 1
         ORDER BY sort_order ASC, id ASC`
      ),
      db.execute(
        `SELECT id, part_name, category, COALESCE(vehicle_type, 'all') as vehicle_type, default_spec, default_lifespan_date, default_lifespan_mileage, default_unit_price, sort_order
         FROM maintenance_part_catalog
         WHERE is_active = 1
         ORDER BY sort_order ASC, id ASC`
      ),
    ]);

    return NextResponse.json({
      services: svcRes.rows,
      parts: partRes.rows,
    });
  } catch (error: any) {
    console.error('查詢維修目錄失敗:', error);
    return NextResponse.json({ error: error.message || '查詢失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'maintenance/catalog' }
);
