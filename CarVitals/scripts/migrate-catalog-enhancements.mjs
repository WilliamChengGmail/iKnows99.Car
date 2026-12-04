// scripts/migrate-catalog-enhancements.mjs
// 擴充 maintenance_service_catalog / maintenance_part_catalog 英文別名欄位，建立 maintenance_service_parts 保養套餐關聯表並補齊預設種子對應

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

const SERVICE_EN_MAP = {
  '定期小保養': ['Scheduled Minor Maintenance', 'Change engine oil, oil filter, drain plug washer, and perform multi-point safety check'],
  '定期大保養': ['Scheduled Major Maintenance', 'Comprehensive inspection with fluids, filters, spark plugs, and wear items replacement'],
  '電動車年度定期檢查': ['EV Annual Scheduled Inspection', 'Inspect HV battery SOH, reduction gear oil level, brake fluid, HEPA filter, and tire pressure'],
  '電驅減速機油更換': ['EV Reduction Gear Oil Replacement', 'Replace front/rear e-drive reduction gear lubricant'],
  '高壓電池冷卻液更換': ['HV Battery Coolant Replacement', 'Inspect and replace battery thermal management coolant'],
  '機車小保養（機油＋齒輪油）': ['Motorcycle Minor Service (Engine & Gear Oil)', 'Replace scooter engine oil & gear oil; check tire pressure, lights, and brake play'],
  '機車傳動系統清潔與檢修': ['Motorcycle CVT & Drive Inspection', 'Clean CVT housing and inspect roller weights, spring, clutch, and drive belt wear'],
  '機車大保養（節流閥／噴油嘴清洗）': ['Motorcycle Major Service (Throttle & Injector Cleaning)', 'Clean throttle body and fuel injector, replace air filter and spark plug'],
  '電動機車定期保養': ['Electric Scooter Periodic Service', 'Inspect drive chain/belt tension, replace e-scooter gear oil, check brake pads and battery contacts'],
  '電動機車傳動皮帶／鏈條更換': ['E-Scooter Belt / Drive Chain Replacement', 'Replace tensioned carbon drive belt or heavy-duty chain and adjust slack'],
  '煞車系統檢修': ['Brake System Service', 'Inspect pads, rotors, calipers, and brake fluid condition'],
  '輪胎更換／四輪定位': ['Tire Replacement & Wheel Alignment', 'Tire mounting, dynamic balancing, and four-wheel alignment'],
  '冷氣空調檢修': ['A/C & Climate System Service', 'Check refrigerant pressure, compressor, and cabin filter airflow'],
};

const PART_EN_MAP = {
  '機油': ['Engine Oil', ''],
  '機油芯': ['Oil Filter', ''],
  '放油塞': ['Drain Plug', ''],
  '空氣濾清器芯子': ['Engine Air Filter', ''],
  '冷氣濾網': ['Cabin Air Filter', ''],
  '變速箱油': ['Transmission Fluid', ''],
  '煞車油': ['Brake Fluid', ''],
  '煞車來令片': ['Brake Pads', ''],
  '輪胎': ['Tires', ''],
  '電瓶': ['12V Starter Battery', ''],
  '水箱精': ['Engine Coolant', ''],
  '火星塞': ['Spark Plugs', ''],
  '雨刷片': ['Wiper Blades', ''],
  '減速機油': ['EV Reduction Gear Oil', 'EV motor reduction gear lubricant'],
  '高壓電池冷卻液': ['HV Battery Coolant', 'Low-conductivity EV coolant'],
  '高效空調濾網 (HEPA)': ['HEPA Cabin Air Filter', 'HEPA + Activated Carbon'],
  '12V 輔助電瓶 (EV)': ['12V Auxiliary Battery (EV)', '12V AGM / Lithium Aux Battery'],
  '電動車專用低滾阻輪胎': ['EV Low-Rolling-Resistance Tires', 'Acoustic foam / XL load rating'],
  '機車機油': ['Motorcycle Engine Oil', '10W-40 / 10W-30'],
  '齒輪油': ['Scooter Gear Oil', '85W-140'],
  '機車空氣濾清器': ['Motorcycle Air Filter', 'OEM intake element'],
  '傳動皮帶 (V-Belt)': ['CVT Drive Belt (V-Belt)', 'Reinforced Kevlar belt'],
  '普利珠 / 滑鍵組': ['CVT Roller Weights & Sliders', 'Complete CVT roller kit'],
  '機車煞車來令片 / 鼓煞皮': ['Motorcycle Brake Pads / Shoes', 'Front disc pads / rear drum shoes'],
  '機車輪胎': ['Motorcycle Tires', 'Front / rear scooter tire'],
  '電動機車齒輪油': ['E-Scooter Gear Oil', 'Dedicated e-drive gear oil'],
  '高張力驅動鍊條 / 碳纖皮帶': ['E-Scooter Drive Chain / Carbon Belt', 'Clean, lubricate & tension'],
  '電動機車碟煞來令片': ['E-Scooter Disc Brake Pads', 'Front / rear sintered pads'],
  '電動機車專用胎': ['E-Scooter Tires', 'High-grip compound tire'],
  '小電池 (GoStation 備援/ECU電瓶)': ['Secondary ECU Battery (12V)', 'Auxiliary 12V control battery'],
};

