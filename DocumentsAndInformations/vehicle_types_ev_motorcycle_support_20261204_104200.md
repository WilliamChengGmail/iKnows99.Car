# CarVitals 車輛類型擴充（電動車與機車保養維護支援）實作與驗證報告

- **撰寫與分析作者**: Office of William
- **報告產生時間**: 2026-12-04 10:42:00 +08:00
- **專案目錄**: `D:\iKnows99.Car\CarVitals`

---

## 1. 需求背景與設計目標

原先 CarVitals 系統之車籍欄位、預設零件健康壽命基準（`10,000 km` 機油週期等）、保養建議項目、加油油耗門檻（`fuel_efficiency < 40`）及前台介面皆主要針對傳統**燃油汽車**設計。本次擴充旨在全面納管四種車型，包含**電動汽車（EV）**、**燃油機車**與**電動機車**之登記、保養維護、耗材計算、能源補充與後台目錄分類管理，並保持繁體中文 (`zh-TW`) 與英文 (`en`) 完整雙語切換能力。

### 支援車型與作用域定義
- **車籍類型 (`VehicleType`)**:
  1. `car_fuel`：燃油汽車（預設油品 `95無鉛汽油`）
  2. `car_ev`：電動汽車 EV（預設能源 `純電`，預設充電方式 `直流快充 (DC)`）
  3. `moto_fuel`：燃油機車（預設油品 `95無鉛汽油`）
  4. `moto_ev`：電動機車（預設能源 `換電 / 純電`，預設補能方式 `換電 / 電池資費`）
- **目錄適用範圍 (`CatalogVehicleScope`)**:
  `all`（全車型通用）、`car_fuel`、`car_ev`、`moto_fuel`、`moto_ev`、`car`（汽車通用）、`motorcycle`（機車通用）、`ev`（純電車通用）、`fuel`（燃油車通用）。

---

## 2. 資料庫遷移與後端架構調整

