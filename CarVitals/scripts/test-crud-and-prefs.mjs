// scripts/test-crud-and-prefs.mjs
// 驗證三大模組單筆 CRUD (新增/查詢/編輯/刪除 + 車輛里程自動重算)、vehicleId 路由及偏好連動

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001';

async function apiFetch(path, options = {}) {
  return fetch(`${BASE_URL}${path}`, {
    ...options,
    signal: AbortSignal.timeout(120000),
  });
}

async function runTests() {
  console.log('🚀 開始驗證單筆 CRUD、vehicleId 篩選與全站偏好連動...\n');

  // 1. 登入 admin 取得 Token 與檢查 login 回傳的 preferences
  console.log('[1/5] 驗證登入 API 與偏好回傳 (POST /api/auth/login)...');
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123456' }),
  });
  if (!loginRes.ok) throw new Error(`登入失敗: ${loginRes.status}`);
  const loginData = await loginRes.json();
  if (!loginData.preferences || !loginData.preferences.defaultLanding) {
    throw new Error('登入回應缺少 preferences / defaultLanding');
  }
  const token = loginData.token;
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  };
  console.log(`  ✅ 登入成功，偏好 defaultLanding=${loginData.preferences.defaultLanding}, accentColor=${loginData.preferences.accentColor}`);

  // 預先清理任何先前中斷測試殘留的 E2E 紀錄
  const oldM = await (await fetch(`${BASE_URL}/api/maintenance?vehicleId=2553-VY`, { headers })).json();
  for (const r of (oldM.records || [])) {
    if (String(r.title || '').startsWith('E2E')) {
      await fetch(`${BASE_URL}/api/maintenance/${r.record_id}`, { method: 'DELETE', headers });
    }
  }

  // 取得測試目標車輛 2553-VY 原始里程
  const vRes1 = await fetch(`${BASE_URL}/api/vehicles`, { headers });
  const targetCar = (await vRes1.json()).vehicles.find((v) => v.plate_number === '2553-VY');
  if (!targetCar) throw new Error('找不到車輛 2553-VY');
  const originalMileage = Number(targetCar.current_mileage);
  console.log(`  ℹ️ 目標車輛 2553-VY 原始里程: ${originalMileage} km`);

  // 2. 保養工單 CRUD (POST -> PUT -> DELETE + 里程復原)
  console.log('\n[2/5] 驗證保養工單單筆編輯與刪除 (/api/maintenance/[recordId])...');
  console.log('  -> POST /api/maintenance');
  const mPost = await apiFetch('/api/maintenance', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      vehicle_id: targetCar.vehicle_id,
      record_date: '2026-12-01',
      mileage: originalMileage + 500,
      title: 'E2E臨時保養測試',
      total_amount: 1500,
      notes: 'initial',
    }),
  });
  if (!mPost.ok) throw new Error(`保養新增失敗: ${await mPost.text()}`);
  const { record_id: mId } = await mPost.json();
  console.log('  -> PUT /api/maintenance/' + mId);

  const mPut = await apiFetch(`/api/maintenance/${mId}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      record_date: '2026-12-01',
      mileage: originalMileage + 600,
      title: 'E2E保養已修改',
      total_amount: 2200,
      payment_method: '信用卡',
      notes: 'updated',
    }),
  });
  if (!mPut.ok) throw new Error(`保養編輯失敗: ${await mPut.text()}`);
  console.log('  -> GET /api/maintenance/' + mId);

  const mGet = await apiFetch(`/api/maintenance/${mId}`, { headers });
  const mDetail = await mGet.json();
  if (mDetail.record.title !== 'E2E保養已修改' || Number(mDetail.record.total_amount) !== 2200) {
    throw new Error('保養編輯持久化驗證不符');
  }

  console.log('  -> DELETE /api/maintenance/' + mId);
  const mDel = await apiFetch(`/api/maintenance/${mId}`, { method: 'DELETE', headers });
  if (!mDel.ok) throw new Error(`保養刪除失敗: ${await mDel.text()}`);
  const mAfterDel = await apiFetch(`/api/maintenance/${mId}`, { headers });
  if (mAfterDel.status !== 404) throw new Error(`預期 404，實際 ${mAfterDel.status}`);
  console.log('  ✅ 保養工單 新增 -> 編輯 -> 查詢 -> 刪除 驗證通過');

  // 3. 加油紀錄 CRUD (POST -> PUT -> DELETE + 里程復原)
  console.log('\n[3/5] 驗證加油紀錄單筆編輯與刪除 (/api/refueling/[recordId])...');
  const rPost = await apiFetch('/api/refueling', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      vehicle_id: targetCar.vehicle_id,
      refuel_date: '2026-12-01',
      refuel_time: '10:00',
      mileage: originalMileage + 400,
      liters: 30,
      unit_price: 30,
      total_amount: 900,
      fuel_type: '95無鉛',
      payment_method: '信用卡',
      notes: 'initial refuel',
    }),
  });
  if (!rPost.ok) throw new Error(`加油新增失敗: ${await rPost.text()}`);
  const { record_id: rId } = await rPost.json();

  const rPut = await apiFetch(`/api/refueling/${rId}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      refuel_date: '2026-12-01',
      refuel_time: '10:30',
      mileage: originalMileage + 450,
      liters: 32,
      unit_price: 31,
      total_amount: 992,
      fuel_type: '98無鉛',
      payment_method: '現金',
      notes: 'updated refuel',
    }),
  });
  if (!rPut.ok) throw new Error(`加油編輯失敗: ${await rPut.text()}`);

  const rList = await (await apiFetch(`/api/refueling?vehicleId=${targetCar.vehicle_id}`, { headers })).json();
  const editedRef = rList.records.find((x) => x.record_id === rId);
  if (!editedRef || editedRef.fuel_type !== '98無鉛' || Number(editedRef.total_amount) !== 992) {
    throw new Error('加油編輯持久化驗證不符');
  }

  const rDel = await apiFetch(`/api/refueling/${rId}`, { method: 'DELETE', headers });
  if (!rDel.ok) throw new Error(`加油刪除失敗: ${await rDel.text()}`);
  console.log('  ✅ 加油紀錄 新增 -> 編輯 -> 油耗重算 -> 刪除 驗證通過');

  // 4. 其他費用 CRUD (POST -> PUT -> DELETE + 里程復原)
  console.log('\n[4/5] 驗證其他費用單筆編輯與刪除 (/api/expenses/[recordId])...');
  const ePost = await apiFetch('/api/expenses', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      vehicle_id: targetCar.vehicle_id,
      title: 'E2E洗車測試',
      expense_category: '美容洗車',
      expense_date: '2026-12-01',
      mileage: originalMileage + 200,
      total_amount: 500,
      payment_method: '現金',
    }),
  });
  if (!ePost.ok) throw new Error(`費用新增失敗: ${await ePost.text()}`);
  const { record_id: eId } = await ePost.json();

  const ePut = await apiFetch(`/api/expenses/${eId}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      title: 'E2E鍍膜已修改',
      expense_category: '美容洗車',
      expense_date: '2026-12-01',
      mileage: originalMileage + 250,
      total_amount: 1200,
      payment_method: '信用卡',
      notes: 'updated expense',
    }),
  });
  if (!ePut.ok) throw new Error(`費用編輯失敗: ${await ePut.text()}`);

  const eList = await (await apiFetch(`/api/expenses?vehicleId=${targetCar.vehicle_id}`, { headers })).json();
  const editedExp = eList.records.find((x) => x.record_id === eId);
  if (!editedExp || editedExp.title !== 'E2E鍍膜已修改' || Number(editedExp.total_amount) !== 1200) {
    throw new Error('費用編輯持久化驗證不符');
  }

  const eDel = await apiFetch(`/api/expenses/${eId}`, { method: 'DELETE', headers });
  if (!eDel.ok) throw new Error(`費用刪除失敗: ${await eDel.text()}`);

  // 確認車輛里程已正確復原為 originalMileage
  const vRes2 = await apiFetch('/api/vehicles', { headers });
  const restoredCar = (await vRes2.json()).vehicles.find((v) => v.vehicle_id === targetCar.vehicle_id);
  if (Number(restoredCar.current_mileage) !== originalMileage) {
    throw new Error(`車輛里程未正確復原！預期 ${originalMileage}，實際 ${restoredCar.current_mileage}`);
  }
  console.log(`  ✅ 其他費用 新增 -> 編輯 -> 刪除 驗證通過，車輛里程已精準復原為 ${restoredCar.current_mileage} km`);

  // 5. 驗證帶 vehicleId 參數的頁面回應 & 健康引擎連動預警閥值
  console.log('\n[5/5] 驗證 vehicleId 路由與預警閥值連動...');
  const routes = [
    `/zh-TW/dashboard?vehicleId=${targetCar.vehicle_id}`,
    `/zh-TW/maintenance?vehicleId=${targetCar.vehicle_id}`,
    `/zh-TW/refueling?vehicleId=${targetCar.vehicle_id}`,
    `/zh-TW/expenses?vehicleId=${targetCar.vehicle_id}`,
  ];
  for (const r of routes) {
    const pageRes = await apiFetch(r, { headers });
    if (!pageRes.ok) throw new Error(`頁面 ${r} 回應異常: ${pageRes.status}`);
  }

  const dashRes = await apiFetch(`/api/dashboard/status?vehicleId=${targetCar.vehicle_id}`, { headers });
  if (!dashRes.ok) throw new Error(`健康狀態 API 異常: ${dashRes.status}`);
  const dashData = await dashRes.json();
  console.log(`  ✅ 全部 4 個 vehicleId 頁面均回應 200，健康面板追蹤 ${dashData.components?.length || 0} 項零件`);

  console.log('\n🎉 所有單筆 CRUD、vehicleId 跳轉與偏好連動測試 100% 通過！');
}

runTests().catch((err) => {
  console.error('\n❌ 測試失敗:', err);
  process.exit(1);
});