const SERVICE_PRESET_MAPPINGS = [
  {
    serviceName: '定期小保養',
    parts: [
      { partName: '機油', qty: 4 },
      { partName: '機油芯', qty: 1 },
      { partName: '放油塞', qty: 1 },
    ],
  },
  {
    serviceName: '定期大保養',
    parts: [
      { partName: '機油', qty: 4 },
      { partName: '機油芯', qty: 1 },
      { partName: '空氣濾清器芯子', qty: 1 },
      { partName: '冷氣濾網', qty: 1 },
      { partName: '煞車油', qty: 1 },
    ],
  },
  {
    serviceName: '電動車年度定期檢查',
    parts: [
      { partName: '高效空調濾網 (HEPA)', qty: 1 },
      { partName: '減速機油', qty: 1 },
      { partName: '煞車油', qty: 1 },
    ],
  },
  {
    serviceName: '電驅減速機油更換',
    parts: [{ partName: '減速機油', qty: 1 }],
  },
  {
    serviceName: '高壓電池冷卻液更換',
    parts: [{ partName: '高壓電池冷卻液', qty: 1 }],
  },
  {
    serviceName: '機車小保養（機油＋齒輪油）',
    parts: [
      { partName: '機車機油', qty: 1 },
      { partName: '齒輪油', qty: 1 },
    ],
  },
  {
    serviceName: '機車傳動系統清潔與檢修',
    parts: [
      { partName: '傳動皮帶 (V-Belt)', qty: 1 },
      { partName: '普利珠 / 滑鍵組', qty: 1 },
    ],
  },
  {
    serviceName: '機車大保養（節流閥／噴油嘴清洗）',
    parts: [
      { partName: '機車機油', qty: 1 },
      { partName: '齒輪油', qty: 1 },
      { partName: '機車空氣濾清器', qty: 1 },
      { partName: '火星塞', qty: 1 },
    ],
  },
  {
    serviceName: '電動機車定期保養',
    parts: [
      { partName: '電動機車齒輪油', qty: 1 },
      { partName: '高張力驅動鍊條 / 碳纖皮帶', qty: 1 },
      { partName: '電動機車碟煞來令片', qty: 1 },
    ],
  },
  {
    serviceName: '電動機車傳動皮帶／鏈條更換',
    parts: [{ partName: '高張力驅動鍊條 / 碳纖皮帶', qty: 1 }],
  },
  {
    serviceName: '煞車系統檢修',
    parts: [
      { partName: '煞車油', qty: 1 },
      { partName: '煞車來令片', qty: 1 },
    ],
  },
];

