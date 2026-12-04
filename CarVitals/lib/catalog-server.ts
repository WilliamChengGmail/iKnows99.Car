// lib/catalog-server.ts
// 伺服器端共用查詢與更新 maintenance_service_parts 套餐零件關聯

import type { Client, InStatement } from '@libsql/client';
import type { ServicePresetPart } from './catalog-helpers';

export async function fetchServicePresetMap(
  db: Client,
  activePartsOnly = false
): Promise<Map<number, ServicePresetPart[]>> {
  const res = await db.execute(`
    SELECT
      sp.service_id,
      sp.part_id,
      sp.default_quantity,
      sp.sort_order,
      p.part_name,
      COALESCE(p.part_name_en, '') as part_name_en,
      p.category,
      COALESCE(p.vehicle_type, 'all') as vehicle_type,
      COALESCE(p.default_spec, '') as default_spec,
      COALESCE(p.default_spec_en, '') as default_spec_en,
      COALESCE(p.default_lifespan_date, '') as default_lifespan_date,
      COALESCE(p.default_lifespan_mileage, 0) as default_lifespan_mileage,
      COALESCE(p.default_unit_price, 0) as default_unit_price,
      p.is_active
    FROM maintenance_service_parts sp
    JOIN maintenance_part_catalog p ON sp.part_id = p.id
    ${activePartsOnly ? 'WHERE p.is_active = 1' : ''}
    ORDER BY sp.sort_order ASC, sp.id ASC
  `);

  const map = new Map<number, ServicePresetPart[]>();
  for (const row of res.rows as any[]) {
    const sId = Number(row.service_id);
    const list = map.get(sId) || [];
    list.push({
      part_id: Number(row.part_id),
      part_name: String(row.part_name || ''),
      part_name_en: String(row.part_name_en || ''),
      category: String(row.category || ''),
      vehicle_type: String(row.vehicle_type || 'all'),
      default_spec: String(row.default_spec || ''),
      default_spec_en: String(row.default_spec_en || ''),
      default_lifespan_date: String(row.default_lifespan_date || ''),
      default_lifespan_mileage: Number(row.default_lifespan_mileage || 0),
      default_unit_price: Number(row.default_unit_price || 0),
      default_quantity: Number(row.default_quantity || 1) || 1,
      sort_order: Number(row.sort_order || 100),
    });
    map.set(sId, list);
  }
  return map;
}

export interface PresetPartInput {
  part_id: number;
  default_quantity?: number;
  sort_order?: number;
}

export async function replaceServicePresetParts(
  db: Client,
  serviceId: number,
  presetParts: PresetPartInput[]
): Promise<void> {
  const seen = new Set<number>();
  const stmts: InStatement[] = [
    {
      sql: 'DELETE FROM maintenance_service_parts WHERE service_id = ?',
      args: [serviceId],
    },
  ];

  presetParts.forEach((item, idx) => {
    const partId = Number(item.part_id);
    if (!partId || Number.isNaN(partId) || seen.has(partId)) return;
    seen.add(partId);
    const qty = Number(item.default_quantity);
    const sortOrder = Number(item.sort_order);
    stmts.push({
      sql: `INSERT INTO maintenance_service_parts (service_id, part_id, default_quantity, sort_order)
            VALUES (?, ?, ?, ?)`,
      args: [
        serviceId,
        partId,
        Number.isFinite(qty) && qty > 0 ? qty : 1,
        Number.isFinite(sortOrder) ? sortOrder : (idx + 1) * 10,
      ],
    });
  });

  await db.batch(stmts, 'write');
}
