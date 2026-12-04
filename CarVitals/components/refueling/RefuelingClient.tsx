'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Fuel, Calendar, Gauge, DollarSign, Plus, X, Search, TrendingUp, Zap, AlertCircle, Pencil, Trash2, Paperclip } from 'lucide-react';
import { usePreferences } from '@/components/PreferencesProvider';
import RefuelingCharts from './RefuelingCharts';
import AttachmentModal from '@/components/common/AttachmentModal';
import AttachmentManager from '@/components/common/AttachmentManager';
import PendingFilesPicker from '@/components/common/PendingFilesPicker';
import { uploadRecordAttachments } from '@/lib/image-compress';
import {
  normalizeVehicleType,
  isElectricVehicle,
  getDefaultRefuelTypeForVehicleType,
} from '@/lib/vehicle-types';
import {
  convertDistance,
  getDistanceUnitLabel,
  convertVolume,
  getVolumeUnitLabel,
  convertFuelEconomy,
  getFuelEconomyUnitLabel,
  formatCurrency,
  getCurrencySymbol,
} from '@/lib/preferences';

interface Vehicle {
  vehicle_id: string;
  plate_number: string;
  nickname: string;
  current_mileage: number;
  vehicle_type?: string;
  fuel_type?: string;
}

interface RefuelRecord {
  record_id: string;
  vehicle_id: string;
  plate_number: string;
  nickname: string;
  vehicle_type?: string;
  refuel_date: string;
  refuel_time: string;
  mileage: number;
  liters: number;
  unit_price: number;
  total_amount: number;
  fuel_type: string;
  payment_method: string;
  trip_distance: number;
  fuel_efficiency: number;
  cost_per_km: number;
  notes: string;
  attachment_count?: number;
}

interface Stats {
  totalRecords: number;
  totalLiters: number;
  totalSpent: number;
  totalDistance: number;
  avgEfficiency: number;
  avgCostPerKm: number;
}

const KNOWN_REFUEL_FUELS = new Set<string>([
  '95無鉛',
  '98無鉛',
  '92無鉛',
  '超級柴油',
  '95無鉛汽油',
  '98無鉛汽油',
  '92無鉛汽油',
  '直流快充 (DC)',
  '交流慢充 (AC)',
  '換電 / 電池資費',
  '純電',
]);
const KNOWN_REFUEL_PAYMENTS = new Set<string>(['信用卡', '現金', 'LINE Pay', '加油卡', '其他']);

