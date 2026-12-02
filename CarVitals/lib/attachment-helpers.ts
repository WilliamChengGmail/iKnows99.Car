// lib/attachment-helpers.ts
// 單據附件資料表對應與統一權限檢核工具

import type { Client } from '@libsql/client';
import type { UserSession } from './auth';
import { canUploadAttachments, UPLOAD_RESTRICTION_MESSAGE } from './membership';

export type AttachmentType = 'maintenance' | 'refueling' | 'expenses';

export const ATTACHMENT_TABLE_MAP: Record<
  AttachmentType,
  { attachmentTable: string; recordTable: string; label: string }
> = {
  maintenance: {
    attachmentTable: 'maintenance_attachments',
    recordTable: 'maintenance_records',
    label: '保養工單',
  },
  refueling: {
    attachmentTable: 'refueling_attachments',
    recordTable: 'refueling_records',
    label: '加油紀錄',
  },
  expenses: {
    attachmentTable: 'expense_attachments',
    recordTable: 'other_expense_records',
    label: '其他費用',
  },
};

export function isValidAttachmentType(type: string | null | undefined): type is AttachmentType {
  return type === 'maintenance' || type === 'refueling' || type === 'expenses';
}

/** 驗證紀錄是否存在且目前使用者具有存取/上傳/刪除附件權限 */
export async function verifyRecordAccessForAttachment(
  db: Client,
  type: AttachmentType,
  recordId: string,
  user: UserSession
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { recordTable, label } = ATTACHMENT_TABLE_MAP[type];
  const res = await db.execute({
    sql: `
      SELECT r.record_id, v.user_id as vehicle_owner_id
      FROM ${recordTable} r
      JOIN vehicles v ON r.vehicle_id = v.vehicle_id
      WHERE r.record_id = ?
      LIMIT 1
    `,
    args: [recordId],
  });

  if (res.rows.length === 0) {
    return { ok: false, status: 404, error: `找不到此${label}` };
  }

  if (user.role !== 'admin' && Number(res.rows[0].vehicle_owner_id) !== user.userId) {
    return { ok: false, status: 403, error: `無權限存取此${label}之單據附件` };
  }

  return { ok: true };
}

/** 即時從資料庫查詢使用者當前群組等級，驗證是否具備上傳單據圖片權限（僅限高級會員與管理者） */
export async function verifyUserUploadPermission(
  db: Client,
  userId: number
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const userRes = await db.execute({
    sql: 'SELECT role, membership_tier, is_active FROM users WHERE id = ? LIMIT 1',
    args: [userId],
  });

  if (userRes.rows.length === 0) {
    return { ok: false, status: 401, error: '找不到使用者帳號，請重新登入' };
  }

  const row = userRes.rows[0];
  if (Number(row.is_active) === 0) {
    return { ok: false, status: 403, error: '此帳號已被停用' };
  }

  const role = row.role ? String(row.role) : null;
  const tier = row.membership_tier ? String(row.membership_tier) : null;
  if (!canUploadAttachments(role, tier)) {
    return { ok: false, status: 403, error: UPLOAD_RESTRICTION_MESSAGE };
  }

  return { ok: true };
}
