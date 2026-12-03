'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePreferences } from '@/components/PreferencesProvider';

export default function ThemeToggle() {
  const t = useTranslations('theme');
  const { setTheme, resolvedTheme } = useTheme();
  const { preferences, applyPreferences } = usePreferences();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="w-9 h-9" />;
  }

  const isDark = resolvedTheme === 'dark';

  const handleToggle = () => {
    const nextTheme = isDark ? 'light' : 'dark';
    setTheme(nextTheme);
    applyPreferences({ ...preferences, theme: nextTheme });
    // 若使用者已登入，同步持久化至個人偏好
    fetch('/api/user/preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferences: { theme: nextTheme } }),
    }).catch(() => {});
  };

  return (
    <button
      onClick={handleToggle}
      className="p-2 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-all duration-200 flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-primary"
      aria-label={t('ariaLabel')}
      title={isDark ? t('switchToLight') : t('switchToDark')}
    >
      {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
    </button>
  );
}
