'use client';

import { useEffect } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

export default function LocaleErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams();
  const locale = (params?.locale as string) || 'zh-TW';

  useEffect(() => {
    fetch('/api/logs/client', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'REACT_ERROR_BOUNDARY',
        message: error?.message || '頁面渲染發生異常',
        stack: error?.stack || (error?.digest ? `digest: ${error.digest}` : ''),
        path: typeof window !== 'undefined' ? window.location.pathname : `/${locale}`,
        level: 'CRITICAL',
      }),
    }).catch(() => {});
  }, [error, locale]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-3xl border border-destructive/30 bg-card p-8 shadow-xl text-center space-y-5">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-black text-foreground">頁面載入發生異常</h2>
          <p className="text-sm text-muted-foreground">
            系統已自動記錄此錯誤並回報至管理後台，您可以嘗試重新載入或返回首頁。
          </p>
        </div>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            重新整理頁面
          </button>
          <Link
            href={`/${locale}/dashboard`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-sm font-bold"
          >
            <Home className="h-4 w-4" />
            返回儀表板
          </Link>
        </div>
      </div>
    </div>
  );
}
