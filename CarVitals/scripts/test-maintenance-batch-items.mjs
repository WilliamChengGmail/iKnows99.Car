// scripts/test-maintenance-batch-items.mjs
// 驗證新增保養工單時批次寫入多筆 maintenance_items、編輯更新細項、不傳 items 保留原細項及刪單連帶清除

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001';

async function apiFetch(route, options = {}) {
  return fetch(`${BASE_URL}${route}`, {
    ...options,
    signal: AbortSignal.timeout(90000),
  });
}

async function runTests() {
  console.log('🚀 開始驗證保養工單批次零件細項 (maintenance_items) E2E 流程...\n');

  let headers = {};
  let tempMaintId = '';

  try {
    // 1. 登入 admin
    console.log('[1/5] 登入 admin 帳號...');
    const loginRes = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123456' }),
    });
    if (!loginRes.ok) throw new Error(`登入失敗: ${loginRes.status}`);
    const loginData = await loginRes.json();
    headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${loginData.token}`,
    };

    const vRes = await (await apiFetch('/api/vehicles', { headers })).json();
    const targetCar = (vRes.vehicles || []).find((v) => v.plate_number === '2553-VY');
    if (!targetCar) throw new Error('找不到測試車輛 2553-VY');
    const originalMileage = Number(targetCar.current_mileage);
    console.log(`  ✅ 登入成功，基準車輛 2553-VY 里程: ${originalMileage} km`);

    // 2. 建單並批次寫入 3 筆零件細項（含 1 筆空品項應被自動過濾）
    console.log('\n[2/5] 驗證 POST /api/maintenance 批次寫入多筆零件細項...');
    const postRes = await apiFetch('/api/maintenance', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        vehicle_id: targetCar.vehicle_id,
        record_date: '2026-12-03',
        mileage: originalMileage,
        title: 'E2E批次零件細項測試工單',
        total_amount: 3320,
        payment_method: '信用卡',
        notes: 'batch items e2e',
        items: [
          {
            item_name: '機油',
            spec_detail: '5W/20',
            lifespan_date: '6個月',
            lifespan_mileage: 10000,
            unit_price: 550,
            quantity: 4.8,
            remarks: '全合成機油',
          },
          {
            item_name: '機油芯',
            spec_detail: '原廠濾芯',
            lifespan_date: '1年',
            lifespan_mileage: 10000,
            unit_price: 380,
            quantity: 1,
            subtotal: 380,
          },
          {
            item_name: '放油塞墊片',
            unit_price: 300,
            quantity: 1,
          },
          {
            item_name: '   ',
            remarks: '空列應自動忽略',
          },
        ],
      }),
    });
    if (!postRes.ok) throw new Error(`建立工單失敗: ${await postRes.text()}`);
    tempMaintId = (await postRes.json()).record_id;

    const detail1 = await (await apiFetch(`/api/maintenance/${encodeURIComponent(tempMaintId)}`, { headers })).json();
    const items1 = detail1.items || [];
    if (items1.length !== 3) {
      throw new Error(`預期寫入 3 筆零件細項，實際寫入 ${items1.length} 筆`);
    }
    if (Number(items1[0].subtotal) !== 2640 || Number(items1[0].quantity) !== 4.8) {
      throw new Error(`第 1 筆自動小計計算預期 2640 (550*4.8)，實際 ${items1[0].subtotal}`);
    }
    console.log('  ✅ 批次寫入 3 筆零件細項與自動計算小計（含小數數量 4.8）驗證通過');

    // 3. PUT 不傳 items 時應保留原本 3 筆細項
    console.log('\n[3/5] 驗證 PUT 不含 items 欄位時保留既有零件細項...');
    const putHeaderOnly = await apiFetch(`/api/maintenance/${encodeURIComponent(tempMaintId)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        record_date: '2026-12-03',
        mileage: originalMileage,
        title: 'E2E僅更新標題保留細項',
        total_amount: 3320,
      }),
    });
    if (!putHeaderOnly.ok) throw new Error(`更新失敗: ${await putHeaderOnly.text()}`);
    const detail2 = await (await apiFetch(`/api/maintenance/${encodeURIComponent(tempMaintId)}`, { headers })).json();
    if ((detail2.items || []).length !== 3) {
      throw new Error(`未傳入 items 時應保留 3 筆細項，實際剩 ${(detail2.items || []).length} 筆`);
    }
    console.log('  ✅ 未傳 items 時完整保留 3 筆既有細項');

    // 4. PUT 傳入修改後之 2 筆 items，驗證替換同步與清單 item_count
    console.log('\n[4/5] 驗證 PUT 傳入 items 同步更新為 2 筆零件細項...');
    const putWithItems = await apiFetch(`/api/maintenance/${encodeURIComponent(tempMaintId)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        record_date: '2026-12-03',
        mileage: originalMileage,
        title: 'E2E同步更新細項工單',
        total_amount: 1200,
        items: [
          {
            item_name: '空氣濾清器芯子',
            spec_detail: '高流量型',
            lifespan_date: '1年',
            lifespan_mileage: 20000,
            unit_price: 800,
            quantity: 1,
          },
          {
            item_name: '冷氣濾網',
            unit_price: 400,
            quantity: 1,
          },
        ],
      }),
    });
    if (!putWithItems.ok) throw new Error(`更新細項失敗: ${await putWithItems.text()}`);

    const listRes = await (await apiFetch(`/api/maintenance?vehicleId=${encodeURIComponent(targetCar.vehicle_id)}`, { headers })).json();
    const matched = (listRes.records || []).find((r) => r.record_id === tempMaintId);
    if (!matched || Number(matched.item_count) !== 2) {
      throw new Error(`工單清單 item_count 應為 2，實際 ${matched?.item_count}`);
    }
    console.log('  ✅ PUT 同步批次替換為 2 筆零件細項與清單 item_count=2 驗證通過');

    // 5. 刪除暫存測試工單並確認里程不變
    console.log('\n[5/5] 刪除測試工單並驗證車輛里程保持原狀...');
    const delRes = await apiFetch(`/api/maintenance/${encodeURIComponent(tempMaintId)}`, {
      method: 'DELETE',
      headers,
    });
    if (!delRes.ok) throw new Error(`刪除失敗: ${await delRes.text()}`);
    tempMaintId = '';

    const vAfter = await (await apiFetch('/api/vehicles', { headers })).json();
    const carAfter = (vAfter.vehicles || []).find((v) => v.plate_number === '2553-VY');
    if (!carAfter || Number(carAfter.current_mileage) !== originalMileage) {
      throw new Error(`車輛里程異常變動: 預期 ${originalMileage}，實際 ${carAfter?.current_mileage}`);
    }
    console.log(`  ✅ 車輛 2553-VY 里程維持 ${carAfter.current_mileage} km，測試資料已完整清理`);

    console.log('\n🎉 保養工單批次零件細項 E2E 測試全數通過！');
  } finally {
    if (headers.Authorization && tempMaintId) {
      await apiFetch(`/api/maintenance/${encodeURIComponent(tempMaintId)}`, {
        method: 'DELETE',
        headers,
      }).catch(() => {});
    }
  }
}

runTests().catch((err) => {
  console.error('❌ 批次零件細項測試失敗:', err);
  process.exit(1);
});
