// scripts/migrate-service-categories.mjs
// 建立維修主要項目分類主檔 (maintenance_service_categories) 並擴充 maintenance_records.category 欄位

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

const SEED_CATEGORIES = [
  { name: '定期保養', nameEn: 'Routine Service', sort: 10 },
  { name: '引擎系統', nameEn: 'Engine System', sort: 20 },
  { name: '煞車底盤', nameEn: 'Brakes & Chassis', sort: 30 },
  { name: '變速箱傳動', nameEn: 'Transmission & Drivetrain', sort: 40 },
  { name: '電系空調', nameEn: 'Electrical & A/C', sort: 50 },
  { name: '輪胎定位', nameEn: 'Tires & Alignment', sort: 60 },
  { name: '外觀車體', nameEn: 'Body & Exterior', sort: 70 },
  { name: '其他維修', nameEn: 'Other Service', sort: 80 },
  // 補充建議實務主要項目
  { name: '高壓電驅系統', nameEn: 'HV Battery & E-Drive', sort: 90 },
  { name: '油水耗材更換', nameEn: 'Fluids & Consumables', sort: 100 },
  { name: '驗車定檢召回', nameEn: 'Inspection & Recall', sort: 110 },
  { name: '美容清潔鍍膜', nameEn: 'Detailing & Coating', sort: 120 },
  { name: '道路救援急修', nameEn: 'Roadside & Emergency', sort: 130 },
];

async function run() {
  console.log('🚀 開始執行主要項目分類主檔與工單主要項目欄位遷移...');

  await db.execute(`
    CREATE TABLE IF NOT EXISTS maintenance_service_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_name TEXT UNIQUE NOT NULL,
      category_name_en TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 100,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  console.log('✅ 確認資料表 maintenance_service_categories 已備妥');

  await ensureColumn('maintenance_records', 'category', "TEXT DEFAULT ''");

  // 寫入預設與推薦主要項目分類
  const seedStmts = SEED_CATEGORIES.map((c) => ({
    sql: `INSERT OR IGNORE INTO maintenance_service_categories (category_name, category_name_en, is_active, sort_order)
          VALUES (?, ?, 1, ?)`,
    args: [c.name, c.nameEn, c.sort],
  }));

  // 一併匯入既有維修項目主檔中可能存在但不在種子清單內的自訂分類
  const existingSvcCats = await db.execute(
    "SELECT DISTINCT TRIM(category) as cat FROM maintenance_service_catalog WHERE category IS NOT NULL AND TRIM(category) != ''"
  );
  for (const row of existingSvcCats.rows) {
    const cat = String(row.cat || '').trim();
    if (!cat) continue;
    seedStmts.push({
      sql: `INSERT OR IGNORE INTO maintenance_service_categories (category_name, category_name_en, is_active, sort_order)
            VALUES (?, '', 1, 150)`,
      args: [cat],
    });
  }

  await db.batch(seedStmts, 'write');

  // 依維修項目主檔回填既有空白 category 的歷史保養工單
  const svcMapRes = await db.execute('SELECT service_name, category FROM maintenance_service_catalog');
  const svcCatMap = new Map(svcMapRes.rows.map((r) => [String(r.service_name || '').trim(), String(r.category || '').trim()]));

  const emptyRecs = await db.execute(
    "SELECT record_id, title FROM maintenance_records WHERE COALESCE(TRIM(category), '') = ''"
  );
  const backfillStmts = [];
  for (const rec of emptyRecs.rows) {
    const title = String(rec.title || '').trim();
    const matchedCat = svcCatMap.get(title);
    if (matchedCat) {
      backfillStmts.push({
        sql: 'UPDATE maintenance_records SET category = ? WHERE record_id = ?',
        args: [matchedCat, String(rec.record_id)],
      });
    }
  }
  if (backfillStmts.length > 0) {
    await db.batch(backfillStmts, 'write');
    console.log(`✅ 回填 ${backfillStmts.length} 筆既有工單之主要項目`);
  }

  const totalCats = await db.execute('SELECT COUNT(*) as cnt FROM maintenance_service_categories');
  console.log(`🎉 遷移完成！目前共有 ${totalCats.rows[0].cnt} 個主要項目分類。`);
}

run().catch((err) => {
  console.error('❌ 遷移失敗:', err);
  process.exit(1);
});
