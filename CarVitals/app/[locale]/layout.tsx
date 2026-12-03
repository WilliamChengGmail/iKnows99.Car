import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { locales } from '@/i18n';
import { ThemeProvider } from '@/components/ThemeProvider';
import { PreferencesProvider } from '@/components/PreferencesProvider';
import { ViewportProvider } from '@/components/ViewportProvider';
import Navbar from '@/components/layout/Navbar';
import GlobalErrorMonitor from '@/components/common/GlobalErrorMonitor';

export const dynamic = 'force-dynamic';

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string };
}): Promise<Metadata> {
  const safeLocale = locales.includes(locale as any) ? locale : 'zh-TW';
  const t = await getTranslations({ locale: safeLocale, namespace: 'meta' });
  return {
    title: t('title'),
    description: t('description'),
  };
}

export default async function LocaleLayout({
  children,
  params: { locale }
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  if (!locales.includes(locale as any)) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        enableSystem
        disableTransitionOnChange
      >
        <ViewportProvider>
          <PreferencesProvider>
            <GlobalErrorMonitor />
            <div className="relative flex min-h-screen flex-col">
              <Navbar currentLocale={locale} />
              <main className="flex-1 pb-24 md:pb-6">{children}</main>
            </div>
          </PreferencesProvider>
        </ViewportProvider>
      </ThemeProvider>
    </NextIntlClientProvider>
  );
}
