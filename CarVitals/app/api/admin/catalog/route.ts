import { NextResponse } from 'next/server';
import type { InStatement } from '@libsql/client';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { inferPartCategory, inferServiceCategory } from '@/lib/catalog-helpers';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/** 後台管理：查詢全部維修項目與零件品項（含停用與工單使用次數統計） */
export const GET = withLoggedRoute(
  'ADMIN_LIST_CATALOG',
  async () => {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: '權限不足，僅系統管理者可存取' }, { status: 403 });
    }

    const db = getDb();
    const [svcRes, partRes] = await Promise.all([
      db.execute(`
        SELECT
          c.*,
          (SELECT COUNT(*) FROM maintenance_records r WHERE TRIM(r.title) = TRIM(c.service_name)) as usage_count
        FROM maintenance_service_catalog c
        ORDER BY c.is_active DESC, c.sort_order ASC, c.id ASC
      `),
      db.execute(`
        SELECT
          c.*,
          (SELECT COUNT(*) FROM maintenance_items i WHERE TRIM(i.item_name) = TRIM(c.part_name)) as usage_count
        FROM maintenance_part_catalog c
        ORDER BY c.is_active DESC, c.sort_order ASC, c.id ASC
      `),
    ]);

    return NextResponse.json({
      services: svcRes.rows,
      parts: partRes.rows,
    });
  } catch (error: any) {
    console.error('後台查詢維修目錄失敗:', error);
    return NextResponse.json({ error: error.message || '查詢失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'admin/catalog' }
);

/** 後台管理：新增維修項目／零件品項，或從歷史工單補匯缺漏項目 */
export const POST = withLoggedRoute(
  'ADMIN_CREATE_OR_SYNC_CATALOG',
  async (request: Request) => {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: '權限不足，僅系統管理者可操作' }, { status: 403 });
    }

    const body = await request.json();
    const db = getDb();

    // 動作：從歷史工單與零件細項同步補匯尚未收錄之項目
    if (body.action === 'sync_from_history') {
      const [histTitles, histParts, existingSvcs, existingParts] = await Promise.all([
        db.execute(
          "SELECT DISTINCT TRIM(title) as name FROM maintenance_records WHERE title IS NOT NULL AND TRIM(title) != '' AND LOWER(TRIM(title)) != 'test'"
        ),
        db.execute(`
          SELECT
            TRIM(item_name) as name,
            MAX(spec_detail) as spec_detail,
            MAX(lifespan_date) as lifespan_date,
            MAX(lifespan_mileage) as lifespan_mileage,
            MAX(unit_price) as unit_price
          FROM maintenance_items
          WHERE item_name IS NOT NULL AND TRIM(item_name) != ''
          GROUP BY TRIM(item_name)
        `),
        db.execute('SELECT service_name FROM maintenance_service_catalog'),
        db.execute('SELECT part_name FROM maintenance_part_catalog'),
      ]);

      const svcSet = new Set(existingSvcs.rows.map((r) => String(r.service_name).trim()));
      const partSet = new Set(existingParts.rows.map((r) => String(r.part_name).trim()));

      const stmts: InStatement[] = [];
      let addedServices = 0;
      let addedParts = 0;

      for (const r of histTitles.rows) {
        const name = String(r.name || '').trim();
        if (!name || name.startsWith('E2E') || svcSet.has(name)) continue;
        svcSet.add(name);
        addedServices++;
        stmts.push({
          sql: 'INSERT OR IGNORE INTO maintenance_service_catalog (service_name, category, default_notes, is_active, sort_order) VALUES (?, ?, ?, 1, 100)',
          args: [name, inferServiceCategory(name), ''],
        });
      }

      for (const r of histParts.rows) {
        const name = String(r.name || '').trim();
        if (!name || name.startsWith('E2E') || partSet.has(name)) continue;
        partSet.add(name);
        addedParts++;
        stmts.push({
          sql: `INSERT OR IGNORE INTO maintenance_part_catalog (
            part_name, category, default_spec, default_lifespan_date, default_lifespan_mileage, default_unit_price, is_active, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, 1, 100)`,
          args: [
            name,
            inferPartCategory(name),
            r.spec_detail ? String(r.spec_detail).trim() : '',
            r.lifespan_date ? String(r.lifespan_date).trim() : '',
            Number(r.lifespan_mileage) || 0,
            Number(r.unit_price) || 0,
          ],
        });
      }

      if (stmts.length > 0) {
        await db.batch(stmts, 'write');
      }

      return NextResponse.json({
        success: true,
        addedServices,
        addedParts,
        message: `同步完成：補匯 ${addedServices} 項維修項目、${addedParts} 項零件品項`,
      });
    }

    const kind = body.kind;
    if (kind === 'service') {
      const serviceName = body.service_name ? String(body.service_name).trim() : '';
      if (!serviceName) {
        return NextResponse.json({ error: '維修項目名稱為必填' }, { status: 400 });
      }
      const dup = await db.execute({
        sql: 'SELECT id FROM maintenance_service_catalog WHERE TRIM(service_name) = ? LIMIT 1',
        args: [serviceName],
      });
      if (dup.rows.length > 0) {
        return NextResponse.json({ error: `維修項目「${serviceName}」已存在` }, { status: 409 });
      }

      const category = body.category ? String(body.category).trim() : '定期保養';
      const vehicleType = body.vehicle_type ? String(body.vehicle_type).trim() : 'all';
      const defaultNotes = body.default_notes ? String(body.default_notes).trim() : '';
      const sortOrder = body.sort_order !== undefined && body.sort_order !== '' ? Number(body.sort_order) || 100 : 100;
      const isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;

      const insertRes = await db.execute({
        sql: `INSERT INTO maintenance_service_catalog (service_name, category, vehicle_type, default_notes, is_active, sort_order)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [serviceName, category, vehicleType, defaultNotes, isActive, sortOrder],
      });

      return NextResponse.json({
        success: true,
        id: Number(insertRes.lastInsertRowid || 0),
        message: '維修項目建立成功',
      });
    }

    if (kind === 'part') {
      const partName = body.part_name ? String(body.part_name).trim() : '';
      if (!partName) {
        return NextResponse.json({ error: '零件品項名稱為必填' }, { status: 400 });
      }
      const dup = await db.execute({
        sql: 'SELECT id FROM maintenance_part_catalog WHERE TRIM(part_name) = ? LIMIT 1',
        args: [partName],
      });
      if (dup.rows.length > 0) {
        return NextResponse.json({ error: `零件品項「${partName}」已存在` }, { status: 409 });
      }

      const category = body.category ? String(body.category).trim() : '油品耗材';
      const vehicleType = body.vehicle_type ? String(body.vehicle_type).trim() : 'all';
      const defaultSpec = body.default_spec ? String(body.default_spec).trim() : '';
      const defaultLifespanDate = body.default_lifespan_date ? String(body.default_lifespan_date).trim() : '';
      const defaultLifespanMileage = Number(body.default_lifespan_mileage) || 0;
      const defaultUnitPrice = Number(body.default_unit_price) || 0;
      const sortOrder = body.sort_order !== undefined && body.sort_order !== '' ? Number(body.sort_order) || 100 : 100;
      const isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;

      const insertRes = await db.execute({
        sql: `INSERT INTO maintenance_part_catalog (
          part_name, category, vehicle_type, default_spec, default_lifespan_date, default_lifespan_mileage, default_unit_price, is_active, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          partName,
          category,
          vehicleType,
          defaultSpec,
          defaultLifespanDate,
          defaultLifespanMileage,
          defaultUnitPrice,
          isActive,
          sortOrder,
        ],
      });

      return NextResponse.json({
        success: true,
        id: Number(insertRes.lastInsertRowid || 0),
        message: '零件品項建立成功',
      });
    }

    return NextResponse.json({ error: '缺少有效的目錄類型 (service / part)' }, { status: 400 });
  } catch (error: any) {
    console.error('新增維修目錄項目失敗:', error);
    return NextResponse.json({ error: error.message || '新增失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'admin/catalog' }
);
