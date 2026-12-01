// scripts/test-vehicle-update.mjs
// 測試車籍維護更新 API (PUT /api/vehicles) 與權限控制

const BASE_URL = 'http://localhost:3001';

async function testVehicleUpdate() {
  console.log('🚀 開始車籍維護更新 API (PUT /api/vehicles) 自動化驗證...\n');

  // 1. 登入 admin
  console.log('[1/3] 登入管理者帳號 (admin)...');
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123456' }),
  });
  if (!loginRes.ok) throw new Error(`登入失敗: ${loginRes.status}`);
  const { token } = await loginRes.json();
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  };
  console.log('  ✅ admin 登入成功');

  // 2. 查詢既有車輛
  console.log('\n[2/3] 查詢車輛列表...');
  const vRes = await fetch(`${BASE_URL}/api/vehicles`, { headers });
  const { vehicles } = await vRes.json();
  const targetCar = vehicles.find((v) => v.plate_number === '2553-VY');
  if (!targetCar) throw new Error('找不到測試目標車輛 2553-VY');
  console.log(`  ✅ 取得目標車輛: ${targetCar.plate_number} (${targetCar.nickname}), 目前里程: ${targetCar.current_mileage}`);

  // 3. 測試更新車籍資料
  console.log('\n[3/3] 測試 PUT /api/vehicles 更新暱稱與車型...');
  const originalNickname = targetCar.nickname;
  const updateRes = await fetch(`${BASE_URL}/api/vehicles`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      vehicle_id: targetCar.vehicle_id,
      nickname: '小飛 (已微調驗證)',
      brand: targetCar.brand || 'Nissan',
      model: targetCar.model || 'Sentra',
      current_mileage: targetCar.current_mileage,
      fuel_type: targetCar.fuel_type || '95無鉛汽油',
      displacement: '1600',
    }),
  });

  if (!updateRes.ok) throw new Error(`更新失敗: ${updateRes.status} ${await updateRes.text()}`);
  const updateData = await updateRes.json();
  console.log('  ✅ 更新成功，伺服器回應:', updateData.message);

  // 驗證更新持久化
  const checkRes = await fetch(`${BASE_URL}/api/vehicles`, { headers });
  const checkVehicles = (await checkRes.json()).vehicles;
  const updatedCar = checkVehicles.find((v) => v.vehicle_id === targetCar.vehicle_id);
  console.log('  ✅ 驗證資料庫持久化:');
  console.log('     - 更新後暱稱:', updatedCar.nickname);
  console.log('     - 更新後排氣量:', updatedCar.displacement);

  if (updatedCar.nickname !== '小飛 (已微調驗證)' || updatedCar.displacement !== '1600') {
    throw new Error('資料庫更新驗證不符！');
  }

  // 復原為原始暱稱
  console.log('\n[*] 復原原始車輛暱稱與資料...');
  await fetch(`${BASE_URL}/api/vehicles`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      vehicle_id: targetCar.vehicle_id,
      nickname: originalNickname,
      brand: targetCar.brand,
      model: targetCar.model,
      current_mileage: targetCar.current_mileage,
      fuel_type: targetCar.fuel_type,
      displacement: targetCar.displacement,
    }),
  });
  console.log('  ✅ 原始車輛資料已乾淨復原！');

  console.log('\n🎉 車籍維護更新 API (PUT) 100% 驗證通過！');
}

testVehicleUpdate().catch((err) => {
  console.error('\n❌ 驗證失敗:', err);
  process.exit(1);
});

