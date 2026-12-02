# CarVitals 工單單據附件照片上傳功能實作與驗證報告

- **作者 / 製作單位**：Office of William
- **完成日期**：2026-12-02T13:48:26+08:00
- **文件版本**：1.1
- **專案目錄**：`D:\iKnows99.Car\CarVitals`
- **服務執行位址**：`http://localhost:3001`

---

## 1. 功能架構設計

為同時兼顧本機 Windows 環境與 Vercel 無伺服器（Serverless）唯讀檔案系統部署需求，CarVitals 採用「**瀏覽器端智慧圖片壓縮 + Turso 關聯式附件表儲存**」架構，無需額外掛載付費外部儲存（如 AWS S3 / Vercel Blob），並維持嚴格的車主權限隔離（含 `admin` 稽核權限）。

### 核心流程

1. **資料庫結構擴充**（`scripts/migrate-attachments.mjs`）
   - 針對既有三張單據附件表：`maintenance_attachments`、`refueling_attachments`、`expense_attachments`，新增以下欄位：
     - `file_name TEXT`
     - `mime_type TEXT`
     - `file_size INTEGER`
2. **客戶端圖片壓縮與批次上傳**（`lib/image-compress.ts`）
   - `compressImageFile`：限制最大邊長 1440px、白底填充防 PNG 透明通道變黑、轉碼為 JPEG（品質 0.78），大幅減少高解析度手機照片體積。
   - `uploadRecordAttachments`：支援於新增或編輯保養工單、加油紀錄與費用紀錄當下，在表單儲存完成取得 `record_id` 後自動批次壓縮並上傳所選照片。
   - `formatFileSize`：格式化顯示檔案大小（B / KB / MB）。
3. **後端安全驗證與 API**（`lib/attachment-helpers.ts`、`app/api/attachments/**`）
   - `GET /api/attachments?type={maintenance|refueling|expenses}&recordId={id}`：驗證 JWT Session 與車輛擁有權後回傳附件清單。
   - `POST /api/attachments`：驗證僅接受 `data:image/` 格式之影像 Data URL 且長度不超過 `2,800,000` 字元（約 2 MB Base64）。
   - `DELETE /api/attachments/[attachmentId]?type={...}`：依類型與 `attachmentId` 檢核紀錄權限並刪除單張單據照片。
   - `GET /api/maintenance`、`GET /api/refueling`、`GET /api/expenses`：查詢 SQL 內嵌子查詢回傳各筆紀錄的 `attachment_count`。
   - `DELETE /api/maintenance/[recordId]`、`DELETE /api/refueling/[recordId]`、`DELETE /api/expenses/[recordId]`：刪除主紀錄時連帶刪除關聯的附件資料列，避免資料庫殘留孤兒圖片資料。
4. **前端共用元件與三大模組整合**
   - `components/common/AttachmentManager.tsx`：提供點擊/多選圖片上傳、縮圖網格預覽、行內二次刪除確認、全螢幕燈箱放大預覽（Lightbox）及圖片下載按鈕。
   - `components/common/AttachmentModal.tsx`：供表格列直接開啟單據附件管理彈窗。
   - `components/common/PendingFilesPicker.tsx`：新增工單／紀錄表單專用待上傳照片選取器，於清空 `input.value` 前同步快照複製 `FileList`（修正 React 18 延遲 state updater 導致 `e.target.files` 被清空而未上傳的問題），並提供即時縮圖預覽與移除功能。
   - `components/maintenance/MaintenanceClient.tsx`：
     - 工單列表顯示 `📎 N 張單據` 標記。
     - 工單詳情 Modal 內嵌 `<AttachmentManager type="maintenance" />`。
     - 新增工單 Modal 使用 `<PendingFilesPicker />` 預先選取多張照片並於建單後自動壓縮上傳；編輯工單 Modal 內嵌 `<AttachmentManager />` 直接管理現有與新增照片。
   - `components/refueling/RefuelingClient.tsx` 與 `components/expenses/ExpenseClient.tsx`：
     - 列表操作欄新增單據附件管理按鈕（顯示目前附件數量徽章）並開啟 `<AttachmentModal />`。
     - 新增 Modal 使用 `<PendingFilesPicker />`，編輯 Modal 內嵌 `<AttachmentManager />`。

