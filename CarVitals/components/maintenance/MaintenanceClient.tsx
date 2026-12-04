'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Wrench, Calendar, Gauge, Plus, X, Search, ChevronRight, AlertCircle, Package, Pencil, Trash2, Paperclip, History, Sparkles } from 'lucide-react';
import { usePreferences } from '@/components/PreferencesProvider';
import { convertDistance, getDistanceUnitLabel, formatCurrency, getCurrencySymbol } from '@/lib/preferences';
import AttachmentManager from '@/components/common/AttachmentManager';
import PendingFilesPicker from '@/components/common/PendingFilesPicker';
import MaintenanceItemsEditor, {
  type EditableMaintenanceItem,
  createEmptyMaintenanceItem,
  mapRecordItemsToEditable,
  calculateItemsSubtotalSum,
  isMaintenanceRowBlank,
} from './MaintenanceItemsEditor';
import { uploadRecordAttachments } from '@/lib/image-compress';
import {
  getLocalizedServiceName,
  getLocalizedServiceNotes,
  getLocalizedCategoryName,
  type ServiceCatalogItem,
  type PartCatalogItem,
  type ServiceCategoryItem,
} from '@/lib/catalog-helpers';
import { normalizeVehicleType, matchesCatalogVehicleScope } from '@/lib/vehicle-types';

const KNOWN_PAYMENT_METHODS = new Set(['現金', '信用卡', '轉帳', '行動支付', '其他']);

