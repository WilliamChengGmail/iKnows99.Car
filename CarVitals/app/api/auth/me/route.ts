import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { canUploadAttachments, normalizeMembershipTier } from '@/lib/membership';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export const GET = withLoggedRoute(
  'AUTH_ME',
  async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: '未登入' }, { status: 401 });
  }

  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT id, username, email, role, membership_tier, theme_pref, locale_pref, must_change_password, created_at FROM users WHERE id = ? LIMIT 1',
    args: [user.userId]
  });

  if (res.rows.length === 0) {
    return NextResponse.json({ error: '使用者不存在' }, { status: 404 });
  }

  const userData = res.rows[0];
  const roleStr = userData.role ? String(userData.role) : 'owner';
  const tier = normalizeMembershipTier(
    userData.membership_tier ? String(userData.membership_tier) : null
  );

  return NextResponse.json({
    user: {
      ...userData,
      membership_tier: roleStr === 'admin' ? 'premium' : tier,
      canUploadAttachments: canUploadAttachments(roleStr, tier),
      mustChangePassword: Number(userData.must_change_password) === 1,
    }
  });
},
  { source: 'auth', target: 'auth/me' }
);