export default function RefuelingClient({ locale }: { locale: string }) {
  const t = useTranslations('refueling');
  const tCommon = useTranslations('common');
  const tMaintenance = useTranslations('maintenance');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlVehicleId = searchParams.get('vehicleId') || '';

  const { preferences, canUpload } = usePreferences();
  const distUnit = preferences.distanceUnit;
  const distLabel = getDistanceUnitLabel(distUnit);
  const volUnit = preferences.volumeUnit;
  const volLabel = getVolumeUnitLabel(volUnit);
  const ecoUnit = preferences.fuelEconomyUnit;
  const ecoLabel = getFuelEconomyUnitLabel(ecoUnit);
  const currency = preferences.currency;
  const currencySymbol = getCurrencySymbol(currency);

  const [records, setRecords] = useState<RefuelRecord[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(urlVehicleId);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // 新增 / 編輯 Modal 狀態
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<RefuelRecord | null>(null);
  const [newVehicleId, setNewVehicleId] = useState(urlVehicleId);
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
  const [newTime, setNewTime] = useState('12:00');
  const [newMileage, setNewMileage] = useState('');
  const [newLiters, setNewLiters] = useState('');
  const [newUnitPrice, setNewUnitPrice] = useState('');
  const [newTotalAmount, setNewTotalAmount] = useState('');
  const [newFuelType, setNewFuelType] = useState('95無鉛');
  const [newPaymentMethod, setNewPaymentMethod] = useState('信用卡');
  const [newNotes, setNewNotes] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 單據附件 Modal
  const [attachmentRecord, setAttachmentRecord] = useState<RefuelRecord | null>(null);

  // 刪除確認 Modal
  const [deletingRecord, setDeletingRecord] = useState<RefuelRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchRecords = async (vId = selectedVehicleId) => {
    try {
      setLoading(true);
      const url = vId ? `/api/refueling?vehicleId=${vId}` : '/api/refueling';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setRecords(data.records || []);
        setStats(data.stats || null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchVehicles = async () => {
    try {
      const res = await fetch('/api/vehicles');
      if (res.ok) {
        const data = await res.json();
        const vList = data.vehicles || [];
        setVehicles(vList);
        if (vList.length > 0) {
          const targetId = urlVehicleId || vList[0].vehicle_id;
          setNewVehicleId((prev) => prev || targetId);
          const targetCar = vList.find((v: Vehicle) => v.vehicle_id === targetId) || vList[0];
          setNewMileage((prev) => prev || String(targetCar.current_mileage || ''));
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, []);

  useEffect(() => {
    setSelectedVehicleId(urlVehicleId);
    if (urlVehicleId) {
      setNewVehicleId(urlVehicleId);
    }
    fetchRecords(urlVehicleId);
  }, [urlVehicleId]);

  const handleFilterVehicle = (vId: string) => {
    setSelectedVehicleId(vId);
    if (vId) {
      setNewVehicleId(vId);
      router.replace(`${pathname}?vehicleId=${encodeURIComponent(vId)}`, { scroll: false });
    } else {
      router.replace(pathname, { scroll: false });
    }
    fetchRecords(vId);
  };

  const openCreateModal = () => {
    setEditingRecord(null);
    const vId = selectedVehicleId || vehicles[0]?.vehicle_id || '';
    const v = vehicles.find((item) => item.vehicle_id === vId);
    const vType = normalizeVehicleType(v?.vehicle_type, v?.fuel_type);
    setNewVehicleId(vId);
    setNewDate(new Date().toISOString().split('T')[0]);
    setNewTime('12:00');
    setNewMileage(v ? String(v.current_mileage || '') : '');
    setNewLiters('');
    setNewUnitPrice('');
    setNewTotalAmount('');
    setNewFuelType(getDefaultRefuelTypeForVehicleType(vType));
    setNewPaymentMethod('信用卡');
    setNewNotes('');
    setPendingFiles([]);
    setError('');
    setShowAddModal(true);
  };

  const openEditModal = (r: RefuelRecord) => {
    setEditingRecord(r);
    setNewVehicleId(r.vehicle_id);
    setNewDate(r.refuel_date ? String(r.refuel_date).split(' ')[0] : new Date().toISOString().split('T')[0]);
    setNewTime(r.refuel_time || '12:00');
    setNewMileage(r.mileage !== undefined ? String(r.mileage) : '');
    setNewLiters(r.liters !== undefined ? String(r.liters) : '');
    setNewUnitPrice(r.unit_price !== undefined ? String(r.unit_price) : '');
    setNewTotalAmount(r.total_amount !== undefined ? String(r.total_amount) : '');
    setNewFuelType(r.fuel_type || '95無鉛');
    setNewPaymentMethod(r.payment_method || '信用卡');
    setNewNotes(r.notes || '');
    setPendingFiles([]);
    setError('');
    setShowAddModal(true);
  };

  // 自動計算總金額
  const handleLitersChange = (val: string) => {
    setNewLiters(val);
    if (val && newUnitPrice) {
      const tot = Math.round(Number(val) * Number(newUnitPrice));
      setNewTotalAmount(String(tot));
    }
  };

  const handleUnitPriceChange = (val: string) => {
    setNewUnitPrice(val);
    if (val && newLiters) {
      const tot = Math.round(Number(newLiters) * Number(val));
      setNewTotalAmount(String(tot));
    }
  };

  const handleVehicleSelectInModal = (vId: string) => {
    setNewVehicleId(vId);
    const v = vehicles.find((item) => item.vehicle_id === vId);
    if (v) {
      setNewMileage(String(v.current_mileage || ''));
      if (!editingRecord) {
        const vType = normalizeVehicleType(v.vehicle_type, v.fuel_type);
        setNewFuelType(getDefaultRefuelTypeForVehicleType(vType));
      }
    }
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const isEdit = !!editingRecord;
      const endpoint = isEdit ? `/api/refueling/${editingRecord!.record_id}` : '/api/refueling';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicle_id: newVehicleId,
          refuel_date: newDate,
          refuel_time: newTime,
          mileage: Number(newMileage),
          liters: Number(newLiters),
          unit_price: Number(newUnitPrice) || 0,
          total_amount: Number(newTotalAmount) || 0,
          fuel_type: newFuelType,
          payment_method: newPaymentMethod,
          notes: newNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || (isEdit ? tCommon('updateFailed') : tCommon('createFailed')));
      }

      const targetRecordId = isEdit ? editingRecord!.record_id : data.record_id;
      if (targetRecordId && canUpload && pendingFiles.length > 0) {
        try {
          await uploadRecordAttachments('refueling', targetRecordId, pendingFiles);
        } catch (uploadErr: any) {
          fetchRecords(selectedVehicleId);
          fetchVehicles();
          throw new Error(t('savedUploadFailed', { error: uploadErr.message || tMaintenance('uploadRetry') }));
        }
      }

      setPendingFiles([]);
      setShowAddModal(false);
      setEditingRecord(null);
      fetchRecords(selectedVehicleId);
      fetchVehicles();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!deletingRecord) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/refueling/${deletingRecord.record_id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || tCommon('deleteFailed'));
      }
      setDeletingRecord(null);
      fetchRecords(selectedVehicleId);
      fetchVehicles();
    } catch (err: any) {
      console.error(err);
    } finally {
      setDeleting(false);
    }
  };

  const filteredRecords = records.filter((r) => {
    const term = searchTerm.toLowerCase();
    const selectedFilterVehicle = vehicles.find((v) => v.vehicle_id === selectedVehicleId);
  const selectedFilterIsEv = selectedFilterVehicle
    ? isElectricVehicle(selectedFilterVehicle.vehicle_type, selectedFilterVehicle.fuel_type)
    : false;
  const modalVehicle = vehicles.find((v) => v.vehicle_id === newVehicleId);
  const modalIsEv =
    isElectricVehicle(modalVehicle?.vehicle_type, modalVehicle?.fuel_type) ||
    isElectricVehicle(editingRecord?.vehicle_type, newFuelType);

  return (
      (r.plate_number && r.plate_number.toLowerCase().includes(term)) ||
      (r.nickname && r.nickname.toLowerCase().includes(term)) ||
      (r.fuel_type && r.fuel_type.toLowerCase().includes(term)) ||
      (r.notes && r.notes.toLowerCase().includes(term)) ||
      (r.payment_method && r.payment_method.toLowerCase().includes(term))
    );
  });

  const formatFuelLabel = (ft?: string | null) => {
    const val = ft || '95無鉛';
    return KNOWN_REFUEL_FUELS.has(val) ? t(`fuelTypes.${val}` as any) : val;
  };
  const formatPaymentLabel = (pm?: string | null) => {
    const val = pm || '信用卡';
    return KNOWN_REFUEL_PAYMENTS.has(val) ? t(`paymentMethods.${val}` as any) : val;
  };

  const selectedFilterVehicle = vehicles.find((v) => v.vehicle_id === selectedVehicleId);
  const selectedFilterIsEv = selectedFilterVehicle
    ? isElectricVehicle(selectedFilterVehicle.vehicle_type, selectedFilterVehicle.fuel_type)
    : false;
  const modalVehicle = vehicles.find((v) => v.vehicle_id === newVehicleId);
  const modalIsEv =
    isElectricVehicle(modalVehicle?.vehicle_type, modalVehicle?.fuel_type) ||
    isElectricVehicle(editingRecord?.vehicle_type, newFuelType);

  return (
    <div className="space-y-6">
      {/* 標題與操作區 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground flex items-center gap-2">
            <Fuel className="h-7 w-7 text-primary" />
            {t('title')}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t('subtitle')}
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold shadow-lg shadow-primary/25 hover:bg-primary/90 transition-all active:scale-95"
        >
          <Plus className="h-5 w-5" />
          {t('addRecord')}
        </button>
      </div>

      {/* 車輛篩選按鈕列 */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <button
          onClick={() => handleFilterVehicle('')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all shrink-0 ${
            selectedVehicleId === ''
              ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
              : 'bg-card border border-border text-muted-foreground hover:bg-muted'
          }`}
        >
          {tCommon('allVehicles')} ({records.length})
        </button>
        {vehicles.map((v) => (
          <button
            key={v.vehicle_id}
            onClick={() => handleFilterVehicle(v.vehicle_id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all shrink-0 flex items-center gap-2 ${
              selectedVehicleId === v.vehicle_id
                ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                : 'bg-card border border-border text-muted-foreground hover:bg-muted'
            }`}
          >
            <span>{v.plate_number}</span>
            {v.nickname && <span className="text-xs opacity-80">({v.nickname})</span>}
          </button>
        ))}
      </div>

      {/* 關鍵統計指標看板 */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-card border border-border shadow-sm">
            <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
              <span>{t('kpiSpent')}</span>
              <DollarSign className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-2xl font-black text-foreground">
              {formatCurrency(stats.totalSpent, currency)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">{t('kpiRecordsCount', { count: stats.totalRecords })}</div>
          </div>

          <div className="p-4 rounded-2xl bg-card border border-border shadow-sm">
            <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
              <span>{t('kpiTotalVolume')}</span>
              {selectedFilterIsEv ? (
                <Zap className="h-4 w-4 text-emerald-500" />
              ) : (
                <Fuel className="h-4 w-4 text-amber-500" />
              )}
            </div>
            <div className="mt-2 text-2xl font-black text-foreground">
              {selectedFilterIsEv
                ? `${Number(stats.totalLiters || 0).toLocaleString()} kWh`
                : <>{convertVolume(stats.totalLiters, volUnit).toLocaleString()} <span className="text-sm font-normal">{volLabel}</span></>}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">{t('kpiVolumeDesc')}</div>
          </div>

          <div className="p-4 rounded-2xl bg-card border border-border shadow-sm">
            <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
              <span>{t('kpiAvgEfficiency')}</span>
              <TrendingUp className="h-4 w-4 text-primary" />
            </div>
            <div className="mt-2 text-2xl font-black text-foreground flex items-baseline gap-1">
              <span>
                {stats.avgEfficiency > 0
                  ? (selectedFilterIsEv ? stats.avgEfficiency : convertFuelEconomy(stats.avgEfficiency, ecoUnit))
                  : '--'}
              </span>
              <span className="text-sm font-normal text-muted-foreground">
                {selectedFilterIsEv ? 'km/kWh' : ecoLabel}
              </span>
            </div>
            <div className="mt-1 text-xs text-emerald-500 font-medium">
              {selectedFilterIsEv
                ? (stats.avgEfficiency >= 6 ? t('ratingExcellent') : stats.avgEfficiency >= 4 ? t('ratingGood') : t('ratingNormal'))
                : (stats.avgEfficiency >= 12 ? t('ratingExcellent') : stats.avgEfficiency >= 9 ? t('ratingGood') : t('ratingNormal'))}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-card border border-border shadow-sm">
            <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
              <span>{t('kpiCostPerDist', { unit: distLabel })}</span>
              <Zap className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2 text-2xl font-black text-foreground flex items-baseline gap-1">
              <span>
                {stats.avgCostPerKm > 0
                  ? `${currencySymbol} ${distUnit === 'mi' ? (Math.round((stats.avgCostPerKm / 0.621371) * 100) / 100) : stats.avgCostPerKm}`
                  : '--'}
              </span>
              <span className="text-sm font-normal text-muted-foreground">/{distLabel}</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {t('kpiTrackedDist', { distance: convertDistance(stats.totalDistance, distUnit).toLocaleString(), unit: distLabel })}
            </div>
          </div>
        </div>
      )}

      {/* 油耗與油價走勢圖表 */}
      {!loading && records.length > 0 && stats && (
        <RefuelingCharts records={records} avgEfficiency={stats.avgEfficiency} />
      )}

      {/* 搜尋與清單 */}
      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder={t('searchPlaceholder')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div className="text-xs text-muted-foreground w-full sm:w-auto text-right">
            {tCommon('recordsCount', { count: filteredRecords.length })}
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-muted-foreground flex flex-col items-center justify-center gap-3">
            <div className="h-6 w-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span>{t('loading')}</span>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground flex flex-col items-center justify-center gap-2">
            <Fuel className="h-10 w-10 text-muted-foreground/40 mb-2" />
            <p className="font-medium text-foreground">{t('emptyTitle')}</p>
            <p className="text-xs">{t('emptySubtitle')}</p>
          </div>
        ) : (
          <>
            {/* 行動端卡片列表 (< 768px) */}
            <div className="md:hidden divide-y divide-border">
              {filteredRecords.map((r) => {
                const recIsEv = isElectricVehicle(r.vehicle_type, r.fuel_type);
                return (
                <div key={r.record_id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-foreground text-base">{r.plate_number}</span>
                        {r.nickname && <span className="text-xs text-muted-foreground">({r.nickname})</span>}
                        <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                          recIsEv
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        }`}>
                          {formatFuelLabel(r.fuel_type)}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-1">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>{r.refuel_date}</span>
                        {r.refuel_time && <span>{r.refuel_time}</span>}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-black text-foreground">
                        {formatCurrency(Number(r.total_amount || 0), currency)}
                      </div>
                      {r.unit_price > 0 && (
                        <div className="text-xs text-muted-foreground font-mono">
                          {currencySymbol}{r.unit_price}/{recIsEv ? 'kWh' : 'L'}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/30 p-2.5 text-xs">
                    <div>
                      <span className="text-muted-foreground block">{t('colMileage')}</span>
                      <span className="font-mono font-bold text-foreground">
                        {convertDistance(Number(r.mileage || 0), distUnit).toLocaleString()} {distLabel}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{t('colVolume')}</span>
                      <span className="font-mono font-bold text-foreground">
                        {recIsEv
                          ? `${Number(r.liters || 0)} kWh`
                          : `${convertVolume(Number(r.liters || 0), volUnit)} ${volLabel}`}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{t('colEfficiency')}</span>
                      <span className="font-mono font-bold text-emerald-500">
                        {r.fuel_efficiency > 0
                          ? (recIsEv ? `${r.fuel_efficiency} km/kWh` : `${convertFuelEconomy(r.fuel_efficiency, ecoUnit)} ${ecoLabel}`)
                          : '--'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-xs text-muted-foreground truncate">
                      {formatPaymentLabel(r.payment_method)}
                      {r.notes ? ` · ${r.notes}` : ''}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setAttachmentRecord(r)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                          Number(r.attachment_count || 0) > 0
                            ? 'border-primary/40 bg-primary/10 text-primary'
                            : 'border-border text-muted-foreground'
                        }`}
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        {Number(r.attachment_count || 0) > 0 ? r.attachment_count : tCommon('receipt')}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(r)}
                        className="p-2 rounded-lg border border-border text-muted-foreground hover:text-primary cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingRecord(r)}
                        className="p-2 rounded-lg border border-border text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>

            {/* 桌面／平板表格視圖 (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-[15px]">
              <thead className="bg-muted/40 text-xs sm:text-sm font-semibold text-muted-foreground uppercase border-b border-border">
                <tr>
                  <th className="py-3.5 px-4">{t('tableDate')}</th>
                  <th className="py-3.5 px-4">{t('tableVehicle')}</th>
                  <th className="py-3.5 px-4">{t('tableMileage')}</th>
                  <th className="py-3.5 px-4">{t('tableFuelPrice')}</th>
                  <th className="py-3.5 px-4">{t('tableVolume')}</th>
                  <th className="py-3.5 px-4">{t('tableAmount')}</th>
                  <th className="py-3.5 px-4">{t('tableEfficiency')}</th>
                  <th className="py-3.5 px-4">{t('tableCostPerDist', { unit: distLabel })}</th>
                  <th className="py-3.5 px-4">{t('tablePaymentNotes')}</th>
                  <th className="py-3.5 px-4 text-right">{tCommon('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredRecords.map((r) => {
                  const recIsEv = isElectricVehicle(r.vehicle_type, r.fuel_type);
                  return (
                  <tr key={r.record_id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3.5 px-4 font-medium text-foreground whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>{r.refuel_date}</span>
                      </div>
                      {r.refuel_time && (
                        <div className="text-xs sm:text-sm text-muted-foreground pl-5">{r.refuel_time}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-bold text-foreground">{r.plate_number}</span>
                      {r.nickname && (
                        <span className="ml-1 text-xs sm:text-sm text-muted-foreground">({r.nickname})</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1 font-semibold text-foreground">
                        <Gauge className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>{convertDistance(Number(r.mileage || 0), distUnit).toLocaleString()} {distLabel}</span>
                      </div>
                      {r.trip_distance > 0 && (
                        <div className="text-xs sm:text-sm text-primary font-medium pl-5">
                          +{convertDistance(r.trip_distance, distUnit).toLocaleString()} {distLabel}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-md text-xs sm:text-sm font-semibold ${
                        recIsEv
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      }`}>
                        {formatFuelLabel(r.fuel_type)}
                      </span>
                      {r.unit_price > 0 && (
                        <div className="text-xs sm:text-sm text-muted-foreground mt-0.5 font-medium">
                          {currencySymbol}{r.unit_price} /{recIsEv ? 'kWh' : 'L'}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-bold text-foreground">
                      {recIsEv
                        ? `${Number(r.liters || 0)} kWh`
                        : `${convertVolume(Number(r.liters || 0), volUnit)} ${volLabel}`}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-black text-foreground">
                        {formatCurrency(Number(r.total_amount || 0), currency)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {r.fuel_efficiency > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs sm:text-sm font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          {recIsEv ? `${r.fuel_efficiency} km/kWh` : `${convertFuelEconomy(r.fuel_efficiency, ecoUnit)} ${ecoLabel}`}
                        </span>
                      ) : (
                        <span className="text-xs sm:text-sm text-muted-foreground">--</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {r.cost_per_km > 0 ? (
                        <span className="text-xs sm:text-sm font-semibold text-foreground">
                          {currencySymbol}{distUnit === 'mi' ? Math.round((r.cost_per_km / 0.621371) * 100) / 100 : r.cost_per_km} /{distLabel}
                        </span>
                      ) : (
                        <span className="text-xs sm:text-sm text-muted-foreground">--</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 max-w-xs truncate text-xs sm:text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">{formatPaymentLabel(r.payment_method)}</span>
                      {r.notes && <span className="ml-1.5 opacity-80">· {r.notes}</span>}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title={t('attachmentTooltip')}
                          onClick={() => setAttachmentRecord(r)}
                          className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                            Number(r.attachment_count || 0) > 0
                              ? 'border-primary/40 bg-primary/10 text-primary'
                              : 'border-border text-muted-foreground hover:text-primary hover:bg-primary/10'
                          }`}
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          {Number(r.attachment_count || 0) > 0 && <span>{r.attachment_count}</span>}
                        </button>
                        <button
                          type="button"
                          title={t('editTooltip')}
                          onClick={() => openEditModal(r)}
                          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title={t('deleteTooltip')}
                          onClick={() => setDeletingRecord(r)}
                          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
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

      {/* 新增 / 編輯加油紀錄 Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="relative w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-card border border-border shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between p-5 border-b border-border bg-muted/20">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-primary/10 text-primary">
                  <Fuel className="h-5 w-5" />
                </div>
                <h3 className="font-bold text-lg text-foreground">
                  {editingRecord ? t('editModalTitle') : t('createModalTitle')}
                </h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRecord} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* 選擇車輛 */}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                  {t('selectVehicle')}
                </label>
                <select
                  value={newVehicleId}
                  disabled={!!editingRecord}
                  onChange={(e) => handleVehicleSelectInModal(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-medium focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
                  required
                >
                  {vehicles.map((v) => (
                    <option key={v.vehicle_id} value={v.vehicle_id}>
                      {v.plate_number} {v.nickname ? `(${v.nickname})` : ''} - {tMaintenance('vehicleOptionMileage')}{' '}
                      {convertDistance(Number(v.current_mileage || 0), distUnit).toLocaleString()} {distLabel}
                    </option>
                  ))}
                </select>
              </div>

              {/* 日期與時間 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('refuelDate')}
                  </label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('refuelTime')}
                  </label>
                  <input
                    type="time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm"
                  />
                </div>
              </div>

              {/* 里程與油品 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('currentMileage', { unit: distLabel })}
                  </label>
                  <input
                    type="number"
                    placeholder={t('mileagePlaceholder')}
                    value={newMileage}
                    onChange={(e) => setNewMileage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-semibold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {modalIsEv ? t('evEnergyLabel') : t('fuelType')}
                  </label>
                  <select
                    value={newFuelType}
                    onChange={(e) => setNewFuelType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-medium"
                  >
                    {modalIsEv ? (
                      <>
                        <option value="直流快充 (DC)">{t('fuelTypes.直流快充 (DC)')}</option>
                        <option value="交流慢充 (AC)">{t('fuelTypes.交流慢充 (AC)')}</option>
                        <option value="換電 / 電池資費">{t('fuelTypes.換電 / 電池資費')}</option>
                        <option value="純電">{t('fuelTypes.純電')}</option>
                      </>
                    ) : (
                      <>
                        <option value="95無鉛">{t('fuelTypes.95無鉛')}</option>
                        <option value="98無鉛">{t('fuelTypes.98無鉛')}</option>
                        <option value="92無鉛">{t('fuelTypes.92無鉛')}</option>
                        <option value="超級柴油">{t('fuelTypes.超級柴油')}</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              {/* 公升數/充電度數、單價、總額 */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {modalIsEv ? t('evVolumeLabel') : t('litersLabel', { unit: volLabel })}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder={modalIsEv ? '35.0' : t('litersPlaceholder')}
                    value={newLiters}
                    onChange={(e) => handleLitersChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-bold text-foreground"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {modalIsEv
                      ? t('evUnitPriceLabel', { symbol: currencySymbol })
                      : t('unitPriceLabel', { symbol: currencySymbol })}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder={t('unitPricePlaceholder')}
                    value={newUnitPrice}
                    onChange={(e) => handleUnitPriceChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('totalAmountLabel', { symbol: currencySymbol })}
                  </label>
                  <input
                    type="number"
                    placeholder={t('totalAmountPlaceholder')}
                    value={newTotalAmount}
                    onChange={(e) => setNewTotalAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-bold text-primary"
                    required
                  />
                </div>
              </div>

              {/* 付款方式與備註 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('paymentMethod')}
                  </label>
                  <select
                    value={newPaymentMethod}
                    onChange={(e) => setNewPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-medium"
                  >
                    <option value="信用卡">{t('paymentMethods.信用卡')}</option>
                    <option value="現金">{t('paymentMethods.現金')}</option>
                    <option value="LINE Pay">{t('paymentMethods.LINE Pay')}</option>
                    <option value="加油卡">{t('paymentMethods.加油卡')}</option>
                    <option value="其他">{t('paymentMethods.其他')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('notesLabel')}
                  </label>
                  <input
                    type="text"
                    placeholder={modalIsEv ? t('evNotesPlaceholder') : t('notesPlaceholder')}
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm"
                  />
                </div>
              </div>

              {editingRecord ? (
                <div className="pt-2 border-t border-border">
                  <AttachmentManager
                    type="refueling"
                    recordId={editingRecord.record_id}
                    onChanged={() => fetchRecords(selectedVehicleId)}
                  />
                </div>
              ) : (
                <PendingFilesPicker
                  files={pendingFiles}
                  onChange={setPendingFiles}
                  label={t('pendingPhotosLabel')}
                  placeholder={t('pendingPhotosPlaceholder')}
                />
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border mt-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-border text-sm font-semibold hover:bg-muted"
                >
                  {tCommon('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 shadow-md shadow-primary/20"
                >
                  {submitting ? tCommon('saving') : editingRecord ? tCommon('saveChanges') : t('submitCreate')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 刪除確認 Modal */}
      {deletingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-foreground">{t('deleteModalTitle')}</h3>
            <p className="text-sm text-muted-foreground">
              {t('deleteModalBody', {
                plate: deletingRecord.plate_number,
                date: deletingRecord.refuel_date,
                liters: convertVolume(Number(deletingRecord.liters || 0), volUnit),
                unit: volLabel,
                amount: formatCurrency(deletingRecord.total_amount, currency),
              })}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingRecord(null)}
                className="px-4 py-2 rounded-xl border border-border text-xs font-bold hover:bg-muted cursor-pointer"
              >
                {tCommon('cancel')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteRecord}
                className="px-4 py-2 rounded-xl bg-destructive text-destructive-foreground text-xs font-bold hover:bg-destructive/90 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? tCommon('deleting') : tCommon('confirmDelete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 單據附件管理 Modal */}
      {attachmentRecord && (
        <AttachmentModal
          isOpen={!!attachmentRecord}
          onClose={() => setAttachmentRecord(null)}
          type="refueling"
          recordId={attachmentRecord.record_id}
          title={t('attachmentModalTitle', { plate: attachmentRecord.plate_number })}
          subtitle={`${attachmentRecord.refuel_date} · ${convertVolume(Number(attachmentRecord.liters || 0), volUnit)} ${volLabel} · ${formatCurrency(attachmentRecord.total_amount, currency)}`}
          onChanged={() => fetchRecords(selectedVehicleId)}
        />
      )}
    </div>
  );
}

