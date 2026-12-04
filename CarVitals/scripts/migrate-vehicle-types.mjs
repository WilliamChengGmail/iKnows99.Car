// scripts/migrate-vehicle-types.mjs
// 擴充 vehicles 與維修/零件目錄主檔之 vehicle_type 欄位，並補齊電動車 (EV) 與機車專用保養項目與耗材

import { createClient } from '@libsql/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../.env.local');

let url = '';
let authToken = '';
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  content.split('\n').forEach((line) => {
    if (line.startsWith('TURSO_DATABASE_URL=')) url = line.split('=')[1].trim().replace(/^["']|["']$/g, '');
    if (line.startsWith('TURSO_AUTH_TOKEN=')) authToken = line.split('=')[1].trim().replace(/^["']|["']$/g, '');
  });
}

if (!url) {
  console.error('❌ 找不到 TURSO_DATABASE_URL');
  process.exit(1);
}

const db = createClient({ url, authToken });

async function ensureColumn(tableName, colName, colDef) {
  const info = await db.execute(`PRAGMA table_info(${tableName})`);
  const exists = info.rows.some((r) => String(r.name) === colName);
  if (!exists) {
    await db.execute(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${colDef}`);
    console.log(`✅ 新增欄位 ${tableName}.${colName}`);
  } else {
    console.log(`ℹ️ 欄位 ${tableName}.${colName} 已存在`);
  }
}

const EV_AND_MOTO_SERVICES = [
  // 電動汽車 (car_ev)
  {
    name: '電動車年度定期檢查',
    category: '定期保養',
    vehicleType: 'car_ev',
    notes: '檢查高壓電池健康度 (SOH)、減速機油位、煞車油、空調濾網與四輪胎壓',
    sort: 15,
  },
  {
    name: '電驅減速機油更換',
    category: '變速箱傳動',
    vehicleType: 'car_ev',
    notes: '更換前後馬達減速機專用油，維持齒輪箱靜音與潤滑',
    sort: 25,
  },
  {
    name: '高壓電池冷卻液更換',
    category: '電系空調',
    vehicleType: 'car_ev',
    notes: '檢查並更換電池熱管理冷卻液及氣密循環系統',
    sort: 35,
  },
  // 燃油機車 (moto_fuel)
  {
    name: '機車小保養（機油＋齒輪油）',
    category: '定期保養',
    vehicleType: 'moto_fuel',
    notes: '更換機車機油與齒輪油，檢查胎壓、燈系與煞車間隙',
    sort: 16,
  },
  {
    name: '機車傳動系統清潔與檢修',
    category: '變速箱傳動',
    vehicleType: 'moto_fuel',
    notes: '清潔傳動箱並檢查普利珠、大彈簧、離合器與 V 型皮帶磨耗',
    sort: 26,
  },
  {
    name: '機車大保養（節流閥／噴油嘴清洗）',
    category: '引擎系統',
    vehicleType: 'moto_fuel',
    notes: '清洗節流閥與噴油嘴積碳，檢查更換空濾、火星塞與火星塞蓋',
    sort: 36,
  },
  // 電動機車 (moto_ev)
  {
    name: '電動機車定期保養（鍊條／皮帶與齒輪油）',
    category: '定期保養',
    vehicleType: 'moto_ev',
    notes: '鍊條清潔上油或皮帶張力校正、齒輪油檢查與馬達電控檢查',
    sort: 17,
  },
  {
    name: '電動機車煞車與輪胎檢修',
    category: '煞車底盤',
    vehicleType: 'moto_ev',
    notes: '檢查前後碟煞來令片厚度、煞車油與低滾阻輪胎胎紋',
    sort: 27,
  },
];

const EV_AND_MOTO_PARTS = [
  // 電動汽車 (car_ev)
  {
    name: '減速機油',
    category: '油品耗材',
    vehicleType: 'car_ev',
    spec: 'EV 專用驅動馬達齒輪油',
    date: '2年',
    mileage: 40000,
    sort: 15,
  },
  {
    name: '電池冷卻液',
    category: '油品耗材',
    vehicleType: 'car_ev',
    spec: '低導電 EV 熱管理冷卻液',
    date: '4年',
    mileage: 80000,
    sort: 25,
  },
  {
    name: '高效空調濾網 (HEPA)',
    category: '濾網濾芯',
    vehicleType: 'car_ev',
    spec: 'HEPA + 活性碳',
    date: '1年',
    mileage: 15000,
    sort: 35,
  },
  {
    name: '12V 輔助電瓶',
    category: '電系照明',
    vehicleType: 'car_ev',
    spec: 'EV 12V 低壓輔助電瓶',
    date: '3年',
    mileage: 0,
    sort: 45,
  },
  // 燃油機車 (moto_fuel)
  {
    name: '機車機油',
    category: '油品耗材',
    vehicleType: 'moto_fuel',
    spec: '10W-40 JASO MA/MB',
    date: '3個月',
    mileage: 1000,
    sort: 16,
  },
  {
    name: '齒輪油',
    category: '油品耗材',
    vehicleType: 'moto_fuel',
    spec: '85W-140 / 80W-90',
    date: '6個月',
    mileage: 2000,
    sort: 26,
  },
  {
    name: '機車空氣濾清器',
    category: '濾網濾芯',
    vehicleType: 'moto_fuel',
    spec: '原廠型空濾芯',
    date: '6個月',
    mileage: 5000,
    sort: 36,
  },
  {
    name: '傳動皮帶',
    category: '引擎點火',
    vehicleType: 'moto_fuel',
    spec: '速克達 V 型傳動皮帶',
    date: '2年',
    mileage: 15000,
    sort: 46,
  },
  {
    name: '普利珠 / 滑鍵組',
    category: '引擎點火',
    vehicleType: 'moto_fuel',
    spec: '原廠配重滾珠',
    date: '2年',
    mileage: 15000,
    sort: 56,
  },
  {
    name: '機車火星塞',
    category: '引擎點火',
    vehicleType: 'moto_fuel',
    spec: 'CR7E / CPR8EA',
    date: '1年',
    mileage: 10000,
    sort: 66,
  },
  {
    name: '機車輪胎',
    category: '底盤輪胎',
    vehicleType: 'moto_fuel',
    spec: '前/後機車胎',
    date: '1年',
    mileage: 10000,
    sort: 76,
  },
  {
    name: '機車煞車皮 / 來令片',
    category: '煞車系統',
    vehicleType: 'moto_fuel',
    spec: '前碟來令 / 後鼓煞皮',
    date: '1年',
    mileage: 10000,
    sort: 86,
  },
  // 電動機車 (moto_ev)
  {
    name: '電動機車齒輪油',
    category: '油品耗材',
    vehicleType: 'moto_ev',
    spec: 'EV 速克達減速齒輪油',
    date: '1年',
    mileage: 5000,
    sort: 17,
  },
  {
    name: '高張力驅動鍊條 / 碳纖皮帶',
    category: '底盤輪胎',
    vehicleType: 'moto_ev',
    spec: '428H 油封鏈或碳纖皮帶',
    date: '1年',
    mileage: 10000,
    sort: 27,
  },
  {
    name: '電動機車碟煞來令片',
    category: '煞車系統',
    vehicleType: 'moto_ev',
    spec: '前後碟煞來令片',
    date: '1年',
    mileage: 10000,
    sort: 37,
  },
  {
    name: '電動機車輪胎',
    category: '底盤輪胎',
    vehicleType: 'moto_ev',
    spec: '10/12/14 吋低滾阻專用胎',
    date: '1年',
    mileage: 10000,
    sort: 47,
  },
  {
    name: '小電池 / 12V 備援電池',
    category: '電系照明',
    vehicleType: 'moto_ev',
    spec: '車廂輔助電源電池',
    date: '2年',
    mileage: 0,
    sort: 57,
  },
];

async function run() {
  console.log('🚀 開始執行車型與電動車／機車保養支援遷移...');

  await ensureColumn('vehicles', 'vehicle_type', "TEXT DEFAULT 'car_fuel'");
  await ensureColumn('maintenance_service_catalog', 'vehicle_type', "TEXT DEFAULT 'all'");
  await ensureColumn('maintenance_part_catalog', 'vehicle_type', "TEXT DEFAULT 'all'");

  // 將舊有純電車輛預設歸類為 car_ev，其餘 NULL 歸類為 car_fuel
  await db.execute(
    "UPDATE vehicles SET vehicle_type = 'car_ev' WHERE (vehicle_type IS NULL OR vehicle_type = '' OR vehicle_type = 'car_fuel') AND fuel_type = '純電'"
  );
  await db.execute(
    "UPDATE vehicles SET vehicle_type = 'car_fuel' WHERE vehicle_type IS NULL OR vehicle_type = ''"
  );

  // 為既有明顯屬於燃油汽車之項目設定預設作用域 (仍保留煞車/輪胎/電瓶等為 all)
  await db.execute(
    "UPDATE maintenance_part_catalog SET vehicle_type = 'car_fuel' WHERE (vehicle_type IS NULL OR vehicle_type = 'all') AND part_name IN ('機油', '機油芯', '放油塞', '變速箱油', '火星塞', '水箱精', '空氣濾清器芯子')"
  );
  await db.execute(
    "UPDATE maintenance_service_catalog SET vehicle_type = 'car_fuel' WHERE (vehicle_type IS NULL OR vehicle_type = 'all') AND service_name IN ('定期小保養', '定期大保養')"
  );

  const stmts = [];
  for (const s of EV_AND_MOTO_SERVICES) {
    stmts.push({
      sql: `
        INSERT OR IGNORE INTO maintenance_service_catalog (service_name, category, vehicle_type, default_notes, is_active, sort_order)
        VALUES (?, ?, ?, ?, 1, ?)
      `,
      args: [s.name, s.category, s.vehicleType, s.notes, s.sort],
    });
  }

  for (const p of EV_AND_MOTO_PARTS) {
    stmts.push({
      sql: `
        INSERT OR IGNORE INTO maintenance_part_catalog (
          part_name, category, vehicle_type, default_spec, default_lifespan_date, default_lifespan_mileage, default_unit_price, is_active, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?)
      `,
      args: [p.name, p.category, p.vehicleType, p.spec, p.date, p.mileage, p.sort],
    });
  }

  await db.batch(stmts, 'write');

  const svcCount = await db.execute('SELECT COUNT(*) as c FROM maintenance_service_catalog');
  const partCount = await db.execute('SELECT COUNT(*) as c FROM maintenance_part_catalog');
  console.log(`✅ 遷移完成！目前維修項目數: ${svcCount.rows[0].c}，零件品項數: ${partCount.rows[0].c}`);
}

run().catch((err) => {
  console.error('❌ 遷移失敗:', err);
  process.exit(1);
});
