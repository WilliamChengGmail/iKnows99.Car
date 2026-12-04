import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { replaceServicePresetParts } from '@/lib/catalog-server';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/** 後台管理：修改維修項目或零件品項主檔 */
export const PUT = withLoggedRoute(
  'ADMIN_UPDATE_CATALOG',
  async (
    request: Request,
    { params }: { params: { id: string } }
  ) => {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: '權限不足' }, { status: 403 });
    }

    const itemId = Number(params.id);
    if (!itemId || Number.isNaN(itemId)) {
      return NextResponse.json({ error: '無效的項目編號' }, { status: 400 });
    }

    const body = await request.json();
    const kind = body.kind;
    const db = getDb();

    if (kind === 'service') {
      const existing = await db.execute({
        sql: 'SELECT * FROM maintenance_service_catalog WHERE id = ? LIMIT 1',
        args: [itemId],
      });
      if (existing.rows.length === 0) {
        return NextResponse.json({ error: '找不到此維修項目' }, { status: 404 });
      }
      const cur = existing.rows[0];
      const nextName = body.service_name !== undefined ? String(body.service_name).trim() : String(cur.service_name);
      if (!nextName) {
        return NextResponse.json({ error: '維修項目名稱不可為空' }, { status: 400 });
      }
      if (nextName !== String(cur.service_name)) {
        const dup = await db.execute({
          sql: 'SELECT id FROM maintenance_service_catalog WHERE TRIM(service_name) = ? AND id != ? LIMIT 1',
          args: [nextName, itemId],
        });
        if (dup.rows.length > 0) {
          return NextResponse.json({ error: `維修項目「${nextName}」已存在` }, { status: 409 });
        }
      }

      await db.execute({
        sql: `
          UPDATE maintenance_service_catalog SET
            service_name = ?,
            service_name_en = ?,
            category = ?,
            vehicle_type = ?,
            default_notes = ?,
            default_notes_en = ?,
            is_active = ?,
            sort_order = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        args: [
          nextName,
          body.service_name_en !== undefined ? String(body.service_name_en).trim() : String(cur.service_name_en || ''),
          body.category !== undefined ? String(body.category).trim() : String(cur.category || '定期保養'),
          body.vehicle_type !== undefined ? String(body.vehicle_type).trim() : String(cur.vehicle_type || 'all'),
          body.default_notes !== undefined ? String(body.default_notes).trim() : String(cur.default_notes || ''),
          body.default_notes_en !== undefined ? String(body.default_notes_en).trim() : String(cur.default_notes_en || ''),
          body.is_active !== undefined ? (body.is_active ? 1 : 0) : Number(cur.is_active),
          body.sort_order !== undefined && body.sort_order !== '' ? Number(body.sort_order) || 100 : Number(cur.sort_order || 100),
          itemId,
        ],
      });

      if (Array.isArray(body.preset_parts)) {
        await replaceServicePresetParts(db, itemId, body.preset_parts);
      }

      return NextResponse.json({ success: true, message: '維修項目已更新' });
    }

    if (kind === 'part') {
      const existing = await db.execute({
        sql: 'SELECT * FROM maintenance_part_catalog WHERE id = ? LIMIT 1',
        args: [itemId],
      });
      if (existing.rows.length === 0) {
        return NextResponse.json({ error: '找不到此零件品項' }, { status: 404 });
      }
      const cur = existing.rows[0];
      const nextName = body.part_name !== undefined ? String(body.part_name).trim() : String(cur.part_name);
      if (!nextName) {
        return NextResponse.json({ error: '零件品項名稱不可為空' }, { status: 400 });
      }
      if (nextName !== String(cur.part_name)) {
        const dup = await db.execute({
          sql: 'SELECT id FROM maintenance_part_catalog WHERE TRIM(part_name) = ? AND id != ? LIMIT 1',
          args: [nextName, itemId],
        });
        if (dup.rows.length > 0) {
          return NextResponse.json({ error: `零件品項「${nextName}」已存在` }, { status: 409 });
        }
      }

      await db.execute({
        sql: `
          UPDATE maintenance_part_catalog SET
            part_name = ?,
            part_name_en = ?,
            category = ?,
            vehicle_type = ?,
            default_spec = ?,
            default_spec_en = ?,
            default_lifespan_date = ?,
            default_lifespan_mileage = ?,
            default_unit_price = ?,
            is_active = ?,
            sort_order = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        args: [
          nextName,
          body.part_name_en !== undefined ? String(body.part_name_en).trim() : String(cur.part_name_en || ''),
          body.category !== undefined ? String(body.category).trim() : String(cur.category || '油品耗材'),
          body.vehicle_type !== undefined ? String(body.vehicle_type).trim() : String(cur.vehicle_type || 'all'),
          body.default_spec !== undefined ? String(body.default_spec).trim() : String(cur.default_spec || ''),
          body.default_spec_en !== undefined ? String(body.default_spec_en).trim() : String(cur.default_spec_en || ''),
          body.default_lifespan_date !== undefined ? String(body.default_lifespan_date).trim() : String(cur.default_lifespan_date || ''),
          body.default_lifespan_mileage !== undefined ? Number(body.default_lifespan_mileage) || 0 : Number(cur.default_lifespan_mileage || 0),
          body.default_unit_price !== undefined ? Number(body.default_unit_price) || 0 : Number(cur.default_unit_price || 0),
          body.is_active !== undefined ? (body.is_active ? 1 : 0) : Number(cur.is_active),
          body.sort_order !== undefined && body.sort_order !== '' ? Number(body.sort_order) || 100 : Number(cur.sort_order || 100),
          itemId,
        ],
      });

      return NextResponse.json({ success: true, message: '零件品項已更新' });
    }

    if (kind === 'category') {
      const existing = await db.execute({
        sql: 'SELECT * FROM maintenance_service_categories WHERE id = ? LIMIT 1',
        args: [itemId],
      });
      if (existing.rows.length === 0) {
        return NextResponse.json({ error: '找不到此主要項目' }, { status: 404 });
      }
      const cur = existing.rows[0];
      const oldName = String(cur.category_name || '').trim();
      const nextName = body.category_name !== undefined ? String(body.category_name).trim() : oldName;
      if (!nextName) {
        return NextResponse.json({ error: '主要項目名稱不可為空' }, { status: 400 });
      }
      if (nextName !== oldName) {
        const dup = await db.execute({
          sql: 'SELECT id FROM maintenance_service_categories WHERE TRIM(category_name) = ? AND id != ? LIMIT 1',
          args: [nextName, itemId],
        });
        if (dup.rows.length > 0) {
          return NextResponse.json({ error: `主要項目「${nextName}」已存在` }, { status: 409 });
        }
      }

      await db.execute({
        sql: `
          UPDATE maintenance_service_categories SET
            category_name = ?,
            category_name_en = ?,
            is_active = ?,
            sort_order = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        args: [
          nextName,
          body.category_name_en !== undefined ? String(body.category_name_en).trim() : String(cur.category_name_en || ''),
          body.is_active !== undefined ? (body.is_active ? 1 : 0) : Number(cur.is_active),
          body.sort_order !== undefined && body.sort_order !== '' ? Number(body.sort_order) || 100 : Number(cur.sort_order || 100),
          itemId,
        ],
      });

      // 若名稱異動，連動更新維修項目與歷史工單的對應名稱
      if (nextName !== oldName && oldName) {
        await db.batch(
          [
            { sql: 'UPDATE maintenance_service_catalog SET category = ? WHERE TRIM(category) = ?', args: [nextName, oldName] },
            { sql: 'UPDATE maintenance_records SET category = ? WHERE TRIM(category) = ?', args: [nextName, oldName] },
          ],
          'write'
        );
      }

      return NextResponse.json({ success: true, message: '主要項目已更新' });
    }

    return NextResponse.json({ error: '無效的目錄類型 (service / part / category)' }, { status: 400 });
  } catch (error: any) {
    console.error('更新維修目錄項目失敗:', error);
    return NextResponse.json({ error: error.message || '更新失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'admin/catalog' }
);

/** 後台管理：刪除維修項目或零件品項主檔（不影響既有歷史工單紀錄） */
export const DELETE = withLoggedRoute(
  'ADMIN_DELETE_CATALOG',
  async (
    request: Request,
    { params }: { params: { id: string } }
  ) => {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: '權限不足' }, { status: 403 });
    }

    const itemId = Number(params.id);
    const { searchParams } = new URL(request.url);
    const kind = searchParams.get('kind');

    if (!itemId || Number.isNaN(itemId) || (kind !== 'service' && kind !== 'part' && kind !== 'category')) {
      return NextResponse.json({ error: '無效的編號或目錄類型' }, { status: 400 });
    }

    const db = getDb();
    const tableName =
      kind === 'service'
        ? 'maintenance_service_catalog'
        : kind === 'part'
        ? 'maintenance_part_catalog'
        : 'maintenance_service_categories';

    const delRes = await db.execute({
      sql: `DELETE FROM ${tableName} WHERE id = ?`,
      args: [itemId],
    });

    if (delRes.rowsAffected === 0) {
      return NextResponse.json({ error: '找不到指定項目' }, { status: 404 });
    }

    if (kind !== 'category') {
      await db.execute({
        sql:
          kind === 'service'
            ? 'DELETE FROM maintenance_service_parts WHERE service_id = ?'
            : 'DELETE FROM maintenance_service_parts WHERE part_id = ?',
        args: [itemId],
      });
    }

    return NextResponse.json({ success: true, message: '目錄項目已刪除' });
  } catch (error: any) {
    console.error('刪除維修目錄項目失敗:', error);
    return NextResponse.json({ error: error.message || '刪除失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'admin/catalog' }
);