### 2.1 共用規則與壽命基準
- [vehicle-types.ts](file:///D:/iKnows99.Car/CarVitals/lib/vehicle-types.ts): 定義 `VEHICLE_TYPES`、`CATALOG_VEHICLE_SCOPES`、正規化函式 `normalizeVehicleType`、能源判別函式 `isElectricVehicle` 與 `isMotorcycleVehicle`、目錄匹配函式 `matchesCatalogVehicleScope`，以及四種車型專屬之「一鍵帶入小保養細項範本」`getSmallMaintenancePresets`。
- [health.ts](file:///D:/iKnows99.Car/CarVitals/lib/health.ts): 擴充 `calculateComponentHealth` 支援 `vehicleType` 參數，區分機車與電動車零件預設里程／天數基準（例如：燃油機車機油 `1,000 km / 90 天`、齒輪油 `2,000 km / 180 天`；電動機車齒輪油 `5,000 km / 365 天`、驅動鍊條／皮帶 `10,000 km`；電動汽車減速機油 `40,000 km`、高壓電池冷卻液 `80,000 km`、HEPA 濾網 `15,000 km`）。
- [catalog-helpers.ts](file:///D:/iKnows99.Car/CarVitals/lib/catalog-helpers.ts): `ServiceCatalogItem` 與 `PartCatalogItem` 介面新增 `vehicle_type` 欄位，並補強電動車與機車關鍵字分類推論。

### 2.2 Turso 資料庫結構遷移
- [migrate-vehicle-types.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/migrate-vehicle-types.mjs): 新增 `vehicles.vehicle_type`、`maintenance_service_catalog.vehicle_type` 與 `maintenance_part_catalog.vehicle_type` 欄位；將既有 `'純電'` 車籍對應升級為 `'car_ev'`；並補齊電動車及機車推薦維修項目與零件品項（總計目錄維運量達維修項目 `64` 筆、零件品項 `122` 筆）。

### 2.3 API 路由支援
- 車籍 CRUD：[vehicles/route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/vehicles/route.ts) 於 `POST` / `PUT` 正規化並寫入 `vehicle_type` 及預設能源類別。
- 儀表板狀態：[dashboard/status/route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/dashboard/status/route.ts) 讀取車輛 `vehicle_type` 並傳遞至健康評估函式。
- 保養與後台目錄：[maintenance/catalog/route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/maintenance/catalog/route.ts)、[admin/catalog/route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/admin/catalog/route.ts)、[admin/catalog/[id]/route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/admin/catalog/%5Bid%5D/route.ts) 完整支援 `vehicle_type` 讀寫與維護。
- 能耗與加油／充電：[refueling/route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/refueling/route.ts) 回傳 `vehicle_type`，並將區間油耗合理上限自 `< 40` 放寬為 `< 120`，避免濾除燃油機車之高油耗表現（如 `40–70 km/L`）。

---

## 3. 前端 UI 與多語系雙語升級

- **車籍資料管理** ([VehiclesClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/vehicles/VehiclesClient.tsx)): 新增四類車型分類篩選標籤、車型專屬圖示與徽章（`Car` / `Zap` / `Bike`），登記與編輯表單可切換車型並自動連動預設能源選項；純電／換電車型動態切換顯示「電池容量 / 馬達規格」取代「排氣量」。
- **健康狀態儀表板** ([DashboardHealthPanel.tsx](file:///D:/iKnows99.Car/CarVitals/components/dashboard/DashboardHealthPanel.tsx)): 車輛分頁顯示對應車型圖示與分類標籤。
- **保養工單與細項編輯器** ([MaintenanceClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/maintenance/MaintenanceClient.tsx)、[MaintenanceItemsEditor.tsx](file:///D:/iKnows99.Car/CarVitals/components/maintenance/MaintenanceItemsEditor.tsx)): 建單時依所選車輛之車型自動過濾適用維修項目與零件品項選單，並動態提供對應車型之「一鍵帶入常用保養組」按鈕與範本。
- **加油／充電管理與趨勢圖** ([RefuelingClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/refueling/RefuelingClient.tsx)、[RefuelingCharts.tsx](file:///D:/iKnows99.Car/CarVitals/components/refueling/RefuelingCharts.tsx)): 針對電動車切換顯示充電／換電類型（`直流快充 (DC)`、`交流慢充 (AC)`、`換電 / 電池資費`、`純電`）及 `kWh` / `km/kWh` 單位；趨勢圖油耗篩選門檻同步調整為 `< 120`。
- **後台目錄管理** ([CatalogManager.tsx](file:///D:/iKnows99.Car/CarVitals/components/admin/CatalogManager.tsx)): 新增適用車型範圍篩選列、列表欄位徽章與表單編輯下拉選單。
- **雙語字典同步** ([zh-TW.json](file:///D:/iKnows99.Car/CarVitals/messages/zh-TW.json)、[en.json](file:///D:/iKnows99.Car/CarVitals/messages/en.json)): 補齊所有四類車型、電池規格、充電單位、車型保養範本與後台車型範圍之繁／英翻譯鍵值。

---

## 4. 驗證執行結果

以下檢核皆於最終程式碼修改後執行完畢並確認通過：

| 檢查項目 | 執行命令 / 腳本 | 結果 | 摘要紀錄 |
| :--- | :--- | :--- | :--- |
| 雙語鍵值一致性 | Node JSON key parity 腳本 | 通過 (`exit 0`) | 繁中 `831` 鍵、英文 `831` 鍵，`onlyZh: []`、`onlyEn: []` |
| TypeScript 型別檢查 | `npx tsc --noEmit` | 通過 (`exit 0`) | 無編譯與型別錯誤 |
| Next.js 正式建置 | `npm run build` | 通過 (`exit 0`) | 21 個靜態與語系頁面及所有 API Route 建置成功 |
| 四類車型 E2E 測試 | [test-vehicle-types.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/test-vehicle-types.mjs) | 通過 (`exit 0`) | 驗證目錄車型範圍 (EV服務 `3` / 機車服務 `5` / EV零件 `4` / 機車零件 `13`)、4 類車型建立與更新、機車 `50 km/L`、EV `6 km/kWh`、機車機油 `1000km` 剩 `200km (warning)`、EV 減速機油 `40000km` 剩 `39500km (good)`、雙語頁面 HTTP 200，並已清理暫存測試帳號與資料 |
| 後台目錄回歸測試 | [test-admin-catalog.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/test-admin-catalog.mjs) | 通過 (`exit 0`) | 維修項目 `64` 筆、零件品項 `122` 筆，CRUD、409 防重與停用過濾正常 |
| 網站 Log 監控回歸 | [test-system-logs.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/test-system-logs.mjs) | 通過 (`exit 0`) | SECURITY 日誌、前端異常上報與管理員結案處理正常 |
| 服務執行狀態 | Port `3001` (`npm run start`) | 運行中 | Next.js 14.2.35 正式服務已重新建置並於 `http://localhost:3001` 啟動待命 |
