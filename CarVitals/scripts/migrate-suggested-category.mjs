// scripts/migrate-suggested-category.mjs
// 為 maintenance_records 新增 suggested_category 欄位，供選填「其他維修」時記錄車主建議新增之主要項目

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

async function run() {
  console.log('🚀 開始檢查並新增 maintenance_records.suggested_category 欄位...');
  const info = await db.execute('PRAGMA table_info(maintenance_records)');
  const exists = info.rows.some((r) => String(r.name) === 'suggested_category');
  if (!exists) {
    await db.execute("ALTER TABLE maintenance_records ADD COLUMN suggested_category TEXT DEFAULT ''");
    console.log('✅ 新增欄位 maintenance_records.suggested_category 成功');
  } else {
    console.log('ℹ️ 欄位 maintenance_records.suggested_category 已存在');
  }
}

run().catch((err) => {
  console.error('❌ 遷移失敗:', err);
  process.exit(1);
});
