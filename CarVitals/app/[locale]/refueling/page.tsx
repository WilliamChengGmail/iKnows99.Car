import { Suspense } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import RefuelingClient from '@/components/refueling/RefuelingClient';

export const dynamic = 'force-dynamic';

export default async function RefuelingPage({
  params: { locale }
}: {
  params: { locale: string };
}) {
  setRequestLocale(locale);
  const t = await getTranslations('refueling');
  return (
    <Suspense fallback={<div className="p-12 text-center text-muted-foreground text-sm">{t('pageLoading')}</div>}>
      <RefuelingClient locale={locale} />
    </Suspense>
  );
}
