import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { syncVehicleMaxMileage } from '@/lib/vehicle-helpers';
import { syncMaintenanceItems } from '@/lib/maintenance-items';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

async function getAuthorizedMaintenanceRecord(recordId: string, user: { userId: number; role: string }) {
  const db = getDb();
  const isAdmin = user.role === 'admin';

  const recordRes = await db.execute({
    sql: `
      SELECT 
        r.*,
        v.plate_number, v.nickname, v.brand, v.model, v.user_id as vehicle_owner_id
      FROM maintenance_records r
      JOIN vehicles v ON r.vehicle_id = v.vehicle_id
      WHERE r.record_id = ?
      LIMIT 1
    `,
    args: [recordId],
  });

  if (recordRes.rows.length === 0) {
    return { ok: false as const, status: 404, error: '找不到此工單' };
  }

  const record = recordRes.rows[0];
  if (!isAdmin && Number(record.vehicle_owner_id) !== user.userId) {
    return { ok: false as const, status: 403, error: '無權限操作此工單' };
  }

  return { ok: true as const, db, record };
}

export const GET = withLoggedRoute(
  'MAINTENANCE_DETAIL',
  async (
    request: Request,
    { params }: { params: { recordId: string } }
  ) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const authCheck = await getAuthorizedMaintenanceRecord(params.recordId, user);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { db, record } = authCheck;

    const itemsRes = await db.execute({
      sql: `
        SELECT *
        FROM maintenance_items
        WHERE record_id = ?
        ORDER BY item_id ASC
      `,
      args: [params.recordId],
    });

    return NextResponse.json({
      record,
      items: itemsRes.rows,
    });
  } catch (error: any) {
    console.error('查詢工單詳細失敗:', error);
    return NextResponse.json({ error: error.message || '查詢失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'maintenance' }
);

export const PUT = withLoggedRoute(
  'MAINTENANCE_UPDATE',
  async (
    request: Request,
    { params }: { params: { recordId: string } }
  ) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const authCheck = await getAuthorizedMaintenanceRecord(params.recordId, user);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { db, record } = authCheck;
    const body = await request.json();
    const {
      record_date,
      record_time,
      mileage,
      title,
      category,
      suggested_category,
      total_amount,
      payment_method,
      notes,
      items,
    } = body;

    if (!record_date || !title) {
      return NextResponse.json({ error: '工單日期與標題為必填項目' }, { status: 400 });
    }

    const nextCategory =
      category !== undefined ? (category ? String(category).trim() : '') : String(record.category || '');
    const nextSuggestedCategory =
      nextCategory !== '其他維修'
        ? ''
        : suggested_category !== undefined
        ? String(suggested_category || '').trim()
        : String(record.suggested_category || '');

    await db.execute({
      sql: `
        UPDATE maintenance_records SET
          record_date = ?,
          record_time = ?,
          mileage = ?,
          title = ?,
          category = ?,
          suggested_category = ?,
          total_amount = ?,
          payment_method = ?,
          notes = ?
        WHERE record_id = ?
      `,
      args: [
        record_date,
        record_time ?? (record.record_time || '00:00'),
        mileage !== undefined && mileage !== '' ? Number(mileage) : 0,
        String(title).trim(),
        nextCategory,
        nextSuggestedCategory,
        total_amount !== undefined && total_amount !== '' ? Number(total_amount) : 0,
        payment_method ?? (record.payment_method || '現金'),
        notes !== undefined ? (notes ? String(notes).trim() : null) : record.notes,
        params.recordId,
      ],
    });

    // 若傳入 items 陣列，同步更新此工單關聯之零件細項
    if (Array.isArray(items)) {
      await syncMaintenanceItems(db, params.recordId, items, true);
    }

    await syncVehicleMaxMileage(db, String(record.vehicle_id), true);

    return NextResponse.json({
      success: true,
      message: '保養工單已更新',
      record_id: params.recordId,
    });
  } catch (error: any) {
    console.error('更新維修工單失敗:', error);
    return NextResponse.json({ error: error.message || '更新失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'maintenance' }
);

export const DELETE = withLoggedRoute(
  'MAINTENANCE_DELETE',
  async (
    request: Request,
    { params }: { params: { recordId: string } }
  ) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const authCheck = await getAuthorizedMaintenanceRecord(params.recordId, user);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { db, record } = authCheck;
    const vehicleId = String(record.vehicle_id);

    // 先刪除關聯單據附件與零件子細項，再刪除工單主檔
    await db.execute({
      sql: 'DELETE FROM maintenance_attachments WHERE record_id = ?',
      args: [params.recordId],
    });

    await db.execute({
      sql: 'DELETE FROM maintenance_items WHERE record_id = ?',
      args: [params.recordId],
    });

    await db.execute({
      sql: 'DELETE FROM maintenance_records WHERE record_id = ?',
      args: [params.recordId],
    });

    await syncVehicleMaxMileage(db, vehicleId, true);

    return NextResponse.json({
      success: true,
      message: '保養工單已刪除',
      record_id: params.recordId,
    });
  } catch (error: any) {
    console.error('刪除維修工單失敗:', error);
    return NextResponse.json({ error: error.message || '刪除失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'maintenance' }
);

