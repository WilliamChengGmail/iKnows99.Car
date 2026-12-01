import { Suspense } from 'react';
import { setRequestLocale } from 'next-intl/server';
import MaintenanceClient from '@/components/maintenance/MaintenanceClient';

export const dynamic = 'force-dynamic';

export default function MaintenancePage({
  params: { locale }
}: {
  params: { locale: string };
}) {
  setRequestLocale(locale);
  return (
    <Suspense fallback={<div className="p-12 text-center text-muted-foreground text-sm">載入保養工單頁面中...</div>}>
      <MaintenanceClient locale={locale} />
    </Suspense>
  );
}

