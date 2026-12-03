import { Suspense } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import ExpenseClient from '@/components/expenses/ExpenseClient';

export const dynamic = 'force-dynamic';

export default async function ExpensesPage({
  params: { locale }
}: {
  params: { locale: string };
}) {
  setRequestLocale(locale);
  const t = await getTranslations('expenses');
  return (
    <Suspense fallback={<div className="p-12 text-center text-muted-foreground text-sm">{t('pageLoading')}</div>}>
      <ExpenseClient locale={locale} />
    </Suspense>
  );
}
