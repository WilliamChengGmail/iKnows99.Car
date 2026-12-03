# CarVitals 網站完整 Log 與後台異常紀錄監控系統實作報告

- **作者 / 製作單位**：Office of William
- **完成日期**：2026-12-03T14:49:22+08:00
- **專案目錄**：`D:\iKnows99.Car\CarVitals`
- **服務執行位址**：`http://localhost:3001`

---

## 1. 系統架構與設計說明

為達成全站跨前後端的操作稽核追蹤與異常快速定位，將原本空白之 `system_logs` 資料表擴充為結構化診斷追蹤資料庫，並透過統一中介包裝器與前端全域錯誤監聽，零遺漏收集網站所有關鍵操作與異常事件。

### 資料庫欄位擴充（`CarVitals/scripts/migrate-system-logs.mjs`）

在既有欄位 `(log_id, user_id, action, target, detail, ip_address, created_at)` 上新增：
- `level`（`INFO` | `WARN` | `ERROR` | `CRITICAL` | `SECURITY`）
- `source`（`api` | `client` | `auth` | `system`）
- `username`、`method`、`path`、`status_code`、`duration_ms`
- `stack_trace`、`user_agent`
- `is_resolved`、`resolved_by`、`resolved_at`、`resolve_note`
- 建立 `idx_system_logs_created_at` 與 `idx_system_logs_level` 索引提升檢索效能。

---

## 2. 前後端日誌收集與安全防護

1. **安全日誌引擎與 API 包裝器**（`CarVitals/lib/logger.ts`）
   - `sanitizeLogText`：寫入資料庫前自動遮罩密碼、Bearer Token、`authToken`、密鑰環境變數與 Base64 圖片字串（`[IMAGE_DATA_URL_REDACTED]`），並截斷超長內容，兼具隱私安全與效能。
   - `writeSystemLog`：採容錯寫入機制，確保日誌本身不會干擾主業務回應。
   - `withLoggedRoute`：已全面套用於全站 **24+ 支 API Route Handlers**（包含驗證授權、車輛、保養、加油、費用、附件、偏好設定、統計、後台帳號與目錄管理），自動記錄：
     - **系統異常 (`ERROR` / `CRITICAL`)**：HTTP `5xx` 與未預期例外（連同完整 `stack_trace`、耗時 `duration_ms`、請求方法與路徑）。
     - **安全事件 (`SECURITY`)**：HTTP `401` / `403`（含登入失敗、未授權存取、一般會員試圖上傳或越權呼叫管理介面）。
     - **業務驗證警示 (`WARN`)**：HTTP `400` / `404` / `409`。
     - **操作稽核軌跡 (`INFO`)**：所有 `POST` / `PUT` / `DELETE` 寫入異動及登入／註冊／登出動作。
2. **前端全域瀏覽器異常攔截與 Error Boundary**
   - `CarVitals/app/api/logs/client/route.ts`（`POST /api/logs/client`）：接收前端回報的執行期錯誤與崩潰堆疊並存入 `system_logs` (`source = 'client'`)。
   - `CarVitals/components/common/GlobalErrorMonitor.tsx`：掛載於 `app/[locale]/layout.tsx`，監聽瀏覽器 `window.onerror` 與 `unhandledrejection`（內建 10 秒同類錯誤去重與雜訊過濾）。
   - `CarVitals/app/[locale]/error.tsx`：Next.js App Router 頁面層 Error Boundary，發生元件渲染崩潰時自動上報 `CRITICAL` 異常並提供重試／回首頁恢復按鈕。

---

## 3. 後台檢視與異常管理功能

1. **後台日誌 API**（`CarVitals/app/api/admin/logs/route.ts`）
   - `GET`（僅 `admin`）：支援視角切換（異常模式 / 完整模式）、等級、來源、處理狀態篩選、多欄位關鍵字搜尋、分頁，並即時回傳統計指標。
   - `PATCH`：支援單筆異常標記「已解決」／「重新開啟」與填寫排查備註，及「全部異常批次結案」。
   - `DELETE`：支援刪除單筆測試／廢棄日誌，或清理 7 天前已結案之歷史紀錄。
2. **後台管理中心分頁介面**（`CarVitals/components/admin/SystemLogsManager.tsx`、`AdminClient.tsx`）
   - 於 `/admin` 新增「**系統日誌與異常監控**」分頁，頂部標籤即時顯示「待處理異常數」紅點徽章。
   - 提供「僅檢視異常與安全警示」與「完整網站操作 Log」雙視角切換、KPI 摘要卡片、多維篩選搜尋、JSON 匯出、清理歷史日誌，以及點擊任一列即可開啟詳細診斷 Modal 檢視完整 `stack_trace` 與進行異常結案。

---

## 4. 驗證與測試結果

1. **`npm run build`**：`exit code 0`，所有 21 個頁面與 26 個 API 路由編譯通過。
2. **完整日誌與異常監控 E2E 測試**（`node scripts/test-system-logs.mjs`）：`exit code 0`（5/5 項目全數通過）
   - 驗證未授權存取 `/api/admin/logs` 遭攔截並寫入 `SECURITY` 紀錄。
   - 驗證錯誤登入（`401` `SECURITY`）與正常登入（`200` `INFO`）正確寫入 `system_logs`。
   - 驗證前端異常上報（`POST /api/logs/client` `CRITICAL`）包含完整堆疊追蹤並於異常視角正確檢出。
   - 驗證管理員標記結案（`PATCH /api/admin/logs`）並清理 E2E 暫存測試日誌。
