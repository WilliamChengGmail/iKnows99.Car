import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/** 後台查詢完整網站日誌與異常追蹤紀錄 */
export const GET = withLoggedRoute(
  'ADMIN_LIST_LOGS',
  async (request: Request) => {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: '權限不足，僅系統管理者可存取' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode') || 'all'; // 'all' | 'anomalies'
    const level = (searchParams.get('level') || 'ALL').toUpperCase();
    const source = searchParams.get('source') || 'all';
    const resolved = searchParams.get('resolved') || 'all'; // 'all' | 'unresolved' | 'resolved'
    const q = (searchParams.get('q') || '').trim();
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') || 30)));
    const offset = (page - 1) * pageSize;

    const whereClauses: string[] = [];
    const args: any[] = [];

    if (mode === 'anomalies') {
      whereClauses.push("level IN ('WARN', 'ERROR', 'CRITICAL', 'SECURITY')");
    }

    if (level !== 'ALL' && ['INFO', 'WARN', 'ERROR', 'CRITICAL', 'SECURITY'].includes(level)) {
      whereClauses.push('level = ?');
      args.push(level);
    }

    if (source !== 'all' && ['api', 'client', 'auth', 'system'].includes(source)) {
      whereClauses.push('source = ?');
      args.push(source);
    }

    if (resolved === 'unresolved') {
      whereClauses.push('is_resolved = 0');
    } else if (resolved === 'resolved') {
      whereClauses.push('is_resolved = 1');
    }

    if (q) {
      whereClauses.push(
        '(action LIKE ? OR path LIKE ? OR detail LIKE ? OR username LIKE ? OR ip_address LIKE ? OR target LIKE ?)'
      );
      const like = `%${q}%`;
      args.push(like, like, like, like, like, like);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const db = getDb();

    const [rowsRes, countRes, statsRes] = await Promise.all([
      db.execute({
        sql: `
          SELECT *
          FROM system_logs
          ${whereSql}
          ORDER BY log_id DESC
          LIMIT ? OFFSET ?
        `,
        args: [...args, pageSize, offset],
      }),
      db.execute({
        sql: `SELECT COUNT(*) as total FROM system_logs ${whereSql}`,
        args,
      }),
      db.execute(`
        SELECT
          COUNT(*) as totalLogs,
          SUM(CASE WHEN level IN ('WARN', 'ERROR', 'CRITICAL', 'SECURITY') AND is_resolved = 0 THEN 1 ELSE 0 END) as unresolvedAnomalies,
          SUM(CASE WHEN level IN ('ERROR', 'CRITICAL') AND created_at >= datetime('now', '-1 day') THEN 1 ELSE 0 END) as errors24h,
          SUM(CASE WHEN level = 'SECURITY' AND created_at >= datetime('now', '-1 day') THEN 1 ELSE 0 END) as security24h,
          SUM(CASE WHEN source = 'client' AND is_resolved = 0 THEN 1 ELSE 0 END) as unresolvedClientErrors
        FROM system_logs
      `),
    ]);

    const sRow = statsRes.rows[0] || {};
    return NextResponse.json({
      logs: rowsRes.rows,
      total: Number(countRes.rows[0]?.total || 0),
      page,
      pageSize,
      stats: {
        totalLogs: Number(sRow.totalLogs || 0),
        unresolvedAnomalies: Number(sRow.unresolvedAnomalies || 0),
        errors24h: Number(sRow.errors24h || 0),
        security24h: Number(sRow.security24h || 0),
        unresolvedClientErrors: Number(sRow.unresolvedClientErrors || 0),
      },
    });
  },
  { source: 'api', target: 'admin/logs' }
);

/** 標記異常為已處理或批次結案 */
export const PATCH = withLoggedRoute(
  'ADMIN_RESOLVE_LOGS',
  async (request: Request) => {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: '權限不足' }, { status: 403 });
    }

    const body = await request.json();
    const db = getDb();

    if (body.action === 'resolve_all_anomalies') {
      const note = body.resolve_note ? String(body.resolve_note).trim() : '管理員批次確認歸檔';
      await db.execute({
        sql: `
          UPDATE system_logs
          SET is_resolved = 1, resolved_by = ?, resolved_at = CURRENT_TIMESTAMP, resolve_note = ?
          WHERE level IN ('WARN', 'ERROR', 'CRITICAL', 'SECURITY') AND is_resolved = 0
        `,
        args: [user.username, note],
      });
      return NextResponse.json({ success: true, message: '已將所有待處理異常標記為已解決' });
    }

    const logId = Number(body.logId);
    if (!logId || Number.isNaN(logId)) {
      return NextResponse.json({ error: '缺少有效的日誌編號' }, { status: 400 });
    }

    const nextResolved = body.is_resolved === false || body.is_resolved === 0 ? 0 : 1;
    const note = body.resolve_note ? String(body.resolve_note).trim() : '';

    await db.execute({
      sql: `
        UPDATE system_logs
        SET
          is_resolved = ?,
          resolved_by = ?,
          resolved_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END,
          resolve_note = ?
        WHERE log_id = ?
      `,
      args: [nextResolved, nextResolved ? user.username : null, nextResolved, note, logId],
    });

    return NextResponse.json({
      success: true,
      message: nextResolved ? '已標記為已解決' : '已重新開啟異常追蹤',
    });
  },
  { source: 'api', target: 'admin/logs' }
);

/** 刪除指定日誌或清除已解決／一般歷史日誌 */
export const DELETE = withLoggedRoute(
  'ADMIN_DELETE_LOGS',
  async (request: Request) => {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: '權限不足' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode');
    const logId = Number(searchParams.get('logId'));
    const db = getDb();

    if (mode === 'prune_resolved') {
      const delRes = await db.execute(
        "DELETE FROM system_logs WHERE is_resolved = 1 AND created_at < datetime('now', '-7 days')"
      );
      return NextResponse.json({
        success: true,
        deletedCount: delRes.rowsAffected || 0,
        message: `已清理 ${delRes.rowsAffected || 0} 筆 7 天前已解決之歷史日誌`,
      });
    }

    if (!logId || Number.isNaN(logId)) {
      return NextResponse.json({ error: '請指定要刪除的日誌編號' }, { status: 400 });
    }

    await db.execute({
      sql: 'DELETE FROM system_logs WHERE log_id = ?',
      args: [logId],
    });

    return NextResponse.json({ success: true, message: '日誌已刪除' });
  },
  { source: 'api', target: 'admin/logs' }
);
