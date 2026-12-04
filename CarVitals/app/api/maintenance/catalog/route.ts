import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { fetchServicePresetMap } from '@/lib/catalog-server';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/** 取得系統啟用中之維修項目與零件品項主檔（含預設套餐搭配與雙語名稱，供已登入車主建單選用） */
export const GET = withLoggedRoute(
  'MAINTENANCE_CATALOG_LIST',
  async () => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const db = getDb();
    const [svcRes, partRes, catRes, presetMap] = await Promise.all([
      db.execute(
        `SELECT id, service_name, COALESCE(service_name_en, '') as service_name_en,
                category, COALESCE(vehicle_type, 'all') as vehicle_type,
                COALESCE(default_notes, '') as default_notes,
                COALESCE(default_notes_en, '') as default_notes_en,
                sort_order
         FROM maintenance_service_catalog
         WHERE is_active = 1
         ORDER BY sort_order ASC, id ASC`
      ),
      db.execute(
        `SELECT id, part_name, COALESCE(part_name_en, '') as part_name_en,
                category, COALESCE(vehicle_type, 'all') as vehicle_type,
                COALESCE(default_spec, '') as default_spec,
                COALESCE(default_spec_en, '') as default_spec_en,
                COALESCE(default_lifespan_date, '') as default_lifespan_date,
                COALESCE(default_lifespan_mileage, 0) as default_lifespan_mileage,
                COALESCE(default_unit_price, 0) as default_unit_price,
                sort_order
         FROM maintenance_part_catalog
         WHERE is_active = 1
         ORDER BY sort_order ASC, id ASC`
      ),
      db.execute(
        `SELECT
           c.id,
           c.category_name,
           COALESCE(c.category_name_en, '') as category_name_en,
           c.sort_order,
           (
             (SELECT COUNT(*) FROM maintenance_service_catalog s WHERE TRIM(s.category) = TRIM(c.category_name)) +
             (SELECT COUNT(*) FROM maintenance_records r WHERE TRIM(r.category) = TRIM(c.category_name))
           ) as usage_count
         FROM maintenance_service_categories c
         WHERE c.is_active = 1
         ORDER BY
           CASE WHEN TRIM(c.category_name) = '其他維修' THEN 1 ELSE 0 END ASC,
           usage_count DESC,
           c.sort_order ASC,
           c.id ASC`
      ),
      fetchServicePresetMap(db, true),
    ]);

    const services = (svcRes.rows as any[]).map((s) => ({
      ...s,
      preset_parts: presetMap.get(Number(s.id)) || [],
    }));

    return NextResponse.json({
      services,
      parts: partRes.rows,
      categories: catRes.rows,
    });
  } catch (error: any) {
    console.error('查詢維修目錄失敗:', error);
    return NextResponse.json({ error: error.message || '查詢失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'maintenance/catalog' }
);
