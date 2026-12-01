# CarVitals 快捷篩選、單筆編輯刪除與全站偏好連動實作報告

**文件識別碼**：`crud_vehicleid_global_preferences_20261201_160900`  
**建立時間**：2026-12-01 16:09:00 (台灣時間 UTC+8)  
**作者**：Office of William  
**專案路徑**：`D:\iKnows99.Car\CarVitals`  

---

## 1. 實作項目總覽

本階段一次補齊以下三大核心體驗與全端功能：
1. **快捷跳轉 `vehicleId` 網址參數自動篩選**：從車籍「維護細節」跳轉至保養、加油、費用或儀表板時，自動依 `?vehicleId=...` 初始化篩選車輛並預填新增彈窗預設愛車，切換車輛時同步更新網址。
2. **三大業務模組單筆紀錄「編輯 (`PUT`) 與刪除 (`DELETE`)」**：完整補齊維修工單、加油紀錄、其他費用的單筆維護與二次刪除確認介面，刪除或調降里程時自動透過單次 SQL 原子查詢重算車籍最新最大里程。
3. **讓 `/settings` 個人偏好真正套用至全站**：建立 `PreferencesProvider` 與共用換算工具，讓強調色系（6 色即時切換 CSS 變數）、主題/語系同步、登入預設首頁導向 (`defaultLanding`)、距離/容積/油耗/幣別單位顯示換算，以及自訂保養預警閥值（連動 `lib/health.ts`）全面生效。

---

## 2. 新增與異動檔案清單

