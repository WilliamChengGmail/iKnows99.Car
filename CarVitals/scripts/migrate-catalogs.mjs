// scripts/migrate-catalogs.mjs
// 建立 maintenance_service_catalog（維修項目主檔）與 maintenance_part_catalog（零件品項主檔）
// 並從既有的歷史工單／細項自動初始化常見目錄資料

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

function inferServiceCategory(name) {
  if (name.includes('煞車') || name.includes('剎車') || name.includes('碟盤') || name.includes('來令片') || name.includes('避震') || name.includes('三腳架') || name.includes('李子串')) return '煞車底盤';
  if (name.includes('變速箱') || name.includes('傳動軸')) return '變速箱傳動';
  if (name.includes('引擎') || name.includes('機油短少') || name.includes('積碳')) return '引擎系統';
  if (name.includes('輪胎')) return '輪胎定位';
  if (name.includes('冷氣') || name.includes('電瓶') || name.includes('大燈') || name.includes('燈泡') || name.includes('雨刷') || name.includes('車窗') || name.includes('後視鏡') || name.includes('後照鏡')) return '電系空調';
  if (name.includes('保養') || name.includes('定保') || name.includes('檢查')) return '定期保養';
  return '其他維修';
}

function inferPartCategory(name) {
  if (name.includes('濾') || name.includes('芯')) return '濾網濾芯';
  if (name.includes('機油') || name.includes('水箱精') || name.includes('清洗劑') || name.includes('添加劑') || name.includes('保養液') || name.includes('放油塞') || name.includes('墊片')) return '油品耗材';
  if (name.includes('煞車') || name.includes('剎車') || name.includes('來令')) return '煞車系統';
  if (name.includes('火星塞') || name.includes('考耳') || name.includes('皮帶') || name.includes('進氣門') || name.includes('氣門') || name.includes('PCV') || name.includes('引擎')) return '引擎點火';
  if (name.includes('輪胎') || name.includes('傳動軸') || name.includes('避震')) return '底盤輪胎';
  if (name.includes('電瓶') || name.includes('燈泡') || name.includes('OSRAM') || name.includes('馬達') || name.includes('升降機') || name.includes('雨刷')) return '電系照明';
  if (name.includes('工資') || name.includes('平衡') || name.includes('校正') || name.includes('變速箱')) return '工資與其他';
  return '油品耗材';
}

const DEFAULT_SERVICES = [
  { name: '定期小保養', category: '定期保養', notes: '常規更換機油與機油芯檢查', sort: 10 },
  { name: '定期大保養', category: '定期保養', notes: '全車油水、濾網與底盤檢查', sort: 20 },
  { name: '煞車系統檢修', category: '煞車底盤', notes: '檢查來令片厚度、碟盤與煞車油', sort: 30 },
  { name: '更換輪胎與四輪定位', category: '輪胎定位', notes: '輪胎換位、動平衡與定位校正', sort: 40 },
  { name: '更換電瓶', category: '電系空調', notes: '電瓶健康度檢測與蓄電池更換', sort: 50 },
];

const DEFAULT_PARTS = [
  { name: '機油', category: '油品耗材', spec: '5W/20', date: '6個月', mileage: 10000, price: 0, sort: 10 },
  { name: '機油芯', category: '濾網濾芯', spec: '原廠型', date: '1年', mileage: 10000, price: 0, sort: 20 },
  { name: '放油塞', category: '油品耗材', spec: '含墊片', date: '', mileage: 0, price: 0, sort: 30 },
  { name: '空氣濾清器芯子', category: '濾網濾芯', spec: '', date: '1年', mileage: 20000, price: 0, sort: 40 },
  { name: '冷氣濾網', category: '濾網濾芯', spec: '活性碳/PM2.5', date: '1年', mileage: 15000, price: 0, sort: 50 },
  { name: '變速箱油', category: '工資與其他', spec: '專用規範', date: '2年', mileage: 40000, price: 0, sort: 60 },
  { name: '煞車油', category: '煞車系統', spec: 'DOT 4', date: '2年', mileage: 40000, price: 0, sort: 70 },
  { name: '煞車/來令片', category: '煞車系統', spec: '', date: '2年', mileage: 40000, price: 0, sort: 80 },
  { name: '輪胎', category: '底盤輪胎', spec: '', date: '3年', mileage: 40000, price: 0, sort: 90 },
  { name: '電瓶', category: '電系照明', spec: '', date: '2年', mileage: 0, price: 0, sort: 100 },
  { name: '水箱精', category: '油品耗材', spec: '', date: '1年', mileage: 20000, price: 0, sort: 110 },
  { name: '火星塞', category: '引擎點火', spec: '', date: '', mileage: 60000, price: 0, sort: 120 },
];

