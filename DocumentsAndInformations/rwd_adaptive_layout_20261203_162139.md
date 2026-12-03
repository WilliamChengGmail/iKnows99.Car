# CarVitals 多面板尺寸與行動裝置 RWD 自適應版型實作報告

- **撰寫者 / 分析工具**：Office of William
- **完成時間**：2026-12-03T16:21:39+08:00
- **版本**：1.0
- **目標專案**：`CarVitals`（Next.js 14.2.35 App Router + Tailwind CSS）

---

## 一、需求與目標摘要

為使系統除現有桌面版面佈局之外，能針對不同面板尺寸（手機、平板、標準桌面、寬螢幕）及透過自動偵測在行動裝置上藉由 RWD 提供最佳操作版型，本次進行了跨全站架構的響應式重構與自動裝置偵測機制建置。

---

## 二、核心實作項目

### 1. 全站視窗與裝置自動偵測引擎 (`ViewportProvider`)
- **檔案**：[ViewportProvider.tsx](file:///d:/iKnows99.Car/CarVitals/components/ViewportProvider.tsx)
- **功能設計**：
  - 建立 `ViewportProvider` 與 `useViewport()` Hook，於前端自動偵測即時視窗寬高 (`width`, `height`)、裝置分級 (`deviceType`: `'mobile' | 'tablet' | 'desktop' | 'wide'`)、螢幕方向 (`orientation`: `'portrait' | 'landscape'`) 及佈林屬性 (`isMobile`, `isTablet`, `isDesktop`, `isTouch`, `mounted`)。
  - 自動整合 `(pointer: coarse)`、`navigator.userAgent` 與 `navigator.maxTouchPoints > 0` 判斷觸控裝置。
  - 透過 `requestAnimationFrame` 防抖監聽 `resize` 與 `orientationchange` 事件，並即時將 `data-device`、`data-orientation`、`data-touch` 屬性同步寫入 `document.documentElement.dataset`。
- **根版面與全域樣式掛載**：
  - [app/layout.tsx](file:///d:/iKnows99.Car/CarVitals/app/layout.tsx)：匯出 Next.js `viewport` 設定 (`width: 'device-width'`, `initialScale: 1`, `viewportFit: 'cover'`)，並於 `<body>` 加入 `overflow-x-hidden`。
  - [app/[locale]/layout.tsx](file:///d:/iKnows99.Car/CarVitals/app/%5Blocale%5D/layout.tsx)：以 `<ViewportProvider>` 包覆全站，`<main>` 加上行動版底部安全預留空間 `pb-24 md:pb-6`。
  - [app/globals.css](file:///d:/iKnows99.Car/CarVitals/app/globals.css)：新增 `[data-touch="true"]` 觸控防雙擊縮放 (`touch-action: manipulation`)、手機端輸入元件 `font-size: 16px` 防止 iOS 自動放大、`.pb-safe` 安全底距與 `.scrollbar-none` 工具樣式。

### 2. 多裝置適配導覽列與行動底部快捷列 (`Navbar`)
- **檔案**：[Navbar.tsx](file:///d:/iKnows99.Car/CarVitals/components/layout/Navbar.tsx)
- **響應式切換邏輯**：
  - **平板與桌面（`md` 及以上）**：上方固定橫列，依照視窗寬度於精簡標籤 (`shortLabel`) 與完整標籤 (`label`) 間自動切換。
  - **行動裝置（`< 768px`）**：
    - 提供「手機版固定底部快捷導覽列」（`<nav className="md:hidden fixed bottom-0 ... pb-safe">`），單手拇指即可切換核心頁面。
    - 頂部提供漢堡按鈕展開「行動滑動抽屜選單」，並顯示目前自動偵測之裝置版型狀態與帳號群組等級。

### 3. 全站表格與彈窗響應式雙版型改造（卡片清單 + Bottom-Sheet）
為解決窄螢幕（`< 768px`）瀏覽多欄位表格容易產生水平溢出或壓縮變形的問題，全面實作「行動端卡片視圖（`md:hidden`）＋ 平板／桌面完整表格（`hidden md:block`）」雙版型，並將全站彈窗於行動裝置調整為由底部滑出之 Bottom-Sheet 形式（`items-end sm:items-center p-0 sm:p-4`, `rounded-t-3xl sm:rounded-3xl max-h-[92dvh]`）：
- **保養維修工單**：[MaintenanceClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/maintenance/MaintenanceClient.tsx)（含工單詳情彈窗內 8 欄零件細項行動卡片與 Bottom-Sheet 表單）。
- **加油紀錄**：[RefuelingClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/refueling/RefuelingClient.tsx)（加油紀錄行動卡片清單＋Bottom-Sheet 與 `max-w-xl` 編輯視窗）。
- **其他費用紀錄**：[ExpenseClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/expenses/ExpenseClient.tsx)（費用紀錄行動卡片清單＋Bottom-Sheet 與 `max-w-xl` 編輯視窗）。
- **車輛管理**：[VehiclesClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/vehicles/VehiclesClient.tsx)（登記車輛與維護細節彈窗調整為行動端 Bottom-Sheet）。
- **系統管理後台**：
  - [AdminClient.tsx](file:///d:/iKnows99.Car/CarVitals/components/admin/AdminClient.tsx)（使用者帳號與群組權限清單行動卡片＋Bottom-Sheet）
  - [CatalogManager.tsx](file:///d:/iKnows99.Car/CarVitals/components/admin/CatalogManager.tsx)（維修項目與零件品項目錄雙視圖＋Bottom-Sheet）
  - [SystemLogsManager.tsx](file:///d:/iKnows99.Car/CarVitals/components/admin/SystemLogsManager.tsx)（系統異常與操作日誌行動卡片清單＋Bottom-Sheet 追蹤細節）

### 4. Recharts 統計圖表自適應調整
依 `useViewport().isMobile` 動態調整圖表容器高度、座標軸邊距與圓餅圖內外半徑，確保小螢幕不致重疊截斷：
- [DashboardAnalyticsCharts.tsx](file:///d:/iKnows99.Car/CarVitals/components/dashboard/DashboardAnalyticsCharts.tsx)
- [RefuelingCharts.tsx](file:///d:/iKnows99.Car/CarVitals/components/refueling/RefuelingCharts.tsx)
- [ExpenseCharts.tsx](file:///d:/iKnows99.Car/CarVitals/components/expenses/ExpenseCharts.tsx)

---

## 三、建置與服務驗證結果

1. **Production 建置 (`npm run build`)**：
   - 於 `D:\iKnows99.Car\CarVitals` 執行 `npm run build`（Next.js `14.2.35`）。
   - 結果：`Compiled successfully`、型別檢查與 Linting 通過、成功產生 21 個靜態頁面，**Exit Code: 0**。
2. **服務啟動與路由檢查 (`http://localhost:3001`)**：
   - 生產服務 `next start -p 3001` 啟動正常（`Ready in 555ms`）。
   - 各頁面 HTTP 回應驗證：
     - `/api/health` -> `200`
     - `/zh-TW/login` -> `200`
     - `/zh-TW/maintenance` -> `200`
     - `/zh-TW/dashboard` -> `307`（未登入導向登入頁之預期行為）
     - `/zh-TW/refueling` -> `200`
     - `/zh-TW/expenses` -> `200`
     - `/zh-TW/vehicles` -> `200`
     - `/zh-TW/admin` -> `200`
