// scripts/test-membership-tiers.mjs
// 驗證使用者群組等級制度、圖片上傳權限攔截 (403 UPGRADE_REQUIRED) 與管理員即時升級/降級生效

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

const db = createClient({ url, authToken });
const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001';
const SAMPLE_IMAGE_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function apiFetch(route, options = {}) {
  return fetch(`${BASE_URL}${route}`, {
    ...options,
    signal: AbortSignal.timeout(90000),
  });
}

async function runTests() {
  console.log('🚀 開始驗證會員群組等級制度與單據圖片上傳權限管制...\n');

  const testUsername = `e2e_tier_${Date.now()}`;
  let adminHeaders = {};
  let userHeaders = {};
  let tempUserId = 0;
  let tempVehicleId = '';
  let tempMaintId = '';

  try {
    // 1. Admin 登入與確認自身上傳權限
    console.log('[1/6] 驗證系統管理者登入與權限 (/api/auth/login & /api/auth/me)...');
    const adminLoginRes = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123456' }),
    });
    if (!adminLoginRes.ok) throw new Error(`admin 登入失敗: ${adminLoginRes.status}`);
    const adminLogin = await adminLoginRes.json();
    adminHeaders = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminLogin.token}`,
    };
    const adminMe = await (await apiFetch('/api/auth/me', { headers: adminHeaders })).json();
    if (!adminMe.user?.canUploadAttachments) {
      throw new Error('admin 必須具備 canUploadAttachments=true');
    }
    console.log('  ✅ 系統管理者權限驗證通過');

    // 2. 建立測試一般會員並登入
    console.log(`\n[2/6] 建立一般會員 [${testUsername}] 並建立測試車輛與工單...`);
    const createUserRes = await apiFetch('/api/admin/users', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        username: testUsername,
        password: 'password123',
        role: 'owner',
        membership_tier: 'standard',
      }),
    });
    if (!createUserRes.ok) throw new Error(`建立測試帳號失敗: ${await createUserRes.text()}`);

    const listRes = await (await apiFetch('/api/admin/users', { headers: adminHeaders })).json();
    const createdUser = (listRes.users || []).find((u) => u.username === testUsername);
    if (!createdUser || createdUser.membership_tier !== 'standard') {
      throw new Error('新建立使用者預設應為 standard 等級');
    }
    tempUserId = Number(createdUser.id);

    const userLoginRes = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: testUsername, password: 'password123' }),
    });
    if (!userLoginRes.ok) throw new Error(`一般會員登入失敗: ${userLoginRes.status}`);
    const userLogin = await userLoginRes.json();
    userHeaders = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userLogin.token}`,
    };

    // 檢查 /api/auth/me 與 /api/user/preferences
    const userMe = await (await apiFetch('/api/auth/me', { headers: userHeaders })).json();
    const userPrefs = await (await apiFetch('/api/user/preferences', { headers: userHeaders })).json();
    if (userMe.user?.canUploadAttachments !== false || userPrefs.account?.canUploadAttachments !== false) {
      throw new Error('一般會員 canUploadAttachments 應為 false');
    }

    // 建立測試車輛與保養工單
    const vPost = await apiFetch('/api/vehicles', {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        plate_number: `E2E-${String(Date.now()).slice(-4)}`,
        nickname: 'E2E等級測試車',
        current_mileage: 1000,
      }),
    });
    if (!vPost.ok) throw new Error(`建立測試車輛失敗: ${await vPost.text()}`);
    const vJson = await vPost.json();
    tempVehicleId = vJson.vehicle_id || vJson.vehicle?.vehicle_id;

    const mPost = await apiFetch('/api/maintenance', {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        vehicle_id: tempVehicleId,
        record_date: '2026-12-02',
        mileage: 1000,
        title: 'E2E一般會員測試工單',
        total_amount: 500,
      }),
    });
    if (!mPost.ok) throw new Error(`建立測試工單失敗: ${await mPost.text()}`);
    tempMaintId = (await mPost.json()).record_id;
    console.log('  ✅ 一般會員建立完成，canUploadAttachments=false');

    // 3. 驗證一般會員無法上傳圖片且無法自行提權
    console.log('\n[3/6] 驗證一般會員上傳圖片遭攔截 (403 UPGRADE_REQUIRED) 與禁止自我提權...');
    const blockedUpload = await apiFetch('/api/attachments', {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        type: 'maintenance',
        recordId: tempMaintId,
        fileName: 'blocked.png',
        mimeType: 'image/png',
        fileSize: 95,
        dataUrl: SAMPLE_IMAGE_DATA_URL,
      }),
    });
    const blockedBody = await blockedUpload.json();
    if (blockedUpload.status !== 403 || blockedBody.code !== 'UPGRADE_REQUIRED') {
      throw new Error(`預期一般會員上傳應回傳 403 UPGRADE_REQUIRED，實際 ${blockedUpload.status}: ${JSON.stringify(blockedBody)}`);
    }

    const selfUpgrade = await apiFetch(`/api/admin/users/${tempUserId}`, {
      method: 'PUT',
      headers: userHeaders,
      body: JSON.stringify({ membership_tier: 'premium' }),
    });
    if (selfUpgrade.status !== 403) {
      throw new Error(`非管理員應禁止呼叫等級修改 API，實際 ${selfUpgrade.status}`);
    }
    console.log('  ✅ 已正確攔截一般會員圖片上傳 (403) 並阻擋越權提權');

    // 4. 管理員升級為高級會員 (premium)，確認舊 Token 立即生效
    console.log('\n[4/6] 管理員提升測試帳號為高級會員 (premium)，驗證免重登立即解鎖上傳...');
    const upgradeRes = await apiFetch(`/api/admin/users/${tempUserId}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ membership_tier: 'premium' }),
    });
    if (!upgradeRes.ok) throw new Error(`管理員提升等級失敗: ${await upgradeRes.text()}`);

    const meAfterUpgrade = await (await apiFetch('/api/auth/me', { headers: userHeaders })).json();
    if (meAfterUpgrade.user?.membership_tier !== 'premium' || !meAfterUpgrade.user?.canUploadAttachments) {
      throw new Error('管理員升級後 /api/auth/me 應即時反映 premium 與 canUploadAttachments=true');
    }

    const allowedUpload = await apiFetch('/api/attachments', {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        type: 'maintenance',
        recordId: tempMaintId,
        fileName: 'vip-receipt.png',
        mimeType: 'image/png',
        fileSize: 95,
        dataUrl: SAMPLE_IMAGE_DATA_URL,
      }),
    });
    if (!allowedUpload.ok) throw new Error(`高級會員上傳應成功，實際失敗: ${await allowedUpload.text()}`);
    console.log('  ✅ 升級為高級會員後，不需重新登入即順利完成單據圖片上傳');

    // 5. 管理員降級回一般會員，確認可讀但上傳再度受限
    console.log('\n[5/6] 管理員將帳號降回一般會員，驗證上傳立即鎖定且既存圖片仍可唯讀檢視...');
    const downgradeRes = await apiFetch(`/api/admin/users/${tempUserId}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ membership_tier: 'standard' }),
    });
    if (!downgradeRes.ok) throw new Error(`管理員降級失敗: ${await downgradeRes.text()}`);

    const blockedAgain = await apiFetch('/api/attachments', {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        type: 'maintenance',
        recordId: tempMaintId,
        fileName: 'blocked-again.png',
        mimeType: 'image/png',
        fileSize: 95,
        dataUrl: SAMPLE_IMAGE_DATA_URL,
      }),
    });
    if (blockedAgain.status !== 403) {
      throw new Error(`降為一般會員後應再次攔截上傳，實際 ${blockedAgain.status}`);
    }

    const getExisting = await apiFetch(`/api/attachments?type=maintenance&recordId=${encodeURIComponent(tempMaintId)}`, {
      headers: userHeaders,
    });
    const getJson = await getExisting.json();
    if (!getExisting.ok || (getJson.attachments || []).length !== 1) {
      throw new Error('一般會員應仍可讀取已存在的單據圖片');
    }
    console.log('  ✅ 降級後即時鎖定新增上傳，既有一張附件仍維持正常唯讀顯示');

    console.log('\n[6/6] 清理 E2E 暫存測試資料...');
  } finally {
    if (adminHeaders.Authorization && tempMaintId) {
      await apiFetch(`/api/maintenance/${encodeURIComponent(tempMaintId)}`, {
        method: 'DELETE',
        headers: adminHeaders,
      }).catch(() => {});
    }
    if (tempVehicleId) {
      await db.execute({ sql: 'DELETE FROM vehicles WHERE vehicle_id = ?', args: [tempVehicleId] }).catch(() => {});
    }
    if (tempUserId) {
      await db.execute({ sql: 'DELETE FROM users WHERE id = ?', args: [tempUserId] }).catch(() => {});
    }
    console.log('  ✅ 測試帳號、測試車輛、測試工單與暫存附件已完整清除');
  }

  console.log('\n🎉 群組等級與單據圖片權限管制 E2E 測試全數通過！');
}

runTests().catch((err) => {
  console.error('❌ 群組等級權限測試失敗:', err);
  process.exit(1);
});
