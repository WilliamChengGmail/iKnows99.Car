# CarVitals 維修零件資訊與全站介面字體比例優化報告

- **作者 / 製作單位**：Office of William
- **完成日期**：2026-12-02T14:10:39+08:00
- **專案目錄**：`D:\iKnows99.Car\CarVitals`
- **服務執行位址**：`http://localhost:3001`

---

## 1. 優化背景與目標

改善「維修保養 → 工單明細 → 零件與保養細項清單」因視窗寬度偏窄（`max-w-3xl`）及 8 欄表格文字過小（`text-xs` = 12px）造成閱讀吃力的問題，並同步針對全系統之根字體（`html` root font-size）、主要資料表格、零件健康狀態卡片、導覽列及附件預覽卡片進行一致性的適宜字級與容器放大調校。

---

## 2. 調整內容明細

### 2.1 全站根字體響應式基準（`CarVitals/app/globals.css`）
- 行動裝置維持基準 `16px`。
- 桌面螢幕（`>= 1024px`）設定根字體為 `17px`，超寬螢幕（`>= 1536px`）設定為 `17.5px`，讓全站使用 Tailwind `rem` 之字級元件自然等比例放大，並套用 `antialiased` 平滑字體渲染。

### 2.2 維修保養工單與零件細項頁面（`CarVitals/components/maintenance/MaintenanceClient.tsx`）
- **工單詳情彈窗**：寬度由 `max-w-3xl` 擴大至 `max-w-5xl`（`max-h-[92vh]`），內距提升至 `p-6 sm:p-8`。
- **工單表頭與明細標題**：工單名稱提升至 `text-2xl font-black`，日期／里程／付款方式提升至 `text-sm sm:text-base`，「零件與保養細項清單」區段標題提升至 `text-base sm:text-lg font-extrabold`。
- **零件細項 8 欄表格**：整體表格字體由 `text-xs` 放大為 **`text-sm sm:text-base`**，表頭字體 `text-xs sm:text-sm`，儲存格內距擴大為 `px-4 py-3.5`，並在壽命日期／里程／單價／數量／小計加上 `whitespace-nowrap` 防止折行錯位。
- **工單備註與總計金額**：備註文字放大至 `text-sm sm:text-base`，總金額標籤提升至 `text-base`、數字提升至 `text-2xl`。
- **外部保養工單卡片清單**：標題 `text-base sm:text-lg`、日期與里程資訊 `text-xs sm:text-sm`、右側金額標籤 `text-xs sm:text-sm`、金額數字 `text-lg sm:text-xl`。

### 2.3 全站其餘模組介面字體一致性調校
- **儀表板（`DashboardHealthPanel.tsx`、`app/[locale]/dashboard/page.tsx`）**：
  - 愛車關鍵零件壽命監控列表：標題 `text-lg sm:text-xl`、零件名稱 `text-base sm:text-lg`、更換時間／里程／消耗進度與剩餘里程天數由 `text-xs` 放大為 `text-sm`，進度條高度增至 `h-3.5`。
  - 摘要統計卡片與快速導覽按鈕：微調統計標題為 `text-xs sm:text-sm`、輔助說明文字由 `text-[11px]` 升至 `text-xs sm:text-sm`。
- **加油紀錄與其他費用（`RefuelingClient.tsx`、`ExpenseClient.tsx`）**：
  - 資料表格由 `text-sm` 調升至 `text-sm sm:text-[15px]`，表頭調升為 `text-xs sm:text-sm`，表格內原 `text-xs` 次欄位（單價、行駛里程、時間、每公里成本、付款方式、備註）全面升級為 `text-xs sm:text-sm`。
- **車輛管理（`VehiclesClient.tsx`）**：
  - 車輛卡片與「維護細節／快捷導覽」Modal 寬度擴充至 `max-w-2xl`，原 `text-[10px]`／`text-[11px]` 次要標籤升級至 `text-xs sm:text-sm`。
- **後台管理（`AdminClient.tsx`）**：
  - 使用者清單表格字級調升為 `text-sm sm:text-[15px]`，狀態標籤與操作按鈕放大為 `text-xs sm:text-sm`。
- **導覽列與單據附件元件（`Navbar.tsx`、`AttachmentManager.tsx`、`PendingFilesPicker.tsx`）**：
  - 導覽列連結升級為 `text-sm sm:text-[15px]`，角色與副標題由 `text-[10px]` 升級為 `text-xs`；單據標題放大為 `text-base`、檔名與容量文字由 `text-[9px]`／`text-[10px]` 提升至 `text-xs`／`text-[11px]`。

---

## 3. 驗證結果

- **Production 建置檢查**（`npm run build`）：`exit code 0`，所有頁面與 API 編譯通過。
- **本機服務**：已於 `http://localhost:3001` 重啟完成並確認可正常連線。