### 共用函式庫與全域樣式/偏好架構
- [preferences.ts](file:///D:/iKnows99.Car/CarVitals/lib/preferences.ts)：定義 `UserPreferences`、`DEFAULT_PREFERENCES`、`ACCENT_THEME_MAP`（light/dark 雙模式 HSL 色票）與距離、容積、油耗、幣別換算函式。
- [vehicle-helpers.ts](file:///D:/iKnows99.Car/CarVitals/lib/vehicle-helpers.ts)：集中車輛擁有權檢核與單次 SQL 原子里程重算 `syncVehicleMaxMileage`。
- [PreferencesProvider.tsx](file:///D:/iKnows99.Car/CarVitals/components/PreferencesProvider.tsx)：提供 `usePreferences()` Hook，登入與路由切換時同步偏好並動態覆寫 `:root` CSS `--primary`、`--primary-foreground`、`--ring`。
- [layout.tsx](file:///D:/iKnows99.Car/CarVitals/app/[locale]/layout.tsx)：於 `ThemeProvider` 內層掛載 `PreferencesProvider`。
- [health.ts](file:///D:/iKnows99.Car/CarVitals/lib/health.ts)：`calculateComponentHealth` 支援傳入 `warningMileageThreshold` 與 `warningDaysThreshold`。

### 後端 API 端點
- [route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/maintenance/[recordId]/route.ts)：新增維修工單 `PUT`（更新主檔）與 `DELETE`（連同子細項 `maintenance_items` 一併清除並重算車籍里程）。
- [route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/refueling/[recordId]/route.ts)：新增加油紀錄 `PUT`（自動依前後區間重算行駛距離、油耗與每公里成本）與 `DELETE`。
- [route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/expenses/[recordId]/route.ts)：新增其他費用 `PUT` 與 `DELETE`。
- [route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/dashboard/status/route.ts)：讀取使用者自訂 `alertMileageThreshold` / `alertDaysThreshold` 並傳入健康計算引擎。
- [route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/auth/login/route.ts)：登入成功時回傳合併後的個人 `preferences`（含 `defaultLanding`）。
- [route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/user/preferences/route.ts)：統一使用 `lib/preferences.ts` 共用合併邏輯。

### 前端介面與路由包裝
- [LoginForm.tsx](file:///D:/iKnows99.Car/CarVitals/components/auth/LoginForm.tsx)：登入後套用個人偏好並導向 `defaultLanding` 與偏好語系。
- [SettingsClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/settings/SettingsClient.tsx)：切換強調色與主題時即時呼叫 `applyPreferences` 全站預覽與生效。
- [ThemeToggle.tsx](file:///D:/iKnows99.Car/CarVitals/components/layout/ThemeToggle.tsx) / [LanguageSwitcher.tsx](file:///D:/iKnows99.Car/CarVitals/components/layout/LanguageSwitcher.tsx)：切換深淺模式或語系時同步寫回 `/api/user/preferences`。
- [DashboardHealthPanel.tsx](file:///D:/iKnows99.Car/CarVitals/components/dashboard/DashboardHealthPanel.tsx) / [VehiclesClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/vehicles/VehiclesClient.tsx)：支援 `?vehicleId=` 與個人距離單位顯示換算。
- [MaintenanceClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/maintenance/MaintenanceClient.tsx)、[RefuelingClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/refueling/RefuelingClient.tsx)、[ExpenseClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/expenses/ExpenseClient.tsx)：全面整合 `useSearchParams` (`vehicleId`)、單位/幣別換算，以及每筆紀錄的編輯與刪除確認彈窗。
- 對應頁面 [dashboard/page.tsx](file:///D:/iKnows99.Car/CarVitals/app/[locale]/dashboard/page.tsx)、[maintenance/page.tsx](file:///D:/iKnows99.Car/CarVitals/app/[locale]/maintenance/page.tsx)、[refueling/page.tsx](file:///D:/iKnows99.Car/CarVitals/app/[locale]/refueling/page.tsx)、[expenses/page.tsx](file:///D:/iKnows99.Car/CarVitals/app/[locale]/expenses/page.tsx) 已補上 `<Suspense>` 邊界。

### 自動化測試腳本
- [test-crud-and-prefs.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/test-crud-and-prefs.mjs)：端對端驗證登入偏好回傳、三大模組新增→編輯→查詢→刪除、車籍里程復原及 4 個帶 `vehicleId` 路由。

---

## 3. 編譯與端對端驗證結果

- **生產環境建置 (`npm run build`)**：21 個 App Router 靜態/動態頁面與 17 支 API 路由全部編譯通過，無 TypeScript 或 ESLint 錯誤。
- **端對端驗證 (`node scripts/test-crud-and-prefs.mjs`)**：

```text
🚀 開始驗證單筆 CRUD、vehicleId 篩選與全站偏好連動...

[1/5] 驗證登入 API 與偏好回傳 (POST /api/auth/login)...
  ✅ 登入成功，偏好 defaultLanding=/dashboard, accentColor=blue
  ℹ️ 目標車輛 2553-VY 原始里程: 319522 km

[2/5] 驗證保養工單單筆編輯與刪除 (/api/maintenance/[recordId])...
  -> POST /api/maintenance
  -> PUT /api/maintenance/mr-1796111988289-784
  -> GET /api/maintenance/mr-1796111988289-784
  -> DELETE /api/maintenance/mr-1796111988289-784
  ✅ 保養工單 新增 -> 編輯 -> 查詢 -> 刪除 驗證通過

[3/5] 驗證加油紀錄單筆編輯與刪除 (/api/refueling/[recordId])...
  ✅ 加油紀錄 新增 -> 編輯 -> 油耗重算 -> 刪除 驗證通過

[4/5] 驗證其他費用單筆編輯與刪除 (/api/expenses/[recordId])...
  ✅ 其他費用 新增 -> 編輯 -> 刪除 驗證通過，車輛里程已精準復原為 319522 km

[5/5] 驗證 vehicleId 路由與預警閥值連動...
  ✅ 全部 4 個 vehicleId 頁面均回應 200，健康面板追蹤 79 項零件

🎉 所有單筆 CRUD、vehicleId 跳轉與偏好連動測試 100% 通過！
```
