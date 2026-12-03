'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Receipt, Calendar, Gauge, DollarSign, Plus, X, Search, PieChart, Pencil, Trash2, Paperclip } from 'lucide-react';
import { usePreferences } from '@/components/PreferencesProvider';
import ExpenseCharts from './ExpenseCharts';
import AttachmentModal from '@/components/common/AttachmentModal';
import AttachmentManager from '@/components/common/AttachmentManager';
import PendingFilesPicker from '@/components/common/PendingFilesPicker';
import { uploadRecordAttachments } from '@/lib/image-compress';
import { convertDistance, getDistanceUnitLabel, formatCurrency, getCurrencySymbol } from '@/lib/preferences';

interface Vehicle {
  vehicle_id: string;
  plate_number: string;
  nickname: string;
  current_mileage: number;
}

interface ExpenseRecord {
  record_id: string;
  vehicle_id: string;
  plate_number: string;
  nickname: string;
  expense_date: string;
  expense_time: string;
  mileage: number;
  title: string;
  expense_category: string;
  total_amount: number;
  payment_method: string;
  notes: string;
  attachment_count?: number;
}

const CATEGORY_IDS = ['all', '其他', '美容洗車', '停車費', '過路通行費', '保險規費', '稅金規費', '改裝配件', '違規罰單'];
const KNOWN_EXPENSE_CATEGORIES = new Set(CATEGORY_IDS.filter((id) => id !== 'all'));
const KNOWN_EXPENSE_PAYMENTS = new Set(['現金', '信用卡', '銀行轉帳', '行動支付', '其他']);

