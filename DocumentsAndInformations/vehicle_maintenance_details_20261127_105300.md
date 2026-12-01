# CarVitals 愛車維護細節功能實作與專屬履歷導覽報告

**文件識別碼**：`vehicle_maintenance_details_20261127_105300`  
**建立時間**：2026-11-27 10:53:00 (台灣時間 UTC+8)  
**作者**：Office of William  
**專案路徑**：`D:\iKnows99.Car\CarVitals`  

---

## 1. 任務背景與目標

車主在瀏覽車籍資料頁面（`/vehicles`）時，點選每台車卡片右下角的**「維護細節 ➔」**先前為初期靜態預留按鈕，無相應動作。依據使用者指令：「**執行**」，本階段全面實作**「愛車維護細節與專屬履歷導覽中心」**：
1. **後端 API 擴充**：於 `app/api/vehicles/route.ts` 建立 `PUT` 處理常式，支援車籍資料（暱稱、廠牌、車型、當前里程、燃油類別、排氣量）之更新與車主擁有權安全檢驗。
2. **前端彈窗實作**：點選「維護細節 ➔」開啟現代化彈窗（Modal），整合「此車專屬履歷快捷查詢」與「車籍資料編輯表單」。

---

## 2. 異動與新增檔案清單

### 前端客戶端
- [VehiclesClient.tsx](file:///D:/iKnows99.Car/CarVitals/components/vehicles/VehiclesClient.tsx)：
  - 將每張車輛卡片之「維護細節 ➔」綁定點擊事件 `handleOpenDetail(v)`。
  - 新增愛車維護細節與快捷導覽彈窗（Modal），內建此車專屬保養工單、加油油耗、其他費用快捷按鈕。
  - 實作即時表單校正與送出更新功能 `handleUpdateVehicle`。

### 後端 API 服務
- [route.ts](file:///D:/iKnows99.Car/CarVitals/app/api/vehicles/route.ts)：
  - 新增 `PUT` API，嚴格驗證車主身份（非管理員僅可修改自己名下之車輛）。
  - 更新資料庫實體欄位並自動同步時間戳記 `updated_at = datetime('now')`。

### 維運與驗證腳本
- [test-vehicle-update.mjs](file:///D:/iKnows99.Car/CarVitals/scripts/test-vehicle-update.mjs)：全自動化車籍資料更新、持久化驗證與乾淨復原測試腳本。

---

## 3. 功能特點與操作體驗

### 3.1 此車專屬履歷快捷查詢 (Quick Access)
點開彈窗頂部提供三合一快捷查詢卡片：
1. 🔧 **保養工單**：點擊直接導覽至 `/${locale}/maintenance?vehicleId=...`，自動篩選該車歷次保養工單與零件細項。
2. ⛽ **加油油耗**：點擊直接導覽至 `/${locale}/refueling?vehicleId=...`，自動篩選該車歷史加油、區間里程與即時油耗。
3. 🧾 **其他費用**：點擊直接導覽至 `/${locale}/expenses?vehicleId=...`，自動篩選該車稅金、保險、洗車美容與通行費。

### 3.2 車籍資料修改與微調校正
- **車輛暱稱**：可隨時自訂修改（例如「小飛」、「白玉苦瓜」）。
- **當前總里程 (km)**：當車主發現儀表里程與系統有落差時，可在此手動微調校正，儲存後全系統零件健康度與預警將以最新里程重新計算。
- **車輛廠牌與車型款式**：可修改品牌與車型資訊。
- **燃油類別與排氣量 (cc)**：提供多種油品選擇與排氣量欄位設定。

---

## 4. 自動化測試成果

執行 `node scripts/test-vehicle-update.mjs` 輸出摘要如下：
```text
🚀 開始車籍維護更新 API (PUT /api/vehicles) 自動化驗證...

[1/3] 登入管理者帳號 (admin)...
  ✅ admin 登入成功

[2/3] 查詢車輛列表...
  ✅ 取得目標車輛: 2553-VY (小飛), 目前里程: 319522

[3/3] 測試 PUT /api/vehicles 更新暱稱與車型...
  ✅ 更新成功，伺服器回應: 車籍資料已成功更新
  ✅ 驗證資料庫持久化:
     - 更新後暱稱: 小飛 (已微調驗證)
     - 更新後排氣量: 1600

[*] 復原原始車輛暱稱與資料...
  ✅ 原始車輛資料已乾淨復原！

🎉 車籍維護更新 API (PUT) 100% 驗證通過！
```

---

## 5. 現況與待命狀態

- Next.js 生產建置（`npm run build`）全部通過。
- 本地服務在 `http://localhost:3001` 正常提供服務中。
- 所有變更已在工作目錄中就緒，待命等待使用者下達 `git commit and push`。

