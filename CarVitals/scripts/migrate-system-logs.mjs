// scripts/migrate-system-logs.mjs
// 擴充 system_logs 資料表欄位以完整記錄網站操作軌跡、HTTP 狀態、前端/後端異常堆疊與異常追蹤狀態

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

const NEW_COLUMNS = [
  { name: 'level', def: "TEXT DEFAULT 'INFO'" },
  { name: 'source', def: "TEXT DEFAULT 'api'" },
  { name: 'username', def: 'TEXT' },
  { name: 'method', def: 'TEXT' },
  { name: 'path', def: 'TEXT' },
  { name: 'status_code', def: 'INTEGER DEFAULT 200' },
  { name: 'duration_ms', def: 'INTEGER DEFAULT 0' },
  { name: 'stack_trace', def: 'TEXT' },
  { name: 'user_agent', def: 'TEXT' },
  { name: 'is_resolved', def: 'INTEGER DEFAULT 0' },
  { name: 'resolved_by', def: 'TEXT' },
  { name: 'resolved_at', def: 'DATETIME' },
  { name: 'resolve_note', def: 'TEXT' },
];

async function run() {
  console.log('🚀 檢查並遷移 system_logs 資料表結構...');

  await db.execute(`
    CREATE TABLE IF NOT EXISTS system_logs (
      log_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT,
      target TEXT,
      detail TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const info = await db.execute('PRAGMA table_info(system_logs)');
  const existingCols = new Set(info.rows.map((r) => String(r.name)));

  for (const col of NEW_COLUMNS) {
    if (!existingCols.has(col.name)) {
      await db.execute(`ALTER TABLE system_logs ADD COLUMN ${col.name} ${col.def}`);
      console.log(`  ✅ 已新增欄位: system_logs.${col.name}`);
    }
  }

  await db.batch(
    [
      'CREATE INDEX IF NOT EXISTS idx_system_logs_created_at ON system_logs(created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_system_logs_level ON system_logs(level, is_resolved)',
    ],
    'write'
  );

  // 寫入一筆系統遷移初始化紀錄
  await db.execute({
    sql: `
      INSERT INTO system_logs (
        user_id, username, level, source, action, target, detail, method, path, status_code, is_resolved, created_at
      ) VALUES (NULL, 'system', 'INFO', 'system', 'SYSTEM_LOGS_INIT', 'system_logs', ?, 'SYSTEM', '/scripts/migrate-system-logs', 200, 1, CURRENT_TIMESTAMP)
    `,
    args: ['已完成 system_logs 資料表擴充，啟用全站前後端操作軌跡與異常紀錄監控'],
  });

  const finalInfo = await db.execute('PRAGMA table_info(system_logs)');
  console.log('📋 system_logs 現有欄位:', finalInfo.rows.map((r) => r.name).join(', '));
  console.log('🎉 system_logs 遷移完成！');
}

run().catch((err) => {
  console.error('❌ system_logs 遷移失敗:', err);
  process.exit(1);
});