export default function ExpenseClient({ locale }: { locale: string }) {
  const t = useTranslations('expenses');
  const tCommon = useTranslations('common');
  const tMaintenance = useTranslations('maintenance');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlVehicleId = searchParams.get('vehicleId') || '';

  const { preferences, canUpload } = usePreferences();
  const distUnit = preferences.distanceUnit;
  const distLabel = getDistanceUnitLabel(distUnit);
  const currency = preferences.currency;
  const currencySymbol = getCurrencySymbol(currency);

  const [records, setRecords] = useState<ExpenseRecord[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(urlVehicleId);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [stats, setStats] = useState<{ totalSpent: number; totalRecords: number; categoryTotals: Record<string, number> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // 新增 / 編輯 Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ExpenseRecord | null>(null);
  const [newVehicleId, setNewVehicleId] = useState(urlVehicleId);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('其他');
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
  const [newTime, setNewTime] = useState('12:00');
  const [newAmount, setNewAmount] = useState('');
  const [newMileage, setNewMileage] = useState('');
  const [newPaymentMethod, setNewPaymentMethod] = useState('現金');
  const [newNotes, setNewNotes] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 單據附件 Modal
  const [attachmentRecord, setAttachmentRecord] = useState<ExpenseRecord | null>(null);

  // 刪除確認 Modal
  const [deletingRecord, setDeletingRecord] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchRecords = async (vId = selectedVehicleId, cat = selectedCategory) => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (vId) params.append('vehicleId', vId);
      if (cat && cat !== 'all') params.append('category', cat);
      const url = `/api/expenses?${params.toString()}`;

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
    fetchRecords(urlVehicleId, selectedCategory);
  }, [urlVehicleId]);

  const handleFilterVehicle = (vId: string) => {
    setSelectedVehicleId(vId);
    if (vId) {
      setNewVehicleId(vId);
      router.replace(`${pathname}?vehicleId=${encodeURIComponent(vId)}`, { scroll: false });
    } else {
      router.replace(pathname, { scroll: false });
    }
    fetchRecords(vId, selectedCategory);
  };

  const handleFilterCategory = (cat: string) => {
    setSelectedCategory(cat);
    fetchRecords(selectedVehicleId, cat);
  };

  const openCreateModal = () => {
    setEditingRecord(null);
    const vId = selectedVehicleId || vehicles[0]?.vehicle_id || '';
    const v = vehicles.find((item) => item.vehicle_id === vId);
    setNewVehicleId(vId);
    setNewTitle('');
    setNewCategory('其他');
    setNewDate(new Date().toISOString().split('T')[0]);
    setNewTime('12:00');
    setNewAmount('');
    setNewMileage(v ? String(v.current_mileage || '') : '');
    setNewPaymentMethod('現金');
    setNewNotes('');
    setPendingFiles([]);
    setError('');
    setShowAddModal(true);
  };

  const openEditModal = (r: ExpenseRecord) => {
    setEditingRecord(r);
    setNewVehicleId(r.vehicle_id);
    setNewTitle(r.title || '');
    setNewCategory(r.expense_category || '其他');
    setNewDate(r.expense_date ? String(r.expense_date).split(' ')[0] : new Date().toISOString().split('T')[0]);
    setNewTime(r.expense_time || '12:00');
    setNewAmount(r.total_amount !== undefined ? String(r.total_amount) : '');
    setNewMileage(r.mileage ? String(r.mileage) : '');
    setNewPaymentMethod(r.payment_method || '現金');
    setNewNotes(r.notes || '');
    setPendingFiles([]);
    setError('');
    setShowAddModal(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const isEdit = !!editingRecord;
      const endpoint = isEdit ? `/api/expenses/${editingRecord!.record_id}` : '/api/expenses';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicle_id: newVehicleId,
          title: newTitle,
          expense_category: newCategory,
          expense_date: newDate,
          expense_time: newTime,
          total_amount: Number(newAmount),
          mileage: newMileage ? Number(newMileage) : 0,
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
          await uploadRecordAttachments('expenses', targetRecordId, pendingFiles);
        } catch (uploadErr: any) {
          fetchRecords(selectedVehicleId, selectedCategory);
          fetchVehicles();
          throw new Error(t('savedUploadFailed', { error: uploadErr.message || tMaintenance('uploadRetry') }));
        }
      }

      setPendingFiles([]);
      setShowAddModal(false);
      setEditingRecord(null);
      fetchRecords(selectedVehicleId, selectedCategory);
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
      const res = await fetch(`/api/expenses/${deletingRecord.record_id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || tCommon('deleteFailed'));
      }
      setDeletingRecord(null);
      fetchRecords(selectedVehicleId, selectedCategory);
      fetchVehicles();
    } catch (err: any) {
      console.error(err);
    } finally {
      setDeleting(false);
    }
  };

  const getCategoryBadgeClass = (cat: string) => {
    switch (cat) {
      case '保險規費':
        return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20';
      case '稅金規費':
        return 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20';
      case '美容洗車':
        return 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20';
      case '停車費':
        return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
      case '過路通行費':
        return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
      case '改裝配件':
        return 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/20';
      case '違規罰單':
        return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
      default:
        return 'bg-muted text-foreground border-border';
    }
  };

  const filteredRecords = records.filter((r) => {
    const term = searchTerm.toLowerCase();
    return (
      (r.title && r.title.toLowerCase().includes(term)) ||
      (r.plate_number && r.plate_number.toLowerCase().includes(term)) ||
      (r.nickname && r.nickname.toLowerCase().includes(term)) ||
      (r.expense_category && r.expense_category.toLowerCase().includes(term)) ||
      (r.notes && r.notes.toLowerCase().includes(term))
    );
  });

  const formatCategoryLabel = (cat?: string | null) => {
    const val = cat || '其他';
    return KNOWN_EXPENSE_CATEGORIES.has(val) ? t(`categories.${val}` as any) : val;
  };
  const formatPaymentLabel = (pm?: string | null) => {
    const val = pm || '現金';
    return KNOWN_EXPENSE_PAYMENTS.has(val) ? t(`paymentMethods.${val}` as any) : val;
  };

  return (
    <div className="space-y-6">
      {/* 標題與操作區 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground flex items-center gap-2">
            <Receipt className="h-7 w-7 text-primary" />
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
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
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

      {/* 費用概覽看板 */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-card border border-border shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
                <span>{t('kpiTotalSpent')}</span>
                <DollarSign className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-3xl font-black text-foreground">
                {formatCurrency(stats.totalSpent, currency)}
              </div>
            </div>
            <div className="mt-3 text-xs text-muted-foreground">
              {t('kpiRecordsCount', { count: stats.totalRecords })}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-card border border-border shadow-sm md:col-span-2">
            <div className="flex items-center justify-between text-muted-foreground text-xs font-medium mb-3">
              <span>{t('kpiCategoryRatio')}</span>
              <PieChart className="h-4 w-4 text-primary" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Object.entries(stats.categoryTotals).map(([cat, amount]) => (
                <div key={cat} className="p-2.5 rounded-xl bg-muted/30 border border-border/50">
                  <div className="text-xs text-muted-foreground font-medium">{formatCategoryLabel(cat)}</div>
                  <div className="text-sm font-bold text-foreground mt-0.5">
                    {formatCurrency(amount, currency)}
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">
                    {stats.totalSpent > 0 ? Math.round((amount / stats.totalSpent) * 100) : 0}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 歷年支出與類別佔比視覺圖表 */}
      {!loading && records.length > 0 && stats && (
        <ExpenseCharts
          records={records}
          categoryTotals={stats.categoryTotals}
          totalSpent={stats.totalSpent}
        />
      )}

      {/* 分類快速標籤 */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {CATEGORY_IDS.map((catId) => (
          <button
            key={catId}
            onClick={() => handleFilterCategory(catId)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 border ${
              selectedCategory === catId
                ? 'bg-foreground text-background border-foreground shadow-sm'
                : 'bg-card border-border text-muted-foreground hover:bg-muted'
            }`}
          >
            {t(`categories.${catId}` as any)}
          </button>
        ))}
      </div>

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
            <Receipt className="h-10 w-10 text-muted-foreground/40 mb-2" />
            <p className="font-medium text-foreground">{t('emptyTitle')}</p>
            <p className="text-xs">{t('emptySubtitle')}</p>
          </div>
        ) : (
          <>
            {/* 行動端卡片列表 (< 768px) */}
            <div className="md:hidden divide-y divide-border">
              {filteredRecords.map((r) => (
                <div key={r.record_id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold border ${getCategoryBadgeClass(
                            r.expense_category
                          )}`}
                        >
                          {formatCategoryLabel(r.expense_category)}
                        </span>
                        <span className="font-bold text-foreground text-base truncate">{r.title}</span>
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">{r.plate_number}</span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {r.expense_date}
                        </span>
                        {r.mileage > 0 && (
                          <span className="font-mono">
                            {convertDistance(Number(r.mileage), distUnit).toLocaleString()} {distLabel}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-black text-foreground">
                        {formatCurrency(Number(r.total_amount || 0), currency)}
                      </div>
                      <div className="text-xs text-muted-foreground">{formatPaymentLabel(r.payment_method)}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-xs text-muted-foreground truncate">
                      {r.notes || tCommon('noNotes')}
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
              ))}
            </div>

            {/* 桌面／平板表格視圖 (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-[15px]">
              <thead className="bg-muted/40 text-xs sm:text-sm font-semibold text-muted-foreground uppercase border-b border-border">
                <tr>
                  <th className="py-3.5 px-4">{t('tableDate')}</th>
                  <th className="py-3.5 px-4">{t('tableVehicle')}</th>
                  <th className="py-3.5 px-4">{t('tableCategory')}</th>
                  <th className="py-3.5 px-4">{t('tableTitle')}</th>
                  <th className="py-3.5 px-4">{t('tableMileage')}</th>
                  <th className="py-3.5 px-4">{t('tableAmount')}</th>
                  <th className="py-3.5 px-4">{t('tablePayment')}</th>
                  <th className="py-3.5 px-4">{t('tableNotes')}</th>
                  <th className="py-3.5 px-4 text-right">{tCommon('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredRecords.map((r) => (
                  <tr key={r.record_id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3.5 px-4 font-medium text-foreground whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>{r.expense_date}</span>
                      </div>
                      {r.expense_time && (
                        <div className="text-xs sm:text-sm text-muted-foreground pl-5">{r.expense_time}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-bold text-foreground">{r.plate_number}</span>
                      {r.nickname && (
                        <span className="ml-1 text-xs sm:text-sm text-muted-foreground">({r.nickname})</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs sm:text-sm font-semibold border ${getCategoryBadgeClass(
                          r.expense_category
                        )}`}
                      >
                        {formatCategoryLabel(r.expense_category)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-foreground max-w-xs truncate">
                      {r.title}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-muted-foreground">
                      {r.mileage > 0 ? (
                        <div className="flex items-center gap-1">
                          <Gauge className="h-3.5 w-3.5" />
                          <span>{convertDistance(Number(r.mileage), distUnit).toLocaleString()} {distLabel}</span>
                        </div>
                      ) : (
                        <span>--</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-black text-foreground">
                      {formatCurrency(Number(r.total_amount || 0), currency)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs sm:text-sm text-muted-foreground">
                      {formatPaymentLabel(r.payment_method)}
                    </td>
                    <td className="py-3.5 px-4 text-xs sm:text-sm text-muted-foreground max-w-xs truncate">
                      {r.notes || '--'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title={tCommon('receipt')}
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
                          title={tCommon('edit')}
                          onClick={() => openEditModal(r)}
                          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title={tCommon('delete')}
                          onClick={() => setDeletingRecord(r)}
                          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* 新增 / 編輯費用 Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="relative w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-card border border-border shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between p-5 border-b border-border bg-muted/20">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-primary/10 text-primary">
                  <Receipt className="h-5 w-5" />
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
                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                  {error}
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
                  onChange={(e) => setNewVehicleId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-medium focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
                  required
                >
                  {vehicles.map((v) => (
                    <option key={v.vehicle_id} value={v.vehicle_id}>
                      {v.plate_number} {v.nickname ? `(${v.nickname})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* 項目名稱與分類 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('itemTitle')}
                  </label>
                  <input
                    type="text"
                    placeholder={t('itemTitlePlaceholder')}
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('categoryLabel')}
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-medium"
                  >
                    {CATEGORY_IDS.filter((id) => id !== 'all').map((catId) => (
                      <option key={catId} value={catId}>{t(`categories.${catId}` as any)}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 日期、時間、金額 */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('expenseDate')}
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
                    {t('expenseTime')}
                  </label>
                  <input
                    type="time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('amountLabel', { symbol: currencySymbol })}
                  </label>
                  <input
                    type="number"
                    placeholder={t('amountPlaceholder')}
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-bold text-primary"
                    required
                  />
                </div>
              </div>

              {/* 里程與付款方式 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('mileageLabel')}
                  </label>
                  <input
                    type="number"
                    placeholder={t('mileagePlaceholder')}
                    value={newMileage}
                    onChange={(e) => setNewMileage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                    {t('paymentMethod')}
                  </label>
                  <select
                    value={newPaymentMethod}
                    onChange={(e) => setNewPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm font-medium"
                  >
                    <option value="現金">{t('paymentMethods.現金')}</option>
                    <option value="信用卡">{t('paymentMethods.信用卡')}</option>
                    <option value="銀行轉帳">{t('paymentMethods.銀行轉帳')}</option>
                    <option value="行動支付">{t('paymentMethods.行動支付')}</option>
                    <option value="其他">{t('paymentMethods.其他')}</option>
                  </select>
                </div>
              </div>

              {/* 備忘筆記 */}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                  {t('notesLabel')}
                </label>
                <input
                  type="text"
                  placeholder={t('notesPlaceholder')}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm"
                />
              </div>

              {editingRecord ? (
                <div className="pt-2 border-t border-border">
                  <AttachmentManager
                    type="expenses"
                    recordId={editingRecord.record_id}
                    onChanged={() => fetchRecords(selectedVehicleId, selectedCategory)}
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
                title: deletingRecord.title,
                date: deletingRecord.expense_date,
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
          type="expenses"
          recordId={attachmentRecord.record_id}
          title={t('attachmentModalTitle', { title: attachmentRecord.title })}
          subtitle={`${attachmentRecord.plate_number} · ${attachmentRecord.expense_date} · ${formatCurrency(attachmentRecord.total_amount, currency)}`}
          onChanged={() => fetchRecords(selectedVehicleId, selectedCategory)}
        />
      )}
    </div>
  );
}

