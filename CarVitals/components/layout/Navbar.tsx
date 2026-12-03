'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Activity, Car, Wrench, Fuel, Receipt, Shield, LogOut, LogIn, UserCheck, KeyRound, Settings, Menu, X, Smartphone, Monitor } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import LanguageSwitcher from './LanguageSwitcher';
import ChangePasswordModal from '../auth/ChangePasswordModal';
import ForceChangePasswordModal from '../auth/ForceChangePasswordModal';
import { getEffectiveTierInfo } from '@/lib/membership';
import { useViewport } from '@/components/ViewportProvider';

export default function Navbar({ currentLocale }: { currentLocale: string }) {
  const t = useTranslations('nav');
  const tCommon = useTranslations('common');
  const tMembership = useTranslations('membership');
  const pathname = usePathname();
  const router = useRouter();
  const { deviceType, width, mounted: viewportMounted } = useViewport();
  const [user, setUser] = useState<{ username: string; role: string; membership_tier?: string; mustChangePassword?: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [showChangePwd, setShowChangePwd] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const fetchMe = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setMustChangePassword(!!data.user?.mustChangePassword);
      } else {
        setUser(null);
        setMustChangePassword(false);
      }
    } catch (e) {
      setUser(null);
      setMustChangePassword(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMobileMenuOpen(false);
    fetchMe();
  }, [pathname]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setUser(null);
      setMustChangePassword(false);
      router.push(`/${currentLocale}/login`);
      router.refresh();
    } catch (e) {
      console.error(e);
    }
  };

  const navItems = [
    { href: `/${currentLocale}/dashboard`, label: t('dashboard'), shortLabel: t('short.dashboard'), icon: Activity },
    { href: `/${currentLocale}/vehicles`, label: t('vehicles'), shortLabel: t('short.vehicles'), icon: Car },
    { href: `/${currentLocale}/maintenance`, label: t('maintenance'), shortLabel: t('short.maintenance'), icon: Wrench },
    { href: `/${currentLocale}/refueling`, label: t('refueling'), shortLabel: t('short.refueling'), icon: Fuel },
    { href: `/${currentLocale}/expenses`, label: t('expenses'), shortLabel: t('short.expenses'), icon: Receipt },
  ];

  if (user?.role === 'admin') {
    navItems.push({ href: `/${currentLocale}/admin`, label: t('admin'), shortLabel: t('short.admin'), icon: Shield });
  }

  const tierInfo = user ? getEffectiveTierInfo(user.role, user.membership_tier) : null;
  const tierBadgeText = tierInfo ? tMembership(`tiers.${tierInfo.id}.badgeText`) : '';
  const deviceLabel =
    deviceType === 'mobile'
      ? t('device.mobile')
      : deviceType === 'tablet'
      ? t('device.tablet')
      : deviceType === 'wide'
      ? t('device.wide')
      : t('device.desktop');

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border bg-card/85 backdrop-blur-md">
        <div className="container mx-auto flex h-14 sm:h-16 items-center justify-between px-3 sm:px-6 gap-2">
          <div className="flex items-center gap-3 lg:gap-6 min-w-0">
            <Link href={`/${currentLocale}/dashboard`} className="flex items-center gap-2 shrink-0">
              <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold shadow-md shadow-primary/20">
                <Activity className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-base sm:text-xl font-black tracking-wider bg-gradient-to-r from-primary to-blue-400 bg-clip-text text-transparent">
                  CarVitals
                </span>
                <span className="hidden sm:block text-xs text-muted-foreground -mt-1 font-medium">{t('tagline')}</span>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-0.5 lg:gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || (item.href.includes('dashboard') && pathname === `/${currentLocale}`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 lg:gap-2 px-2.5 lg:px-3.5 py-2 rounded-lg text-sm lg:text-[15px] font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-primary/10 text-primary font-semibold'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="hidden lg:inline">{item.label}</span>
                    <span className="lg:hidden">{item.shortLabel}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <LanguageSwitcher currentLocale={currentLocale} />
            <ThemeToggle />

            {!loading && (
              user ? (
                <>
                  {/* 桌面／平板帳號功能列 */}
                  <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-border">
                    <div className="hidden lg:flex flex-col text-right">
                      <span className="text-sm font-bold text-foreground leading-tight flex items-center justify-end gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                        {user.username}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {tierBadgeText}
                      </span>
                    </div>

                    <Link
                      href={`/${currentLocale}/settings`}
                      title={t('accountSettings')}
                      className="p-2 rounded-lg border border-border bg-card hover:bg-primary/10 hover:text-primary hover:border-primary/30 text-muted-foreground transition-all flex items-center justify-center cursor-pointer"
                    >
                      <Settings className="h-4 w-4" />
                    </Link>

                    <button
                      onClick={() => setShowChangePwd(true)}
                      title={t('changePassword')}
                      className="p-2 rounded-lg border border-border bg-card hover:bg-primary/10 hover:text-primary hover:border-primary/30 text-muted-foreground transition-all flex items-center justify-center cursor-pointer"
                    >
                      <KeyRound className="h-4 w-4" />
                    </button>

                    <button
                      onClick={handleLogout}
                      title={t('logoutTooltip')}
                      className="p-2 rounded-lg border border-border bg-card hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 text-muted-foreground transition-all flex items-center justify-center cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>

                  {/* 行動端漢堡選單切換按鈕 (< 768px 顯示完整帳戶功能) */}
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen((v) => !v)}
                    aria-label={t('openMenu')}
                    className="sm:hidden p-2 rounded-lg border border-border bg-card hover:bg-muted text-foreground flex items-center justify-center cursor-pointer"
                  >
                    {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                  </button>
                </>
              ) : (
                <Link
                  href={`/${currentLocale}/login`}
                  className="flex items-center gap-1.5 py-1.5 px-3 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs sm:text-sm font-bold shadow-sm transition-all"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {tCommon('login')}
                </Link>
              )
            )}
          </div>
        </div>

        {/* 行動裝置滑動抽屜選單 (< sm) */}
        {mobileMenuOpen && user && (
          <div className="sm:hidden border-t border-border bg-card px-4 py-4 space-y-3 shadow-xl animate-in fade-in slide-in-from-top-2 duration-150">
            <div className="flex items-center justify-between p-3 rounded-2xl bg-muted/40 border border-border">
              <div>
                <div className="text-sm font-bold text-foreground flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4 text-emerald-500" />
                  {user.username}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">{tierBadgeText}</div>
              </div>
              {viewportMounted && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-bold">
                  {deviceType === 'mobile' ? <Smartphone className="h-3 w-3" /> : <Monitor className="h-3 w-3" />}
                  {deviceLabel} ({width}px)
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold border ${
                      isActive
                        ? 'border-primary/40 bg-primary/10 text-primary'
                        : 'border-border bg-background text-foreground'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border">
              <Link
                href={`/${currentLocale}/settings`}
                onClick={() => setMobileMenuOpen(false)}
                className="flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border border-border bg-background text-xs font-bold text-foreground"
              >
                <Settings className="h-4 w-4 text-primary" />
                {t('personalSettings')}
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowChangePwd(true);
                }}
                className="flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border border-border bg-background text-xs font-bold text-foreground cursor-pointer"
              >
                <KeyRound className="h-4 w-4 text-amber-500" />
                {t('changePasswordShort')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleLogout();
                }}
                className="flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border border-destructive/30 bg-destructive/10 text-xs font-bold text-destructive cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                {tCommon('logout')}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* 行動裝置底部固定快捷導覽列 (< 768px 顯示) */}
      {!loading && user && (
        <nav
          aria-label={t('mobileNavAria')}
          className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-lg pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.12)]"
        >
          <div className="flex items-center justify-around px-1 pt-1.5 pb-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || (item.href.includes('dashboard') && pathname === `/${currentLocale}`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1 px-2 rounded-xl min-w-[52px] transition-colors ${
                    isActive
                      ? 'text-primary font-bold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <div
                    className={`p-1.5 rounded-xl transition-colors ${
                      isActive ? 'bg-primary/15 text-primary' : ''
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-[11px] leading-tight">{item.shortLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* 自主修改密碼彈窗 */}
      <ChangePasswordModal
        isOpen={showChangePwd}
        onClose={() => setShowChangePwd(false)}
      />

      {/* 管理員重置後之強制修改密碼彈窗 (不可關閉) */}
      <ForceChangePasswordModal
        isOpen={mustChangePassword}
        onPasswordChanged={() => {
          setMustChangePassword(false);
          fetchMe();
          router.refresh();
        }}
      />
    </>
  );
}
