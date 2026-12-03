import { Suspense } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import MaintenanceClient from '@/components/maintenance/MaintenanceClient';

export const dynamic = 'force-dynamic';

export default async function MaintenancePage({
  params: { locale }
}: {
  params: { locale: string };
}) {
  setRequestLocale(locale);
  const t = await getTranslations('maintenance');
  return (
    <Suspense fallback={<div className="p-12 text-center text-muted-foreground text-sm">{t('pageLoading')}</div>}>
      <MaintenanceClient locale={locale} />
    </Suspense>
  );
}