async function run() {
  console.log('🚀 開始執行保養目錄進階結構遷移（套餐關聯與雙語別名）...');

  await ensureColumn('maintenance_service_catalog', 'service_name_en', "TEXT DEFAULT ''");
  await ensureColumn('maintenance_service_catalog', 'default_notes_en', "TEXT DEFAULT ''");
  await ensureColumn('maintenance_part_catalog', 'part_name_en', "TEXT DEFAULT ''");
  await ensureColumn('maintenance_part_catalog', 'default_spec_en', "TEXT DEFAULT ''");

  await db.execute(`
    CREATE TABLE IF NOT EXISTS maintenance_service_parts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      service_id INTEGER NOT NULL,
      part_id INTEGER NOT NULL,
      default_quantity REAL DEFAULT 1,
      sort_order INTEGER DEFAULT 100,
      UNIQUE(service_id, part_id)
    )
  `);
  console.log('✅ 確認資料表 maintenance_service_parts 已備妥');

  // 補齊常見項目英文翻譯別名（僅在目前為空時填入，不覆蓋管理者自訂修改）
  const svcRows = await db.execute('SELECT id, service_name, service_name_en, default_notes_en FROM maintenance_service_catalog');
  const svcByName = new Map();
  const updateStmts = [];

  for (const row of svcRows.rows) {
    const name = String(row.service_name || '').trim();
    svcByName.set(name, Number(row.id));
    const mapped = SERVICE_EN_MAP[name];
    if (mapped && (!row.service_name_en || !String(row.service_name_en).trim())) {
      updateStmts.push({
        sql: `UPDATE maintenance_service_catalog
              SET service_name_en = ?,
                  default_notes_en = CASE WHEN COALESCE(default_notes_en, '') = '' THEN ? ELSE default_notes_en END
              WHERE id = ?`,
        args: [mapped[0], mapped[1], Number(row.id)],
      });
    }
  }

  const partRows = await db.execute('SELECT id, part_name, part_name_en, default_spec_en FROM maintenance_part_catalog');
  const partByName = new Map();
  for (const row of partRows.rows) {
    const name = String(row.part_name || '').trim();
    partByName.set(name, Number(row.id));
    const mapped = PART_EN_MAP[name];
    if (mapped && (!row.part_name_en || !String(row.part_name_en).trim())) {
      updateStmts.push({
        sql: `UPDATE maintenance_part_catalog
              SET part_name_en = ?,
                  default_spec_en = CASE WHEN COALESCE(default_spec_en, '') = '' THEN ? ELSE default_spec_en END
              WHERE id = ?`,
        args: [mapped[0], mapped[1], Number(row.id)],
      });
    }
  }

  if (updateStmts.length > 0) {
    await db.batch(updateStmts, 'write');
    console.log(`✅ 補齊 ${updateStmts.length} 筆標準目錄英文顯示名稱`);
  }

  // 補齊維修項目 <-> 零件套餐預設關聯
  const linkStmts = [];
  for (const mapping of SERVICE_PRESET_MAPPINGS) {
    const serviceId = svcByName.get(mapping.serviceName);
    if (!serviceId) continue;
    mapping.parts.forEach((p, idx) => {
      const partId = partByName.get(p.partName);
      if (!partId) return;
      linkStmts.push({
        sql: `INSERT OR IGNORE INTO maintenance_service_parts (service_id, part_id, default_quantity, sort_order)
              VALUES (?, ?, ?, ?)`,
        args: [serviceId, partId, p.qty || 1, (idx + 1) * 10],
      });
    });
  }

  if (linkStmts.length > 0) {
    await db.batch(linkStmts, 'write');
  }

  const linkCount = await db.execute('SELECT COUNT(*) as cnt FROM maintenance_service_parts');
  console.log(`🎉 遷移完成！目前共建立 ${linkCount.rows[0].cnt} 筆維修項目套餐零件關聯。`);
}

run().catch((err) => {
  console.error('❌ 遷移失敗:', err);
  process.exit(1);
});
