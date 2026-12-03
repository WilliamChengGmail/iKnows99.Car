'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * 全域瀏覽器執行期異常攔截器：
 * 自動捕捉未處理之 window.error 與 unhandledrejection 並回報至 /api/logs/client
 */
export default function GlobalErrorMonitor() {
  const pathname = usePathname();
  const recentCacheRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const reportClientError = (payload: {
      action: string;
      message: string;
      stack?: string;
      level?: 'ERROR' | 'CRITICAL';
    }) => {
      const msg = (payload.message || '').trim();
      if (!msg) return;

      // 忽略瀏覽器擴充功能或 AbortError 等雜訊
      if (msg.includes('ResizeObserver loop') || msg.includes('AbortError')) {
        return;
      }

      const now = Date.now();
      const cacheKey = `${payload.action}:${msg.slice(0, 120)}`;
      const lastSent = recentCacheRef.current.get(cacheKey) || 0;
      if (now - lastSent < 10_000) return; // 10 秒內同類錯誤去重
      recentCacheRef.current.set(cacheKey, now);

      fetch('/api/logs/client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          action: payload.action,
          message: msg,
          stack: payload.stack || '',
          path: typeof window !== 'undefined' ? window.location.pathname : pathname,
          level: payload.level || 'ERROR',
        }),
      }).catch(() => {});
    };

    const handleWindowError = (event: ErrorEvent) => {
      reportClientError({
        action: 'CLIENT_WINDOW_ERROR',
        message: event.message || '未捕捉的前端執行期錯誤',
        stack: event.error?.stack || `${event.filename || ''}:${event.lineno || 0}:${event.colno || 0}`,
      });
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg =
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
          ? reason
          : '未捕捉的 Promise Rejection';
      reportClientError({
        action: 'CLIENT_UNHANDLED_REJECTION',
        message: msg,
        stack: reason instanceof Error ? reason.stack : undefined,
      });
    };

    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleWindowError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [pathname]);

  return null;
}
