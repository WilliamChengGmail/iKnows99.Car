// scripts/test-analytics.mjs
// 驗證 Recharts 統計圖表資料 API (/api/analytics/overview) 與圖表頁面可用性

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001';

async function apiFetch(path, options = {}) {
  return fetch(`${BASE_URL}${path}`, {
    ...options,
    signal: AbortSignal.timeout(90000),
  });
}

async function runTests() {
  console.log('🚀 開始驗證 Recharts 統計圖表 API 與頁面回應...\n');

  console.log('[1/3] 登入測試帳號 (admin)...');
  const loginRes = await apiFetch('/api/auth/login', {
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
  console.log('  ✅ 登入成功');

  console.log('\n[2/3] 驗證 /api/analytics/overview（全車輛 & 指定車輛 2553-VY）...');
  const allRes = await apiFetch('/api/analytics/overview', { headers });
  if (!allRes.ok) throw new Error(`全車輛統計失敗: ${allRes.status}`);
  const allData = await allRes.json();
  console.log(`  ✅ 全系統年度筆數: ${allData.yearlyTrend?.length || 0} 年, 月度筆數: ${allData.monthlyTrend?.length || 0} 月`);
  console.log('  ✅ 全系統花費結構:', allData.breakdown);

  const carRes = await apiFetch('/api/analytics/overview?vehicleId=2553-VY', { headers });
  if (!carRes.ok) throw new Error(`單車統計失敗: ${carRes.status}`);
  const carData = await carRes.json();
  console.log(`  ✅ 2553-VY 年度筆數: ${carData.yearlyTrend?.length || 0} 年, 總支出: NT$ ${carData.breakdown?.grandTotal?.toLocaleString()}`);

  if (!carData.breakdown || carData.breakdown.grandTotal <= 0) {
    throw new Error('預期 2553-VY 總支出大於 0');
  }

  console.log('\n[3/3] 驗證三大含圖表頁面 HTTP 200 回應...');
  for (const route of ['/zh-TW/dashboard', '/zh-TW/refueling', '/zh-TW/expenses']) {
    const r = await apiFetch(route, { headers });
    if (!r.ok) throw new Error(`${route} 回應失敗: ${r.status}`);
    console.log(`  ✅ ${route} -> HTTP ${r.status}`);
  }

  console.log('\n🎉 Recharts 統計圖表 API 與頁面驗證 100% 通過！');
}

runTests().catch((err) => {
  console.error('\n❌ 驗證失敗:', err);
  process.exit(1);
});
