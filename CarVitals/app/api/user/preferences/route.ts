import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { DEFAULT_PREFERENCES, mergePreferences } from '@/lib/preferences';
import { canUploadAttachments, normalizeMembershipTier } from '@/lib/membership';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export const GET = withLoggedRoute(
  'USER_PREFERENCES_GET',
  async () => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const db = getDb();
    const result = await db.execute({
      sql: 'SELECT role, membership_tier, theme_pref, locale_pref, preferences_json FROM users WHERE id = ? LIMIT 1',
      args: [user.userId],
    });

    if (result.rows.length === 0) {
      return NextResponse.json({ error: '使用者不存在' }, { status: 404 });
    }

    const row = result.rows[0];
    const merged = mergePreferences(
      row.preferences_json ? String(row.preferences_json) : null,
      row.theme_pref ? String(row.theme_pref) : null,
      row.locale_pref ? String(row.locale_pref) : null
    );
    const roleStr = row.role ? String(row.role) : user.role;
    const tier =
      roleStr === 'admin'
        ? 'premium'
        : normalizeMembershipTier(row.membership_tier ? String(row.membership_tier) : null);

    return NextResponse.json({
      preferences: merged,
      account: {
        userId: user.userId,
        username: user.username,
        role: roleStr,
        membershipTier: tier,
        canUploadAttachments: canUploadAttachments(roleStr, tier),
      },
    });
  } catch (error: any) {
    console.error('取得使用者偏好失敗:', error);
    return NextResponse.json({ error: error.message || '取得偏好失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'user/preferences' }
);

export const PUT = withLoggedRoute(
  'USER_PREFERENCES_UPDATE',
  async (request: Request) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const body = await request.json();
    const incomingPrefs = body.preferences || body;

    const db = getDb();

    // 先讀取既有設定以進行深度合併
    const existingRes = await db.execute({
      sql: 'SELECT preferences_json, theme_pref, locale_pref FROM users WHERE id = ? LIMIT 1',
      args: [user.userId],
    });

    if (existingRes.rows.length === 0) {
      return NextResponse.json({ error: '使用者不存在' }, { status: 404 });
    }

    const row = existingRes.rows[0];
    const currentPrefs = mergePreferences(
      row.preferences_json ? String(row.preferences_json) : null,
      row.theme_pref ? String(row.theme_pref) : null,
      row.locale_pref ? String(row.locale_pref) : null
    );

    const updatedPreferences = {
      ...DEFAULT_PREFERENCES,
      ...currentPrefs,
      ...incomingPrefs,
      modules: {
        ...DEFAULT_PREFERENCES.modules,
        ...(currentPrefs.modules || {}),
        ...(incomingPrefs.modules || {}),
        notifications: {
          ...DEFAULT_PREFERENCES.modules.notifications,
          ...(currentPrefs.modules?.notifications || {}),
          ...(incomingPrefs.modules?.notifications || {}),
        },
      },
    };

    const themePref = updatedPreferences.theme || 'dark';
    const localePref = updatedPreferences.locale || 'zh-TW';
    const jsonStr = JSON.stringify(updatedPreferences);

    await db.execute({
      sql: "UPDATE users SET preferences_json = ?, theme_pref = ?, locale_pref = ?, updated_at = datetime('now') WHERE id = ?",
      args: [jsonStr, themePref, localePref, user.userId],
    });

    return NextResponse.json({
      success: true,
      preferences: updatedPreferences,
      message: '使用者環境偏好已成功更新',
    });
  } catch (error: any) {
    console.error('更新使用者偏好失敗:', error);
    return NextResponse.json({ error: error.message || '更新偏好失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'user/preferences' }
);

