# CarVitals 保養工單批次填寫多筆零件細項功能實作報告

- **作者 / 製作單位**：Office of William
- **完成日期**：2026-12-03T13:59:32+08:00
- **專案目錄**：`D:\iKnows99.Car\CarVitals`
- **服務執行位址**：`http://localhost:3001`

---

## 1. 功能設計與核心流程

讓使用者在「登記保養工單」與「編輯保養工單」時，能於同一個視窗內一次新增、複製、刪除與批次儲存多筆 `maintenance_items` 零件細項，並與儀表板零件健康壽命監控演算法（`lib/health.ts`）直接連動。

### 核心項目與功能亮點

1. **共用資料庫批次寫入工具**（`CarVitals/lib/maintenance-items.ts`）
   - `buildMaintenanceItemStatements`：過濾無 `item_name` 之空列，支援小數數量（如機油 `4.8` 公升），若未單獨指定 `subtotal` 則自動計算 `unit_price × quantity`。
   - `syncMaintenanceItems`：透過單次 `db.batch(..., 'write')` 完成工單細項整批寫入或更新，降低遠端 Turso 資料庫連線延遲。
2. **後端 API 批次支援**
   - `POST /api/maintenance`（`app/api/maintenance/route.ts`）：以 `syncMaintenanceItems(db, record_id, items, false)` 單次批次寫入新增工單之所有零件細項。
   - `PUT /api/maintenance/[recordId]`（`app/api/maintenance/[recordId]/route.ts`）：新增 `items` 參數支援；當請求帶有 `items` 陣列時同步替換該工單的 `maintenance_items`；若未傳入 `items` 則完整保留原有細項資料（維持既有 API 相容性）。
3. **前端批次零件編輯器元件**（`CarVitals/components/maintenance/MaintenanceItemsEditor.tsx`）
   - **完整 8 欄位輸入**：品項名稱（含常用零件建議 `<datalist>`）、規格說明、時間壽命（含 `3個月`/`6個月`/`1年`/`2年`/`3年` 快速建議）、壽命里程（km）、單價、數量（支援小數 `step="any"`）、小計與細項備註。
   - **即時小計與總金額連動**：修改單價或數量自動重算該列小計，底部即時彙整「零件細項合計」並可一鍵套用至工單總金額（新建工單時未手動覆寫總金額前會自動同步）。
   - **快速批次建立操作**：支援「新增一筆零件」、「複製此列」、「刪除此列」以及「帶入小保養常用組（機油、機油芯、放油塞）」。
4. **工單頁面整合**（`CarVitals/components/maintenance/MaintenanceClient.tsx`）
   - 將新增／編輯保養工單彈窗寬度由 `max-w-lg` 擴展為 `max-w-4xl`（`max-h-[92vh]`），內嵌 `<MaintenanceItemsEditor />`。
   - 新增工單時預設提供 1 列待填明細；編輯工單時自動向 `GET /api/maintenance/[recordId]` 載入現有 `maintenance_items` 供即時修改。
   - 儲存前檢查若細項有填寫其他欄位卻缺少品項名稱會主動提示補齊，避免靜默遺漏。

---

## 2. 驗證與測試結果

1. **Production 建置檢查**（`npm run build`）：`exit code 0`，所有 21 個靜態頁面與 API 路由編譯通過，無型別與 ESLint 錯誤。
2. **批次零件細項 E2E 測試**（`node scripts/test-maintenance-batch-items.mjs`）：`exit code 0`（5/5 項目全數通過）
   - 驗證 `POST /api/maintenance` 批次寫入 3 筆細項（含過濾空白品項與 `550 × 4.8 = 2640` 小數數量自動小計）。
   - 驗證 `PUT /api/maintenance/[recordId]` 未傳 `items` 時保留既有 3 筆細項。
   - 驗證 `PUT /api/maintenance/[recordId]` 傳入 `items` 時正確替換為 2 筆細項且清單 `item_count = 2`。
   - 驗證刪除測試工單後車輛 `2553-VY` 里程維持 `319522 km` 無殘留資料。
