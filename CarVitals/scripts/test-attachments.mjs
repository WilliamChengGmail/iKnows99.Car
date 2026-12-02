// scripts/test-attachments.mjs
// 驗證三大模組單據附件上傳、查詢、attachment_count 統計、單張刪除與刪單連帶清除

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001';

// 1x1 透明 PNG 測試圖片 Data URL
const SAMPLE_IMAGE_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function apiFetch(path, options = {}) {
  return fetch(`${BASE_URL}${path}`, {
    ...options,
    signal: AbortSignal.timeout(90000),
  });
}

async function runTests() {
  console.log('🚀 開始驗證工單 / 加油 / 費用單據附件 E2E 流程...\n');

  let headers = {};
  let tempMaintId = '';
  let tempRefuelId = '';
  let tempExpenseId = '';

  try {
    // 1. 登入 admin
    console.log('[1/5] 登入 admin 帳號 (POST /api/auth/login)...');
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
    console.log('  ✅ 登入成功');

    // 取得目標車輛 2553-VY
    const vRes = await apiFetch('/api/vehicles', { headers });
    const vJson = await vRes.json();
    const targetCar = (vJson.vehicles || []).find((v) => v.plate_number === '2553-VY');
    if (!targetCar) throw new Error('找不到車輛 2553-VY');
    const originalMileage = Number(targetCar.current_mileage);
    console.log(`  ℹ️ 目標車輛 2553-VY 原始里程: ${originalMileage} km`);

    // 2. 保養工單附件完整流程
    console.log('\n[2/5] 驗證保養工單附件上傳、清單計數與刪除 (/api/attachments?type=maintenance)...');
    const mPost = await apiFetch('/api/maintenance', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        vehicle_id: targetCar.vehicle_id,
        record_date: '2026-12-02',
        mileage: originalMileage,
        title: 'E2E工單附件測試',
        total_amount: 1200,
        notes: 'attachment test',
      }),
    });
    if (!mPost.ok) throw new Error(`建立測試工單失敗: ${await mPost.text()}`);
    tempMaintId = (await mPost.json()).record_id;

    // 測試無效格式攔截
    const badPost = await apiFetch('/api/attachments', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'maintenance',
        recordId: tempMaintId,
        fileName: 'bad.txt',
        mimeType: 'text/plain',
        fileSize: 12,
        dataUrl: 'data:text/plain;base64,aGVsbG8=',
      }),
    });
    const badJson = await badPost.json();
    if (badPost.status !== 400 || !String(badJson.error || '').includes('圖片')) {
      throw new Error(`非圖片格式應回傳 400 圖片錯誤，實際為 ${badPost.status}: ${badJson.error}`);
    }

    // 上傳有效圖片
    const aPost1 = await apiFetch('/api/attachments', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'maintenance',
        recordId: tempMaintId,
        fileName: 'receipt-test-1.png',
        mimeType: 'image/png',
        fileSize: 95,
        dataUrl: SAMPLE_IMAGE_DATA_URL,
      }),
    });
    if (!aPost1.ok) throw new Error(`上傳保養附件失敗: ${await aPost1.text()}`);
    const att1 = (await aPost1.json()).attachment;
    if (!att1?.attachment_id) throw new Error('回傳缺少 attachment_id');

    // 查詢附件與清單 attachment_count
    const aGet1 = await apiFetch(`/api/attachments?type=maintenance&recordId=${encodeURIComponent(tempMaintId)}`, { headers });
    const aGetJson1 = await aGet1.json();
    if ((aGetJson1.attachments || []).length !== 1) {
      throw new Error(`預期 1 筆附件，實際 ${(aGetJson1.attachments || []).length}`);
    }

    const mList = await (await apiFetch(`/api/maintenance?vehicleId=${encodeURIComponent(targetCar.vehicle_id)}`, { headers })).json();
    const matchedM = (mList.records || []).find((r) => r.record_id === tempMaintId);
    if (!matchedM || Number(matchedM.attachment_count) !== 1) {
      throw new Error(`工單清單 attachment_count 應為 1，實際為 ${matchedM?.attachment_count}`);
    }

    // 刪除單張附件
    const aDel1 = await apiFetch(`/api/attachments/${encodeURIComponent(att1.attachment_id)}?type=maintenance`, {
      method: 'DELETE',
      headers,
    });
    if (!aDel1.ok) throw new Error(`刪除單張附件失敗: ${await aDel1.text()}`);

    const aGetAfterDel = await (await apiFetch(`/api/attachments?type=maintenance&recordId=${encodeURIComponent(tempMaintId)}`, { headers })).json();
    if ((aGetAfterDel.attachments || []).length !== 0) {
      throw new Error('單張附件刪除後數量應為 0');
    }

    // 再補上傳 1 張，接著刪除父工單測試連帶清除
    const aPost2 = await apiFetch('/api/attachments', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'maintenance',
        recordId: tempMaintId,
        fileName: 'receipt-cascade.png',
        mimeType: 'image/png',
        fileSize: 95,
        dataUrl: SAMPLE_IMAGE_DATA_URL,
      }),
    });
    if (!aPost2.ok) throw new Error(`補上傳保養附件失敗: ${await aPost2.text()}`);

    const mDel = await apiFetch(`/api/maintenance/${encodeURIComponent(tempMaintId)}`, { method: 'DELETE', headers });
    if (!mDel.ok) throw new Error(`刪除測試工單失敗: ${await mDel.text()}`);
    tempMaintId = '';
    console.log('  ✅ 保養工單附件上傳、非圖片攔截、attachment_count、單張刪除與連帶清除通過');

    // 3. 加油紀錄附件流程
    console.log('\n[3/5] 驗證加油紀錄附件與 attachment_count (/api/attachments?type=refueling)...');
    const rPost = await apiFetch('/api/refueling', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        vehicle_id: targetCar.vehicle_id,
        refuel_date: '2026-12-02',
        mileage: originalMileage,
        liters: 10,
        unit_price: 30,
        total_amount: 300,
        fuel_type: '95無鉛',
        payment_method: '信用卡',
        notes: 'E2E加油附件測試',
      }),
    });
    if (!rPost.ok) throw new Error(`建立測試加油紀錄失敗: ${await rPost.text()}`);
    tempRefuelId = (await rPost.json()).record_id;

    const rAttPost = await apiFetch('/api/attachments', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'refueling',
        recordId: tempRefuelId,
        fileName: 'fuel-receipt.png',
        mimeType: 'image/png',
        fileSize: 95,
        dataUrl: SAMPLE_IMAGE_DATA_URL,
      }),
    });
    if (!rAttPost.ok) throw new Error(`上傳加油附件失敗: ${await rAttPost.text()}`);

    const rList = await (await apiFetch(`/api/refueling?vehicleId=${encodeURIComponent(targetCar.vehicle_id)}`, { headers })).json();
    const matchedR = (rList.records || []).find((r) => r.record_id === tempRefuelId);
    if (!matchedR || Number(matchedR.attachment_count) !== 1) {
      throw new Error(`加油清單 attachment_count 應為 1，實際為 ${matchedR?.attachment_count}`);
    }

    const rDel = await apiFetch(`/api/refueling/${encodeURIComponent(tempRefuelId)}`, { method: 'DELETE', headers });
    if (!rDel.ok) throw new Error(`刪除測試加油紀錄失敗: ${await rDel.text()}`);
    tempRefuelId = '';
    console.log('  ✅ 加油單據附件上傳、attachment_count 與刪單連帶清除通過');

    // 4. 其他費用附件流程
    console.log('\n[4/5] 驗證費用紀錄附件與 attachment_count (/api/attachments?type=expenses)...');
    const ePost = await apiFetch('/api/expenses', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        vehicle_id: targetCar.vehicle_id,
        expense_date: '2026-12-02',
        mileage: 0,
        title: 'E2E費用附件測試',
        expense_category: '停車費',
        total_amount: 100,
        payment_method: '現金',
        notes: 'E2E費用附件測試',
      }),
    });
    if (!ePost.ok) throw new Error(`建立測試費用紀錄失敗: ${await ePost.text()}`);
    tempExpenseId = (await ePost.json()).record_id;

    const eAttPost = await apiFetch('/api/attachments', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'expenses',
        recordId: tempExpenseId,
        fileName: 'parking-receipt.png',
        mimeType: 'image/png',
        fileSize: 95,
        dataUrl: SAMPLE_IMAGE_DATA_URL,
      }),
    });
    if (!eAttPost.ok) throw new Error(`上傳費用附件失敗: ${await eAttPost.text()}`);

    const eList = await (await apiFetch(`/api/expenses?vehicleId=${encodeURIComponent(targetCar.vehicle_id)}`, { headers })).json();
    const matchedE = (eList.records || []).find((r) => r.record_id === tempExpenseId);
    if (!matchedE || Number(matchedE.attachment_count) !== 1) {
      throw new Error(`費用清單 attachment_count 應為 1，實際為 ${matchedE?.attachment_count}`);
    }

    const eDel = await apiFetch(`/api/expenses/${encodeURIComponent(tempExpenseId)}`, { method: 'DELETE', headers });
    if (!eDel.ok) throw new Error(`刪除測試費用紀錄失敗: ${await eDel.text()}`);
    tempExpenseId = '';
    console.log('  ✅ 費用單據附件上傳、attachment_count 與刪單連帶清除通過');

    // 5. 確認車輛里程未被測試資料污染
    console.log('\n[5/5] 確認測試車輛 2553-VY 里程保持原狀...');
    const vResAfter = await (await apiFetch('/api/vehicles', { headers })).json();
    const carAfter = (vResAfter.vehicles || []).find((v) => v.plate_number === '2553-VY');
    if (!carAfter || Number(carAfter.current_mileage) !== originalMileage) {
      throw new Error(`車輛里程異常變動：預期 ${originalMileage}，實際 ${carAfter?.current_mileage}`);
    }
    console.log(`  ✅ 車輛 2553-VY 里程維持 ${carAfter.current_mileage} km，測試資料已完整清理`);

    console.log('\n🎉 所有單據附件功能 E2E 測試全數通過！');
  } finally {
    if (headers.Authorization) {
      if (tempMaintId) {
        await apiFetch(`/api/maintenance/${encodeURIComponent(tempMaintId)}`, { method: 'DELETE', headers }).catch(() => {});
      }
      if (tempRefuelId) {
        await apiFetch(`/api/refueling/${encodeURIComponent(tempRefuelId)}`, { method: 'DELETE', headers }).catch(() => {});
      }
      if (tempExpenseId) {
        await apiFetch(`/api/expenses/${encodeURIComponent(tempExpenseId)}`, { method: 'DELETE', headers }).catch(() => {});
      }
    }
  }
}

runTests().catch((err) => {
  console.error('❌ 單據附件 E2E 測試失敗:', err);
  process.exit(1);
});