async function run() {
  console.log('🚀 建立維修項目與零件品項主檔資料表...');

  await db.execute(`
    CREATE TABLE IF NOT EXISTS maintenance_service_catalog (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      service_name TEXT NOT NULL UNIQUE,
      category TEXT DEFAULT '定期保養',
      default_notes TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 100,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS maintenance_part_catalog (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      part_name TEXT NOT NULL UNIQUE,
      category TEXT DEFAULT '油品耗材',
      default_spec TEXT DEFAULT '',
      default_lifespan_date TEXT DEFAULT '',
      default_lifespan_mileage INTEGER DEFAULT 0,
      default_unit_price REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 100,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 1. 寫入預設推薦項目與歷史維修項目
  const svcBatch = [];
  for (const s of DEFAULT_SERVICES) {
    svcBatch.push({
      sql: `
        INSERT OR IGNORE INTO maintenance_service_catalog (service_name, category, default_notes, is_active, sort_order)
        VALUES (?, ?, ?, 1, ?)
      `,
      args: [s.name, s.category, s.notes, s.sort],
    });
  }

  const histTitles = await db.execute(
    "SELECT DISTINCT title FROM maintenance_records WHERE title IS NOT NULL AND TRIM(title) != '' AND LOWER(TRIM(title)) != 'test'"
  );
  for (const row of histTitles.rows) {
    const title = String(row.title).trim();
    if (!title || title.startsWith('E2E')) continue;
    svcBatch.push({
      sql: `
        INSERT OR IGNORE INTO maintenance_service_catalog (service_name, category, default_notes, is_active, sort_order)
        VALUES (?, ?, '', 1, 100)
      `,
      args: [title, inferServiceCategory(title)],
    });
  }

  if (svcBatch.length > 0) {
    await db.batch(svcBatch, 'write');
  }

  // 2. 寫入預設零件與歷史零件細項
  const partBatch = [];
  for (const p of DEFAULT_PARTS) {
    partBatch.push({
      sql: `
        INSERT OR IGNORE INTO maintenance_part_catalog (
          part_name, category, default_spec, default_lifespan_date, default_lifespan_mileage, default_unit_price, is_active, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)
      `,
      args: [p.name, p.category, p.spec, p.date, p.mileage, p.price, p.sort],
    });
  }

  const histParts = await db.execute(`
    SELECT
      TRIM(item_name) as item_name,
      MAX(spec_detail) as spec_detail,
      MAX(lifespan_date) as lifespan_date,
      MAX(lifespan_mileage) as lifespan_mileage,
      MAX(unit_price) as unit_price
    FROM maintenance_items
    WHERE item_name IS NOT NULL AND TRIM(item_name) != ''
    GROUP BY TRIM(item_name)
  `);

  for (const row of histParts.rows) {
    const partName = String(row.item_name).trim();
    if (!partName || partName.startsWith('E2E')) continue;
    partBatch.push({
      sql: `
        INSERT OR IGNORE INTO maintenance_part_catalog (
          part_name, category, default_spec, default_lifespan_date, default_lifespan_mileage, default_unit_price, is_active, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, 1, 100)
      `,
      args: [
        partName,
        inferPartCategory(partName),
        row.spec_detail ? String(row.spec_detail).trim() : '',
        row.lifespan_date ? String(row.lifespan_date).trim() : '',
        Number(row.lifespan_mileage) || 0,
        Number(row.unit_price) || 0,
      ],
    });
  }

  if (partBatch.length > 0) {
    await db.batch(partBatch, 'write');
  }

  const svcCount = await db.execute('SELECT COUNT(*) as c FROM maintenance_service_catalog');
  const partCount = await db.execute('SELECT COUNT(*) as c FROM maintenance_part_catalog');
  console.log(`✅ 維修項目主檔數量: ${svcCount.rows[0].c}`);
  console.log(`✅ 零件品項主檔數量: ${partCount.rows[0].c}`);
  console.log('🎉 維修項目與零件品項資料表遷移完成！');
}

run().catch((err) => {
  console.error('❌ 遷移失敗:', err);
  process.exit(1);
});
