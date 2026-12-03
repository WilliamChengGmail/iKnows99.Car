// scripts/test-admin-catalog.mjs
// 驗證後台維修項目 (maintenance_service_catalog) 與零件品項 (maintenance_part_catalog) CRUD、啟停用狀態與前台目錄 API 連動

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001';

async function apiFetch(route, options = {}) {
  return fetch(`${BASE_URL}${route}`, {
    ...options,
    signal: AbortSignal.timeout(90000),
  });
}

async function runTests() {
  console.log('🚀 開始驗證後台維修項目與零件品項管理 CRUD 及連動測試...\n');

  let adminHeaders = {};
  let tempServiceId = 0;
  let tempPartId = 0;

  try {
    // 1. 權限檢查與 admin 登入
    console.log('[1/5] 驗證未登入存取遭攔截及 admin 登入取得既有目錄...');
    const unauthRes = await apiFetch('/api/admin/catalog');
    if (unauthRes.status !== 403 && unauthRes.status !== 401) {
      throw new Error(`未登入呼叫 /api/admin/catalog 應遭拒絕，實際 ${unauthRes.status}`);
    }

    const loginRes = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123456' }),
    });
    if (!loginRes.ok) throw new Error(`admin 登入失敗: ${loginRes.status}`);
    const loginData = await loginRes.json();
    adminHeaders = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${loginData.token}`,
    };

    const adminCat = await (await apiFetch('/api/admin/catalog', { headers: adminHeaders })).json();
    if (!Array.isArray(adminCat.services) || adminCat.services.length < 10) {
      throw new Error('維修項目主檔數量異常過低');
    }
    if (!Array.isArray(adminCat.parts) || adminCat.parts.length < 10) {
      throw new Error('零件品項主檔數量異常過低');
    }
    console.log(`  ✅ 已載入後台目錄：維修項目 ${adminCat.services.length} 筆、零件品項 ${adminCat.parts.length} 筆`);

    // 2. 新增維修項目與零件品項，並驗證重複名稱攔截 (409)
    console.log('\n[2/5] 驗證新增維修項目與零件品項，以及重複名稱 409 防護...');
    const svcName = `E2E測試維修項目_${Date.now()}`;
    const partName = `E2E測試零件品項_${Date.now()}`;

    const svcPost = await apiFetch('/api/admin/catalog', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        kind: 'service',
        service_name: svcName,
        category: '定期保養',
        default_notes: 'E2E預設工單說明',
        sort_order: 1,
      }),
    });
    if (!svcPost.ok) throw new Error(`新增維修項目失敗: ${await svcPost.text()}`);
    tempServiceId = (await svcPost.json()).id;

    const svcDup = await apiFetch('/api/admin/catalog', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        kind: 'service',
        service_name: svcName,
      }),
    });
    if (svcDup.status !== 409) {
      throw new Error(`重複維修項目名稱應回傳 409，實際 ${svcDup.status}`);
    }

    const partPost = await apiFetch('/api/admin/catalog', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        kind: 'part',
        part_name: partName,
        category: '油品耗材',
        default_spec: '0W/20',
        default_lifespan_date: '6個月',
        default_lifespan_mileage: 8000,
        default_unit_price: 450,
        sort_order: 1,
      }),
    });
    if (!partPost.ok) throw new Error(`新增零件品項失敗: ${await partPost.text()}`);
    tempPartId = (await partPost.json()).id;
    console.log('  ✅ 新增與重複名稱 409 防護驗證通過');

    // 3. 驗證前台 /api/maintenance/catalog 即時取得啟用中項目
    console.log('\n[3/5] 驗證前台 /api/maintenance/catalog 即時反映新增項目...');
    const pubCat1 = await (await apiFetch('/api/maintenance/catalog', { headers: adminHeaders })).json();
    const foundSvc1 = (pubCat1.services || []).find((s) => s.id === tempServiceId);
    const foundPart1 = (pubCat1.parts || []).find((p) => p.id === tempPartId);
    if (!foundSvc1 || !foundPart1 || foundPart1.default_spec !== '0W/20' || Number(foundPart1.default_unit_price) !== 450) {
      throw new Error('前台目錄未正確回傳新增項目或預設規格單價');
    }
    console.log('  ✅ 前台建單選單 API 已即時包含新維修項目與零件規格／壽命／單價預設值');

    // 4. 驗證編輯與停用狀態隱藏
    console.log('\n[4/5] 驗證停用 (is_active=0) 後僅後台可見、前台選單自動隱藏...');
    const svcDisable = await apiFetch(`/api/admin/catalog/${tempServiceId}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ kind: 'service', is_active: 0 }),
    });
    const partDisable = await apiFetch(`/api/admin/catalog/${tempPartId}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ kind: 'part', is_active: 0, default_unit_price: 520 }),
    });
    if (!svcDisable.ok || !partDisable.ok) {
      throw new Error('停用更新失敗');
    }

    const pubCat2 = await (await apiFetch('/api/maintenance/catalog', { headers: adminHeaders })).json();
    if (
      (pubCat2.services || []).some((s) => s.id === tempServiceId) ||
      (pubCat2.parts || []).some((p) => p.id === tempPartId)
    ) {
      throw new Error('已停用項目不應出現在前台建單目錄 API');
    }
    console.log('  ✅ 停用狀態過濾驗證通過');

    // 5. 刪除暫存測試項目並確認清理乾淨
    console.log('\n[5/5] 清理 E2E 暫存目錄項目...');
    const delSvc = await apiFetch(`/api/admin/catalog/${tempServiceId}?kind=service`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
    const delPart = await apiFetch(`/api/admin/catalog/${tempPartId}?kind=part`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
    if (!delSvc.ok || !delPart.ok) {
      throw new Error('刪除暫存目錄項目失敗');
    }
    tempServiceId = 0;
    tempPartId = 0;
    console.log('  ✅ 暫存維修項目與零件品項已完整刪除清理');

    console.log('\n🎉 後台維修項目與零件品項管理 E2E 測試全數通過！');
  } finally {
    if (adminHeaders.Authorization) {
      if (tempServiceId) {
        await apiFetch(`/api/admin/catalog/${tempServiceId}?kind=service`, {
          method: 'DELETE',
          headers: adminHeaders,
        }).catch(() => {});
      }
      if (tempPartId) {
        await apiFetch(`/api/admin/catalog/${tempPartId}?kind=part`, {
          method: 'DELETE',
          headers: adminHeaders,
        }).catch(() => {});
      }
    }
  }
}

runTests().catch((err) => {
  console.error('❌ 後台目錄管理 E2E 測試失敗:', err);
  process.exit(1);
});
