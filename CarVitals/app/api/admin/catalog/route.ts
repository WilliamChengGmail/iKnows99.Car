import { NextResponse } from 'next/server';
import type { InStatement } from '@libsql/client';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { inferPartCategory, inferServiceCategory } from '@/lib/catalog-helpers';
import { fetchServicePresetMap, replaceServicePresetParts } from '@/lib/catalog-server';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/** 後台管理：查詢全部維修項目與零件品項（含停用、工單使用次數與預設套餐搭配） */
export const GET = withLoggedRoute(
  'ADMIN_LIST_CATALOG',
  async () => {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: '權限不足，僅系統管理者可存取' }, { status: 403 });
    }

    const db = getDb();
    const [svcRes, partRes, catRes, suggestionRes, presetMap] = await Promise.all([
      db.execute(`
        SELECT
          c.*,
          COALESCE(c.service_name_en, '') as service_name_en,
          COALESCE(c.default_notes_en, '') as default_notes_en,
          (SELECT COUNT(*) FROM maintenance_records r WHERE TRIM(r.title) = TRIM(c.service_name)) as usage_count
        FROM maintenance_service_catalog c
        ORDER BY c.is_active DESC, c.sort_order ASC, c.id ASC
      `),
      db.execute(`
        SELECT
          c.*,
          COALESCE(c.part_name_en, '') as part_name_en,
          COALESCE(c.default_spec_en, '') as default_spec_en,
          (SELECT COUNT(*) FROM maintenance_items i WHERE TRIM(i.item_name) = TRIM(c.part_name)) as usage_count
        FROM maintenance_part_catalog c
        ORDER BY c.is_active DESC, c.sort_order ASC, c.id ASC
      `),
      db.execute(`
        SELECT
          c.*,
          COALESCE(c.category_name_en, '') as category_name_en,
          (
            (SELECT COUNT(*) FROM maintenance_service_catalog s WHERE TRIM(s.category) = TRIM(c.category_name)) +
            (SELECT COUNT(*) FROM maintenance_records r WHERE TRIM(r.category) = TRIM(c.category_name))
          ) as usage_count
        FROM maintenance_service_categories c
        ORDER BY
          c.is_active DESC,
          CASE WHEN TRIM(c.category_name) = '其他維修' THEN 1 ELSE 0 END ASC,
          usage_count DESC,
          c.sort_order ASC,
          c.id ASC
      `),
      db.execute(`
        SELECT
          TRIM(r.suggested_category) as suggested_name,
          COUNT(*) as request_count,
          MAX(r.record_date) as latest_date,
          GROUP_CONCAT(DISTINCT TRIM(r.title)) as sample_titles,
          GROUP_CONCAT(DISTINCT v.plate_number) as plates
        FROM maintenance_records r
        JOIN vehicles v ON r.vehicle_id = v.vehicle_id
        WHERE TRIM(COALESCE(r.category, '')) = '其他維修'
          AND COALESCE(TRIM(r.suggested_category), '') != ''
        GROUP BY TRIM(r.suggested_category)
        ORDER BY request_count DESC, latest_date DESC
      `),
      fetchServicePresetMap(db, false),
    ]);

    const services = (svcRes.rows as any[]).map((s) => ({
      ...s,
      preset_parts: presetMap.get(Number(s.id)) || [],
    }));

    return NextResponse.json({
      services,
      parts: partRes.rows,
      categories: catRes.rows,
      categorySuggestions: suggestionRes.rows,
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

    // 動作：批次異動多筆項目的適用車型、分類或啟停用狀態
    if (body.action === 'bulk_update') {
      const targetKind = body.kind;
      const ids = Array.isArray(body.ids)
        ? body.ids.map((n: any) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
        : [];
      const updates = body.updates || {};
      if ((targetKind !== 'service' && targetKind !== 'part') || ids.length === 0) {
        return NextResponse.json({ error: '缺少有效的多選項目或類型' }, { status: 400 });
      }

      const setClauses: string[] = [];
      const setArgs: any[] = [];
      if (updates.vehicle_type !== undefined) {
        setClauses.push('vehicle_type = ?');
        setArgs.push(String(updates.vehicle_type).trim() || 'all');
      }
      if (updates.category !== undefined) {
        setClauses.push('category = ?');
        setArgs.push(String(updates.category).trim());
      }
      if (updates.is_active !== undefined) {
        setClauses.push('is_active = ?');
        setArgs.push(updates.is_active ? 1 : 0);
      }

      if (setClauses.length === 0) {
        return NextResponse.json({ error: '未提供任何批次變更欄位' }, { status: 400 });
      }

      setClauses.push('updated_at = CURRENT_TIMESTAMP');
      const tableName =
        targetKind === 'service' ? 'maintenance_service_catalog' : 'maintenance_part_catalog';
      const placeholders = ids.map(() => '?').join(',');
      await db.execute({
        sql: `UPDATE ${tableName} SET ${setClauses.join(', ')} WHERE id IN (${placeholders})`,
        args: [...setArgs, ...ids],
      });

      return NextResponse.json({
        success: true,
        updatedCount: ids.length,
        message: `已批次更新 ${ids.length} 筆目錄項目`,
      });
    }

    // 動作：合併重複／同義目錄項目至主項目（可選是否同步更新歷史工單名稱）
    if (body.action === 'merge') {
      const targetKind = body.kind;
      const sourceIds: number[] = Array.isArray(body.sourceIds)
        ? body.sourceIds.map((n: any) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
        : body.sourceId
        ? [Number(body.sourceId)]
        : [];
      const targetId = Number(body.targetId);
      const updateHistory = body.updateHistory !== false;
      const deleteSource = body.deleteSource !== false;

      const filteredSources = sourceIds.filter((id) => id !== targetId);
      if ((targetKind !== 'service' && targetKind !== 'part') || !targetId || filteredSources.length === 0) {
        return NextResponse.json({ error: '請指定有效的主項目與欲合併的來源項目' }, { status: 400 });
      }

      const tableName =
        targetKind === 'service' ? 'maintenance_service_catalog' : 'maintenance_part_catalog';
      const nameCol = targetKind === 'service' ? 'service_name' : 'part_name';

      const targetRes = await db.execute({
        sql: `SELECT id, ${nameCol} as name FROM ${tableName} WHERE id = ? LIMIT 1`,
        args: [targetId],
      });
      if (targetRes.rows.length === 0) {
        return NextResponse.json({ error: '找不到指定的主項目' }, { status: 404 });
      }
      const targetName = String(targetRes.rows[0].name).trim();

      const ph = filteredSources.map(() => '?').join(',');
      const srcRes = await db.execute({
        sql: `SELECT id, ${nameCol} as name FROM ${tableName} WHERE id IN (${ph})`,
        args: filteredSources,
      });
      if (srcRes.rows.length === 0) {
        return NextResponse.json({ error: '找不到欲合併的來源項目' }, { status: 404 });
      }

      const stmts: InStatement[] = [];
      let historyUpdated = 0;

      for (const src of srcRes.rows as any[]) {
        const sId = Number(src.id);
        const sName = String(src.name || '').trim();

        if (updateHistory && sName && sName !== targetName) {
          if (targetKind === 'part') {
            stmts.push({
              sql: 'UPDATE maintenance_items SET item_name = ? WHERE TRIM(item_name) = ?',
              args: [targetName, sName],
            });
          } else {
            stmts.push({
              sql: 'UPDATE maintenance_records SET title = ? WHERE TRIM(title) = ?',
              args: [targetName, sName],
            });
          }
          historyUpdated++;
        }

        if (targetKind === 'part') {
          stmts.push({
            sql: `INSERT OR IGNORE INTO maintenance_service_parts (service_id, part_id, default_quantity, sort_order)
                  SELECT service_id, ?, default_quantity, sort_order FROM maintenance_service_parts WHERE part_id = ?`,
            args: [targetId, sId],
          });
          stmts.push({
            sql: 'DELETE FROM maintenance_service_parts WHERE part_id = ?',
            args: [sId],
          });
        } else {
          stmts.push({
            sql: `INSERT OR IGNORE INTO maintenance_service_parts (service_id, part_id, default_quantity, sort_order)
                  SELECT ?, part_id, default_quantity, sort_order FROM maintenance_service_parts WHERE service_id = ?`,
            args: [targetId, sId],
          });
          stmts.push({
            sql: 'DELETE FROM maintenance_service_parts WHERE service_id = ?',
            args: [sId],
          });
        }

        if (deleteSource) {
          stmts.push({ sql: `DELETE FROM ${tableName} WHERE id = ?`, args: [sId] });
        } else {
          stmts.push({
            sql: `UPDATE ${tableName} SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
            args: [sId],
          });
        }
      }

      if (stmts.length > 0) {
        await db.batch(stmts, 'write');
      }

      return NextResponse.json({
        success: true,
        mergedCount: srcRes.rows.length,
        historyUpdated,
        message: `已將 ${srcRes.rows.length} 筆項目合併至「${targetName}」`,
      });
    }

    // 動作：JSON / CSV 批次匯入目錄主檔
    if (body.action === 'batch_import') {
      const targetKind = body.kind;
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if ((targetKind !== 'service' && targetKind !== 'part') || rows.length === 0) {
        return NextResponse.json({ error: '匯入資料格式錯誤或無資料列' }, { status: 400 });
      }

      let inserted = 0;
      let updated = 0;
      let skipped = 0;
      const stmts: InStatement[] = [];

      if (targetKind === 'service') {
        const existingRes = await db.execute('SELECT id, service_name FROM maintenance_service_catalog');
        const mapByName = new Map(existingRes.rows.map((r: any) => [String(r.service_name).trim(), Number(r.id)]));

        for (const r of rows) {
          const name = String(r.service_name || r.name || '').trim();
          if (!name) {
            skipped++;
            continue;
          }
          const category = String(r.category || '').trim() || inferServiceCategory(name);
          const vType = String(r.vehicle_type || 'all').trim() || 'all';
          const notes = String(r.default_notes || '').trim();
          const nameEn = String(r.service_name_en || '').trim();
          const notesEn = String(r.default_notes_en || '').trim();
          const sortOrder = Number(r.sort_order) || 100;
          const isActive = r.is_active === 0 || r.is_active === false || r.is_active === '0' ? 0 : 1;

          const existingId = mapByName.get(name);
          if (existingId) {
            updated++;
            stmts.push({
              sql: `UPDATE maintenance_service_catalog
                    SET category = ?, vehicle_type = ?, default_notes = ?, service_name_en = ?, default_notes_en = ?, sort_order = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?`,
              args: [category, vType, notes, nameEn, notesEn, sortOrder, isActive, existingId],
            });
          } else {
            inserted++;
            mapByName.set(name, -1);
            stmts.push({
              sql: `INSERT INTO maintenance_service_catalog
                    (service_name, service_name_en, category, vehicle_type, default_notes, default_notes_en, is_active, sort_order)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              args: [name, nameEn, category, vType, notes, notesEn, isActive, sortOrder],
            });
          }
        }
      } else {
        const existingRes = await db.execute('SELECT id, part_name FROM maintenance_part_catalog');
        const mapByName = new Map(existingRes.rows.map((r: any) => [String(r.part_name).trim(), Number(r.id)]));

        for (const r of rows) {
          const name = String(r.part_name || r.name || '').trim();
          if (!name) {
            skipped++;
            continue;
          }
          const category = String(r.category || '').trim() || inferPartCategory(name);
          const vType = String(r.vehicle_type || 'all').trim() || 'all';
          const spec = String(r.default_spec || '').trim();
          const nameEn = String(r.part_name_en || '').trim();
          const specEn = String(r.default_spec_en || '').trim();
          const lifespanDate = String(r.default_lifespan_date || '').trim();
          const lifespanMileage = Number(r.default_lifespan_mileage) || 0;
          const unitPrice = Number(r.default_unit_price) || 0;
          const sortOrder = Number(r.sort_order) || 100;
          const isActive = r.is_active === 0 || r.is_active === false || r.is_active === '0' ? 0 : 1;

          const existingId = mapByName.get(name);
          if (existingId) {
            updated++;
            stmts.push({
              sql: `UPDATE maintenance_part_catalog
                    SET category = ?, vehicle_type = ?, default_spec = ?, part_name_en = ?, default_spec_en = ?, default_lifespan_date = ?, default_lifespan_mileage = ?, default_unit_price = ?, sort_order = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?`,
              args: [category, vType, spec, nameEn, specEn, lifespanDate, lifespanMileage, unitPrice, sortOrder, isActive, existingId],
            });
          } else {
            inserted++;
            mapByName.set(name, -1);
            stmts.push({
              sql: `INSERT INTO maintenance_part_catalog
                    (part_name, part_name_en, category, vehicle_type, default_spec, default_spec_en, default_lifespan_date, default_lifespan_mileage, default_unit_price, is_active, sort_order)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              args: [name, nameEn, category, vType, spec, specEn, lifespanDate, lifespanMileage, unitPrice, isActive, sortOrder],
            });
          }
        }
      }

      if (stmts.length > 0) {
        await db.batch(stmts, 'write');
      }

      return NextResponse.json({
        success: true,
        inserted,
        updated,
        skipped,
        message: `批次匯入完成：新增 ${inserted} 筆、更新 ${updated} 筆` + (skipped > 0 ? `（略過 ${skipped} 筆空白列）` : ''),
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
      const serviceNameEn = body.service_name_en ? String(body.service_name_en).trim() : '';
      const defaultNotesEn = body.default_notes_en ? String(body.default_notes_en).trim() : '';
      const sortOrder = body.sort_order !== undefined && body.sort_order !== '' ? Number(body.sort_order) || 100 : 100;
      const isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;

      const insertRes = await db.execute({
        sql: `INSERT INTO maintenance_service_catalog (service_name, service_name_en, category, vehicle_type, default_notes, default_notes_en, is_active, sort_order)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [serviceName, serviceNameEn, category, vehicleType, defaultNotes, defaultNotesEn, isActive, sortOrder],
      });

      const newId = Number(insertRes.lastInsertRowid || 0);
      if (newId > 0 && Array.isArray(body.preset_parts)) {
        await replaceServicePresetParts(db, newId, body.preset_parts);
      }

      return NextResponse.json({
        success: true,
        id: newId,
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
      const partNameEn = body.part_name_en ? String(body.part_name_en).trim() : '';
      const defaultSpecEn = body.default_spec_en ? String(body.default_spec_en).trim() : '';
      const defaultLifespanDate = body.default_lifespan_date ? String(body.default_lifespan_date).trim() : '';
      const defaultLifespanMileage = Number(body.default_lifespan_mileage) || 0;
      const defaultUnitPrice = Number(body.default_unit_price) || 0;
      const sortOrder = body.sort_order !== undefined && body.sort_order !== '' ? Number(body.sort_order) || 100 : 100;
      const isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;

      const insertRes = await db.execute({
        sql: `INSERT INTO maintenance_part_catalog (
          part_name, part_name_en, category, vehicle_type, default_spec, default_spec_en, default_lifespan_date, default_lifespan_mileage, default_unit_price, is_active, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          partName,
          partNameEn,
          category,
          vehicleType,
          defaultSpec,
          defaultSpecEn,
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

    if (kind === 'category') {
      const categoryName = body.category_name ? String(body.category_name).trim() : '';
      if (!categoryName) {
        return NextResponse.json({ error: '主要項目名稱為必填' }, { status: 400 });
      }
      const dup = await db.execute({
        sql: 'SELECT id FROM maintenance_service_categories WHERE TRIM(category_name) = ? LIMIT 1',
        args: [categoryName],
      });
      if (dup.rows.length > 0) {
        return NextResponse.json({ error: `主要項目「${categoryName}」已存在` }, { status: 409 });
      }

      const categoryNameEn = body.category_name_en ? String(body.category_name_en).trim() : '';
      const sortOrder = body.sort_order !== undefined && body.sort_order !== '' ? Number(body.sort_order) || 100 : 100;
      const isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;

      const insertRes = await db.execute({
        sql: `INSERT INTO maintenance_service_categories (category_name, category_name_en, is_active, sort_order)
              VALUES (?, ?, ?, ?)`,
        args: [categoryName, categoryNameEn, isActive, sortOrder],
      });

      return NextResponse.json({
        success: true,
        id: Number(insertRes.lastInsertRowid || 0),
        message: '主要項目建立成功',
      });
    }

    // 動作：採納車主選擇「其他維修」時補充建議的新主要項目，加入主檔並自動回填既有工單分類
    if (body.action === 'adopt_suggested_category') {
      const rawSuggestion = body.rawSuggestion ? String(body.rawSuggestion).trim() : '';
      const newCategoryName = body.newCategoryName
        ? String(body.newCategoryName).trim()
        : rawSuggestion;
      const categoryNameEn = body.category_name_en ? String(body.category_name_en).trim() : '';
      const sortOrder = body.sort_order !== undefined && body.sort_order !== '' ? Number(body.sort_order) || 100 : 100;
      const migrateRecords = body.migrateRecords !== false;

      if (!newCategoryName) {
        return NextResponse.json({ error: '新主要項目名稱不可為空' }, { status: 400 });
      }

      const existing = await db.execute({
        sql: 'SELECT id FROM maintenance_service_categories WHERE TRIM(category_name) = ? LIMIT 1',
        args: [newCategoryName],
      });

      const stmts: InStatement[] = [];
      if (existing.rows.length > 0) {
        stmts.push({
          sql: 'UPDATE maintenance_service_categories SET is_active = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          args: [Number(existing.rows[0].id)],
        });
      } else {
        stmts.push({
          sql: 'INSERT INTO maintenance_service_categories (category_name, category_name_en, is_active, sort_order) VALUES (?, ?, 1, ?)',
          args: [newCategoryName, categoryNameEn, sortOrder],
        });
      }

      if (migrateRecords && rawSuggestion) {
        stmts.push({
          sql: `UPDATE maintenance_records
                SET category = ?, suggested_category = ''
                WHERE TRIM(COALESCE(category, '')) = '其他維修'
                  AND TRIM(COALESCE(suggested_category, '')) = ?`,
          args: [newCategoryName, rawSuggestion],
        });
      }

      await db.batch(stmts, 'write');

      return NextResponse.json({
        success: true,
        message: `已採納並啟用主要項目「${newCategoryName}」`,
      });
    }

    // 動作：忽略／結案車主補充建議（將建議內容保留至備註或直接清除待處理狀態）
    if (body.action === 'dismiss_suggested_category') {
      const rawSuggestion = body.rawSuggestion ? String(body.rawSuggestion).trim() : '';
      if (!rawSuggestion) {
        return NextResponse.json({ error: '缺少欲處理的建議項目名稱' }, { status: 400 });
      }
      const preserveInNotes = body.preserveInNotes !== false;
      const stmts: InStatement[] = [];
      if (preserveInNotes) {
        stmts.push({
          sql: `UPDATE maintenance_records
                SET notes = CASE
                  WHEN COALESCE(TRIM(notes), '') = '' THEN ('[補充] ' || TRIM(suggested_category))
                  WHEN instr(notes, TRIM(suggested_category)) > 0 THEN notes
                  ELSE (notes || ' | [補充] ' || TRIM(suggested_category))
                END,
                suggested_category = ''
                WHERE TRIM(COALESCE(category, '')) = '其他維修'
                  AND TRIM(COALESCE(suggested_category, '')) = ?`,
          args: [rawSuggestion],
        });
      } else {
        stmts.push({
          sql: `UPDATE maintenance_records
                SET suggested_category = ''
                WHERE TRIM(COALESCE(category, '')) = '其他維修'
                  AND TRIM(COALESCE(suggested_category, '')) = ?`,
          args: [rawSuggestion],
        });
      }
      await db.batch(stmts, 'write');

      return NextResponse.json({
        success: true,
        message: `已將建議「${rawSuggestion}」結案歸檔`,
      });
    }

    return NextResponse.json({ error: '缺少有效的目錄類型 (service / part / category)' }, { status: 400 });
  } catch (error: any) {
    console.error('新增維修目錄項目失敗:', error);
    return NextResponse.json({ error: error.message || '新增失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'admin/catalog' }
);
