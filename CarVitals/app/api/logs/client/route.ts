import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { extractRequestMeta, writeSystemLog, type LogLevel } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/** 接收前端瀏覽器捕捉到之執行期例外或 ErrorBoundary 崩潰回報 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawMessage = body?.message ? String(body.message).trim() : '';

    if (!rawMessage) {
      return NextResponse.json({ error: '缺少錯誤訊息內容' }, { status: 400 });
    }

    const user = await getCurrentUser().catch(() => null);
    const meta = extractRequestMeta(request);
    const reqLevel = String(body?.level || 'ERROR').toUpperCase();
    const level: LogLevel =
      reqLevel === 'CRITICAL' ? 'CRITICAL' : reqLevel === 'WARN' ? 'WARN' : 'ERROR';

    const clientPath = body?.path ? String(body.path).slice(0, 240) : meta.path;
    const action = body?.action ? String(body.action).slice(0, 120) : 'CLIENT_RUNTIME_ERROR';

    await writeSystemLog({
      userId: user?.userId ?? null,
      username: user?.username ?? 'anonymous',
      level,
      source: 'client',
      action,
      target: clientPath || 'browser',
      detail: rawMessage,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      method: 'CLIENT',
      path: clientPath,
      statusCode: 500,
      stackTrace: body?.stack ? String(body.stack) : null,
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('寫入前端異常回報失敗:', error);
    return NextResponse.json({ error: '紀錄失敗' }, { status: 500 });
  }
}
