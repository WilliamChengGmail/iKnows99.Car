// lib/vehicle-helpers.ts
// 車籍擁有權檢驗與里程重算共用邏輯

import type { Client } from '@libsql/client';
import type { UserSession } from './auth';

/** 驗證車輛是否存在且目前使用者具有存取/修改權限 */
export async function verifyVehicleAccess(
  db: Client,
  vehicleId: string,
  user: UserSession
): Promise<{ ok: true; currentMileage: number; ownerId: number } | { ok: false; status: number; error: string }> {
  const vCheck = await db.execute({
    sql: 'SELECT user_id, current_mileage FROM vehicles WHERE vehicle_id = ? LIMIT 1',
    args: [vehicleId],
  });

  if (vCheck.rows.length === 0) {
    return { ok: false, status: 404, error: '車輛不存在' };
  }

  const ownerId = Number(vCheck.rows[0].user_id);
  if (user.role !== 'admin' && ownerId !== user.userId) {
    return { ok: false, status: 403, error: '無權限操作此車輛資料' };
  }

  return {
    ok: true,
    currentMileage: Number(vCheck.rows[0].current_mileage) || 0,
    ownerId,
  };
}

/** 依三張歷史紀錄表重新校正車輛最新最大里程 (單次 SQL 原子更新，減少雲端往返次數) */
export async function syncVehicleMaxMileage(db: Client, vehicleId: string, forceRecalculate = false): Promise<number> {
  if (forceRecalculate) {
    await db.execute({
      sql: `
        UPDATE vehicles
        SET current_mileage = COALESCE((
          SELECT MAX(m) FROM (
            SELECT mileage as m FROM maintenance_records WHERE vehicle_id = ? AND mileage IS NOT NULL
            UNION ALL
            SELECT mileage as m FROM refueling_records WHERE vehicle_id = ? AND mileage IS NOT NULL
            UNION ALL
            SELECT mileage as m FROM other_expense_records WHERE vehicle_id = ? AND mileage IS NOT NULL
          )
        ), 0),
        updated_at = datetime('now')
        WHERE vehicle_id = ?
      `,
      args: [vehicleId, vehicleId, vehicleId, vehicleId],
    });
  } else {
    await db.execute({
      sql: `
        UPDATE vehicles
        SET current_mileage = MAX(
          COALESCE(current_mileage, 0),
          COALESCE((
            SELECT MAX(m) FROM (
              SELECT mileage as m FROM maintenance_records WHERE vehicle_id = ? AND mileage IS NOT NULL
              UNION ALL
              SELECT mileage as m FROM refueling_records WHERE vehicle_id = ? AND mileage IS NOT NULL
              UNION ALL
              SELECT mileage as m FROM other_expense_records WHERE vehicle_id = ? AND mileage IS NOT NULL
            )
          ), 0)
        ),
        updated_at = datetime('now')
        WHERE vehicle_id = ?
      `,
      args: [vehicleId, vehicleId, vehicleId, vehicleId],
    });
  }

  return 0;
}
