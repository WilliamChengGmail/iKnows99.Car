// scripts/migrate-attachments.mjs
// 為三張單據附件表補齊 file_name, mime_type, file_size 欄位，支援本地與 Vercel 無伺服器雲端直接儲存與預覽

import { createClient } from '@libsql/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../.env.local');

let url = '', authToken = '';
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  content.split('\n').forEach((line) => {
    if (line.startsWith('TURSO_DATABASE_URL=')) url = line.split('=')[1].trim().replace(/^["']|["']$/g, '');
    if (line.startsWith('TURSO_AUTH_TOKEN=')) authToken = line.split('=')[1].trim().replace(/^["']|["']$/g, '');
  });
}

const db = createClient({ url, authToken });

const TABLES = [
  'maintenance_attachments',
  'refueling_attachments',
  'expense_attachments',
];

const EXTRA_COLUMNS = [
  { name: 'file_name', type: 'TEXT' },
  { name: 'mime_type', type: 'TEXT' },
  { name: 'file_size', type: 'INTEGER' },
];

async function run() {
  for (const table of TABLES) {
    const info = await db.execute(`PRAGMA table_info(${table})`);
    const existing = info.rows.map((r) => String(r.name));
    console.log(`[檢查] ${table} 現有欄位:`, existing);

    for (const col of EXTRA_COLUMNS) {
      if (!existing.includes(col.name)) {
        await db.execute(`ALTER TABLE ${table} ADD COLUMN ${col.name} ${col.type}`);
        console.log(`  ✅ 已新增欄位 ${table}.${col.name}`);
      }
    }
  }
  console.log('\n🎉 附件資料表結構檢查與擴充完成！');
}

run().catch((err) => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
