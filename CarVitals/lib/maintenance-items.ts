// lib/maintenance-items.ts
// 保養工單零件細項資料型別與資料庫批次寫入共用工具

import type { Client, InStatement } from '@libsql/client';

export interface MaintenanceItemPayload {
  item_name: string;
  spec_detail?: string | null;
  lifespan_date?: string | null;
  lifespan_mileage?: number | string | null;
  unit_price?: number | string | null;
  quantity?: number | string | null;
  subtotal?: number | string | null;
  remarks?: string | null;
}

/** 將前端傳入的零件細項陣列整理為 SQL INSERT 語句（自動過濾無品項名稱之空列） */
export function buildMaintenanceItemStatements(
  recordId: string,
  items: unknown
): InStatement[] {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const statements: InStatement[] = [];

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as MaintenanceItemPayload;
    const name = item.item_name ? String(item.item_name).trim() : '';
    if (!name) continue;

    const unitPrice = item.unit_price !== undefined && item.unit_price !== '' && item.unit_price !== null
      ? Number(item.unit_price) || 0
      : 0;
    const quantity = item.quantity !== undefined && item.quantity !== '' && item.quantity !== null
      ? Number(item.quantity)
      : 1;
    const cleanQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
    const hasExplicitSubtotal =
      item.subtotal !== undefined && item.subtotal !== '' && item.subtotal !== null;
    const subtotal = hasExplicitSubtotal
      ? Number(item.subtotal) || 0
      : Math.round(unitPrice * cleanQty * 100) / 100;

    const lifespanMileage =
      item.lifespan_mileage !== undefined &&
      item.lifespan_mileage !== '' &&
      item.lifespan_mileage !== null
        ? Number(item.lifespan_mileage) || null
        : null;

    statements.push({
      sql: `
        INSERT INTO maintenance_items (
          record_id, item_name, spec_detail, lifespan_date, lifespan_mileage,
          unit_price, quantity, subtotal, remarks, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `,
      args: [
        recordId,
        name,
        item.spec_detail ? String(item.spec_detail).trim() || null : null,
        item.lifespan_date ? String(item.lifespan_date).trim() || null : null,
        lifespanMileage,
        unitPrice,
        cleanQty,
        subtotal,
        item.remarks ? String(item.remarks).trim() || null : null,
      ],
    });
  }

  return statements;
}

/** 批次寫入（或先清後寫）指定保養工單之所有零件細項 */
export async function syncMaintenanceItems(
  db: Client,
  recordId: string,
  items: unknown,
  replaceExisting = false
): Promise<number> {
  const inserts = buildMaintenanceItemStatements(recordId, items);
  const batchStatements: InStatement[] = [];

  if (replaceExisting) {
    batchStatements.push({
      sql: 'DELETE FROM maintenance_items WHERE record_id = ?',
      args: [recordId],
    });
  }

  batchStatements.push(...inserts);

  if (batchStatements.length > 0) {
    await db.batch(batchStatements, 'write');
  }

  return inserts.length;
}