export default function MaintenanceClient({ locale }: { locale: string }) {
  const t = useTranslations('maintenance');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlVehicleId = searchParams.get('vehicleId') || '';

  const { preferences, canUpload } = usePreferences();
  const distUnit = preferences.distanceUnit;
  const distLabel = getDistanceUnitLabel(distUnit);
  const currency = preferences.currency;
  const currencySymbol = getCurrencySymbol(currency);

  const [records, setRecords] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [serviceCatalog, setServiceCatalog] = useState<ServiceCatalogItem[]>([]);
  const [partCatalog, setPartCatalog] = useState<PartCatalogItem[]>([]);
  const [serviceCategories, setServiceCategories] = useState<ServiceCategoryItem[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(urlVehicleId);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // 工單詳細 Modal
  const [activeRecord, setActiveRecord] = useState<any>(null);
  const [activeItems, setActiveItems] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // 新增 / 編輯工單 Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<any>(null);
  const [newVehicleId, setNewVehicleId] = useState(urlVehicleId);
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
  const [newMileage, setNewMileage] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newSuggestedCategory, setNewSuggestedCategory] = useState('');
  const [titleFocused, setTitleFocused] = useState(false);
  const [newAmount, setNewAmount] = useState('');
  const [newPaymentMethod, setNewPaymentMethod] = useState('現金');
  const [newNotes, setNewNotes] = useState('');
  const [newItems, setNewItems] = useState<EditableMaintenanceItem[]>([createEmptyMaintenanceItem()]);
  const [loadingEditItems, setLoadingEditItems] = useState(false);
  const [amountManuallyEdited, setAmountManuallyEdited] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [recentHistoryTemplates, setRecentHistoryTemplates] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 刪除確認 Modal
  const [deletingRecord, setDeletingRecord] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchRecords = async (vId = selectedVehicleId) => {
    try {
      setLoading(true);
      const url = vId ? `/api/maintenance?vehicleId=${vId}` : '/api/maintenance';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setRecords(data.records || []);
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
          setNewVehicleId((prev) => prev || urlVehicleId || vList[0].vehicle_id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchCatalog = async () => {
    try {
      const res = await fetch('/api/maintenance/catalog');
      if (res.ok) {
        const data = await res.json();
        setServiceCatalog(data.services || []);
        setPartCatalog(data.parts || []);
        setServiceCategories(data.categories || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchVehicles();
    fetchCatalog();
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

  const handleOpenDetail = async (recordId: string) => {
    try {
      setLoadingDetail(true);
      const res = await fetch(`/api/maintenance/${recordId}`);
      if (res.ok) {
        const data = await res.json();
        setActiveRecord(data.record);
        setActiveItems(data.items || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingDetail(false);
    }
  };

  const fetchRecentHistoryForVehicle = async (vId: string) => {
    if (!vId) {
      setRecentHistoryTemplates([]);
      return;
    }
    try {
      const res = await fetch(`/api/maintenance?vehicleId=${encodeURIComponent(vId)}&includeItems=1&limit=5`);
      if (res.ok) {
        const data = await res.json();
        const withItems = (data.records || []).filter((r: any) => Array.isArray(r.items) && r.items.length > 0).slice(0, 3);
        setRecentHistoryTemplates(withItems);
      }
    } catch {
      setRecentHistoryTemplates([]);
    }
  };

  const openCreateModal = () => {
    const initialVId = selectedVehicleId || vehicles[0]?.vehicle_id || '';
    const vObj = vehicles.find((v) => v.vehicle_id === initialVId);
    setEditingRecord(null);
    setNewVehicleId(initialVId);
    setNewDate(new Date().toISOString().split('T')[0]);
    setNewMileage(vObj && vObj.current_mileage ? String(vObj.current_mileage) : '');
    setNewTitle('');
    setNewCategory(defaultCategoryName);
    setNewSuggestedCategory('');
    setTitleFocused(false);
    setNewAmount('');
    setAmountManuallyEdited(false);
    setNewPaymentMethod('現金');
    setNewNotes('');
    setNewItems([createEmptyMaintenanceItem()]);
    setLoadingEditItems(false);
    setPendingFiles([]);
    setError('');
    setShowAddModal(true);
    fetchRecentHistoryForVehicle(initialVId);
  };

  const openEditModal = async (r: any) => {
    setEditingRecord(r);
    setNewVehicleId(r.vehicle_id);
    setNewDate(r.record_date ? String(r.record_date).split(' ')[0] : new Date().toISOString().split('T')[0]);
    setNewMileage(r.mileage !== undefined && r.mileage !== null ? String(r.mileage) : '');
    setNewTitle(r.title || '');
    setNewCategory(r.category || defaultCategoryName);
    setNewSuggestedCategory(r.suggested_category || '');
    setTitleFocused(false);
    setNewAmount(r.total_amount !== undefined && r.total_amount !== null ? String(r.total_amount) : '');
    setAmountManuallyEdited(true);
    setNewPaymentMethod(r.payment_method || '現金');
    setNewNotes(r.notes || '');
    setNewItems([]);
    setLoadingEditItems(true);
    setPendingFiles([]);
    setError('');
    setShowAddModal(true);

    try {
      const res = await fetch(`/api/maintenance/${r.record_id}`);
      if (res.ok) {
        const data = await res.json();
        setNewItems(mapRecordItemsToEditable(data.items || []));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingEditItems(false);
    }
  };

  const handleItemsChange = (nextItems: EditableMaintenanceItem[]) => {
    setNewItems(nextItems);
    if (!amountManuallyEdited) {
      const sum = calculateItemsSubtotalSum(nextItems);
      setNewAmount(sum > 0 ? String(sum) : '');
    }
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // 檢核：有填寫細項其他欄位卻遺漏品項名稱時提示使用者
    for (let i = 0; i < newItems.length; i++) {
      const it = newItems[i];
      const hasAnyValue =
        it.spec_detail.trim() ||
        it.lifespan_date.trim() ||
        it.lifespan_mileage.trim() ||
        it.unit_price.trim() ||
        it.subtotal.trim() ||
        it.remarks.trim();
      if (!it.item_name.trim() && hasAnyValue) {
        setError(t('missingItemNameError', { index: i + 1 }));
        return;
      }
    }

    setSubmitting(true);

    try {
      const isEdit = !!editingRecord;
      const endpoint = isEdit ? `/api/maintenance/${editingRecord.record_id}` : '/api/maintenance';
      const method = isEdit ? 'PUT' : 'POST';

      const itemsPayload = newItems
        .filter((it) => it.item_name.trim().length > 0)
        .map((it) => ({
          item_name: it.item_name.trim(),
          spec_detail: it.spec_detail.trim(),
          lifespan_date: it.lifespan_date.trim(),
          lifespan_mileage: it.lifespan_mileage ? Number(it.lifespan_mileage) : null,
          unit_price: it.unit_price !== '' ? Number(it.unit_price) : 0,
          quantity: it.quantity !== '' ? Number(it.quantity) : 1,
          subtotal: it.subtotal !== '' ? Number(it.subtotal) : undefined,
          remarks: it.remarks.trim(),
        }));

      const effectiveTotal =
        newAmount !== ''
          ? Number(newAmount)
          : itemsPayload.length > 0
          ? calculateItemsSubtotalSum(newItems)
          : 0;

      const payload: Record<string, any> = {
        vehicle_id: newVehicleId,
        record_date: newDate,
        mileage: newMileage ? Number(newMileage) : 0,
        title: newTitle,
        category: newCategory,
        suggested_category: newCategory === '其他維修' ? newSuggestedCategory.trim() : '',
        total_amount: effectiveTotal,
        payment_method: newPaymentMethod,
        notes: newNotes,
      };
      if (!isEdit || !loadingEditItems) {
        payload.items = itemsPayload;
      }

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || (isEdit ? tCommon('updateFailed') : tCommon('createFailed')));

      const targetRecordId = isEdit ? editingRecord.record_id : data.record_id;
      if (!isEdit && targetRecordId) {
        setEditingRecord({
          record_id: targetRecordId,
          vehicle_id: newVehicleId,
          record_date: newDate,
          mileage: newMileage ? Number(newMileage) : 0,
          title: newTitle,
          total_amount: effectiveTotal,
          payment_method: newPaymentMethod,
          notes: newNotes,
        });
      }

      if (canUpload && pendingFiles.length > 0 && targetRecordId) {
        try {
          await uploadRecordAttachments('maintenance', targetRecordId, pendingFiles);
        } catch (uploadErr: any) {
          fetchRecords(selectedVehicleId);
          fetchVehicles();
          throw new Error(t('savedUploadFailed', { error: uploadErr.message || t('uploadRetry') }));
        }
      }

      setShowAddModal(false);
      setEditingRecord(null);
      setPendingFiles([]);
      if (activeRecord && isEdit && activeRecord.record_id === editingRecord.record_id) {
        handleOpenDetail(editingRecord.record_id);
      }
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
      const res = await fetch(`/api/maintenance/${deletingRecord.record_id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || tCommon('deleteFailed'));
      }
      if (activeRecord?.record_id === deletingRecord.record_id) {
        setActiveRecord(null);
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

  const filteredRecords = records.filter(r => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      r.title?.toLowerCase().includes(term) ||
      r.category?.toLowerCase().includes(term) ||
      r.plate_number?.toLowerCase().includes(term) ||
      r.nickname?.toLowerCase().includes(term)
    );
  });

  const orderedServiceCategories = [...serviceCategories].sort((a, b) => {
    const aOther = a.category_name.trim() === '其他維修' ? 1 : 0;
    const bOther = b.category_name.trim() === '其他維修' ? 1 : 0;
    if (aOther !== bOther) return aOther - bOther;
    const diff = Number(b.usage_count || 0) - Number(a.usage_count || 0);
    if (diff !== 0) return diff;
    return Number(a.sort_order || 100) - Number(b.sort_order || 100);
  });

  const defaultCategoryName =
    orderedServiceCategories[0]?.category_name || '定期保養';

  const formatCategoryBadge = (cat?: string | null) => {
    if (!cat) return '';
    const found = orderedServiceCategories.find((c) => c.category_name === cat);
    return found ? getLocalizedCategoryName(found, locale) : cat;
  };

  const applyServiceCatalogSelection = (chosen: ServiceCatalogItem) => {
    setNewTitle(chosen.service_name);
    const nextCat = chosen.category || defaultCategoryName;
    setNewCategory(nextCat);
    if (nextCat !== '其他維修') {
      setNewSuggestedCategory('');
    }
    setTitleFocused(false);
    const locNotes = getLocalizedServiceNotes(chosen, locale);
    if (!newNotes && locNotes) {
      setNewNotes(locNotes);
    }
    if (
      !editingRecord &&
      chosen.preset_parts &&
      chosen.preset_parts.length > 0 &&
      newItems.every((it) => isMaintenanceRowBlank(it))
    ) {
      const presetRows = chosen.preset_parts.map((pp) => {
        const price = Number(pp.default_unit_price || 0);
        const qty = Number(pp.default_quantity || 1) || 1;
        const sub = price > 0 ? Math.round(price * qty * 100) / 100 : 0;
        return createEmptyMaintenanceItem({
          item_name: pp.part_name,
          spec_detail: pp.default_spec || '',
          lifespan_date: pp.default_lifespan_date || '',
          lifespan_mileage:
            pp.default_lifespan_mileage && Number(pp.default_lifespan_mileage) > 0
              ? String(pp.default_lifespan_mileage)
              : '',
          unit_price: price > 0 ? String(price) : '',
          quantity: String(qty),
          subtotal: sub > 0 ? String(sub) : '',
        });
      });
      handleItemsChange(presetRows);
    }
  };

  const formatPaymentLabel = (pm?: string | null) => {
    const val = pm || '現金';
    return KNOWN_PAYMENT_METHODS.has(val) ? t(`paymentMethods.${val}` as any) : val;
  };

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* 標題與操作區 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground flex items-center gap-2">
            <Wrench className="h-6 w-6 text-primary" />
            {t('title')}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">{t('subtitle')}</p>
        </div>

        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold shadow-md shadow-primary/20 transition-all cursor-pointer w-fit"
        >
          <Plus className="h-4 w-4" />
          {t('addRecord')}
        </button>
      </div>

      {/* 車輛切換與搜尋列 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* 車輛快速篩選 */}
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

        {/* 搜尋框 */}
        <div className="relative w-full md:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-border bg-card text-foreground text-xs focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>
      </div>

      {/* 工單列表表格 */}
      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-muted-foreground text-sm">{t('loading')}</div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Wrench className="h-10 w-10 text-muted-foreground/40 mx-auto" />
            <p className="text-base font-bold text-foreground">{t('emptyTitle')}</p>
            <p className="text-xs text-muted-foreground">{t('emptySubtitle')}</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filteredRecords.map((r) => (
              <div
                key={r.record_id}
                onClick={() => handleOpenDetail(r.record_id)}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-muted/30 transition-all cursor-pointer group"
              >
                <div className="flex items-start gap-4">
                  <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-500 shrink-0 mt-0.5">
                    <Wrench className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base sm:text-lg font-black text-foreground group-hover:text-primary transition-colors">
                        {r.title}
                      </span>
                      {r.category && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/20">
                          {formatCategoryBadge(r.category)}
                          {r.category === '其他維修' && r.suggested_category ? ` · ${r.suggested_category}` : ''}
                        </span>
                      )}
                      <span className="font-mono text-xs sm:text-sm px-2.5 py-0.5 rounded-lg bg-muted text-foreground font-bold inline-flex items-center gap-1">
                        <span>{r.plate_number}</span>
                        {r.nickname && <span className="text-muted-foreground font-medium">({r.nickname})</span>}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3.5 text-xs sm:text-sm text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="h-4 w-4" /> {r.record_date}
                      </span>
                      {r.mileage > 0 && (
                        <span className="flex items-center gap-1.5 font-mono">
                          <Gauge className="h-4 w-4" /> {convertDistance(Number(r.mileage), distUnit).toLocaleString()} {distLabel}
                        </span>
                      )}
                      <span className="flex items-center gap-1.5">
                        <Package className="h-4 w-4" /> {t('itemCountBadge', { count: r.item_count || 0 })}
                      </span>
                      {Number(r.attachment_count || 0) > 0 && (
                        <span className="flex items-center gap-1.5 text-primary font-semibold">
                          <Paperclip className="h-4 w-4" /> {t('attachmentCountBadge', { count: r.attachment_count })}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3">
                  <div className="text-right mr-2">
                    <p className="text-xs sm:text-sm text-muted-foreground">{t('totalAmountLabel')}</p>
                    <p className="text-lg sm:text-xl font-black font-mono text-emerald-500">
                      {formatCurrency(Number(r.total_amount || 0), currency)}
                    </p>
                  </div>
                  <button
                    type="button"
                    title={t('editTooltip')}
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditModal(r);
                    }}
                    className="p-2 rounded-xl border border-border bg-card hover:bg-primary/10 hover:text-primary hover:border-primary/30 text-muted-foreground transition-colors cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title={t('deleteTooltip')}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeletingRecord(r);
                    }}
                    className="p-2 rounded-xl border border-border bg-card hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 text-muted-foreground transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:translate-x-1 group-hover:text-primary transition-all" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 工單詳細與零件細項 Modal */}
      {activeRecord && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-5xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border bg-card p-5 sm:p-8 shadow-2xl space-y-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between border-b border-border pb-4 gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="font-bold text-foreground font-mono px-2 py-0.5 rounded bg-muted">{activeRecord.plate_number}</span>
                  {activeRecord.nickname && <span>({activeRecord.nickname})</span>}
                  {activeRecord.category && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/20">
                      {formatCategoryBadge(activeRecord.category)}
                      {activeRecord.category === '其他維修' && activeRecord.suggested_category
                        ? ` · ${activeRecord.suggested_category}`
                        : ''}
                    </span>
                  )}
                </div>
                <h3 className="text-2xl font-black text-foreground mt-1">{activeRecord.title}</h3>
                <div className="flex flex-wrap items-center gap-4 text-sm sm:text-base text-muted-foreground mt-1.5">
                  <span>{t('dateLabel')}<strong className="text-foreground font-semibold">{activeRecord.record_date}</strong></span>
                  <span>{t('mileageLabel')}<strong className="text-foreground font-mono font-semibold">{convertDistance(Number(activeRecord.mileage || 0), distUnit).toLocaleString()} {distLabel}</strong></span>
                  <span>{t('paymentLabel')}<strong className="text-foreground font-semibold">{formatPaymentLabel(activeRecord.payment_method)}</strong></span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  title={t('editTooltip')}
                  onClick={() => openEditModal(activeRecord)}
                  className="p-2.5 rounded-xl border border-border text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title={t('deleteTooltip')}
                  onClick={() => setDeletingRecord(activeRecord)}
                  className="p-2.5 rounded-xl border border-border text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setActiveRecord(null)}
                  className="p-2 rounded-xl text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* 零件工單細項表格 (8 欄詳細資訊) */}
            <div className="space-y-3.5">
              <h4 className="text-base sm:text-lg font-extrabold text-foreground flex items-center gap-2">
                <Package className="h-5 w-5 text-primary" />
                {t('itemsListTitle', { count: activeItems.length })}
              </h4>

              {activeItems.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">{t('noItems')}</p>
              ) : (
                <>
                  {/* 行動裝置卡片視圖 (< 768px) */}
                  <div className="md:hidden space-y-3">
                    {activeItems.map((item, idx) => (
                      <div key={item.item_id || idx} className="rounded-2xl border border-border bg-muted/20 p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-base font-bold text-foreground">{item.item_name}</div>
                            {item.spec_detail && (
                              <div className="text-xs text-muted-foreground mt-0.5">{item.spec_detail}</div>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs text-muted-foreground">{t('subtotal')}</div>
                            <div className="text-base font-black font-mono text-emerald-500">
                              {formatCurrency(Number(item.subtotal || 0), currency)}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/60 text-xs">
                          <div>
                            <span className="text-muted-foreground">{t('unitPriceQty')}</span>
                            <span className="font-mono font-semibold text-foreground">
                              {formatCurrency(Number(item.unit_price || 0), currency)} × {item.quantity || 1}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">{t('lifespanDate')}</span>
                            <span className="font-semibold text-foreground">{item.lifespan_date || '-'}</span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-muted-foreground">{t('lifespanMileage')}</span>
                            <span className="font-mono font-semibold text-foreground">
                              {item.lifespan_mileage
                                ? `${convertDistance(Number(item.lifespan_mileage), distUnit).toLocaleString()} ${distLabel}`
                                : '-'}
                            </span>
                          </div>
                          {item.remarks && (
                            <div className="col-span-2 text-muted-foreground">{t('remarksLabel')}{item.remarks}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 平板與桌面完整 8 欄表格視圖 (>= 768px) */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl border border-border">
                    <table className="w-full text-left text-sm sm:text-base">
                      <thead className="bg-muted/60 border-b border-border text-xs sm:text-sm font-bold text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3.5 whitespace-nowrap">{t('colItemName')}</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">{t('colSpec')}</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">{t('colLifespanDate')}</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">{t('colLifespanMileage')}</th>
                          <th className="px-4 py-3.5 text-right whitespace-nowrap">{t('colUnitPrice')}</th>
                          <th className="px-4 py-3.5 text-center whitespace-nowrap">{t('colQuantity')}</th>
                          <th className="px-4 py-3.5 text-right whitespace-nowrap">{t('colSubtotal')}</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">{t('colRemarks')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border font-medium">
                        {activeItems.map((item) => (
                          <tr key={item.item_id} className="hover:bg-muted/20">
                            <td className="px-4 py-3.5 font-bold text-foreground">{item.item_name}</td>
                            <td className="px-4 py-3.5 text-muted-foreground">{item.spec_detail || '-'}</td>
                            <td className="px-4 py-3.5 text-muted-foreground whitespace-nowrap">{item.lifespan_date || '-'}</td>
                            <td className="px-4 py-3.5 font-mono whitespace-nowrap">{item.lifespan_mileage ? `${convertDistance(Number(item.lifespan_mileage), distUnit).toLocaleString()} ${distLabel}` : '-'}</td>
                            <td className="px-4 py-3.5 text-right font-mono whitespace-nowrap">{formatCurrency(Number(item.unit_price || 0), currency)}</td>
                            <td className="px-4 py-3.5 text-center font-mono whitespace-nowrap">{item.quantity || 1}</td>
                            <td className="px-4 py-3.5 text-right font-mono font-bold text-emerald-500 whitespace-nowrap">{formatCurrency(Number(item.subtotal || 0), currency)}</td>
                            <td className="px-4 py-3.5 text-muted-foreground">{item.remarks || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {activeRecord.notes && (
              <div className="p-4 rounded-xl bg-muted/50 border border-border text-sm sm:text-base text-muted-foreground">
                <span className="font-bold text-foreground">{t('workOrderNotes')}</span> {activeRecord.notes}
              </div>
            )}

            <div className="pt-2 border-t border-border">
              <AttachmentManager
                type="maintenance"
                recordId={activeRecord.record_id}
                onChanged={() => fetchRecords(selectedVehicleId)}
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-border">
              <span className="text-base font-bold text-foreground">{t('grandTotal')}</span>
              <span className="text-2xl font-black font-mono text-emerald-500">{formatCurrency(Number(activeRecord.total_amount || 0), currency)}</span>
            </div>
          </div>
        </div>
      )}

      {/* 新增 / 編輯工單 Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border bg-card p-5 sm:p-7 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-xl font-black text-foreground">{editingRecord ? t('editModalTitle') : t('createModalTitle')}</h3>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  {t('modalSubtitle')}
                </p>
              </div>
              <button onClick={() => setShowAddModal(false)} className="text-muted-foreground hover:bg-muted p-1.5 rounded-lg cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSaveRecord} className="space-y-4 text-sm">
              <div className="space-y-1">
                <label className="font-bold text-muted-foreground">{t('selectVehicle')}</label>
                <select
                  value={newVehicleId}
                  disabled={!!editingRecord}
                  onChange={(e) => {
                    const nextVId = e.target.value;
                    setNewVehicleId(nextVId);
                    if (!editingRecord) {
                      const vObj = vehicles.find((v) => v.vehicle_id === nextVId);
                      if (vObj && vObj.current_mileage) {
                        setNewMileage(String(vObj.current_mileage));
                      }
                      fetchRecentHistoryForVehicle(nextVId);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none disabled:opacity-60"
                >
                  {vehicles.map((v) => (
                    <option key={v.vehicle_id} value={v.vehicle_id}>
                      {v.plate_number} {v.nickname ? `(${v.nickname})` : ''} - {t('vehicleOptionMileage')}{convertDistance(Number(v.current_mileage || 0), distUnit).toLocaleString()} {distLabel}
                    </option>
                  ))}
                </select>
              </div>

              {!editingRecord && recentHistoryTemplates.length > 0 && (
                <div className="rounded-xl border border-border bg-muted/25 p-3 space-y-2">
                  <div className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-primary" />
                    <span>{t('historyCloneLabel')}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentHistoryTemplates.map((rec) => (
                      <button
                        key={rec.record_id}
                        type="button"
                        onClick={() => {
                          setNewTitle(rec.title || '');
                          setNewCategory(rec.category || defaultCategoryName);
                          setNewSuggestedCategory(rec.suggested_category || '');
                          setNewPaymentMethod(rec.payment_method || '現金');
                          if (rec.notes && !newNotes) setNewNotes(rec.notes);
                          const clonedItems = mapRecordItemsToEditable(rec.items || []);
                          setNewItems(clonedItems);
                          const sum = calculateItemsSubtotalSum(clonedItems);
                          if (sum > 0) {
                            setNewAmount(String(sum));
                            setAmountManuallyEdited(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-primary/10 hover:border-primary/40 text-xs font-semibold text-foreground transition-colors cursor-pointer"
                      >
                        <span>
                          {t('historyCloneOption', {
                            date: String(rec.record_date || '').split(' ')[0],
                            title: rec.title,
                            count: rec.items?.length || 0,
                          })}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-muted-foreground">{t('recordDate')}</label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-muted-foreground">{t('serviceMileage', { unit: distLabel })}</label>
                  <input
                    type="number"
                    value={newMileage}
                    onChange={(e) => setNewMileage(e.target.value)}
                    placeholder={t('serviceMileagePlaceholder')}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-mono focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="font-bold text-muted-foreground">{t('workOrderTitleAndCategory')}</label>
                  {(() => {
                    const formVehicle = vehicles.find((v) => v.vehicle_id === newVehicleId);
                    const formVehicleType = normalizeVehicleType(formVehicle?.vehicle_type, formVehicle?.fuel_type);
                    const filteredServices = serviceCatalog.filter((s) =>
                      matchesCatalogVehicleScope(s.vehicle_type, formVehicleType)
                    );
                    if (filteredServices.length === 0) return null;
                    return (
                      <select
                        value=""
                        onChange={(e) => {
                          const chosen = filteredServices.find((s) => s.service_name === e.target.value);
                          if (chosen) applyServiceCatalogSelection(chosen);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-border bg-muted/50 text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary max-w-full sm:max-w-[290px]"
                      >
                        <option value="">{t('quickCatalogSelect')}</option>
                        {filteredServices.map((s) => (
                          <option key={s.id} value={s.service_name}>
                            [{formatCategoryBadge(s.category)}] {getLocalizedServiceName(s, locale)}
                            {s.preset_parts && s.preset_parts.length > 0 ? ` (${s.preset_parts.length})` : ''}
                          </option>
                        ))}
                      </select>
                    );
                  })()}
                </div>

                {/* 雙欄獨立輸入：工單標題 + 主要項目（皆支援點選建議自動帶入與手動調整鍵入） */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="space-y-1 sm:col-span-7 relative">
                    <label className="text-xs font-semibold text-muted-foreground">
                      {t('workOrderTitleField')}
                    </label>
                    <input
                      type="text"
                      required
                      value={newTitle}
                      onFocus={() => setTitleFocused(true)}
                      onBlur={() => setTimeout(() => setTitleFocused(false), 160)}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder={t('titlePlaceholder')}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                    {titleFocused && (() => {
                      const formVehicle = vehicles.find((v) => v.vehicle_id === newVehicleId);
                      const formVehicleType = normalizeVehicleType(formVehicle?.vehicle_type, formVehicle?.fuel_type);
                      const q = newTitle.trim().toLowerCase();
                      const matches = serviceCatalog
                        .filter((s) => matchesCatalogVehicleScope(s.vehicle_type, formVehicleType))
                        .filter(
                          (s) =>
                            !q ||
                            s.service_name.toLowerCase().includes(q) ||
                            (s.service_name_en || '').toLowerCase().includes(q) ||
                            (s.category || '').toLowerCase().includes(q)
                        )
                        .slice(0, 8);
                      if (matches.length === 0) return null;
                      return (
                        <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl border border-border bg-card shadow-2xl overflow-hidden max-h-60 overflow-y-auto divide-y divide-border">
                          <div className="px-3 py-1.5 bg-muted/60 text-[11px] font-bold text-muted-foreground">
                            {t('suggestedTitlesHeader')}
                          </div>
                          {matches.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                applyServiceCatalogSelection(s);
                              }}
                              className="w-full px-3 py-2 text-left bg-card hover:bg-muted transition-colors flex items-center justify-between gap-2 text-xs cursor-pointer"
                            >
                              <span className="font-bold text-foreground truncate">
                                {getLocalizedServiceName(s, locale)}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-300 text-[11px] font-semibold shrink-0">
                                {formatCategoryBadge(s.category)}
                              </span>
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="space-y-1 sm:col-span-5">
                    <label className="text-xs font-semibold text-muted-foreground">
                      {t('mainCategoryField')}
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewCategory(val);
                        if (val !== '其他維修') {
                          setNewSuggestedCategory('');
                        }
                      }}
                      required
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-medium focus:ring-2 focus:ring-primary focus:outline-none"
                    >
                      {orderedServiceCategories.length === 0 && (
                        <option value="定期保養">{formatCategoryBadge('定期保養')}</option>
                      )}
                      {newCategory &&
                        !orderedServiceCategories.some((c) => c.category_name === newCategory) && (
                          <option value={newCategory}>{formatCategoryBadge(newCategory)}</option>
                        )}
                      {orderedServiceCategories.map((c) => (
                        <option key={c.id} value={c.category_name}>
                          {getLocalizedCategoryName(c, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {newCategory === '其他維修' && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-3 space-y-1.5 animate-in fade-in duration-150">
                    <label className="text-xs font-bold text-amber-700 dark:text-amber-300 block">
                      {t('suggestedCategoryField')}
                    </label>
                    <input
                      type="text"
                      value={newSuggestedCategory}
                      onChange={(e) => setNewSuggestedCategory(e.target.value)}
                      placeholder={t('suggestedCategoryPlaceholder')}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                    <p className="text-[11px] text-muted-foreground">{t('suggestedCategoryHint')}</p>
                  </div>
                )}

                {(() => {
                  const matchedSvc = serviceCatalog.find(
                    (s) => s.service_name.trim().toLowerCase() === newTitle.trim().toLowerCase()
                  );
                  if (!matchedSvc || !matchedSvc.preset_parts || matchedSvc.preset_parts.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
                      <span className="text-amber-700 dark:text-amber-300 font-semibold flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        {t('servicePresetPrompt', {
                          service: getLocalizedServiceName(matchedSvc, locale),
                          count: matchedSvc.preset_parts.length,
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const presetRows = matchedSvc.preset_parts!.map((pp) => {
                            const price = Number(pp.default_unit_price || 0);
                            const qty = Number(pp.default_quantity || 1) || 1;
                            const sub = price > 0 ? Math.round(price * qty * 100) / 100 : 0;
                            return createEmptyMaintenanceItem({
                              item_name: pp.part_name,
                              spec_detail: pp.default_spec || '',
                              lifespan_date: pp.default_lifespan_date || '',
                              lifespan_mileage:
                                pp.default_lifespan_mileage && Number(pp.default_lifespan_mileage) > 0
                                  ? String(pp.default_lifespan_mileage)
                                  : '',
                              unit_price: price > 0 ? String(price) : '',
                              quantity: String(qty),
                              subtotal: sub > 0 ? String(sub) : '',
                            });
                          });
                          const nonBlank = newItems.filter((it) => !isMaintenanceRowBlank(it));
                          handleItemsChange([...nonBlank, ...presetRows]);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 text-white font-bold hover:bg-amber-600 transition-colors cursor-pointer shrink-0"
                      >
                        {t('servicePresetApplyBtn')}
                      </button>
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs sm:text-sm font-bold text-muted-foreground">{t('totalAmountInput', { symbol: currencySymbol })}</label>
                  <input
                    type="number"
                    step="any"
                    value={newAmount}
                    onChange={(e) => {
                      setNewAmount(e.target.value);
                      setAmountManuallyEdited(e.target.value !== '');
                    }}
                    placeholder={t('totalAmountPlaceholder')}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-mono focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-muted-foreground">{t('paymentMethod')}</label>
                  <select
                    value={newPaymentMethod}
                    onChange={(e) => setNewPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    <option value="現金">{t('paymentMethods.現金')}</option>
                    <option value="信用卡">{t('paymentMethods.信用卡')}</option>
                    <option value="轉帳">{t('paymentMethods.轉帳')}</option>
                    <option value="行動支付">{t('paymentMethods.行動支付')}</option>
                    <option value="其他">{t('paymentMethods.其他')}</option>
                  </select>
                </div>
              </div>

              {/* 批次填寫多筆零件細項 */}
              {(() => {
                const formVehicle = vehicles.find((v) => v.vehicle_id === newVehicleId);
                const formVehicleType = normalizeVehicleType(formVehicle?.vehicle_type, formVehicle?.fuel_type);
                const filteredParts = partCatalog.filter((p) =>
                  matchesCatalogVehicleScope(p.vehicle_type, formVehicleType)
                );
                const matchedServicePreset =
                  serviceCatalog.find(
                    (s) => s.service_name.trim().toLowerCase() === newTitle.trim().toLowerCase()
                  ) || null;
                return (
                  <MaintenanceItemsEditor
                    items={newItems}
                    onChange={handleItemsChange}
                    currency={currency}
                    partCatalog={filteredParts}
                    vehicleType={formVehicleType}
                    locale={locale}
                    selectedServicePreset={matchedServicePreset}
                    loading={loadingEditItems}
                    onApplyTotal={(sum) => {
                      setNewAmount(String(sum));
                      setAmountManuallyEdited(true);
                    }}
                  />
                );
              })()}

              <div className="space-y-1">
                <label className="text-xs sm:text-sm font-bold text-muted-foreground">{t('notes')}</label>
                <textarea
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  rows={2}
                  placeholder={t('notesPlaceholder')}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              {editingRecord ? (
                <div className="pt-2 border-t border-border">
                  <AttachmentManager
                    type="maintenance"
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

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  {tCommon('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-md shadow-primary/20 cursor-pointer disabled:opacity-50"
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
              {t('deleteModalBody', { title: deletingRecord.title, date: deletingRecord.record_date })}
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
    </div>
  );
}

