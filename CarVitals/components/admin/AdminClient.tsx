'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Shield, Users, Car, UserPlus, Check, X, ShieldAlert, RefreshCw, KeyRound, Copy, Crown, ArrowUpCircle, ArrowDownCircle, Lock, ImageIcon, Wrench, Package, ScrollText, Tags } from 'lucide-react';
import { getEffectiveTierInfo, MEMBERSHIP_TIER_MAP, type MembershipTier } from '@/lib/membership';
import CatalogManager from './CatalogManager';
import SystemLogsManager from './SystemLogsManager';

export default function AdminClient({ locale }: { locale: string }) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const tMembership = useTranslations('membership');
  const router = useRouter();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'users' | 'services' | 'parts' | 'categories' | 'logs'>('users');
  const [unresolvedAnomalyCount, setUnresolvedAnomalyCount] = useState(0);

  // 新增使用者表單
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState('owner');
  const [newTier, setNewTier] = useState<MembershipTier>('standard');
  const [submitting, setSubmitting] = useState(false);
  const [updatingTierId, setUpdatingTierId] = useState<number | null>(null);

  // 重置密碼結果彈窗
  const [resetResult, setResetResult] = useState<{
    username: string;
    temporaryPassword: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError('');
      setAccessDenied(false);
      const res = await fetch('/api/admin/users');
      if (res.status === 403) {
        setAccessDenied(true);
        throw new Error(t('forbiddenError'));
      }
      if (!res.ok) throw new Error(t('loadUsersError'));

      const data = await res.json();
      setUsers(data.users || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
    fetch('/api/admin/logs?pageSize=10')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.stats) {
          setUnresolvedAnomalyCount(Number(data.stats.unresolvedAnomalies || 0));
        }
      })
      .catch(() => {});
  }, []);

  const handleToggleStatus = async (userId: number, currentStatus: number) => {
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: currentStatus === 1 ? 0 : 1 }),
      });
      if (!res.ok) throw new Error(tCommon('updateFailed'));
      fetchUsers();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleChangeTier = async (userId: number, username: string, targetTier: MembershipTier) => {
    const confirmMsg =
      targetTier === 'premium'
        ? t('confirmUpgrade', { username })
        : t('confirmDowngrade', { username });
    if (!confirm(confirmMsg)) {
      return;
    }

    try {
      setUpdatingTierId(userId);
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ membership_tier: targetTier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('changeTierError'));
      fetchUsers();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setUpdatingTierId(null);
    }
  };

  const handleResetPassword = async (userId: number, username: string) => {
    if (!confirm(t('confirmResetPwd', { username }))) {
      return;
    }

    try {
      const res = await fetch(`/api/admin/users/${userId}/reset-password`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('resetPwdError'));

      setResetResult({
        username: data.username,
        temporaryPassword: data.temporaryPassword,
      });
      setCopied(false);
      fetchUsers();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const copyToClipboard = () => {
    if (resetResult) {
      navigator.clipboard.writeText(resetResult.temporaryPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername,
          password: newPassword,
          email: newEmail,
          role: newRole,
          membership_tier: newRole === 'admin' ? 'premium' : newTier,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('createFailed'));

      setNewUsername('');
      setNewPassword('');
      setNewEmail('');
      setNewRole('owner');
      setNewTier('standard');
      setShowAddModal(false);
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (accessDenied) {
    return (
      <div className="container mx-auto p-12 text-center space-y-4">
        <ShieldAlert className="h-16 w-16 mx-auto text-destructive" />
        <h2 className="text-2xl font-black text-foreground">{t('forbiddenTitle')}</h2>
        <p className="text-sm text-muted-foreground">{error}</p>
        <button
          onClick={() => router.push(`/${locale}/dashboard`)}
          className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-md cursor-pointer"
        >
          {t('backToDashboard')}
        </button>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">{t('title')}</h1>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 text-xs font-bold border border-emerald-500/20">
              {t('badge')}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {t('subtitle')}
          </p>
        </div>

        {activeTab === 'users' && (
          <div className="flex items-center gap-2">
            <button
              onClick={fetchUsers}
              title={tCommon('refresh')}
              className="p-2.5 rounded-xl border border-border bg-card hover:bg-muted text-muted-foreground transition-all cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold shadow-md shadow-primary/20 transition-all cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              {t('createUserBtn')}
            </button>
          </div>
        )}
      </div>

      {/* 後台管理分頁導覽 */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-bold border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeTab === 'users'
              ? 'border-primary text-primary bg-primary/5'
              : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
          }`}
        >
          <Users className="h-4 w-4" />
          {t('tabs.users', { count: users.length })}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('services')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-bold border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeTab === 'services'
              ? 'border-primary text-primary bg-primary/5'
              : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
          }`}
        >
          <Wrench className="h-4 w-4" />
          {t('tabs.services')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('parts')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-bold border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeTab === 'parts'
              ? 'border-primary text-primary bg-primary/5'
              : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
          }`}
        >
          <Package className="h-4 w-4" />
          {t('tabs.parts')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-bold border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeTab === 'categories'
              ? 'border-primary text-primary bg-primary/5'
              : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
          }`}
        >
          <Tags className="h-4 w-4" />
          {t('tabs.categories')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-bold border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeTab === 'logs'
              ? 'border-primary text-primary bg-primary/5'
              : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
          }`}
        >
          <ScrollText className="h-4 w-4" />
          {t('tabs.logs')}
          {unresolvedAnomalyCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-destructive text-destructive-foreground text-[11px] font-black">
              {unresolvedAnomalyCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'logs' ? (
        <SystemLogsManager onStatsUpdated={setUnresolvedAnomalyCount} />
      ) : activeTab !== 'users' ? (
        <CatalogManager mode={activeTab} />
      ) : (
        <>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl border border-border bg-card shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('kpi.totalUsers')}</p>
            <p className="text-3xl font-black text-foreground">{users.length}</p>
            <p className="text-xs text-muted-foreground">{t('kpi.totalUsersDesc')}</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center">
            <Users className="h-6 w-6" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-border bg-card shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('kpi.premiumAdmin')}</p>
            <p className="text-3xl font-black text-amber-500">
              {users.filter((u) => u.role === 'admin' || u.membership_tier === 'premium').length}
            </p>
            <p className="text-xs text-muted-foreground">{t('kpi.premiumAdminDesc')}</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <Crown className="h-6 w-6" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-border bg-card shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('kpi.totalVehicles')}</p>
            <p className="text-3xl font-black text-foreground">
              {users.reduce((acc, u) => acc + Number(u.vehicle_count || 0), 0)}
            </p>
            <p className="text-xs text-muted-foreground">{t('kpi.totalVehiclesDesc')}</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
            <Car className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* 群組等級制度設計說明 */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-foreground">
          <Crown className="h-4 w-4 text-amber-500" />
          {t('tierGuideTitle')}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs sm:text-sm">
          {(['standard', 'premium', 'admin'] as const).map((key) => {
            const tier = MEMBERSHIP_TIER_MAP[key];
            return (
              <div
                key={tier.id}
                className="p-3.5 rounded-xl border border-border bg-muted/20 flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${tier.badgeClass}`}>
                    {tMembership(`tiers.${tier.id}.badgeText`)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold ${
                      tier.canUploadAttachments ? 'text-emerald-500' : 'text-muted-foreground'
                    }`}
                  >
                    {tier.canUploadAttachments ? (
                      <>
                        <ImageIcon className="h-3.5 w-3.5" /> {t('canUploadShort')}
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" /> {t('cannotUploadShort')}
                      </>
                    )}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{tMembership(`tiers.${tier.id}.description`)}</p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="p-5 border-b border-border">
          <h2 className="text-lg font-bold">{t('userListTitle')}</h2>
        </div>

        {loading ? (
          <div className="p-12 text-center text-muted-foreground">{t('loadingUsers')}</div>
        ) : (
          <>
            {/* 行動端使用者卡片視圖 (< 768px) */}
            <div className="md:hidden divide-y divide-border">
              {users.map((u) => {
                const tierInfo = getEffectiveTierInfo(u.role, u.membership_tier);
                const isAdminAccount = u.role === 'admin';
                const isPremium = u.membership_tier === 'premium';
                return (
                  <div key={u.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-base font-bold text-foreground">{u.username}</div>
                        {u.email && <div className="text-xs text-muted-foreground">{u.email}</div>}
                      </div>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${tierInfo.badgeClass}`}>
                        {isAdminAccount ? <Shield className="h-3 w-3" /> : isPremium ? <Crown className="h-3 w-3" /> : null}
                        {tMembership(`tiers.${tierInfo.id}.badgeText`)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs rounded-xl bg-muted/30 p-2.5">
                      <div>
                        <span className="text-muted-foreground">{t('vehiclesCountLabel')}</span>
                        <span className="font-mono font-bold text-foreground">{t('vehiclesUnit', { count: u.vehicle_count })}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">{t('statusLabel')}</span>
                        <span className={u.is_active === 1 ? 'text-emerald-500 font-bold' : 'text-destructive font-bold'}>
                          {u.is_active === 1 ? t('statusActive') : t('statusDisabled')}
                        </span>
                      </div>
                      <div className="col-span-2 text-muted-foreground">
                        {t('lastLoginLabel')}{u.last_login_at || t('neverLoggedIn')}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {!isAdminAccount && (
                        isPremium ? (
                          <button
                            type="button"
                            disabled={updatingTierId === u.id}
                            onClick={() => handleChangeTier(u.id, u.username, 'standard')}
                            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-border text-muted-foreground cursor-pointer"
                          >
                            <ArrowDownCircle className="h-3.5 w-3.5" /> {t('downgradeToStandard')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={updatingTierId === u.id}
                            onClick={() => handleChangeTier(u.id, u.username, 'premium')}
                            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300 font-bold cursor-pointer"
                          >
                            <ArrowUpCircle className="h-3.5 w-3.5" /> {t('upgradeToPremium')}
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => handleResetPassword(u.id, u.username)}
                        className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-border text-foreground cursor-pointer"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-amber-500" /> {t('resetPassword')}
                      </button>
                      {u.username !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(u.id, u.is_active)}
                          className={`text-xs px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                            u.is_active === 1
                              ? 'border-destructive/30 text-destructive'
                              : 'border-emerald-500/30 text-emerald-500'
                          }`}
                        >
                          {u.is_active === 1 ? t('disableBtn') : t('enableBtn')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 平板／桌面完整表格視圖 (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-[15px]">
              <thead className="bg-muted/50 border-b border-border text-xs sm:text-sm uppercase text-muted-foreground">
                <tr>
                  <th className="px-5 py-3.5 font-bold">{t('colUser')}</th>
                  <th className="px-5 py-3.5 font-bold">{t('colTier')}</th>
                  <th className="px-5 py-3.5 font-bold">{t('colVehicles')}</th>
                  <th className="px-5 py-3.5 font-bold">{t('colStatus')}</th>
                  <th className="px-5 py-3.5 font-bold">{t('colPasswordStatus')}</th>
                  <th className="px-5 py-3.5 font-bold">{t('colLastLogin')}</th>
                  <th className="px-5 py-3.5 font-bold text-right">{tCommon('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.map((u) => {
                  const tierInfo = getEffectiveTierInfo(u.role, u.membership_tier);
                  const isAdminAccount = u.role === 'admin';
                  const isPremium = u.membership_tier === 'premium';
                  return (
                  <tr key={u.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-5 py-4 font-semibold text-foreground">
                      <div className="flex flex-col">
                        <span>{u.username}</span>
                        {u.email && <span className="text-xs sm:text-sm text-muted-foreground">{u.email}</span>}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs sm:text-sm font-bold border ${tierInfo.badgeClass}`}>
                          {isAdminAccount ? <Shield className="h-3.5 w-3.5" /> : isPremium ? <Crown className="h-3.5 w-3.5" /> : null}
                          {tMembership(`tiers.${tierInfo.id}.badgeText`)}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {tierInfo.canUploadAttachments ? t('canUploadText') : t('cannotUploadText')}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4 font-mono font-bold text-foreground">
                      {t('vehiclesUnit', { count: u.vehicle_count })}
                    </td>
                    <td className="px-5 py-4">
                      {u.is_active === 1 ? (
                        <span className="inline-flex items-center gap-1 text-xs sm:text-sm text-emerald-500 font-bold">
                          <Check className="h-4 w-4" /> {t('statusActive')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs sm:text-sm text-destructive font-bold">
                          <X className="h-4 w-4" /> {t('statusDisabled')}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {Number(u.must_change_password) === 1 ? (
                        <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
                          {t('mustChangePwd')}
                        </span>
                      ) : (
                        <span className="text-xs sm:text-sm text-muted-foreground">{t('pwdNormal')}</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs sm:text-sm text-muted-foreground">
                      {u.last_login_at || t('neverLoggedIn')}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {!isAdminAccount && (
                          isPremium ? (
                            <button
                              type="button"
                              disabled={updatingTierId === u.id}
                              onClick={() => handleChangeTier(u.id, u.username, 'standard')}
                              title={t('downgradeTooltip')}
                              className="inline-flex items-center gap-1 text-xs sm:text-sm px-2.5 py-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-all cursor-pointer font-medium disabled:opacity-50"
                            >
                              <ArrowDownCircle className="h-3.5 w-3.5" />
                              {t('downgradeToStandard')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={updatingTierId === u.id}
                              onClick={() => handleChangeTier(u.id, u.username, 'premium')}
                              title={t('upgradeTooltip')}
                              className="inline-flex items-center gap-1 text-xs sm:text-sm px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-300 transition-all cursor-pointer font-bold disabled:opacity-50"
                            >
                              <ArrowUpCircle className="h-3.5 w-3.5" />
                              {t('upgradeToPremium')}
                            </button>
                          )
                        )}

                        {/* 重置密碼按鈕 */}
                        <button
                          onClick={() => handleResetPassword(u.id, u.username)}
                          title={t('resetPasswordTooltip')}
                          className="inline-flex items-center gap-1 text-xs sm:text-sm px-3 py-1.5 rounded-lg border border-border hover:bg-muted text-foreground transition-all cursor-pointer font-medium"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                          {t('resetPassword')}
                        </button>

                        {/* 啟用/停用按鈕 (admin 不能停用自己) */}
                        {u.username !== 'admin' && (
                          <button
                            onClick={() => handleToggleStatus(u.id, u.is_active)}
                            className={`text-xs sm:text-sm px-3 py-1.5 rounded-lg border transition-all cursor-pointer ${
                              u.is_active === 1
                                ? 'border-destructive/30 text-destructive hover:bg-destructive/10'
                                : 'border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10'
                            }`}
                          >
                            {u.is_active === 1 ? t('disableBtn') : t('enableBtn')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
        </>
      )}

      {/* 臨時密碼生成結果彈窗 */}
      {resetResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-primary/30 bg-card p-7 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">{t('resetModal.title')}</h3>
                  <p className="text-xs text-muted-foreground">{t('resetModal.subtitle', { username: resetResult.username })}</p>
                </div>
              </div>
              <button
                onClick={() => setResetResult(null)}
                className="text-muted-foreground hover:bg-muted p-1.5 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {t('resetModal.tempLabel')}
              </label>
              <div className="flex items-center gap-2 p-3.5 rounded-2xl border border-border bg-muted/60 font-mono text-lg font-black text-foreground tracking-widest justify-between">
                <span>{resetResult.temporaryPassword}</span>
                <button
                  onClick={copyToClipboard}
                  className="px-3 py-1.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? tCommon('copied') : tCommon('copy')}
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-600 dark:text-amber-300 leading-relaxed">
              {t('resetModal.securityWarning')}
            </div>

            <button
              onClick={() => setResetResult(null)}
              className="w-full py-2.5 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold text-xs transition-colors cursor-pointer"
            >
              {t('resetModal.doneBtn')}
            </button>
          </div>
        </div>
      )}

      {/* 新增使用者 Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-foreground">{t('createModal.title')}</h3>
              <button onClick={() => setShowAddModal(false)} className="text-muted-foreground hover:bg-muted p-1 rounded-lg">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground">{t('createModal.username')}</label>
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder={t('createModal.usernamePlaceholder')}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground">{t('createModal.password')}</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t('createModal.passwordPlaceholder')}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground">{t('createModal.email')}</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground">{t('createModal.role')}</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="owner">{t('createModal.roleOwner')}</option>
                  <option value="admin">{t('createModal.roleAdmin')}</option>
                </select>
              </div>

              {newRole !== 'admin' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">{t('createModal.tier')}</label>
                  <select
                    value={newTier}
                    onChange={(e) => setNewTier(e.target.value as MembershipTier)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="standard">{t('createModal.tierStandard')}</option>
                    <option value="premium">{t('createModal.tierPremium')}</option>
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground cursor-pointer"
                >
                  {tCommon('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-md cursor-pointer disabled:opacity-50"
                >
                  {submitting ? t('createModal.creating') : t('createModal.submit')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