---

## 2. 異動與新增檔案清單

| 檔案路徑 | 用途說明 |
| :--- | :--- |
| `CarVitals/scripts/migrate-attachments.mjs` | 三張附件資料表新增 `file_name`、`mime_type`、`file_size` 欄位遷移腳本 |
| `CarVitals/lib/attachment-helpers.ts` | 單據類型對應表與車輛擁有權權限驗證工具 |
| `CarVitals/lib/image-compress.ts` | 瀏覽器 Canvas 圖片壓縮、`formatFileSize` 與 `uploadRecordAttachments` 批次上傳工具 |
| `CarVitals/app/api/attachments/route.ts` | 附件清單查詢（`GET`）與上傳（`POST`）API |
| `CarVitals/app/api/attachments/[attachmentId]/route.ts` | 單張附件刪除（`DELETE`）API |
| `CarVitals/app/api/maintenance/route.ts` | 保養清單回傳加入 `attachment_count` 統計 |
| `CarVitals/app/api/maintenance/[recordId]/route.ts` | 刪除保養工單時連帶刪除 `maintenance_attachments` |
| `CarVitals/app/api/refueling/route.ts` | 加油清單回傳加入 `attachment_count` 統計 |
| `CarVitals/app/api/refueling/[recordId]/route.ts` | 刪除加油紀錄時連帶刪除 `refueling_attachments` |
| `CarVitals/app/api/expenses/route.ts` | 其他費用清單回傳加入 `attachment_count` 統計 |
| `CarVitals/app/api/expenses/[recordId]/route.ts` | 刪除費用紀錄時連帶刪除 `expense_attachments` |
| `CarVitals/components/common/AttachmentManager.tsx` | 單據照片上傳、縮圖網格、燈箱預覽、下載與刪除元件 |
| `CarVitals/components/common/AttachmentModal.tsx` | 單據附件管理共用彈窗包裝元件 |
| `CarVitals/components/common/PendingFilesPicker.tsx` | 新增表單待上傳照片選取器（修正 React 18 FileList 同步快照與即時縮圖預覽） |
| `CarVitals/components/maintenance/MaintenanceClient.tsx` | 整合工單附件徽章、詳情附件管理與建單預先選圖上傳 |
| `CarVitals/components/refueling/RefuelingClient.tsx` | 整合加油單據附件按鈕、管理彈窗與建單預先選圖上傳 |
| `CarVitals/components/expenses/ExpenseClient.tsx` | 整合費用單據附件按鈕、管理彈窗與建單預先選圖上傳 |
| `CarVitals/scripts/test-attachments.mjs` | 三大模組單據附件端對端自動化驗證腳本 |

---

## 3. 驗證與測試結果

1. **Production 建置驗證**（`npm run build`）
   - 執行結果：`exit code 0`（零 TypeScript / ESLint 錯誤），21 個靜態路由與 `/api/attachments`、`/api/attachments/[attachmentId]` 等動態路由全數編譯通過。
2. **端對端功能自動化測試**（`node scripts/test-attachments.mjs`，目標 `http://localhost:3001`）
   - `[1/5]` `admin` 登入及取得基準車輛 `2553-VY` 里程（`319522 km`）：通過。
   - `[2/5]` 保養工單附件：非圖片格式攔截（HTTP 400）、上傳圖片、`GET /api/attachments` 查驗、清單 `attachment_count === 1`、單張附件刪除、刪單連帶清除：全數通過。
   - `[3/5]` 加油紀錄附件：上傳圖片、`attachment_count === 1` 與刪單連帶清除：全數通過。
   - `[4/5]` 其他費用附件：上傳圖片、`attachment_count === 1` 與刪單連帶清除：全數通過。
   - `[5/5]` 測試資料清除與里程核對：車輛 `2553-VY` 里程維持 `319522 km`，無測試殘留資料。
