import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { syncVehicleMaxMileage } from '@/lib/vehicle-helpers';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

async function getAuthorizedRefuelRecord(recordId: string, user: { userId: number; role: string }) {
  const db = getDb();
  const isAdmin = user.role === 'admin';

  const res = await db.execute({
    sql: `
      SELECT r.*, v.user_id as vehicle_owner_id
      FROM refueling_records r
      JOIN vehicles v ON r.vehicle_id = v.vehicle_id
      WHERE r.record_id = ?
      LIMIT 1
    `,
    args: [recordId],
  });

  if (res.rows.length === 0) {
    return { ok: false as const, status: 404, error: '找不到此加油紀錄' };
  }

  const record = res.rows[0];
  if (!isAdmin && Number(record.vehicle_owner_id) !== user.userId) {
    return { ok: false as const, status: 403, error: '無權限操作此加油紀錄' };
  }

  return { ok: true as const, db, record };
}

export const PUT = withLoggedRoute(
  'REFUELING_UPDATE',
  async (
    request: Request,
    { params }: { params: { recordId: string } }
  ) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const authCheck = await getAuthorizedRefuelRecord(params.recordId, user);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { db, record } = authCheck;
    const body = await request.json();
    const {
      refuel_date,
      refuel_time = '12:00',
      mileage,
      liters,
      unit_price,
      total_amount,
      fuel_type = '95無鉛',
      payment_method = '信用卡',
      notes = '',
    } = body;

    if (!refuel_date || mileage === undefined || !liters) {
      return NextResponse.json({ error: '日期、里程與公升數為必填項目' }, { status: 400 });
    }

    const numMileage = Number(mileage);
    const numLiters = Number(liters);
    const numPrice = Number(unit_price) || (numLiters > 0 ? Number(total_amount) / numLiters : 0);
    const numTotal = Number(total_amount) || Math.round(numLiters * numPrice);

    // 重新計算與前一次加油的里程差與油耗
    const prevRec = await db.execute({
      sql: `
        SELECT mileage FROM refueling_records
        WHERE vehicle_id = ? AND record_id != ?
          AND (refuel_date < ? OR (refuel_date = ? AND refuel_time < ?))
        ORDER BY refuel_date DESC, refuel_time DESC
        LIMIT 1
      `,
      args: [String(record.vehicle_id), params.recordId, refuel_date, refuel_date, refuel_time],
    });

    let prevMileage = 0;
    let tripDistance = 0;
    let fuelEfficiency = 0;
    let costPerKm = 0;

    if (prevRec.rows.length > 0) {
      prevMileage = Number(prevRec.rows[0].mileage) || 0;
      if (numMileage > prevMileage) {
        tripDistance = numMileage - prevMileage;
        if (numLiters > 0) {
          fuelEfficiency = Math.round((tripDistance / numLiters) * 100) / 100;
          costPerKm = Math.round((numTotal / tripDistance) * 100) / 100;
        }
      }
    }

    await db.execute({
      sql: `
        UPDATE refueling_records SET
          refuel_date = ?,
          refuel_time = ?,
          mileage = ?,
          total_amount = ?,
          payment_method = ?,
          liters = ?,
          unit_price = ?,
          fuel_type = ?,
          prev_mileage = ?,
          trip_distance = ?,
          fuel_efficiency = ?,
          cost_per_km = ?,
          notes = ?
        WHERE record_id = ?
      `,
      args: [
        refuel_date,
        refuel_time,
        numMileage,
        numTotal,
        payment_method,
        numLiters,
        numPrice,
        fuel_type,
        prevMileage,
        tripDistance,
        fuelEfficiency,
        costPerKm,
        notes,
        params.recordId,
      ],
    });

    await syncVehicleMaxMileage(db, String(record.vehicle_id), true);

    return NextResponse.json({
      success: true,
      message: '加油紀錄已更新',
      record_id: params.recordId,
    });
  } catch (error: any) {
    console.error('更新加油紀錄失敗:', error);
    return NextResponse.json({ error: error.message || '更新失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'refueling' }
);

export const DELETE = withLoggedRoute(
  'REFUELING_DELETE',
  async (
    request: Request,
    { params }: { params: { recordId: string } }
  ) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const authCheck = await getAuthorizedRefuelRecord(params.recordId, user);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { db, record } = authCheck;
    const vehicleId = String(record.vehicle_id);

    await db.execute({
      sql: 'DELETE FROM refueling_attachments WHERE record_id = ?',
      args: [params.recordId],
    });

    await db.execute({
      sql: 'DELETE FROM refueling_records WHERE record_id = ?',
      args: [params.recordId],
    });

    await syncVehicleMaxMileage(db, vehicleId, true);

    return NextResponse.json({
      success: true,
      message: '加油紀錄已刪除',
      record_id: params.recordId,
    });
  } catch (error: any) {
    console.error('刪除加油紀錄失敗:', error);
    return NextResponse.json({ error: error.message || '刪除失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'refueling' }
);
