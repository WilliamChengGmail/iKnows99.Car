import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { isValidMembershipTier } from '@/lib/membership';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export const PUT = withLoggedRoute(
  'ADMIN_UPDATE_USER',
  async (
    request: Request,
    { params }: { params: { userId: string } }
  ) => {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser || currentUser.role !== 'admin') {
      return NextResponse.json({ error: '權限不足' }, { status: 403 });
    }

    const targetUserId = Number(params.userId);
    const { role, membership_tier, is_active } = await request.json();

    const db = getDb();

    const targetRes = await db.execute({
      sql: 'SELECT id, username, role FROM users WHERE id = ? LIMIT 1',
      args: [targetUserId],
    });
    if (targetRes.rows.length === 0) {
      return NextResponse.json({ error: '找不到指定使用者' }, { status: 404 });
    }

    const targetRow = targetRes.rows[0];
    if (targetRow.username === 'admin' && is_active !== undefined && !is_active) {
      return NextResponse.json({ error: '不可停用主系統管理員帳號' }, { status: 400 });
    }

    const updates: string[] = [];
    const args: any[] = [];

    if (role !== undefined) {
      if (!['admin', 'owner', 'viewer'].includes(String(role))) {
        return NextResponse.json({ error: '無效的角色類型' }, { status: 400 });
      }
      if (targetUserId === currentUser.userId && role !== 'admin') {
        return NextResponse.json({ error: '不可降級目前登入中的管理員帳號' }, { status: 400 });
      }
      updates.push('role = ?');
      args.push(role);
      if (role === 'admin' && membership_tier === undefined) {
        updates.push('membership_tier = ?');
        args.push('premium');
      }
    }

    if (membership_tier !== undefined) {
      if (!isValidMembershipTier(membership_tier)) {
        return NextResponse.json({ error: '無效的會員等級（僅支援 standard / premium）' }, { status: 400 });
      }
      updates.push('membership_tier = ?');
      args.push(membership_tier);
    }

    if (is_active !== undefined) {
      updates.push('is_active = ?');
      args.push(is_active ? 1 : 0);
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: '無更新欄位' }, { status: 400 });
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    args.push(targetUserId);

    await db.execute({
      sql: `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
      args,
    });

    return NextResponse.json({ success: true, message: '使用者權限與等級已更新' });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || '更新失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'admin/users' }
);

