import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { syncVehicleMaxMileage } from '@/lib/vehicle-helpers';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

async function getAuthorizedExpenseRecord(recordId: string, user: { userId: number; role: string }) {
  const db = getDb();
  const isAdmin = user.role === 'admin';

  const res = await db.execute({
    sql: `
      SELECT e.*, v.user_id as vehicle_owner_id
      FROM other_expense_records e
      JOIN vehicles v ON e.vehicle_id = v.vehicle_id
      WHERE e.record_id = ?
      LIMIT 1
    `,
    args: [recordId],
  });

  if (res.rows.length === 0) {
    return { ok: false as const, status: 404, error: '找不到此費用紀錄' };
  }

  const record = res.rows[0];
  if (!isAdmin && Number(record.vehicle_owner_id) !== user.userId) {
    return { ok: false as const, status: 403, error: '無權限操作此費用紀錄' };
  }

  return { ok: true as const, db, record };
}

export const PUT = withLoggedRoute(
  'EXPENSES_UPDATE',
  async (
    request: Request,
    { params }: { params: { recordId: string } }
  ) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const authCheck = await getAuthorizedExpenseRecord(params.recordId, user);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { db, record } = authCheck;
    const body = await request.json();
    const {
      expense_date,
      expense_time = '12:00',
      mileage,
      title,
      expense_category = '其他',
      total_amount,
      payment_method = '現金',
      notes = '',
    } = body;

    if (!expense_date || !title || total_amount === undefined) {
      return NextResponse.json({ error: '日期、項目名稱與金額為必填項目' }, { status: 400 });
    }

    const numMileage = mileage !== undefined && mileage !== '' ? Number(mileage) : 0;
    const numAmount = Number(total_amount);

    await db.execute({
      sql: `
        UPDATE other_expense_records SET
          expense_date = ?,
          expense_time = ?,
          mileage = ?,
          title = ?,
          expense_category = ?,
          total_amount = ?,
          payment_method = ?,
          notes = ?
        WHERE record_id = ?
      `,
      args: [
        expense_date,
        expense_time,
        numMileage,
        String(title).trim(),
        expense_category,
        numAmount,
        payment_method,
        notes,
        params.recordId,
      ],
    });

    await syncVehicleMaxMileage(db, String(record.vehicle_id), true);

    return NextResponse.json({
      success: true,
      message: '費用紀錄已更新',
      record_id: params.recordId,
    });
  } catch (error: any) {
    console.error('更新費用紀錄失敗:', error);
    return NextResponse.json({ error: error.message || '更新失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'expenses' }
);

export const DELETE = withLoggedRoute(
  'EXPENSES_DELETE',
  async (
    request: Request,
    { params }: { params: { recordId: string } }
  ) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const authCheck = await getAuthorizedExpenseRecord(params.recordId, user);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { db, record } = authCheck;
    const vehicleId = String(record.vehicle_id);

    await db.execute({
      sql: 'DELETE FROM expense_attachments WHERE record_id = ?',
      args: [params.recordId],
    });

    await db.execute({
      sql: 'DELETE FROM other_expense_records WHERE record_id = ?',
      args: [params.recordId],
    });

    await syncVehicleMaxMileage(db, vehicleId, true);

    return NextResponse.json({
      success: true,
      message: '費用紀錄已刪除',
      record_id: params.recordId,
    });
  } catch (error: any) {
    console.error('刪除費用紀錄失敗:', error);
    return NextResponse.json({ error: error.message || '刪除失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'expenses' }
);
