// scripts/test-system-logs.mjs
// 驗證全站系統日誌追蹤 (system_logs)、安全攔截 (401/403)、前端異常上報、後台異常結案與清理

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001';

async function apiFetch(route, options = {}) {
  return fetch(`${BASE_URL}${route}`, {
    ...options,
    signal: AbortSignal.timeout(90000),
  });
}

async function runTests() {
  console.log('🚀 開始驗證網站完整 Log 與後台異常監控 E2E 流程...\n');

  let adminHeaders = {};
  const createdLogIdsToClean = [];

  try {
    // 1. 觸發未登入存取 /api/admin/logs (預期 403 + 記錄 SECURITY log)
    console.log('[1/5] 驗證未登入存取後台日誌 API 遭攔截並寫入 SECURITY 紀錄...');
    const unauthLogs = await apiFetch('/api/admin/logs');
    if (unauthLogs.status !== 403 && unauthLogs.status !== 401) {
      throw new Error(`預期未登入應遭拒絕，實際 ${unauthLogs.status}`);
    }

    // 2. 觸發一次錯誤登入 + 正式 admin 登入
    console.log('\n[2/5] 驗證錯誤登入 (SECURITY 401) 與正常登入 (INFO 200) 皆寫入 system_logs...');
    const badLoginMarker = `e2e_bad_user_${Date.now()}`;
    const badLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: badLoginMarker, password: 'wrong' }),
    });
    if (badLogin.status !== 401) {
      throw new Error(`預期錯誤登入回傳 401，實際 ${badLogin.status}`);
    }

    const adminLoginRes = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123456' }),
    });
    if (!adminLoginRes.ok) throw new Error(`admin 登入失敗: ${adminLoginRes.status}`);
    const adminLogin = await adminLoginRes.json();
    adminHeaders = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminLogin.token}`,
    };

    const recentRes = await (await apiFetch('/api/admin/logs?mode=all&pageSize=20', { headers: adminHeaders })).json();
    const logs = recentRes.logs || [];
    const foundSec = logs.find((l) => l.action === 'ADMIN_LIST_LOGS' && l.level === 'SECURITY');
    const foundBadLogin = logs.find((l) => l.action === 'AUTH_LOGIN' && Number(l.status_code) === 401);
    const foundGoodLogin = logs.find((l) => l.action === 'AUTH_LOGIN' && Number(l.status_code) === 200 && l.username === 'admin');
    if (!foundSec || !foundBadLogin || !foundGoodLogin) {
      throw new Error('未在 /api/admin/logs 中找到預期的 SECURITY / 登入軌跡紀錄');
    }
    createdLogIdsToClean.push(foundSec.log_id, foundBadLogin.log_id, foundGoodLogin.log_id);
    console.log('  ✅ 已成功捕獲未授權存取 SECURITY 紀錄與登入軌跡');

    // 3. 驗證前端異常上報 (POST /api/logs/client)
    console.log('\n[3/5] 驗證前端執行期異常上報與後台異常過濾視角 (/api/logs/client)...');
    const clientMarker = `E2E_Client_Crash_${Date.now()}`;
    const clientErrRes = await apiFetch('/api/logs/client', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        action: 'CLIENT_WINDOW_ERROR',
        message: clientMarker,
        stack: 'TypeError: Cannot read properties of undefined\n    at TestComponent (test.tsx:10:5)',
        path: '/zh-TW/maintenance',
        level: 'CRITICAL',
      }),
    });
    if (!clientErrRes.ok) throw new Error(`前端異常上報失敗: ${await clientErrRes.text()}`);

    const anomalyRes = await (
      await apiFetch(`/api/admin/logs?mode=anomalies&source=client&q=${encodeURIComponent(clientMarker)}`, {
        headers: adminHeaders,
      })
    ).json();
    const matchedClientLog = (anomalyRes.logs || [])[0];
    if (!matchedClientLog || matchedClientLog.level !== 'CRITICAL' || Number(matchedClientLog.is_resolved) !== 0) {
      throw new Error('後台異常列表未正確查獲剛剛上報的前端 CRITICAL 異常');
    }
    createdLogIdsToClean.push(matchedClientLog.log_id);
    console.log('  ✅ 前端異常上報與堆疊追蹤儲存驗證通過');

    // 4. 驗證管理員標記異常為已解決 (PATCH /api/admin/logs)
    console.log('\n[4/5] 驗證管理員標記異常已解決並記錄處理備註 (PATCH /api/admin/logs)...');
    const patchRes = await apiFetch('/api/admin/logs', {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({
        logId: matchedClientLog.log_id,
        is_resolved: 1,
        resolve_note: 'E2E驗證已確認處理',
      }),
    });
    if (!patchRes.ok) throw new Error(`標記解決失敗: ${await patchRes.text()}`);

    const checkResolved = await (
      await apiFetch(`/api/admin/logs?mode=anomalies&resolved=resolved&q=${encodeURIComponent(clientMarker)}`, {
        headers: adminHeaders,
      })
    ).json();
    const resolvedRow = (checkResolved.logs || [])[0];
    if (!resolvedRow || Number(resolvedRow.is_resolved) !== 1 || resolvedRow.resolved_by !== 'admin') {
      throw new Error('異常結案狀態或處理人紀錄不符');
    }
    console.log('  ✅ 異常追蹤結案與備註持久化驗證通過');

    // 5. 清理本次 E2E 產生之測試日誌，避免污染正式維運清單
    console.log('\n[5/5] 清理 E2E 測試產生之暫存日誌...');
    for (const id of createdLogIdsToClean) {
      await apiFetch(`/api/admin/logs?logId=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: adminHeaders,
      });
    }
    console.log(`  ✅ 已清理 ${createdLogIdsToClean.length} 筆測試日誌紀錄`);

    console.log('\n🎉 網站完整 Log 與後台異常監控 E2E 測試全數通過！');
  } finally {
    // 確保異常中斷時也盡力清理測試日誌
    if (adminHeaders.Authorization) {
      for (const id of createdLogIdsToClean) {
        await apiFetch(`/api/admin/logs?logId=${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: adminHeaders,
        }).catch(() => {});
      }
    }
  }
}

runTests().catch((err) => {
  console.error('❌ 系統日誌與異常監控 E2E 測試失敗:', err);
  process.exit(1);
});
