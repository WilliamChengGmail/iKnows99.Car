'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { usePreferences } from '@/components/PreferencesProvider';
import { UserPreferences } from '@/lib/preferences';
import { getEffectiveTierInfo } from '@/lib/membership';
import {
  Settings,
  Palette,
  Globe,
  Gauge,
  Bell,
  Compass,
  Layers,
  Save,
  CheckCircle2,
  AlertCircle,
  Moon,
  Sun,
  Laptop,
  Sparkles,
  Crown,
  Lock,
  ImageIcon,
} from 'lucide-react';

interface Preferences {
  theme: string;
  accentColor: string;
  locale: string;
  distanceUnit: string;
  volumeUnit: string;
  fuelEconomyUnit: string;
  currency: string;
  defaultLanding: string;
  alertMileageThreshold: number;
  alertDaysThreshold: number;
  modules: {
    notifications?: {
      maintenanceAlerts?: boolean;
      fuelLogsReminder?: boolean;
      monthlyDigest?: boolean;
    };
    [key: string]: any;
  };
}

const ACCENT_COLORS = [
  { id: 'blue', color: '#3b82f6', bgClass: 'bg-blue-500' },
  { id: 'emerald', color: '#10b981', bgClass: 'bg-emerald-500' },
  { id: 'violet', color: '#8b5cf6', bgClass: 'bg-purple-500' },
  { id: 'amber', color: '#f59e0b', bgClass: 'bg-amber-500' },
  { id: 'rose', color: '#f43f5e', bgClass: 'bg-rose-500' },
  { id: 'cyan', color: '#06b6d4', bgClass: 'bg-cyan-500' },
];

