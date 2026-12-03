'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { usePreferences } from '@/components/PreferencesProvider';
import { convertDistance, getDistanceUnitLabel } from '@/lib/preferences';
import {
  Car,
  Plus,
  X,
  Gauge,
  Fuel,
  AlertCircle,
  ShieldAlert,
  UserCheck,
  Wrench,
  Receipt,
  ChevronRight,
  CheckCircle2,
  Edit3,
  Calendar,
} from 'lucide-react';

const KNOWN_FUEL_TYPES = new Set([
  '95無鉛汽油',
  '98無鉛汽油',
  '92無鉛汽油',
  '柴油',
  '油電混合',
  '純電',
  '無鉛汽油',
]);

export default function VehiclesClient({ locale }: { locale: string }) {
  const t = useTranslations('vehicles');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const { preferences } = usePreferences();
  const distUnit = preferences.distanceUnit;
  const distLabel = getDistanceUnitLabel(distUnit);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  // 登記新車 Modal
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 新增表單欄位
  const [plateNumber, setPlateNumber] = useState('');
  const [nickname, setNickname] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [currentMileage, setCurrentMileage] = useState('');
  const [fuelType, setFuelType] = useState('95無鉛汽油');

  // 維護細節 / 編輯 Modal 狀態
  const [activeVehicle, setActiveVehicle] = useState<any>(null);
  const [editNickname, setEditNickname] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editMileage, setEditMileage] = useState('');
  const [editFuelType, setEditFuelType] = useState('95無鉛汽油');
  const [editDisplacement, setEditDisplacement] = useState('');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [updateSuccess, setUpdateSuccess] = useState('');

  const fetchVehicles = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/vehicles');
      if (res.ok) {
        const data = await res.json();
        setVehicles(data.vehicles || []);
        setIsAdmin(!!data.isAdmin);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, []);

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/vehicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate_number: plateNumber,
          nickname,
          brand,
          model,
          current_mileage: currentMileage ? Number(currentMileage) : 0,
          fuel_type: fuelType,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('createFailed'));

      setPlateNumber('');
      setNickname('');
      setBrand('');
      setModel('');
      setCurrentMileage('');
      setShowModal(false);
      fetchVehicles();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDetail = (v: any) => {
    setActiveVehicle(v);
    setEditNickname(v.nickname || '');
    setEditBrand(v.brand || '');
    setEditModel(v.model || '');
    setEditMileage(String(v.current_mileage || ''));
    setEditFuelType(v.fuel_type || '95無鉛汽油');
    setEditDisplacement(v.displacement || '');
    setUpdateError('');
    setUpdateSuccess('');
  };

  const handleUpdateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVehicle) return;
    setUpdateError('');
    setUpdateSuccess('');
    setUpdating(true);

    try {
      const res = await fetch('/api/vehicles', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicle_id: activeVehicle.vehicle_id,
          nickname: editNickname,
          brand: editBrand,
          model: editModel,
          current_mileage: editMileage ? Number(editMileage) : 0,
          fuel_type: editFuelType,
          displacement: editDisplacement,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('updateFailed'));

      setUpdateSuccess(t('updateSuccess'));
      fetchVehicles();
      setTimeout(() => {
        setActiveVehicle(null);
      }, 1000);
    } catch (err: any) {
      setUpdateError(err.message);
    } finally {
      setUpdating(false);
    }
  };

  const formatFuelLabel = (ft?: string | null) => {
    const val = ft || '無鉛汽油';
    return KNOWN_FUEL_TYPES.has(val) ? t(`fuelTypes.${val}` as any) : val;
  };

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">{t('title')}</h1>
            {isAdmin && (
              <span className="px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-500 text-xs font-bold border border-purple-500/20">
                {t('adminBadge')}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {isAdmin ? t('adminSubtitle') : t('ownerSubtitle')}
          </p>
        </div>

        {!isAdmin && (
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold shadow-md shadow-primary/20 transition-all cursor-pointer w-fit"
          >
            <Plus className="h-4 w-4" />
            {t('addVehicle')}
          </button>
        )}
      </div>

      {isAdmin && (
        <div className="p-4 rounded-2xl border border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-300 flex items-center gap-3 text-sm font-medium">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>{t('adminNotice')}</span>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-muted-foreground">{t('loading')}</div>
      ) : vehicles.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-3">
          <Car className="h-12 w-12 mx-auto text-muted-foreground/40" />
          <h3 className="text-lg font-bold text-foreground">{t('emptyTitle')}</h3>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? t('emptyAdminDesc') : t('emptyOwnerDesc')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {vehicles.map((v) => (
            <div
              key={v.vehicle_id}
              className="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-lg">
                      <Car className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="text-lg sm:text-xl font-black text-foreground">{v.nickname || v.plate_number}</h3>
                      <p className="text-xs sm:text-sm text-muted-foreground">{v.brand} {v.model}</p>
                    </div>
                  </div>
                  <span className="font-mono text-xs sm:text-sm px-2.5 py-1 rounded-md bg-muted text-foreground font-bold">
                    {v.plate_number}
                  </span>
                </div>

                {isAdmin && v.owner_username && (
                  <div className="px-3 py-1.5 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-300 text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                    <UserCheck className="h-4 w-4" />
                    {t('ownerAccount')} <span className="font-bold">{v.owner_username}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/60">
                  <div className="space-y-0.5">
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Gauge className="h-3.5 w-3.5" /> {t('currentMileage')}
                    </span>
                    <p className="text-base sm:text-lg font-extrabold font-mono text-foreground">
                      {convertDistance(Number(v.current_mileage || 0), distUnit).toLocaleString()} <span className="text-xs sm:text-sm font-normal text-muted-foreground">{distLabel}</span>
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Fuel className="h-3.5 w-3.5" /> {t('fuelType')}
                    </span>
                    <p className="text-sm sm:text-base font-semibold text-foreground truncate">
                      {formatFuelLabel(v.fuel_type)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between text-xs sm:text-sm">
                <span className="text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {t('createdAt')}{v.created_at ? v.created_at.split(' ')[0] : '-'}
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenDetail(v)}
                  className="text-primary font-bold hover:underline cursor-pointer flex items-center gap-1 group/btn"
                >
                  <span>{t('detailsBtn')}</span>
                  <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-0.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && !isAdmin && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border bg-card p-6 sm:p-7 shadow-2xl space-y-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-foreground">{t('registerModalTitle')}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{t('registerModalSubtitle')}</p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleCreateVehicle} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t('plateNumber')}
                  </label>
                  <input
                    type="text"
                    required
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value)}
                    placeholder={t('platePlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-mono uppercase focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t('nickname')}
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder={t('nicknamePlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t('brand')}
                  </label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder={t('brandPlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t('model')}
                  </label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder={t('modelPlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t('mileageWithUnit', { unit: distLabel })}
                  </label>
                  <input
                    type="number"
                    value={currentMileage}
                    onChange={(e) => setCurrentMileage(e.target.value)}
                    placeholder={t('mileagePlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-mono focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t('fuelCategory')}
                  </label>
                  <select
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    <option value="95無鉛汽油">{t('fuelTypes.95無鉛汽油')}</option>
                    <option value="98無鉛汽油">{t('fuelTypes.98無鉛汽油')}</option>
                    <option value="92無鉛汽油">{t('fuelTypes.92無鉛汽油')}</option>
                    <option value="柴油">{t('fuelTypes.柴油')}</option>
                    <option value="油電混合">{t('fuelTypes.油電混合')}</option>
                    <option value="純電">{t('fuelTypes.純電')}</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  {tCommon('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-md shadow-primary/20 transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? tCommon('saving') : t('submitRegister')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 愛車維護細節與快捷導覽 Modal */}
      {activeVehicle && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border bg-card p-5 sm:p-8 shadow-2xl space-y-6 animate-in fade-in zoom-in-95 duration-200">
            {/* Modal 標題區 */}
            <div className="flex items-start justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-xl">
                  <Car className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs sm:text-sm px-2.5 py-0.5 rounded-md bg-muted text-foreground font-bold">
                      {activeVehicle.plate_number}
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black text-foreground">
                      {activeVehicle.nickname || activeVehicle.plate_number}
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                    {t('detailModalSubtitle')}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveVehicle(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* 專屬履歷快捷跳轉區 (Quick Access) */}
            <div className="space-y-2.5">
              <span className="text-xs sm:text-sm font-bold text-muted-foreground uppercase tracking-wider">
                {t('quickAccess')}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => router.push(`/${locale}/maintenance?vehicleId=${activeVehicle.vehicle_id}`)}
                  className="p-3.5 rounded-xl border border-border bg-muted/30 hover:bg-muted hover:border-primary/40 transition-all text-left flex items-center justify-between group/link cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
                      <Wrench className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">{t('quickMaintenanceTitle')}</div>
                      <div className="text-xs text-muted-foreground">{t('quickMaintenanceDesc')}</div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover/link:translate-x-0.5 transition-transform" />
                </button>

                <button
                  type="button"
                  onClick={() => router.push(`/${locale}/refueling?vehicleId=${activeVehicle.vehicle_id}`)}
                  className="p-3.5 rounded-xl border border-border bg-muted/30 hover:bg-muted hover:border-primary/40 transition-all text-left flex items-center justify-between group/link cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500">
                      <Fuel className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">{t('quickRefuelingTitle')}</div>
                      <div className="text-xs text-muted-foreground">{t('quickRefuelingDesc')}</div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover/link:translate-x-0.5 transition-transform" />
                </button>

                <button
                  type="button"
                  onClick={() => router.push(`/${locale}/expenses?vehicleId=${activeVehicle.vehicle_id}`)}
                  className="p-3.5 rounded-xl border border-border bg-muted/30 hover:bg-muted hover:border-primary/40 transition-all text-left flex items-center justify-between group/link cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-purple-500/10 text-purple-500">
                      <Receipt className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">{t('quickExpensesTitle')}</div>
                      <div className="text-xs text-muted-foreground">{t('quickExpensesDesc')}</div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover/link:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </div>

            {/* 提示訊息 */}
            {updateError && (
              <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{updateError}</span>
              </div>
            )}

            {updateSuccess && (
              <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-sm font-semibold flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{updateSuccess}</span>
              </div>
            )}

            {/* 車籍維護編輯表單 */}
            <form onSubmit={handleUpdateVehicle} className="space-y-4 pt-2 border-t border-border">
              <div className="flex items-center gap-2">
                <Edit3 className="h-4 w-4 text-primary" />
                <span className="text-xs font-bold text-foreground uppercase tracking-wider">
                  {t('editSectionTitle')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    {t('editNickname')}
                  </label>
                  <input
                    type="text"
                    value={editNickname}
                    onChange={(e) => setEditNickname(e.target.value)}
                    placeholder={t('editNicknamePlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none font-semibold"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    {t('editMileageLabel', { unit: distLabel })}
                  </label>
                  <input
                    type="number"
                    value={editMileage}
                    onChange={(e) => setEditMileage(e.target.value)}
                    placeholder={t('editMileagePlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-mono font-bold focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    {t('editBrandLabel')}
                  </label>
                  <input
                    type="text"
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    placeholder={t('editBrandPlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    {t('editModelLabel')}
                  </label>
                  <input
                    type="text"
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    placeholder={t('editModelPlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    {t('fuelCategory')}
                  </label>
                  <select
                    value={editFuelType}
                    onChange={(e) => setEditFuelType(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    <option value="95無鉛汽油">{t('fuelTypes.95無鉛汽油')}</option>
                    <option value="98無鉛汽油">{t('fuelTypes.98無鉛汽油')}</option>
                    <option value="92無鉛汽油">{t('fuelTypes.92無鉛汽油')}</option>
                    <option value="柴油">{t('fuelTypes.柴油')}</option>
                    <option value="油電混合">{t('fuelTypes.油電混合')}</option>
                    <option value="純電">{t('fuelTypes.純電')}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    {t('displacementLabel')}
                  </label>
                  <input
                    type="text"
                    value={editDisplacement}
                    onChange={(e) => setEditDisplacement(e.target.value)}
                    placeholder={t('displacementPlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                <button
                  type="button"
                  onClick={() => setActiveVehicle(null)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  {tCommon('close')}
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-md shadow-primary/20 transition-all cursor-pointer disabled:opacity-50"
                >
                  {updating ? tCommon('saving') : t('saveUpdate')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
