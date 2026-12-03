# CarVitals 後台維修項目與零件品項管理功能實作報告

- **作者 / 製作單位**：Office of William
- **完成日期**：2026-12-03T14:08:36+08:00
- **專案目錄**：`D:\iKnows99.Car\CarVitals`
- **服務執行位址**：`http://localhost:3001`

---

## 1. 功能架構與資料模型

於 `/admin` 系統後台管理中心新增「**維修項目管理**」與「**零件品項管理**」兩大主檔管理介面，將系統所有標準維修項目與零件品項納管至 Turso 資料庫，並即時連動保養工單建立／編輯表單的選單與預設規格參數。

### 資料庫主檔表（`CarVitals/scripts/migrate-catalogs.mjs`）

1. **`maintenance_service_catalog`**（維修項目主檔，初始收錄 `56` 筆）
   - 欄位：`id`、`service_name` (UNIQUE)、`category`、`default_notes`、`is_active`、`sort_order`、`created_at`、`updated_at`。
   - 分類（`SERVICE_CATEGORIES`）：定期保養、引擎系統、煞車底盤、變速箱傳動、電系空調、輪胎定位、外觀車體、其他維修。
2. **`maintenance_part_catalog`**（零件品項主檔，初始收錄 `105` 筆）
   - 欄位：`id`、`part_name` (UNIQUE)、`category`、`default_spec`、`default_lifespan_date`、`default_lifespan_mileage`、`default_unit_price`、`is_active`、`sort_order`、`created_at`、`updated_at`。
   - 分類（`PART_CATEGORIES`）：油品耗材、濾網濾芯、煞車系統、引擎點火、底盤輪胎、電系照明、工資與其他。
3. **歷史工單自動初期化**：遷移腳本會自動將既有 `maintenance_records` 與 `maintenance_items` 之真實項目分類匯入目錄表，且後台支援隨時點擊「從歷史工單補匯」掃描補齊新詞彙。

---

## 2. 後端 API 端點

| 端點 | 權限 | 功能說明 |
| :--- | :---: | :--- |
| `GET /api/maintenance/catalog` | 已登入使用者 | 取得啟用中（`is_active = 1`）的維修項目與零件品項主檔，供保養工單建單建議與自動帶入預設值使用 |
| `GET /api/admin/catalog` | 僅 `admin` | 取得全部維修項目與零件品項（含已停用項目及各自於工單紀錄中之歷史使用次數 `usage_count`） |
| `POST /api/admin/catalog` | 僅 `admin` | 新增單筆維修項目／零件品項（具重複名稱 `409` 檢核），或執行 `action: 'sync_from_history'` 批次補匯 |
| `PUT /api/admin/catalog/[id]` | 僅 `admin` | 編輯項目名稱、分類、排序、預設注意事項／規格／時間壽命／里程壽命／參考單價，及切換啟停狀態 |
| `DELETE /api/admin/catalog/[id]?kind=service\|part` | 僅 `admin` | 從目錄主檔移除項目（不影響既有歷史保養工單與細項紀錄） |

---

## 3. 後台管理與前台連動介面

1. **後台分頁與目錄管理介面**（`AdminClient.tsx`、`CatalogManager.tsx`）
   - 於 `/[locale]/admin` 頂部新增三大分頁切換：「使用者與群組等級」、「維修項目管理」、「零件品項管理」。
   - 提供即時關鍵字搜尋、分類膠囊篩選、歷史使用次數顯示、一鍵切換啟停狀態（`啟用中` / `已停用`）、新增／編輯 Modal 與「從歷史工單補匯」按鈕。
2. **保養工單表單即時連動**（`MaintenanceClient.tsx`、`MaintenanceItemsEditor.tsx`）
   - 開啟登記／編輯保養工單時載入 `/api/maintenance/catalog`。
   - 工單標題支援 `<datalist>` 輸入建議與「＋ 從維修項目目錄快速選取...」下拉選單，選取後若備註欄尚空會自動帶入預設注意事項。
   - 零件細項編輯器（`MaintenanceItemsEditor`）動態使用後台零件品項清單；選取或輸入符合主檔的品項名稱時，若規格、時間壽命、壽命里程或單價欄位尚空，會**自動帶入後台設定的預設參數並計算小計**。

---

## 4. 驗證結果

1. **`npm run build`**：`exit code 0`，所有頁面與 `/api/admin/catalog`、`/api/admin/catalog/[id]`、`/api/maintenance/catalog` 編譯通過。
2. **後台目錄 E2E 測試**（`node scripts/test-admin-catalog.mjs`）：`exit code 0`（5/5 項目通過），驗證權限隔離、新增與重複 `409` 防護、前台 API 連動、停用過濾及刪除清理。
3. **批次零件細項 E2E 測試**（`node scripts/test-maintenance-batch-items.mjs`）：`exit code 0`（5/5 項目通過）。
