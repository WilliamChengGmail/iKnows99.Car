# CarVitals 維修項目與零件品項主檔管理暨前台建單優化實作報告 (P0 + P1 + P2)

- **撰寫與分析作者**: Office of William
- **報告產生時間**: 2026-12-04 13:45:00 +08:00
- **專案目錄**: `D:\iKnows99.Car\CarVitals`

---

## 1. 優化目標總覽

本次一次完成 **P0（操作效率提升）**、**P1（套餐組合連動與批次治理）** 與 **P2（同義整合、選填英文名稱與 CSV/JSON 匯入出）**，同時兼顧管理者後台整理 180+ 筆主檔與車主前台快速建單體驗。

---

## 2. 資料庫與後端 API 實作

### 2.1 資料庫結構遷移
- [migrate-catalog-enhancements.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/migrate-catalog-enhancements.mjs):
  - 建立維修與零件套餐關聯表 `maintenance_service_parts (id, service_id, part_id, default_quantity, sort_order)`，並自動建立 `20` 筆常見維修項目套餐綁定（如 `定期小保養` 預設搭配 `機油 × 4`、`機油芯 × 1`、`放油塞 × 1`、`電動車年度定期檢查` 搭配 `高效空調濾網 (HEPA)` / `減速機油` / `煞車油` 等）。
  - 於 `maintenance_service_catalog` 新增 `service_name_en`、`default_notes_en`，於 `maintenance_part_catalog` 新增 `part_name_en`、`default_spec_en`，並補齊 `30` 筆標準項目英文譯名。

