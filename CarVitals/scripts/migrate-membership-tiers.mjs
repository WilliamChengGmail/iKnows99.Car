// scripts/migrate-membership-tiers.mjs
// 為 users 資料表新增 membership_tier 群組等級欄位，支援一般會員 (standard) 與高級會員 (premium) 權限管理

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
  console.log('🚀 檢查並遷移 users.membership_tier 群組等級欄位...');
  const tableInfo = await db.execute('PRAGMA table_info(users)');
  const colNames = tableInfo.rows.map((r) => String(r.name));

  if (!colNames.includes('membership_tier')) {
    await db.execute("ALTER TABLE users ADD COLUMN membership_tier TEXT DEFAULT 'standard'");
    console.log('  ✅ 已新增 users.membership_tier 欄位');
  } else {
    console.log('  ℹ️ users.membership_tier 欄位已存在');
  }

  // 管理員預設賦予 premium 標記（實際權限判斷仍允許 role === 'admin'）
  await db.execute("UPDATE users SET membership_tier = 'premium' WHERE role = 'admin'");
  await db.execute(
    "UPDATE users SET membership_tier = 'standard' WHERE role != 'admin' AND (membership_tier IS NULL OR membership_tier = '')"
  );

  const res = await db.execute('SELECT id, username, role, membership_tier FROM users ORDER BY id ASC');
  console.log('\n📋 目前使用者群組等級列表:');
  res.rows.forEach((u) => {
    console.log(`  - [${u.id}] ${u.username} | role=${u.role} | membership_tier=${u.membership_tier}`);
  });
  console.log('\n🎉 會員等級資料表遷移完成！');
}

run().catch((err) => {
  console.error('❌ 遷移失敗:', err);
  process.exit(1);
});
