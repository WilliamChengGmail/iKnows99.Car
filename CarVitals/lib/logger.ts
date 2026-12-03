// lib/logger.ts
// 全站統一安全日誌與異常追蹤引擎：支援敏感資訊自動遮罩、API 請求追蹤包裝與異常持久化至 Turso

import { NextResponse } from 'next/server';
import { getCurrentUser } from './auth';
import { getDb } from './db';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL' | 'SECURITY';
export type LogSource = 'api' | 'client' | 'auth' | 'system';

export interface SystemLogEntry {
  userId?: number | null;
  username?: string | null;
  level?: LogLevel;
  source?: LogSource;
  action: string;
  target?: string | null;
  detail?: string | null;
  ipAddress?: string | null;
  method?: string | null;
  path?: string | null;
  statusCode?: number;
  durationMs?: number;
  stackTrace?: string | null;
  userAgent?: string | null;
}

/** 過濾密碼、JWT、Base64 圖片資料與長字串，避免敏感外洩與日誌肥大 */
export function sanitizeLogText(text: string | null | undefined, maxLen = 1500): string {
  if (!text) return '';
  let clean = String(text)
    .replace(/data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=]{32,}/g, '[IMAGE_DATA_URL_REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [TOKEN_REDACTED]')
    .replace(/(password|temporaryPassword|authToken|JWT_SECRET|TURSO_AUTH_TOKEN)\s*[:=]\s*["']?[^"'\s,}]+/gi, '$1=[REDACTED]');
  if (clean.length > maxLen) {
    clean = `${clean.slice(0, maxLen)}... [truncated ${clean.length - maxLen} chars]`;
  }
  return clean;
}

export function extractRequestMeta(request?: Request | null): {
  ipAddress: string;
  userAgent: string;
  method: string;
  path: string;
} {
  if (!request) {
    return { ipAddress: '', userAgent: '', method: '', path: '' };
  }
  let reqPath = '';
  try {
    reqPath = new URL(request.url).pathname;
  } catch {
    reqPath = '';
  }
  const forwarded = request.headers.get('x-forwarded-for') || '';
  const realIp = request.headers.get('x-real-ip') || '';
  const ipAddress = (forwarded.split(',')[0] || realIp || '').trim().slice(0, 80);
  const userAgent = (request.headers.get('user-agent') || '').slice(0, 300);
  return {
    ipAddress,
    userAgent,
    method: request.method || '',
    path: reqPath,
  };
}

/** 將單筆日誌寫入 system_logs（永不拋出例外，確保不中斷主業務流程） */
export async function writeSystemLog(entry: SystemLogEntry): Promise<void> {
  try {
    const db = getDb();
    const level: LogLevel = entry.level || 'INFO';
    const isAnomaly = level !== 'INFO';

    await db.execute({
      sql: `
        INSERT INTO system_logs (
          user_id, username, level, source, action, target, detail,
          ip_address, method, path, status_code, duration_ms, stack_trace, user_agent, is_resolved, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `,
      args: [
        entry.userId ?? null,
        entry.username ? String(entry.username).slice(0, 80) : null,
        level,
        entry.source || 'api',
        String(entry.action || 'UNKNOWN_ACTION').slice(0, 120),
        entry.target ? String(entry.target).slice(0, 120) : null,
        sanitizeLogText(entry.detail, 1800) || null,
        entry.ipAddress ? String(entry.ipAddress).slice(0, 80) : null,
        entry.method ? String(entry.method).slice(0, 16) : null,
        entry.path ? String(entry.path).slice(0, 240) : null,
        entry.statusCode ?? 200,
        entry.durationMs ?? 0,
        sanitizeLogText(entry.stackTrace, 3000) || null,
        entry.userAgent ? String(entry.userAgent).slice(0, 300) : null,
        isAnomaly ? 0 : 1, // 一般 INFO 自動歸檔為無須處理；異常則待管理員確認
      ],
    });
  } catch (logErr) {
    console.error('[SystemLogger] 寫入系統日誌失敗:', logErr);
  }
}

export interface LoggedRouteOptions {
  /** 是否連同成功的 GET 查詢也寫入 INFO 日誌（預設僅記錄寫入操作與任何 >=400 異常，避免灌爆資料庫） */
  logSuccessGet?: boolean;
  /** 日誌來源分類 */
  source?: LogSource;
  /** 目標資源名稱 */
  target?: string;
}

/**
 * 統一包裝 Next.js Route Handler：
 * - 自動記錄所有 POST/PUT/DELETE 操作軌跡
 * - 自動攔截與持久化所有 401/403 (SECURITY)、400/404/409 (WARN)、500/未預期例外 (ERROR/CRITICAL) 與 stack_trace
 */
export function withLoggedRoute<TArgs extends any[]>(
  actionName: string,
  handler: (request: Request, ...rest: TArgs) => Promise<Response>,
  options: LoggedRouteOptions = {}
) {
  return async (request: Request, ...rest: TArgs): Promise<Response> => {
    const startTime = Date.now();
    const meta = extractRequestMeta(request);
    const currentUser = await getCurrentUser().catch(() => null);

    try {
      const response = await handler(request, ...rest);
      const durationMs = Date.now() - startTime;
      const status = response.status;
      const isMutation = meta.method !== 'GET' && meta.method !== 'HEAD';

      const shouldLog =
        status >= 400 ||
        isMutation ||
        Boolean(options.logSuccessGet);

      if (shouldLog) {
        let level: LogLevel = 'INFO';
        if (status >= 500) level = 'ERROR';
        else if (status === 401 || status === 403) level = 'SECURITY';
        else if (status >= 400) level = 'WARN';

        let resolvedUserId = currentUser?.userId ?? null;
        let resolvedUsername = currentUser?.username ?? null;

        let detailText = `${meta.method} ${meta.path} (${status})`;
        if (status >= 400 || isMutation) {
          try {
            const cloned = response.clone();
            const contentType = cloned.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
              const body = await cloned.json();
              if (!resolvedUsername && body?.user?.username) {
                resolvedUsername = String(body.user.username);
                resolvedUserId = Number(body.user.userId || body.user.id) || null;
              }
              if (body?.error) {
                detailText = String(body.error);
              } else if (body?.message) {
                detailText = String(body.message);
              }
            }
          } catch {
            // 非 JSON 回應時沿用預設摘要
          }
        }

        await writeSystemLog({
          userId: resolvedUserId,
          username: resolvedUsername || 'anonymous',
          level,
          source: options.source || 'api',
          action: actionName,
          target: options.target || meta.path,
          detail: detailText,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          method: meta.method,
          path: meta.path,
          statusCode: status,
          durationMs,
        });
      }

      return response;
    } catch (error: any) {
      const durationMs = Date.now() - startTime;
      const errMsg = error?.message || '未預期系統例外錯誤';
      console.error(`[${actionName}] 未處理例外:`, error);

      await writeSystemLog({
        userId: currentUser?.userId ?? null,
        username: currentUser?.username ?? 'anonymous',
        level: 'CRITICAL',
        source: options.source || 'api',
        action: actionName,
        target: options.target || meta.path,
        detail: errMsg,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        method: meta.method,
        path: meta.path,
        statusCode: 500,
        durationMs,
        stackTrace: error?.stack ? String(error.stack) : null,
      });

      return NextResponse.json(
        { error: errMsg || '系統發生非預期錯誤' },
        { status: 500 }
      );
    }
  };
}
