# CarVitals 會員群組等級制度與單據圖片上傳權限管制實作報告

- **作者 / 製作單位**：Office of William
- **完成日期**：2026-12-02T16:42:14+08:00
- **專案目錄**：`D:\iKnows99.Car\CarVitals`
- **服務執行位址**：`http://localhost:3001`

---

## 1. 制度設計與架構說明

為控管目前直接儲存於資料庫之單據圖片空間與成本，系統新增**會員群組等級制度**，將「單據照片壓縮與上傳」權限限縮僅開放予「**高級會員**」與「**系統管理者**」，並於全站所有表單與附件管理 UI 入口執行權限檢查與明確提示；會員等級調整統一由管理員於後台管理介面操作。

### 群組等級對照表（`CarVitals/lib/membership.ts`）

| 等級識別 (`membership_tier` / `role`) | 名稱 | 等級 | 圖片上傳權限 | 功能範疇說明 |
| :--- | :--- | :---: | :---: | :--- |
| `standard` | 一般會員 | Lv.1 | 不可上傳（可唯讀檢視既圖） | 可完整使用車籍管理、保養工單、油耗分析與統計圖表；單據照片上傳預設鎖定 |
| `premium` | 高級會員 | Lv.2 | **開放上傳** | 享有全功能，並開通保養工單、加油與其他費用單據照片壓縮及上傳權限 |
| `role === 'admin'` | 系統管理者 | Admin | **開放上傳** | 全站管理、核定／提升會員群組等級，及完整單據圖片管理權限 |

---

## 2. 資料庫與後端權限實作

1. **資料庫擴充**（`CarVitals/scripts/migrate-membership-tiers.mjs`）
   - 為 `users` 資料表新增 `membership_tier TEXT DEFAULT 'standard'` 欄位。
   - 現有一般車主帳號預設歸類為 `standard`，管理員帳號設定為 `premium`。
2. **權限驗證與帳號資訊 API**
   - `CarVitals/lib/attachment-helpers.ts`（`verifyUserUploadPermission`）：於 `POST /api/attachments` 上傳請求時**即時向 `users` 資料表查詢目前 `role` 與 `membership_tier`**，確保管理員提升或調整等級後免重新登入即刻生效（未授權一律回傳 HTTP `403` 與 `code: 'UPGRADE_REQUIRED'`）。
   - `GET /api/attachments` 維持允許車主唯讀檢視自己名下既存單據圖片。
   - 更新 `/api/auth/login`、`/api/auth/register`、`/api/auth/me` 與 `/api/user/preferences`，回傳 `membership_tier` 與 `canUploadAttachments`。
3. **管理員等級提升／調整 API**（`CarVitals/app/api/admin/users/route.ts`、`[userId]/route.ts`）
   - `GET /api/admin/users` 回傳各使用者之 `membership_tier`。
   - `POST /api/admin/users` 支援建立帳號時指定初始群組等級（`standard` / `premium`）。
   - `PUT /api/admin/users/[userId]` 嚴格驗證僅 `admin` 可調整目標使用者之 `membership_tier`（並防呆保護主管理員與登入中管理員帳號）。

---

## 3. 前端全入口檢查、權限提示與後台介面

1. **全域權限狀態感知**（`CarVitals/components/PreferencesProvider.tsx`）
   - 從 `/api/user/preferences` 同步取得 `account` 與 `canUpload`，在全站各頁與各彈窗即時反映使用者群組等級。
2. **共用權限鎖定提示元件**（`CarVitals/components/common/UploadPermissionNotice.tsx`）
   - 當一般會員造訪任何上傳入口時，統一顯示「單據圖片上傳功能僅限『高級會員』與『系統管理者』使用」提示，並引導聯繫管理員進行等級提升。
3. **全面檢查所有 UI 上傳入口**：
   - `PendingFilesPicker.tsx`（保養／加油／費用**新增表單**之選取照片區塊）：一般會員狀態直接替換為 `<UploadPermissionNotice compact />` 並禁止選檔送出；同時於 `MaintenanceClient.tsx`、`RefuelingClient.tsx`、`ExpenseClient.tsx` 存檔流程加上 `canUpload` 二次防衛檢查。
   - `AttachmentManager.tsx`（工單詳情、三模組**編輯彈窗**與列表**單據附件彈窗**）：一般會員狀態停用拍照／上傳按鈕與拖曳上傳區，顯示「上傳功能已鎖定（需高級會員）」標籤與 `<UploadPermissionNotice compact />`，並在 `handleFilesSelected` 函式防呆阻擋。
4. **群組等級顯示與管理員提升介面**：
   - `Navbar.tsx` 與 `SettingsClient.tsx`：清楚標示目前帳號的群組等級（`Lv.1 一般會員` / `Lv.2 高級會員` / `Admin 管理者`）及圖片上傳權限狀態。
   - `AdminClient.tsx`：新增「高級會員 / 管理者」統計卡片、三階群組等級對照表、使用者清單等級欄位，以及一鍵「提升至高級會員」／「降為一般」操作按鈕與建帳等級選擇。

---

## 4. 驗證與測試結果

1. **Production 建置檢查**（`npm run build`）：`exit code 0`，所有 21 個頁面與 API 編譯通過。
2. **群組等級與上傳權限 E2E 測試**（`node scripts/test-membership-tiers.mjs`）：`exit code 0`（6/6 項目通過）
   - 驗證一般會員上傳圖片遭攔截（HTTP `403 UPGRADE_REQUIRED`）且禁止自我提權（`403`）。
   - 驗證管理員提升等級為 `premium` 後，測試帳號**不需重新登入**即可通過 `/api/auth/me` 與 `POST /api/attachments` 上傳圖片。
   - 驗證降級回 `standard` 後立即再度鎖定上傳，既存附件仍維持唯讀檢視，並完整清理暫存測試帳號與測試資料。
3. **既有單據附件 E2E 回歸測試**（`node scripts/test-attachments.mjs`）：`exit code 0`（5/5 項目通過），車輛 `2553-VY` 里程維持 `319522 km`。
