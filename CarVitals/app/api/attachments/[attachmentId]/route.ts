import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import {
  ATTACHMENT_TABLE_MAP,
  isValidAttachmentType,
  verifyRecordAccessForAttachment,
} from '@/lib/attachment-helpers';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export const DELETE = withLoggedRoute(
  'ATTACHMENTS_DELETE',
  async (
    request: Request,
    { params }: { params: { attachmentId: string } }
  ) => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const attachmentId = Number(params.attachmentId);

    if (!isValidAttachmentType(type) || !attachmentId || Number.isNaN(attachmentId)) {
      return NextResponse.json({ error: '無效的單據類型或附件編號' }, { status: 400 });
    }

    const db = getDb();
    const { attachmentTable } = ATTACHMENT_TABLE_MAP[type];

    const findRes = await db.execute({
      sql: `SELECT attachment_id, record_id FROM ${attachmentTable} WHERE attachment_id = ? LIMIT 1`,
      args: [attachmentId],
    });

    if (findRes.rows.length === 0) {
      return NextResponse.json({ error: '找不到此附件紀錄' }, { status: 404 });
    }

    const recordId = String(findRes.rows[0].record_id);
    const access = await verifyRecordAccessForAttachment(db, type, recordId, user);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    await db.execute({
      sql: `DELETE FROM ${attachmentTable} WHERE attachment_id = ?`,
      args: [attachmentId],
    });

    return NextResponse.json({
      success: true,
      message: '單據附件已刪除',
      attachment_id: attachmentId,
    });
  } catch (error: any) {
    console.error('刪除單據附件失敗:', error);
    return NextResponse.json({ error: error.message || '刪除失敗' }, { status: 500 });
  }
},
  { source: 'api', target: 'attachments' }
);