### 2.2 共用模組與 API 路由
- [catalog-helpers.ts](file:///D:/iKnows99.Car/CarVitals/lib/catalog-helpers.ts) 與 [catalog-server.ts](file:///D:/iKnows99.Car/CarVitals/lib/catalog-server.ts): 定義 `ServicePresetPart` 介面、語系感知顯示函式 (`getLocalizedServiceName` / `getLocalizedPartName`) 與共用套餐查詢／更新函式 (`fetchServicePresetMap`、`replaceServicePresetParts`)。
- [admin/catalog/route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/admin/catalog/route.ts) 與 [admin/catalog/[id]/route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/admin/catalog/%5Bid%5D/route.ts):
  - 支援單筆建立／更新維修套餐綁定與英文別名、刪除時連帶清除孤立關聯。
  - 新增 `action: 'bulk_update'`（批次變更適用車型、分類或啟停狀態）、`action: 'merge'`（合併重複／同義項目至主項目，並可選擇同步更新歷史 `maintenance_items` / `maintenance_records` 與遷移套餐綁定）、`action: 'batch_import'`（JSON / CSV 依名稱新增或更新）。
- [maintenance/catalog/route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/maintenance/catalog/route.ts): 前台選單 API 一併回傳 `preset_parts` 與英文別名欄位。
- [maintenance/route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/maintenance/route.ts): `GET` 支援 `?includeItems=1&limit=...` 查詢參數，供前台建單視窗直接載入該車近期含零件細項之歷史工單。

---

## 3. 後台管理者 UI 升級

- **主檔維運主畫面** ([CatalogManager.tsx](file:///D:/iKnows99.Car/CarVitals/components/admin/CatalogManager.tsx)):
  - **P0 快速品質篩選與排序**：支援一鍵篩選「常用項目 (`usage > 0`)」、「缺參考單價 (`$0`)」、「未設壽命規則」、「已停用項目」，以及「預設權重 / 歷史使用次數 / 參考單價」排序切換。
  - **P0 桌面表單行內編輯**：`sort_order`、`vehicle_type` 下拉、零件 `default_lifespan_mileage` 與 `default_unit_price` 支援於表格內直接修改並於失焦或變更時即時寫入儲存，無須反覆開啟 Modal。
  - **P1 批次勾選與套餐綁定**：多選核取方塊＋浮動批次工具列（批次改車型、批次改分類、批次啟用／停用、觸發合併）；每列附單鍵「複製此項目」按鈕；編輯維修項目 Modal 內可直接挑選啟用中零件綁定為保養套餐與預設數量。
  - **P2 雙語別名、合併與匯入出**：Modal 內提供選填英文名稱／規格／備註輸入框；搭配 [CatalogMergeModal.tsx](file:///D:/iKnows99.Car/CarVitals/components/admin/CatalogMergeModal.tsx) 與 [CatalogImportExportModal.tsx](file:///D:/iKnows99.Car/CarVitals/components/admin/CatalogImportExportModal.tsx) 支援重複合併、UTF-8 BOM CSV 匯出及 CSV/JSON 預覽批次匯入。

---

## 4. 前台車主建單 UI 升級

- **分類多選抽屜** ([PartCatalogPickerModal.tsx](file:///D:/iKnows99.Car/CarVitals/components/maintenance/PartCatalogPickerModal.tsx)): 支援模糊搜尋、依分類標籤切換、檢視規格／建議公里週期與參考單價、多選零件及調整數量後一次加入多筆細項。
- **細項編輯器改造** ([MaintenanceItemsEditor.tsx](file:///D:/iKnows99.Car/CarVitals/components/maintenance/MaintenanceItemsEditor.tsx)):
  - 以即時模糊搜尋下拉建議選單取代僅靠原生 `<datalist>` 的限制，點選即自動帶入規格、時間／里程壽命與單價。
  - 單列預設保留核心輸入（品項、規格、單價、數量、小計），時間壽命／里程壽命／備註收合於右上角週期摘要膠囊內，點擊即可展開編輯，大幅改善行動裝置輸入長度。
- **工單套餐連動與沿用歷史** ([MaintenanceClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/maintenance/MaintenanceClient.tsx)):
  - 新增工單時自動依所選車輛列出近期含細項工單，點擊一鍵複製標題、付款方式與過往實付細項；選取已綁定套餐之維修項目時於細項清單為空時自動帶入或顯示一鍵套用套餐提示列。
- **雙語字典擴充** ([zh-TW.json](file:///D:/iKnows99.Car/CarVitals/messages/zh-TW.json)、[en.json](file:///D:/iKnows99.Car/CarVitals/messages/en.json)): 雙邊同步擴充至 `901` 項翻譯鍵值。

---

## 5. 驗證結果

| 檢查項目 | 執行對象 | 結果 | 備註 |
| :--- | :--- | :--- | :--- |
| 雙語字典對齊檢查 | `zh-TW.json` vs `en.json` | 通過 (`exit 0`) | 繁中 `901` 鍵、英文 `901` 鍵，差異 `0` |
| TypeScript 型別檢查 | `npx tsc --noEmit` | 通過 (`exit 0`) | 無編譯與型別錯誤 |
| Next.js 正式建置 | `npm run build` | 通過 (`exit 0`) | 21 個頁面與 API Routes 建置完成 |
| 主檔優化 P0+P1+P2 測試 | [test-catalog-enhancements.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/test-catalog-enhancements.mjs) | 通過 (`exit 0`) | 驗證預設套餐 (`定期小保養` 綁定 3 件／英文譯名)、CSV/JSON `batch_import`、前台目錄即時同步套餐、`bulk_update`、`merge`、`/api/maintenance?includeItems=1` 與雙語 HTTP 200，並已清理測試資料 |
| 後台目錄回歸測試 | [test-admin-catalog.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/test-admin-catalog.mjs) | 通過 (`exit 0`) | 維修項目 `64` 筆、零件品項 `122` 筆回歸正常 |
| 四類車型回歸測試 | [test-vehicle-types.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/test-vehicle-types.mjs) | 通過 (`exit 0`) | 四類車型建檔、油耗/電耗與健康計算正常 |
| 網站日誌監控回歸 | [test-system-logs.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/test-system-logs.mjs) | 通過 (`exit 0`) | SECURITY 日誌與異常追蹤正常 |
| Port `3001` 正式服務 | `npm run start` | 運行中 | Next.js 14.2.35 已重新啟動於 `http://localhost:3001` |
