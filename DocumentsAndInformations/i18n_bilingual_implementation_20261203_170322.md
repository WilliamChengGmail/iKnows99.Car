# CarVitals 全站多語系架構修復與雙語切換實作報告

- **撰寫者 / 分析工具**：Office of William
- **完成時間**：2026-12-03T17:03:22+08:00
- **版本**：1.0
- **目標專案**：`CarVitals`（`next-intl ^3.23.0` + Next.js 14.2.35 App Router）

---

## 一、問題診斷

經全面盤點原始多語系機制後，確認先前切換語言未能正常生效之主要原因如下：
1. **多語系翻譯覆蓋嚴重不足**：僅 [Navbar.tsx](file:///d:/iKnows99.Car/CarVitals/components/layout/Navbar.tsx) 之桌面版 5～6 個導覽列名稱與 [dashboard/page.tsx](file:///d:/iKnows99.Car/CarVitals/app/%5Blocale%5D/dashboard/page.tsx) 標題使用 `useTranslations` / `getTranslations`，其餘幾乎所有前端頁面、行動版選單標籤、圖表、彈窗、權限提示、帳號等級徽章、表單欄位與錯誤邊界皆以繁體中文硬編碼呈現；且 [zh-TW.json](file:///d:/iKnows99.Car/CarVitals/messages/zh-TW.json) 與 [en.json](file:///d:/iKnows99.Car/CarVitals/messages/en.json) 原僅含 52 行基礎設定。
2. **語系切換與持久同步缺陷**：
   - [LanguageSwitcher.tsx](file:///d:/iKnows99.Car/CarVitals/components/layout/LanguageSwitcher.tsx) 切換語系時未同步更新 `NEXT_LOCALE` Cookie，未呼叫 `router.refresh()`，且未保留當前 URL 查詢參數（如 `?vehicleId=...`）；若未登入使用者於登入頁切換語系後再登入，[LoginForm.tsx](file:///d:/iKnows99.Car/CarVitals/components/auth/LoginForm.tsx) 亦會因資料庫舊偏好將使用者導回原語系。
   - [PreferencesProvider.tsx](file:///d:/iKnows99.Car/CarVitals/components/PreferencesProvider.tsx) 未同步設定 `document.documentElement.lang`，且 [app/[locale]/layout.tsx](file:///d:/iKnows99.Car/CarVitals/app/%5Blocale%5D/layout.tsx) 缺少多語系 `generateMetadata`。

---

## 二、核心修正與實作範圍

> 說明：後台由管理員／車主手動輸入於資料庫之自訂維修項目名稱、零件名稱與備註（`service_name`, `part_name`, `item_name`, `title`, `notes`, `default_notes`, `default_spec`）依需求保留資料庫原文顯示；其餘所有系統介面、導覽選單、報表、彈窗、系統內建分類標籤、付款方式與油品名稱皆支援 `zh-TW` / `en` 即時切換。

1. **翻譯字典檔建置與結構校驗**
   - 完整擴充 [zh-TW.json](file:///d:/iKnows99.Car/CarVitals/messages/zh-TW.json) 與 [en.json](file:///d:/iKnows99.Car/CarVitals/messages/en.json)，共計 **795 組**對等翻譯鍵值（`missingInEn: []`, `missingInZh: []`），涵蓋 `meta`, `common`, `nav`, `theme`, `membership`, `auth`, `attachments`, `dashboard`, `vehicles`, `maintenance`, `refueling`, `expenses`, `settings`, `admin`（含 `catalog` 與 `logs`）。
2. **語系切換核心與 Metadata 修正**
   - [LanguageSwitcher.tsx](file:///d:/iKnows99.Car/CarVitals/components/layout/LanguageSwitcher.tsx)：以正則表達式替換語系前綴、保留查詢字串、同步寫入 `NEXT_LOCALE` Cookie、於未登入切換時透過 `sessionStorage`（`carvitals_preferred_locale`）銜接登入流程，並呼叫 `router.push` 與 `router.refresh()`。
   - [LoginForm.tsx](file:///d:/iKnows99.Car/CarVitals/components/auth/LoginForm.tsx)：登入時優先套用登入前顯式切換之語系並回寫個人偏好。
   - [app/[locale]/layout.tsx](file:///d:/iKnows99.Car/CarVitals/app/%5Blocale%5D/layout.tsx) 與 [PreferencesProvider.tsx](file:///d:/iKnows99.Car/CarVitals/components/PreferencesProvider.tsx)：新增 `generateMetadata` 動態輸出雙語網站標題／描述，並於前端同步 `document.documentElement.lang`。
   - [SettingsClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/settings/SettingsClient.tsx)：完整雙語化 6 大設定區塊，儲存變更語系時同步更新 `NEXT_LOCALE` Cookie 並跳轉刷新。
3. **全站版面、圖表與後台元件雙語改造**
   - **導覽與認證**：[Navbar.tsx](file:///d:/iKnows99.Car/CarVitals/components/layout/Navbar.tsx)、[ThemeToggle.tsx](file:///d:/iKnows99.Car/CarVitals/components/layout/ThemeToggle.tsx)、[ChangePasswordModal.tsx](file:///d:/iKnows99.Car/CarVitals/components/auth/ChangePasswordModal.tsx)、[ForceChangePasswordModal.tsx](file:///d:/iKnows99.Car/CarVitals/components/auth/ForceChangePasswordModal.tsx)、[error.tsx](file:///d:/iKnows99.Car/CarVitals/app/%5Blocale%5D/error.tsx)。
   - **共用附件與會員權限**：[UploadPermissionNotice.tsx](file:///d:/iKnows99.Car/CarVitals/components/common/UploadPermissionNotice.tsx)、[PendingFilesPicker.tsx](file:///d:/iKnows99.Car/CarVitals/components/common/PendingFilesPicker.tsx)、[AttachmentManager.tsx](file:///d:/iKnows99.Car/CarVitals/components/common/AttachmentManager.tsx)。
   - **儀表板與分析**：[dashboard/page.tsx](file:///d:/iKnows99.Car/CarVitals/app/%5Blocale%5D/dashboard/page.tsx)、[DashboardHealthPanel.tsx](file:///d:/iKnows99.Car/CarVitals/components/dashboard/DashboardHealthPanel.tsx)（即時依 `status`、`remainingKm`、`remainingDays` 搭配距離單位計算雙語狀態與建議動作）、[DashboardAnalyticsCharts.tsx](file:///d:/iKnows99.Car/CarVitals/components/dashboard/DashboardAnalyticsCharts.tsx)。
   - **核心業務模組**：[VehiclesClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/vehicles/VehiclesClient.tsx)、[MaintenanceClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/maintenance/MaintenanceClient.tsx)、[MaintenanceItemsEditor.tsx](file:///d:/iKnows99.Car/CarVitals/components/maintenance/MaintenanceItemsEditor.tsx)、[RefuelingClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/refueling/RefuelingClient.tsx)、[RefuelingCharts.tsx](file:///d:/iKnows99.Car/CarVitals/components/refueling/RefuelingCharts.tsx)、[ExpenseClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/expenses/ExpenseClient.tsx)、[ExpenseCharts.tsx](file:///d:/iKnows99.Car/CarVitals/components/expenses/ExpenseCharts.tsx)，以及各頁面 Suspense fallback。
   - **系統後台**：[AdminClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/admin/AdminClient.tsx)（改用語言無關之 `accessDenied` 狀態判斷 403）、[CatalogManager.tsx](file:///d:/iKnows99.Car/CarVitals/components/admin/CatalogManager.tsx)（介面與 15 項內建目錄分類標籤雙語化，手動項目原文保留）、[SystemLogsManager.tsx](file:///d:/iKnows99.Car/CarVitals/components/admin/SystemLogsManager.tsx)。

---

## 三、建置與自動化驗證結果

1. **語系鍵值一致性檢查**：
   - `zh-TW.json` 與 `en.json` 各包含 **795** 個鍵值，`missingInEn: []`、`missingInZh: []`（Exit Code `0`）。
2. **TSX 殘留硬編碼檢查**：
   - 掃描全數 `app/[locale]/**/*.tsx` 與 `components/**/*.tsx`，除資料庫原始列舉 `value`、預設建議零件範本、`console.error`、註解及語言原生名稱「繁體中文」外，無殘留未轉換之介面文案。
3. **Production 建置（`npm run build`）**：
   - 通過 Next.js 14.2.35 編譯、ESLint 與嚴格 TypeScript 型別檢查，產生 21 個靜態頁面（Exit Code `0`）。
4. **雙語 SSR 路由實測（`http://localhost:3001`，`next start -p 3001` Ready in 391ms）**：
   - `/zh-TW/login` & `/en/login` -> HTTP `200`（各自正確顯示對應語系且無混雜）
   - `/zh-TW/vehicles` & `/en/vehicles` -> HTTP `200`（`match: true | clean: true`）
   - `/zh-TW/maintenance` & `/en/maintenance` -> HTTP `200`（`match: true | clean: true`）
   - `/zh-TW/refueling` & `/en/refueling` -> HTTP `200`（`match: true | clean: true`）
   - `/zh-TW/expenses` & `/en/expenses` -> HTTP `200`（`match: true | clean: true`）
   - `/zh-TW/settings` & `/en/settings` -> HTTP `200`（`match: true | clean: true`）
   - `/zh-TW/admin` & `/en/admin` -> HTTP `200`（`match: true | clean: true`）
   - `/zh-TW/dashboard` & `/en/dashboard` -> HTTP `307`（分別導向 `/zh-TW/login` 與 `/en/login`）
