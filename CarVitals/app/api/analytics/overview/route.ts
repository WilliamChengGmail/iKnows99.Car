import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export const GET = withLoggedRoute(
  'ANALYTICS_OVERVIEW',
  async (request: Request) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const vehicleId = searchParams.get('vehicleId');
    const isAdmin = user.role === 'admin';
    const db = getDb();

    const buildFilter = (tableAlias: string) => {
      const clauses: string[] = [];
      const args: any[] = [];
      if (!isAdmin) {
        clauses.push('v.user_id = ?');
        args.push(user.userId);
      }
      if (vehicleId) {
        clauses.push(`${tableAlias}.vehicle_id = ?`);
        args.push(vehicleId);
      }
      return {
        whereSql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
        args,
      };
    };

    const mFilter = buildFilter('m');
    const rFilter = buildFilter('r');
    const eFilter = buildFilter('e');

    // 使用 batch 單次往返同時彙總三張資料表之月度支出
    const [mRes, rRes, eRes] = await db.batch(
      [
        {
          sql: `
            SELECT substr(m.record_date, 1, 7) as ym, SUM(COALESCE(m.total_amount, 0)) as total
            FROM maintenance_records m
            JOIN vehicles v ON m.vehicle_id = v.vehicle_id
            ${mFilter.whereSql}
            GROUP BY ym
          `,
          args: mFilter.args,
        },
        {
          sql: `
            SELECT substr(r.refuel_date, 1, 7) as ym, SUM(COALESCE(r.total_amount, 0)) as total
            FROM refueling_records r
            JOIN vehicles v ON r.vehicle_id = v.vehicle_id
            ${rFilter.whereSql}
            GROUP BY ym
          `,
          args: rFilter.args,
        },
        {
          sql: `
            SELECT substr(e.expense_date, 1, 7) as ym, SUM(COALESCE(e.total_amount, 0)) as total
            FROM other_expense_records e
            JOIN vehicles v ON e.vehicle_id = v.vehicle_id
            ${eFilter.whereSql}
            GROUP BY ym
          `,
          args: eFilter.args,
        },
      ],
      'read'
    );

    const monthMap = new Map<
      string,
      { month: string; maintenance: number; refueling: number; expenses: number; total: number }
    >();
    const yearMap = new Map<
      string,
      { year: string; maintenance: number; refueling: number; expenses: number; total: number }
    >();

    let maintenanceTotal = 0;
    let refuelingTotal = 0;
    let expensesTotal = 0;

    const addBucket = (ymRaw: any, type: 'maintenance' | 'refueling' | 'expenses', amountRaw: any) => {
      const ym = String(ymRaw || '').trim();
      if (!ym || ym.length < 4) return;
      const amount = Math.round(Number(amountRaw) || 0);
      const year = ym.slice(0, 4);

      if (type === 'maintenance') maintenanceTotal += amount;
      if (type === 'refueling') refuelingTotal += amount;
      if (type === 'expenses') expensesTotal += amount;

      if (ym.length === 7) {
        const mItem = monthMap.get(ym) || { month: ym, maintenance: 0, refueling: 0, expenses: 0, total: 0 };
        mItem[type] += amount;
        mItem.total += amount;
        monthMap.set(ym, mItem);
      }

      const yItem = yearMap.get(year) || { year, maintenance: 0, refueling: 0, expenses: 0, total: 0 };
      yItem[type] += amount;
      yItem.total += amount;
      yearMap.set(year, yItem);
    };

    mRes.rows.forEach((row) => addBucket(row.ym, 'maintenance', row.total));
    rRes.rows.forEach((row) => addBucket(row.ym, 'refueling', row.total));
    eRes.rows.forEach((row) => addBucket(row.ym, 'expenses', row.total));

    const monthlyAll = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));
    const monthlyTrend = monthlyAll.slice(-12);
    const yearlyTrend = Array.from(yearMap.values()).sort((a, b) => a.year.localeCompare(b.year));

    return NextResponse.json({
      monthlyTrend,
      yearlyTrend,
      breakdown: {
        maintenanceTotal,
        refuelingTotal,
        expensesTotal,
        grandTotal: maintenanceTotal + refuelingTotal + expensesTotal,
      },
    });
  } catch (error: any) {
    console.error('查詢統計分析資料失敗:', error);
    return NextResponse.json({ error: error.message || '查詢失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'analytics/overview' }
);
