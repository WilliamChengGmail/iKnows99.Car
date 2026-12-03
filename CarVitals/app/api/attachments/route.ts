import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import {
  ATTACHMENT_TABLE_MAP,
  isValidAttachmentType,
  verifyRecordAccessForAttachment,
  verifyUserUploadPermission,
} from '@/lib/attachment-helpers';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

const MAX_DATA_URL_LENGTH = 2_800_000; // 約 2MB base64

export const GET = withLoggedRoute(
  'ATTACHMENTS_LIST',
  async (request: Request) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const recordId = searchParams.get('recordId');

    if (!isValidAttachmentType(type) || !recordId) {
      return NextResponse.json({ error: '缺少有效的單據類型或紀錄識別碼' }, { status: 400 });
    }

    const db = getDb();
    const access = await verifyRecordAccessForAttachment(db, type, recordId, user);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { attachmentTable } = ATTACHMENT_TABLE_MAP[type];
    const res = await db.execute({
      sql: `
        SELECT attachment_id, record_id, file_url, local_path, file_name, mime_type, file_size, created_at
        FROM ${attachmentTable}
        WHERE record_id = ?
        ORDER BY attachment_id DESC
      `,
      args: [recordId],
    });

    return NextResponse.json({ attachments: res.rows });
  } catch (error: any) {
    console.error('查詢單據附件失敗:', error);
    return NextResponse.json({ error: error.message || '查詢附件失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'attachments' }
);

export const POST = withLoggedRoute(
  'ATTACHMENTS_UPLOAD',
  async (request: Request) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const body = await request.json();
    const { type, recordId, fileName, mimeType, fileSize, dataUrl } = body;

    if (!isValidAttachmentType(type) || !recordId || !dataUrl) {
      return NextResponse.json({ error: '請提供單據類型、紀錄識別碼與照片內容' }, { status: 400 });
    }

    const urlStr = String(dataUrl);
    if (!urlStr.startsWith('data:image/')) {
      return NextResponse.json({ error: '目前僅支援圖片格式（JPG / PNG / WebP）之單據照片' }, { status: 400 });
    }

    if (urlStr.length > MAX_DATA_URL_LENGTH) {
      return NextResponse.json({ error: '照片壓縮後仍超過 2 MB 上限，請縮小圖片尺寸後再試' }, { status: 400 });
    }

    const db = getDb();
    const uploadPerm = await verifyUserUploadPermission(db, user.userId);
    if (!uploadPerm.ok) {
      return NextResponse.json(
        { error: uploadPerm.error, code: 'UPGRADE_REQUIRED' },
        { status: uploadPerm.status }
      );
    }

    const access = await verifyRecordAccessForAttachment(db, type, recordId, user);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { attachmentTable } = ATTACHMENT_TABLE_MAP[type];
    const cleanFileName = fileName ? String(fileName).slice(0, 120) : `receipt-${Date.now()}.jpg`;
    const cleanMime = mimeType ? String(mimeType).slice(0, 60) : 'image/jpeg';
    const cleanSize = Number(fileSize) || Math.round((urlStr.length * 3) / 4);

    const insertRes = await db.execute({
      sql: `
        INSERT INTO ${attachmentTable} (
          record_id, file_url, local_path, file_name, mime_type, file_size, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `,
      args: [recordId, urlStr, null, cleanFileName, cleanMime, cleanSize],
    });

    const attachmentId = Number(insertRes.lastInsertRowid || 0);

    return NextResponse.json({
      success: true,
      message: '單據照片上傳成功',
      attachment: {
        attachment_id: attachmentId,
        record_id: recordId,
        file_url: urlStr,
        file_name: cleanFileName,
        mime_type: cleanMime,
        file_size: cleanSize,
      },
    });
  } catch (error: any) {
    console.error('上傳單據附件失敗:', error);
    return NextResponse.json({ error: error.message || '上傳失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'attachments' }
);
