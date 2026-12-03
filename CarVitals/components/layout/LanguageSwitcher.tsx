'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Languages } from 'lucide-react';
import { usePreferences } from '@/components/PreferencesProvider';

export default function LanguageSwitcher({ currentLocale }: { currentLocale: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const { preferences, account, applyPreferences } = usePreferences();

  const handleLocaleChange = (newLocale: string) => {
    if (newLocale === currentLocale) return;

    document.cookie = `NEXT_LOCALE=${newLocale}; path=/; max-age=31536000; SameSite=Lax`;
    applyPreferences({ ...preferences, locale: newLocale });

    if (account) {
      try {
        sessionStorage.removeItem('carvitals_preferred_locale');
      } catch {}
      fetch('/api/user/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: { locale: newLocale } }),
      }).catch(() => {});
    } else {
      try {
        sessionStorage.setItem('carvitals_preferred_locale', newLocale);
      } catch {}
    }

    const localePattern = new RegExp(`^/${currentLocale}(?=/|$)`);
    const replacedPath = localePattern.test(pathname)
      ? pathname.replace(localePattern, `/${newLocale}`)
      : `/${newLocale}${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
    const query = typeof window !== 'undefined' ? window.location.search : '';
    const targetUrl = query ? `${replacedPath}${query}` : replacedPath;

    router.push(targetUrl || `/${newLocale}`);
    router.refresh();
  };

  return (
    <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-border bg-card text-foreground text-sm">
      <Languages className="w-4 h-4 text-muted-foreground" />
      <select
        value={currentLocale}
        onChange={(e) => handleLocaleChange(e.target.value)}
        aria-label="Language"
        className="bg-transparent focus:outline-none cursor-pointer text-sm font-medium"
      >
        <option value="zh-TW" className="bg-card text-foreground">繁體中文</option>
        <option value="en" className="bg-card text-foreground">English</option>
      </select>
    </div>
  );
}
