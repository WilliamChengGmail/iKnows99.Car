import { Suspense } from 'react';
import { setRequestLocale } from 'next-intl/server';
import RefuelingClient from '@/components/refueling/RefuelingClient';

export const dynamic = 'force-dynamic';

export default function RefuelingPage({
  params: { locale }
}: {
  params: { locale: string };
}) {
  setRequestLocale(locale);
  return (
    <Suspense fallback={<div className="p-12 text-center text-muted-foreground text-sm">載入加油紀錄頁面中...</div>}>
      <RefuelingClient locale={locale} />
    </Suspense>
  );
}

