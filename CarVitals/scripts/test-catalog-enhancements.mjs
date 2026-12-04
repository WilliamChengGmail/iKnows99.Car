// scripts/test-catalog-enhancements.mjs
// 驗證 P0+P1+P2：維修項目套餐關聯、雙語名稱、行內更新、批次異動、重複合併、CSV/JSON 批次匯入與歷史帶入 API

import { createClient } from '@libsql/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../.env.local');

let dbUrl = '';
let dbAuthToken = '';
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  content.split('\n').forEach((line) => {
    if (line.startsWith('TURSO_DATABASE_URL=')) dbUrl = line.split('=')[1].trim().replace(/^["']|["']$/g, '');
    if (line.startsWith('TURSO_AUTH_TOKEN=')) dbAuthToken = line.split('=')[1].trim().replace(/^["']|["']$/g, '');
  });
}

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001';

async function apiFetch(route, options = {}) {
  return fetch(`${BASE_URL}${route}`, {
    ...options,
    signal: AbortSignal.timeout(90000),
  });
}

async function assertOk(res, label) {
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`${label} 失敗 (${res.status}): ${txt}`);
  }
  return res.json();
}

async function runTests() {
  console.log('🚀 開始驗證主檔優化 P0+P1+P2 全流程（套餐關聯 / 批次 / 合併 / 匯入 / 雙語）...\n');

  const ts = Date.now();
  const createdServiceIds = [];
  const createdPartIds = [];
  const createdCategoryIds = [];
  const createdRecordIds = [];
  const createdVehicleIds = [];
  const testSuggestionUsername = `cat_suggest_test_${ts}`;

  try {
    // 1. Admin 登入與檢核預設種子套餐與英文名稱
    console.log('[1/6] 驗證預設套餐關聯與雙語目錄欄位...');
    const adminLogin = await assertOk(
      await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin123456' }),
      }),
      'Admin 登入'
    );
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminLogin.token}`,
    };

    const adminCat = await assertOk(
      await apiFetch('/api/admin/catalog', { headers: adminHeaders }),
      '讀取後台目錄'
    );
    const minorSvc = (adminCat.services || []).find((s) => s.service_name === '定期小保養');
    if (!minorSvc || !Array.isArray(minorSvc.preset_parts) || minorSvc.preset_parts.length < 3) {
      throw new Error(`定期小保養預期至少 3 項套餐零件，實際: ${JSON.stringify(minorSvc?.preset_parts)}`);
    }
    if (!minorSvc.service_name_en) {
      throw new Error('定期小保養缺少 service_name_en 翻譯');
    }

    const oilPart = (adminCat.parts || []).find((p) => p.part_name === '機油');
    if (!oilPart || !oilPart.part_name_en) {
      throw new Error('機油缺少 part_name_en 翻譯');
    }
    console.log(`  ✅ 預設套餐檢核通過（定期小保養綁定 ${minorSvc.preset_parts.length} 項零件 / 英文名稱 ${minorSvc.service_name_en}）`);

    // 2. 驗證批次匯入 (batch_import) 與新增項目含套餐綁定
    console.log('\n[2/6] 驗證 JSON/CSV 批次匯入與建立含套餐維修項目...');
    const impNameA = `測試匯入零件A_${ts}`;
    const impNameB = `測試匯入零件B_${ts}`;
    const importRes = await assertOk(
      await apiFetch('/api/admin/catalog', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          action: 'batch_import',
          kind: 'part',
          rows: [
            {
              part_name: impNameA,
              part_name_en: `Imported Part A ${ts}`,
              category: '油品耗材',
              vehicle_type: 'car_ev',
              default_spec: 'EV-Spec',
              default_lifespan_date: '1年',
              default_lifespan_mileage: 20000,
              default_unit_price: 900,
            },
            {
              part_name: impNameB,
              part_name_en: `Imported Part B ${ts}`,
              category: '油品耗材',
              vehicle_type: 'all',
              default_unit_price: 450,
            },
          ],
        }),
      }),
      '批次匯入零件'
    );
    if (importRes.inserted !== 2) {
      throw new Error(`批次匯入預期新增 2 筆，實際: ${JSON.stringify(importRes)}`);
    }

    const afterImport = await assertOk(
      await apiFetch('/api/admin/catalog', { headers: adminHeaders }),
      '重讀目錄取得匯入編號'
    );
    const partA = afterImport.parts.find((p) => p.part_name === impNameA);
    const partB = afterImport.parts.find((p) => p.part_name === impNameB);
    if (!partA || !partB) throw new Error('未找到剛匯入的測試零件');
    createdPartIds.push(partA.id, partB.id);

    const svcName = `測試套餐維修項目_${ts}`;
    const svcRes = await assertOk(
      await apiFetch('/api/admin/catalog', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          kind: 'service',
          service_name: svcName,
          service_name_en: `Preset Test Service ${ts}`,
          category: '定期保養',
          vehicle_type: 'car_ev',
          preset_parts: [{ part_id: partA.id, default_quantity: 2 }],
        }),
      }),
      '建立含套餐維修項目'
    );
    createdServiceIds.push(svcRes.id);

    // 3. 驗證前台 /api/maintenance/catalog 回傳即時套餐
    console.log('\n[3/6] 驗證前台選單 API 即時包含新套餐與英文欄位...');
    const frontCat = await assertOk(
      await apiFetch('/api/maintenance/catalog', { headers: adminHeaders }),
      '讀取前台目錄'
    );
    const frontSvc = (frontCat.services || []).find((s) => s.id === svcRes.id);
    if (!frontSvc || frontSvc.preset_parts?.length !== 1 || frontSvc.preset_parts[0].default_quantity !== 2) {
      throw new Error(`前台未正確帶出新套餐設定: ${JSON.stringify(frontSvc)}`);
    }
    console.log('  ✅ 前台目錄 API 即時連動套餐成功');

    // 4. 驗證批次修改 (bulk_update) 與合併重複項目 (merge)
    console.log('\n[4/6] 驗證多選批次調整車型與合併重複項目...');
    await assertOk(
      await apiFetch('/api/admin/catalog', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          action: 'bulk_update',
          kind: 'part',
          ids: [partA.id, partB.id],
          updates: { vehicle_type: 'moto_ev' },
        }),
      }),
      '批次調整車型'
    );

    const mergeRes = await assertOk(
      await apiFetch('/api/admin/catalog', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          action: 'merge',
          kind: 'part',
          targetId: partA.id,
          sourceIds: [partB.id],
          updateHistory: false,
          deleteSource: true,
        }),
      }),
      '合併重複零件'
    );
    if (mergeRes.mergedCount !== 1) {
      throw new Error(`預期合併 1 筆來源，實際: ${JSON.stringify(mergeRes)}`);
    }

    const afterMerge = await assertOk(
      await apiFetch('/api/admin/catalog', { headers: adminHeaders }),
      '確認合併結果'
    );
    const updatedA = afterMerge.parts.find((p) => p.id === partA.id);
    const deletedB = afterMerge.parts.find((p) => p.id === partB.id);
    if (!updatedA || updatedA.vehicle_type !== 'moto_ev' || deletedB) {
      throw new Error('批次更新車型或合併刪除未正確生效');
    }
    console.log('  ✅ 批次更新車型與合併工具驗證通過');

    // 5. 驗證 /api/maintenance?includeItems=1&limit=3 歷史帶入與主要項目 CRUD 連動
    console.log('\n[5/6] 驗證工單歷史細項快速帶入與主要項目後台 CRUD 連動...');
    const histRes = await assertOk(
      await apiFetch('/api/maintenance?includeItems=1&limit=3', { headers: adminHeaders }),
      '讀取含細項之歷史工單'
    );
    if (!Array.isArray(histRes.records)) {
      throw new Error('records 回應格式異常');
    }
    if (histRes.records.length > 0 && !Array.isArray(histRes.records[0].items)) {
      throw new Error('includeItems=1 時應回傳 items 陣列');
    }

    const catName = `測試主要項目_${ts}`;
    const catCreate = await assertOk(
      await apiFetch('/api/admin/catalog', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          kind: 'category',
          category_name: catName,
          category_name_en: `Test Category ${ts}`,
          sort_order: 200,
        }),
      }),
      '新增主要項目分類'
    );
    createdCategoryIds.push(catCreate.id);

    const frontWithCat = await assertOk(
      await apiFetch('/api/maintenance/catalog', { headers: adminHeaders }),
      '確認前台主要項目包含新增項'
    );
    if (!(frontWithCat.categories || []).some((c) => c.id === catCreate.id && c.category_name === catName)) {
      throw new Error('前台 /api/maintenance/catalog 未包含剛啟用的主要項目');
    }

    await assertOk(
      await apiFetch(`/api/admin/catalog/${catCreate.id}`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({ kind: 'category', is_active: 0 }),
      }),
      '停用主要項目分類'
    );

    const frontDisabledCat = await assertOk(
      await apiFetch('/api/maintenance/catalog', { headers: adminHeaders }),
      '確認停用後前台隱藏'
    );
    if ((frontDisabledCat.categories || []).some((c) => c.id === catCreate.id)) {
      throw new Error('停用後的主分類不應顯示於前台選單');
    }

    // 確認主要項目依使用次數由高到低排序，且「其他維修」固定排在最後一項
    const catList = frontDisabledCat.categories || [];
    const otherIdx = catList.findIndex((c) => c.category_name === '其他維修');
    if (otherIdx !== -1 && otherIdx !== catList.length - 1) {
      throw new Error(`「其他維修」應固定位於最後一項，實際索引 ${otherIdx}/${catList.length - 1}`);
    }
    const nonOtherCats = catList.filter((c) => c.category_name !== '其他維修');
    for (let i = 1; i < nonOtherCats.length; i++) {
      if (Number(nonOtherCats[i - 1].usage_count || 0) < Number(nonOtherCats[i].usage_count || 0)) {
        throw new Error('非「其他維修」之主要項目應依使用量由高到低排序');
      }
    }

    // 驗證選「其他維修」填寫補充說明 -> 後台看到建議 -> 採納新增並回填工單
    const regUser = await assertOk(
      await apiFetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: testSuggestionUsername,
          password: 'TestUser123!',
          email: `${testSuggestionUsername}@example.com`,
        }),
      }),
      '建立測試車主帳號驗證補充建議'
    );
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regUser.token}`,
    };
    const vehRes = await assertOk(
      await apiFetch('/api/vehicles', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          vehicle_type: 'car_fuel',
          plate_number: `SUG-${String(ts).slice(-4)}`,
          brand: 'Test',
          model: 'Demo',
          current_mileage: 5000,
        }),
      }),
      '建立測試車輛'
    );
    createdVehicleIds.push(vehRes.vehicle_id);

    const rawSugText = `測試全車隔音建議_${ts}`;
    const refinedCatName = `測試隔音工程_${ts}`;
    const mrRes = await assertOk(
      await apiFetch('/api/maintenance', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          vehicle_id: vehRes.vehicle_id,
          record_date: '2026-12-04',
          mileage: 5100,
          title: '全車制震隔音條安裝',
          category: '其他維修',
          suggested_category: rawSugText,
          total_amount: 3500,
        }),
      }),
      '送出含其他維修補充建議工單'
    );
    createdRecordIds.push(mrRes.record_id);

    const adminInbox = await assertOk(
      await apiFetch('/api/admin/catalog', { headers: adminHeaders }),
      '管理員讀取補充建議收件匣'
    );
    const foundSug = (adminInbox.categorySuggestions || []).find(
      (s) => s.suggested_name === rawSugText
    );
    if (!foundSug) {
      throw new Error(`後台未看見車主填寫的補充建議: ${rawSugText}`);
    }

    await assertOk(
      await apiFetch('/api/admin/catalog', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          action: 'adopt_suggested_category',
          rawSuggestion: rawSugText,
          newCategoryName: refinedCatName,
          sort_order: 210,
          migrateRecords: true,
        }),
      }),
      '管理者整理採納建議新增主要項目'
    );

    const verifyMr = await assertOk(
      await apiFetch(`/api/maintenance/${mrRes.record_id}`, { headers: ownerHeaders }),
      '檢查工單是否已自動重新歸類'
    );
    if (verifyMr.record?.category !== refinedCatName || verifyMr.record?.suggested_category !== '') {
      throw new Error(`採納後工單未更新分類: ${JSON.stringify(verifyMr.record)}`);
    }

    const afterAdoptAdmin = await assertOk(
      await apiFetch('/api/admin/catalog', { headers: adminHeaders }),
      '檢查新分類與待整理清單已結案'
    );
    const adoptedCatObj = (afterAdoptAdmin.categories || []).find((c) => c.category_name === refinedCatName);
    if (!adoptedCatObj) throw new Error('新增的建議分類未出現在主檔清單中');
    createdCategoryIds.push(adoptedCatObj.id);
    if ((afterAdoptAdmin.categorySuggestions || []).some((s) => s.suggested_name === rawSugText)) {
      throw new Error('已採納的建議不應繼續留在待整理清單');
    }

    console.log(`  ✅ 歷史工單 (${histRes.records.length} 筆)、主要項目預設排序與「其他維修→補充建議→後台整理採納」全流程通過`);

    // 6. 雙語頁面可達性
    console.log('\n[6/6] 驗證繁中與英文版保養／後台頁面 HTTP 200...');
    for (const p of ['/zh-TW/maintenance', '/en/maintenance', '/zh-TW/admin', '/en/admin']) {
      const r = await apiFetch(p);
      if (r.status !== 200) throw new Error(`${p} 回傳異常 ${r.status}`);
    }
    console.log('  ✅ 全流程驗證全數通過！');
  } finally {
    if (dbUrl) {
      try {
        const db = createClient({ url: dbUrl, authToken: dbAuthToken });
        for (const sId of createdServiceIds) {
          await db.execute({ sql: 'DELETE FROM maintenance_service_parts WHERE service_id = ?', args: [sId] });
          await db.execute({ sql: 'DELETE FROM maintenance_service_catalog WHERE id = ?', args: [sId] });
        }
        for (const pId of createdPartIds) {
          await db.execute({ sql: 'DELETE FROM maintenance_service_parts WHERE part_id = ?', args: [pId] });
          await db.execute({ sql: 'DELETE FROM maintenance_part_catalog WHERE id = ?', args: [pId] });
        }
        for (const rId of createdRecordIds) {
          await db.execute({ sql: 'DELETE FROM maintenance_items WHERE record_id = ?', args: [rId] });
          await db.execute({ sql: 'DELETE FROM maintenance_records WHERE record_id = ?', args: [rId] });
        }
        for (const vId of createdVehicleIds) {
          await db.execute({ sql: 'DELETE FROM vehicles WHERE vehicle_id = ?', args: [vId] });
        }
        const testUsers = await db.execute({
          sql: 'SELECT id FROM users WHERE username = ?',
          args: [testSuggestionUsername],
        });
        for (const u of testUsers.rows) {
          await db.execute({ sql: 'DELETE FROM system_logs WHERE user_id = ?', args: [u.id] });
          await db.execute({ sql: 'DELETE FROM users WHERE id = ?', args: [u.id] });
        }
        for (const cId of createdCategoryIds) {
          await db.execute({ sql: 'DELETE FROM maintenance_service_categories WHERE id = ?', args: [cId] });
        }
        console.log('\n🧹 已清理測試產生之目錄與套餐關聯資料');
      } catch (e) {
        console.warn('清理測試目錄資料發生警告:', e.message);
      }
    }
  }
}

runTests().catch((err) => {
  console.error('\n❌ 測試失敗:', err);
  process.exit(1);
});
