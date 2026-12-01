# CarVitals Recharts 統計圖表實作與驗證報告

**文件識別碼**：`recharts_analytics_charts_20261201_164300`  
**建立時間**：2026-12-01 16:43:00 (台灣時間 UTC+8)  
**作者**：Office of William  
**專案路徑**：`D:\iKnows99.Car\CarVitals`  

---

## 1. 任務目標與視覺化設計

本階段運用專案內建之 `recharts`（v2.15.4），為 **儀表板 (`/dashboard`)**、**加油紀錄 (`/refueling`)** 與 **其他費用 (`/expenses`)** 三大模組全面建立互動式響應式圖表，並與 `PreferencesProvider`（深/淺色主題、強調色系、幣別與油耗單位偏好）完整連動：

1. **儀表板養護支出總覽 (`/dashboard`)**：
   - 新增後端彙總端點 `GET /api/analytics/overview?vehicleId=...`，透過 Turso `db.batch` 單次往返同時彙總維修保養、加油油資與其他費用之歷年/月度金額與占比，並依登入身分執行多租戶隔離。
   - **養護支出趨勢堆疊長條圖 (`BarChart`)**：支援「歷年趨勢」與「近 12 個月」一鍵切換，依維修保養、加油油資、其他費用堆疊呈現。
   - **累計花費結構環形圖 (`PieChart`)**：清晰展現三大養護支出的總金額與占比百分比，且在儀表板切換不同愛車時即時同步更新圖表。
2. **加油紀錄油耗與油價分析 (`/refueling`)**：
   - **區間油耗表現趨勢面積圖 (`AreaChart`)**：自動隨使用者偏好轉換為 `km/L`、`L/100km` 或 `MPG`，並加上平均油耗虛線基準（`ReferenceLine`）方便比對省油波動。
   - **每公升油價走勢折線圖 (`LineChart`)**：追蹤最近 35 次加油單價與趨勢變化。
3. **其他費用支出與類別分析 (`/expenses`)**：
   - **歷年其他費用支出長條圖 (`BarChart`)**：呈現各年度稅金、保險、洗車美容、停車費等累計走勢。
   - **各類費用佔比環形圖 (`PieChart`)**：依分類金額由高到低視覺化呈現在整體雜項支出中的佔比。

---

## 2. 新增與異動檔案清單

### 後端統計 API
- [route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/analytics/overview/route.ts)：提供 `GET /api/analytics/overview`，回傳 `monthlyTrend`、`yearlyTrend` 與 `breakdown`。

### 前端 Recharts 圖表元件與頁面整合
- [DashboardAnalyticsCharts.tsx](file:///D:/iKnows99.Car/CarVitals/components/dashboard/DashboardAnalyticsCharts.tsx)：儀表板支出堆疊長條圖與結構環形圖元件。
- [DashboardHealthPanel.tsx](file:///D:/iKnows99.Car/CarVitals/components/dashboard/DashboardHealthPanel.tsx)：嵌入 `<DashboardAnalyticsCharts vehicleId={selectedVehicleId} />`，隨愛車切換即時刷新圖表。
- [RefuelingCharts.tsx](file:///D:/iKnows99.Car/CarVitals/components/refueling/RefuelingCharts.tsx)：加油區間油耗趨勢面積圖與油價走勢折線圖元件。
- [RefuelingClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/refueling/RefuelingClient.tsx)：於統計看板下方整合 `<RefuelingCharts />`。
- [ExpenseCharts.tsx](file:///D:/iKnows99.Car/CarVitals/components/expenses/ExpenseCharts.tsx)：歷年其他費用長條圖與類別佔比環形圖元件。
- [ExpenseClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/expenses/ExpenseClient.tsx)：於統計看板下方整合 `<ExpenseCharts />`。

### 測試腳本
- [test-analytics.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/test-analytics.mjs)：驗證 `/api/analytics/overview`（全車輛與單車篩選）以及三大圖表頁面回應。

---

## 3. 建置與端對端驗證結果

- **Next.js 生產建置 (`npm run build`)**：21 個頁面與 18 支 API 路由全部編譯通過，無任何型別或 ESLint 錯誤。
- **自動化驗證 (`node scripts/test-analytics.mjs`)**：

```text
🚀 開始驗證 Recharts 統計圖表 API 與頁面回應...

[1/3] 登入測試帳號 (admin)...
  ✅ 登入成功

[2/3] 驗證 /api/analytics/overview（全車輛 & 指定車輛 2553-VY）...
  ✅ 全系統年度筆數: 10 年, 月度筆數: 12 月
  ✅ 全系統花費結構: {
  maintenanceTotal: 334067,
  refuelingTotal: 435230,
  expensesTotal: 1317935,
  grandTotal: 2087232
}
  ✅ 2553-VY 年度筆數: 9 年, 總支出: NT$ 868,999

[3/3] 驗證三大含圖表頁面 HTTP 200 回應...
  ✅ /zh-TW/dashboard -> HTTP 200
  ✅ /zh-TW/refueling -> HTTP 200
  ✅ /zh-TW/expenses -> HTTP 200

🎉 Recharts 統計圖表 API 與頁面驗證 100% 通過！
```
