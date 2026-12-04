// scripts/test-vehicle-types.mjs
// 驗證電動汽車 (car_ev)、電動機車 (moto_ev)、燃油機車 (moto_fuel) 與燃油汽車 (car_fuel) 全流程 API 與健康度/能耗計算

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
  console.log('🚀 開始驗證四類車型（燃油汽車 / 電動汽車 / 燃油機車 / 電動機車）端對端 API 與計算邏輯...\n');

  const ts = Date.now();
  const testUsername = `vtype_test_${ts}`;
  let testUserId = '';
  const createdVehicleIds = [];
  let tempCatalogPartId = 0;

  try {
    // 1. 驗證 Admin 目錄管理支援 vehicle_type
    console.log('[1/6] 驗證後台維修/零件目錄包含車型作用域與 CRUD...');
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

    const catalogData = await assertOk(
      await apiFetch('/api/admin/catalog', { headers: adminHeaders }),
      '讀取後台目錄'
    );
    const evServices = (catalogData.services || []).filter((s) => s.vehicle_type === 'car_ev');
    const motoServices = (catalogData.services || []).filter((s) => s.vehicle_type === 'moto_fuel' || s.vehicle_type === 'moto_ev');
    const evParts = (catalogData.parts || []).filter((p) => p.vehicle_type === 'car_ev' || p.vehicle_type === 'ev');
    const motoParts = (catalogData.parts || []).filter((p) => p.vehicle_type === 'moto_fuel' || p.vehicle_type === 'moto_ev' || p.vehicle_type === 'motorcycle');

    if (evServices.length === 0 || motoServices.length === 0 || evParts.length === 0 || motoParts.length === 0) {
      throw new Error(
        `目錄缺少車型專屬項目 (car_ev svc:${evServices.length}, moto svc:${motoServices.length}, ev parts:${evParts.length}, moto parts:${motoParts.length})`
      );
    }

    const tempPart = await assertOk(
      await apiFetch('/api/admin/catalog', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          kind: 'part',
          part_name: `測試電動機車電池檢測_${ts}`,
          category: '電系空調',
          vehicle_type: 'moto_ev',
          default_spec: '換電通訊接點檢查',
          default_lifespan_date: '1年',
          default_lifespan_mileage: 5000,
          default_unit_price: 300,
          sort_order: 99,
        }),
      }),
      '新增指定車型零件目錄'
    );
    tempCatalogPartId = tempPart.id;

    await assertOk(
      await apiFetch(`/api/admin/catalog/${tempCatalogPartId}`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({ kind: 'part', vehicle_type: 'ev', is_active: 1 }),
      }),
      '更新零件適用車型'
    );
    console.log(`  ✅ 目錄檢核通過 (EV服務 ${evServices.length} / 機車服務 ${motoServices.length} / EV零件 ${evParts.length} / 機車零件 ${motoParts.length})`);

    // 2. 註冊臨時測試車主帳號，建立四種車型
    console.log('\n[2/6] 建立臨時測試車主並登記四類車型...');
    const regRes = await assertOk(
      await apiFetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: testUsername,
          password: 'TestUser123!',
          email: `${testUsername}@example.com`,
        }),
      }),
      '註冊測試車主'
    );
    testUserId = regRes.user?.user_id || '';
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regRes.token}`,
    };

    const specs = [
      { key: 'car_fuel', plate: `CAR-${String(ts).slice(-4)}`, brand: 'Toyota', model: 'RAV4', mileage: 25000, expectedFuel: '95無鉛汽油' },
      { key: 'car_ev', plate: `EV-${String(ts).slice(-4)}`, brand: 'Tesla', model: 'Model Y', mileage: 10500, expectedFuel: '純電' },
      { key: 'moto_fuel', plate: `MF-${String(ts).slice(-4)}`, brand: 'Yamaha', model: 'Cygnus', mileage: 1800, expectedFuel: '95無鉛汽油' },
      { key: 'moto_ev', plate: `ME-${String(ts).slice(-4)}`, brand: 'Gogoro', model: 'SuperSport', mileage: 4800, expectedFuel: '換電 / 純電' },
    ];

    const byType = {};
    for (const s of specs) {
      const created = await assertOk(
        await apiFetch('/api/vehicles', {
          method: 'POST',
          headers: ownerHeaders,
          body: JSON.stringify({
            vehicle_type: s.key,
            plate_number: s.plate,
            nickname: `測試_${s.key}`,
            brand: s.brand,
            model: s.model,
            current_mileage: s.mileage,
          }),
        }),
        `登記車型 ${s.key}`
      );
      if (!created.vehicle_id) {
        throw new Error(`POST /api/vehicles 未回傳 vehicle_id: ${JSON.stringify(created)}`);
      }
      createdVehicleIds.push(created.vehicle_id);
    }

    const vListData = await assertOk(
      await apiFetch('/api/vehicles', { headers: ownerHeaders }),
      '取得測試車主的車輛清單'
    );
    const vRows = vListData.vehicles || [];
    for (const s of specs) {
      const found = vRows.find((r) => r.plate_number === s.plate.toUpperCase());
      if (!found) {
        throw new Error(`GET /api/vehicles 未找到剛建立的車牌 ${s.plate}`);
      }
      if (found.vehicle_type !== s.key) {
        throw new Error(`回傳車型不符: 預期 ${s.key}，實際 ${found.vehicle_type}`);
      }
      if (found.fuel_type !== s.expectedFuel) {
        throw new Error(`預設能源種類不符: 預期 ${s.expectedFuel}，實際 ${found.fuel_type}`);
      }
      byType[s.key] = found;
    }

    // 驗證 PUT 車型更新
    await assertOk(
      await apiFetch('/api/vehicles', {
        method: 'PUT',
        headers: ownerHeaders,
        body: JSON.stringify({
          vehicle_id: byType.car_fuel.vehicle_id,
          vehicle_type: 'car_fuel',
          displacement: '1987 c.c.',
        }),
      }),
      '更新車輛資料'
    );
    console.log('  ✅ 四類車型建立與更新驗證通過');

    // 3. 驗證機車高油耗 (> 40 km/L) 與電動車 kWh 能耗計算
    console.log('\n[3/6] 驗證機車高油耗門檻 (50 km/L) 與電動汽車充電紀錄 (km/kWh)...');
    const mfId = byType.moto_fuel.vehicle_id;
    await assertOk(
      await apiFetch('/api/refueling', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          vehicle_id: mfId,
          refuel_date: '2026-12-01',
          mileage: 1000,
          liters: 4.5,
          total_amount: 135,
          fuel_type: '95無鉛',
        }),
      }),
      '機車第一筆加油'
    );
    await assertOk(
      await apiFetch('/api/refueling', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          vehicle_id: mfId,
          refuel_date: '2026-12-03',
          mileage: 1250,
          liters: 5,
          total_amount: 150,
          fuel_type: '95無鉛',
        }),
      }),
      '機車第二筆加油 (250km / 5L = 50 km/L)'
    );

    const mfRefuel = await assertOk(
      await apiFetch(`/api/refueling?vehicleId=${mfId}`, { headers: ownerHeaders }),
      '讀取機車加油統計'
    );
    if (Number(mfRefuel.stats?.avgEfficiency) !== 50) {
      throw new Error(`機車 50 km/L 油耗不應被舊 <40 上限過濾，實際 avgEfficiency=${mfRefuel.stats?.avgEfficiency}`);
    }

    const evId = byType.car_ev.vehicle_id;
    await assertOk(
      await apiFetch('/api/refueling', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          vehicle_id: evId,
          refuel_date: '2026-12-01',
          mileage: 10000,
          liters: 40,
          total_amount: 320,
          fuel_type: '直流快充 (DC)',
        }),
      }),
      'EV 第一筆充電'
    );
    await assertOk(
      await apiFetch('/api/refueling', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          vehicle_id: evId,
          refuel_date: '2026-12-03',
          mileage: 10300,
          liters: 50,
          total_amount: 400,
          fuel_type: '直流快充 (DC)',
        }),
      }),
      'EV 第二筆充電 (300km / 50kWh = 6 km/kWh)'
    );

    const evRefuel = await assertOk(
      await apiFetch(`/api/refueling?vehicleId=${evId}`, { headers: ownerHeaders }),
      '讀取 EV 充電統計'
    );
    if (Number(evRefuel.stats?.avgEfficiency) !== 6) {
      throw new Error(`電動車電耗預期 6 km/kWh，實際 avgEfficiency=${evRefuel.stats?.avgEfficiency}`);
    }
    console.log(`  ✅ 能耗統計驗證通過：燃油機車 ${mfRefuel.stats.avgEfficiency} km/L，電動汽車 ${evRefuel.stats.avgEfficiency} km/kWh`);

    // 4. 驗證不同車型保養工單與零件預設健康壽命基準
    console.log('\n[4/6] 驗證機車 (1,000km) 與電動車 (40,000km) 預設保養壽命健康評估...');
    await assertOk(
      await apiFetch('/api/maintenance', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          vehicle_id: mfId,
          record_date: '2026-11-20',
          mileage: 1000,
          title: '機車小保養（機油＋齒輪油）',
          total_amount: 450,
          items: [
            { item_name: '機車機油', spec_detail: '10W-40', quantity: 1, unit_price: 350, subtotal: 350 },
          ],
        }),
      }),
      '建立機車機油保養紀錄'
    );

    // 機車目前里程為 1800 km（大於上次保養 1000），剩餘 200 km 應落在 warning
    const mfHealth = await assertOk(
      await apiFetch(`/api/dashboard/status?vehicleId=${mfId}`, { headers: ownerHeaders }),
      '讀取機車健康狀態'
    );
    const mfOilComp = (mfHealth.components || []).find((c) => c.itemName === '機車機油');
    if (!mfOilComp || mfOilComp.status !== 'warning' || mfOilComp.remainingKm !== 200) {
      throw new Error(`機車機油預期 1000km 基準且剩餘 200km/warning，實際: ${JSON.stringify(mfOilComp)}`);
    }

    await assertOk(
      await apiFetch('/api/maintenance', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          vehicle_id: evId,
          record_date: '2026-11-20',
          mileage: 10000,
          title: '電驅減速機油更換',
          total_amount: 2400,
          items: [
            { item_name: '減速機油', spec_detail: 'EV 專用', quantity: 1, unit_price: 2400, subtotal: 2400 },
          ],
        }),
      }),
      '建立 EV 減速機油保養紀錄'
    );

    const evHealth = await assertOk(
      await apiFetch(`/api/dashboard/status?vehicleId=${evId}`, { headers: ownerHeaders }),
      '讀取 EV 健康狀態'
    );
    const evGearComp = (evHealth.components || []).find((c) => c.itemName === '減速機油');
    if (!evGearComp || evGearComp.status !== 'good' || evGearComp.remainingKm !== 39500) {
      throw new Error(`EV 減速機油預期 40000km 基準且剩餘 39500km/good，實際: ${JSON.stringify(evGearComp)}`);
    }
    console.log(`  ✅ 健康計算基準通過：機車機油剩 ${mfOilComp.remainingKm} km (${mfOilComp.status})，EV減速機油剩 ${evGearComp.remainingKm} km (${evGearComp.status})`);

    // 5. 驗證雙語頁面可達性
    console.log('\n[5/6] 驗證繁中與英文版頁面 HTTP 200 回應...');
    for (const pagePath of ['/zh-TW/vehicles', '/en/vehicles', '/zh-TW/refueling', '/en/refueling', '/zh-TW/maintenance', '/en/maintenance']) {
      const pRes = await apiFetch(pagePath);
      if (pRes.status !== 200) {
        throw new Error(`頁面 ${pagePath} 回傳異常狀態 ${pRes.status}`);
      }
    }
    console.log('  ✅ 雙語前端路由皆回傳 HTTP 200');

    console.log('\n🎉 所有四類車型整合與端對端驗證皆通過！');
  } finally {
    // 6. 清理測試資料，確保資料庫乾淨無殘留
    console.log('\n[6/6] 清理測試帳號與暫存目錄資料...');
    if (tempCatalogPartId && dbUrl) {
      try {
        const db = createClient({ url: dbUrl, authToken: dbAuthToken });
        await db.execute({ sql: 'DELETE FROM maintenance_part_catalog WHERE id = ?', args: [tempCatalogPartId] });
      } catch (e) {
        console.warn('清理目錄暫存項目時發生警告:', e.message);
      }
    }
    if (dbUrl) {
      try {
        const db = createClient({ url: dbUrl, authToken: dbAuthToken });
        const testUsers = await db.execute("SELECT id FROM users WHERE username LIKE 'vtype_test_%'");
        const userIds = testUsers.rows.map((r) => r.id);
        for (const uId of userIds) {
          const vRows = await db.execute({ sql: 'SELECT vehicle_id FROM vehicles WHERE user_id = ?', args: [uId] });
          for (const vr of vRows.rows) {
            const vId = vr.vehicle_id;
            await db.execute({
              sql: 'DELETE FROM maintenance_attachments WHERE record_id IN (SELECT record_id FROM maintenance_records WHERE vehicle_id = ?)',
              args: [vId],
            });
            await db.execute({
              sql: 'DELETE FROM maintenance_items WHERE record_id IN (SELECT record_id FROM maintenance_records WHERE vehicle_id = ?)',
              args: [vId],
            });
            await db.execute({ sql: 'DELETE FROM maintenance_records WHERE vehicle_id = ?', args: [vId] });
            await db.execute({
              sql: 'DELETE FROM refueling_attachments WHERE record_id IN (SELECT record_id FROM refueling_records WHERE vehicle_id = ?)',
              args: [vId],
            });
            await db.execute({ sql: 'DELETE FROM refueling_records WHERE vehicle_id = ?', args: [vId] });
            await db.execute({
              sql: 'DELETE FROM expense_attachments WHERE record_id IN (SELECT record_id FROM other_expense_records WHERE vehicle_id = ?)',
              args: [vId],
            });
            await db.execute({ sql: 'DELETE FROM other_expense_records WHERE vehicle_id = ?', args: [vId] });
            await db.execute({ sql: 'DELETE FROM component_alerts WHERE vehicle_id = ?', args: [vId] });
            await db.execute({ sql: 'DELETE FROM vehicles WHERE vehicle_id = ?', args: [vId] });
          }
          await db.execute({ sql: 'DELETE FROM system_logs WHERE user_id = ?', args: [uId] });
          await db.execute({ sql: 'DELETE FROM users WHERE id = ?', args: [uId] });
        }
        await db.execute("DELETE FROM system_logs WHERE username LIKE 'vtype_test_%' OR path LIKE '%vtype_test_%'");
      } catch (e) {
        console.warn('清理測試車籍資料時發生警告:', e.message);
      }
    }
    console.log('  ✅ 測試資料清理完成');
  }
}

runTests().catch((err) => {
  console.error('\n❌ 測試失敗:', err);
  process.exit(1);
});