export default function SettingsClient({ currentLocale }: { currentLocale: string }) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tMembership = useTranslations('membership');
  const router = useRouter();
  const { setTheme } = useTheme();
  const { applyPreferences, account } = usePreferences();
  const tierInfo = getEffectiveTierInfo(account?.role, account?.membershipTier);

  const [prefs, setPrefs] = useState<Preferences>({
    theme: 'dark',
    accentColor: 'blue',
    locale: currentLocale || 'zh-TW',
    distanceUnit: 'km',
    volumeUnit: 'L',
    fuelEconomyUnit: 'km/L',
    currency: 'TWD',
    defaultLanding: '/dashboard',
    alertMileageThreshold: 1000,
    alertDaysThreshold: 30,
    modules: {
      notifications: {
        maintenanceAlerts: true,
        fuelLogsReminder: true,
        monthlyDigest: true,
      },
    },
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // 讀取當前使用者偏好
  const fetchPreferences = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/user/preferences');
      if (res.ok) {
        const data = await res.json();
        if (data.preferences) {
          setPrefs((prev) => ({
            ...prev,
            ...data.preferences,
            modules: {
              ...prev.modules,
              ...(data.preferences.modules || {}),
            },
          }));
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPreferences();
  }, []);

  // 切換主題 (連動 next-themes 與全站預覽)
  const handleThemeChange = (newTheme: string) => {
    const nextPrefs = { ...prefs, theme: newTheme } as UserPreferences;
    setPrefs(nextPrefs);
    setTheme(newTheme);
    applyPreferences(nextPrefs);
  };

  // 切換強調色 (即時全站預覽)
  const handleAccentChange = (accentId: string) => {
    const nextPrefs = { ...prefs, accentColor: accentId } as UserPreferences;
    setPrefs(nextPrefs);
    applyPreferences(nextPrefs);
  };

  // 儲存偏好
  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      const res = await fetch('/api/user/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: prefs }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || tCommon('saveFailed'));
      }

      const savedPrefs = data.preferences || prefs;
      setPrefs(savedPrefs);
      applyPreferences(savedPrefs);
      setSuccessMsg(t('saveSuccess'));

      // 若語言變更，同步 Cookie 並跳轉至對應 locale 路由
      if (prefs.locale !== currentLocale) {
        document.cookie = `NEXT_LOCALE=${prefs.locale}; path=/; max-age=31536000; SameSite=Lax`;
        setTimeout(() => {
          router.push(`/${prefs.locale}/settings`);
          router.refresh();
        }, 600);
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-16 text-center text-muted-foreground flex flex-col items-center justify-center gap-3">
        <div className="h-7 w-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span>{t('loading')}</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      {/* 頁面標題 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground flex items-center gap-2.5">
            <Settings className="h-7 w-7 text-primary" />
            {t('title')}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t('subtitle')}
          </p>
        </div>
        <button
          onClick={() => handleSave()}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/25 hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? tCommon('saving') : t('saveButton')}
        </button>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-sm font-semibold flex items-center gap-2.5 animate-in fade-in duration-200">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm font-semibold flex items-center gap-2.5">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="space-y-6">
        {/* 0. 帳號群組等級與功能權限狀態 */}
        {account && (
          <section className="p-6 rounded-2xl bg-card border border-border shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-500">
                  <Crown className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-foreground">{t('tierSectionTitle')}</h2>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs sm:text-sm font-bold border ${tierInfo.badgeClass}`}>
                      {tMembership(`tiers.${tierInfo.id}.badgeText`)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                    {tMembership(`tiers.${tierInfo.id}.description`)}
                  </p>
                </div>
              </div>

              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold border shrink-0 w-fit ${
                  tierInfo.canUploadAttachments
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                }`}
              >
                {tierInfo.canUploadAttachments ? (
                  <>
                    <ImageIcon className="h-4 w-4" /> {tMembership('uploadUnlockedBadge')}
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" /> {tMembership('uploadNotEnabledBadge')}
                  </>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 1. 外觀與視覺色系 */}
        <section className="p-6 rounded-2xl bg-card border border-border shadow-sm space-y-5">
          <div className="flex items-center gap-2.5 border-b border-border pb-3">
            <Palette className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold text-foreground">{t('appearanceTitle')}</h2>
          </div>

          {/* 主題模式 */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2.5">
              {t('displayMode')}
            </label>
            <div className="grid grid-cols-3 gap-3">
              {[
                { id: 'dark', label: t('themes.dark'), icon: Moon },
                { id: 'light', label: t('themes.light'), icon: Sun },
                { id: 'system', label: t('themes.system'), icon: Laptop },
              ].map((m) => {
                const Icon = m.icon;
                const isSelected = prefs.theme === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleThemeChange(m.id)}
                    className={`p-3.5 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all font-medium text-xs sm:text-sm ${
                      isSelected
                        ? 'border-primary bg-primary/10 text-primary font-bold shadow-sm'
                        : 'border-border bg-background hover:bg-muted text-muted-foreground'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 系統強調色系 */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2.5">
              {t('accentPalette')}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {ACCENT_COLORS.map((c) => {
                const isSelected = prefs.accentColor === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleAccentChange(c.id)}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 transition-all text-xs font-semibold ${
                      isSelected
                        ? 'border-primary bg-primary/10 text-foreground ring-2 ring-primary/20'
                        : 'border-border bg-background hover:bg-muted text-muted-foreground'
                    }`}
                  >
                    <span className={`h-4 w-4 rounded-full ${c.bgClass} shadow-sm shrink-0`} />
                    <span className="truncate">{t(`colors.${c.id}` as any)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 2. 語言環境與地區 */}
        <section className="p-6 rounded-2xl bg-card border border-border shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 border-b border-border pb-3">
            <Globe className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold text-foreground">{t('languageTitle')}</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { id: 'zh-TW', name: '繁體中文 (台灣)', note: t('languages.zhTwNote') },
              { id: 'en', name: 'English (US)', note: t('languages.enNote') },
            ].map((lang) => {
              const isSelected = prefs.locale === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setPrefs((prev) => ({ ...prev, locale: lang.id }))}
                  className={`p-4 rounded-xl border text-left transition-all ${
                    isSelected
                      ? 'border-primary bg-primary/10 shadow-sm'
                      : 'border-border bg-background hover:bg-muted'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground text-sm">{lang.name}</span>
                    {isSelected && <CheckCircle2 className="h-4 w-4 text-primary" />}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{lang.note}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. 度量衡與單位自訂 */}
        <section className="p-6 rounded-2xl bg-card border border-border shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 border-b border-border pb-3">
            <Gauge className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold text-foreground">{t('unitsTitle')}</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                {t('distanceUnit')}
              </label>
              <select
                value={prefs.distanceUnit}
                onChange={(e) => setPrefs((prev) => ({ ...prev, distanceUnit: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-semibold"
              >
                <option value="km">{t('distanceOptions.km')}</option>
                <option value="mi">{t('distanceOptions.mi')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                {t('volumeUnit')}
              </label>
              <select
                value={prefs.volumeUnit}
                onChange={(e) => setPrefs((prev) => ({ ...prev, volumeUnit: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-semibold"
              >
                <option value="L">{t('volumeOptions.L')}</option>
                <option value="gal">{t('volumeOptions.gal')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                {t('fuelEconomyUnit')}
              </label>
              <select
                value={prefs.fuelEconomyUnit}
                onChange={(e) => setPrefs((prev) => ({ ...prev, fuelEconomyUnit: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-semibold"
              >
                <option value="km/L">{t('fuelEconomyOptions.km/L')}</option>
                <option value="L/100km">{t('fuelEconomyOptions.L/100km')}</option>
                <option value="mpg">{t('fuelEconomyOptions.mpg')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                {t('currencyLabel')}
              </label>
              <select
                value={prefs.currency}
                onChange={(e) => setPrefs((prev) => ({ ...prev, currency: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-semibold"
              >
                <option value="TWD">{t('currencyOptions.TWD')}</option>
                <option value="USD">{t('currencyOptions.USD')}</option>
                <option value="EUR">{t('currencyOptions.EUR')}</option>
                <option value="JPY">{t('currencyOptions.JPY')}</option>
              </select>
            </div>
          </div>
        </section>

        {/* 4. 保養預警閥值設定 */}
        <section className="p-6 rounded-2xl bg-card border border-border shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 border-b border-border pb-3">
            <Bell className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold text-foreground">{t('alertsTitle')}</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                {t('mileageThresholdLabel')}
              </label>
              <select
                value={prefs.alertMileageThreshold}
                onChange={(e) =>
                  setPrefs((prev) => ({ ...prev, alertMileageThreshold: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-semibold"
              >
                <option value={500}>{t('mileageThresholdOption', { km: '500' })}</option>
                <option value={1000}>{t('mileageThresholdRecommended')}</option>
                <option value={1500}>{t('mileageThresholdOption', { km: '1,500' })}</option>
                <option value={2000}>{t('mileageThresholdOption', { km: '2,000' })}</option>
              </select>
              <p className="text-[11px] text-muted-foreground mt-1">
                {t('mileageThresholdDesc')}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                {t('daysThresholdLabel')}
              </label>
              <select
                value={prefs.alertDaysThreshold}
                onChange={(e) =>
                  setPrefs((prev) => ({ ...prev, alertDaysThreshold: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-semibold"
              >
                <option value={14}>{t('daysThresholdOption', { days: 14 })}</option>
                <option value={30}>{t('daysThresholdRecommended')}</option>
                <option value={45}>{t('daysThresholdOption', { days: 45 })}</option>
                <option value={60}>{t('daysThresholdOption', { days: 60 })}</option>
              </select>
              <p className="text-[11px] text-muted-foreground mt-1">
                {t('daysThresholdDesc')}
              </p>
            </div>
          </div>
        </section>

        {/* 5. 系統導航與首頁自訂 */}
        <section className="p-6 rounded-2xl bg-card border border-border shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 border-b border-border pb-3">
            <Compass className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold text-foreground">{t('landingTitle')}</h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
              {t('landingLabel')}
            </label>
            <select
              value={prefs.defaultLanding}
              onChange={(e) => setPrefs((prev) => ({ ...prev, defaultLanding: e.target.value }))}
              className="w-full sm:w-80 px-3 py-2 rounded-xl border border-border bg-background text-sm font-semibold"
            >
              <option value="/dashboard">{t('landingOptions.dashboard')}</option>
              <option value="/vehicles">{t('landingOptions.vehicles')}</option>
              <option value="/maintenance">{t('landingOptions.maintenance')}</option>
              <option value="/refueling">{t('landingOptions.refueling')}</option>
              <option value="/expenses">{t('landingOptions.expenses')}</option>
            </select>
          </div>
        </section>

        {/* 6. 後續陸續擴充功能模組之動態配置 (Modular Architecture) */}
        <section className="p-6 rounded-2xl bg-card border border-border shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2.5">
              <Layers className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground">{t('modulesTitle')}</h2>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              <Sparkles className="h-3 w-3" />
              {t('modulesBadge')}
            </span>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-background hover:bg-muted/50 cursor-pointer transition-colors">
              <div>
                <div className="text-sm font-bold text-foreground">{t('modMaintenanceAlerts')}</div>
                <div className="text-xs text-muted-foreground">{t('modMaintenanceAlertsDesc')}</div>
              </div>
              <input
                type="checkbox"
                checked={!!prefs.modules?.notifications?.maintenanceAlerts}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    modules: {
                      ...prev.modules,
                      notifications: {
                        ...prev.modules?.notifications,
                        maintenanceAlerts: e.target.checked,
                      },
                    },
                  }))
                }
                className="h-5 w-5 rounded border-border text-primary focus:ring-primary"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-background hover:bg-muted/50 cursor-pointer transition-colors">
              <div>
                <div className="text-sm font-bold text-foreground">{t('modFuelLogs')}</div>
                <div className="text-xs text-muted-foreground">
                  {t('modFuelLogsDesc')}
                </div>
              </div>
              <input
                type="checkbox"
                checked={!!prefs.modules?.notifications?.fuelLogsReminder}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    modules: {
                      ...prev.modules,
                      notifications: {
                        ...prev.modules?.notifications,
                        fuelLogsReminder: e.target.checked,
                      },
                    },
                  }))
                }
                className="h-5 w-5 rounded border-border text-primary focus:ring-primary"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-background hover:bg-muted/50 cursor-pointer transition-colors">
              <div>
                <div className="text-sm font-bold text-foreground">{t('modMonthlyDigest')}</div>
                <div className="text-xs text-muted-foreground">{t('modMonthlyDigestDesc')}</div>
              </div>
              <input
                type="checkbox"
                checked={!!prefs.modules?.notifications?.monthlyDigest}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    modules: {
                      ...prev.modules,
                      notifications: {
                        ...prev.modules?.notifications,
                        monthlyDigest: e.target.checked,
                      },
                    },
                  }))
                }
                className="h-5 w-5 rounded border-border text-primary focus:ring-primary"
              />
            </label>
          </div>
        </section>
      </div>

      {/* 底部儲存列 */}
      <div className="flex items-center justify-end gap-4 pt-4 border-t border-border">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-5 py-2.5 rounded-xl border border-border font-semibold text-sm hover:bg-muted"
        >
          {t('cancelReturn')}
        </button>
        <button
          onClick={() => handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/25 hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? tCommon('saving') : t('saveAllButton')}
        </button>
      </div>
    </div>
  );
}

