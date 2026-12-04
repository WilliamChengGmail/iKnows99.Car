'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  Wrench,
  Package,
  Plus,
  Search,
  Pencil,
  Trash2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  X,
  AlertCircle,
  DownloadCloud,
} from 'lucide-react';
import {
  SERVICE_CATEGORIES,
  PART_CATEGORIES,
  type ServiceCatalogItem,
  type PartCatalogItem,
} from '@/lib/catalog-helpers';
import { CATALOG_VEHICLE_SCOPES } from '@/lib/vehicle-types';

const KNOWN_CATALOG_CATEGORIES = new Set<string>([...SERVICE_CATEGORIES, ...PART_CATEGORIES]);
const KNOWN_VEHICLE_SCOPES = new Set<string>([...CATALOG_VEHICLE_SCOPES]);

export default function CatalogManager({ mode }: { mode: 'services' | 'parts' }) {
  const t = useTranslations('admin.catalog');
  const tCommon = useTranslations('common');
  const [services, setServices] = useState<ServiceCatalogItem[]>([]);
  const [parts, setParts] = useState<PartCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedVehicleScope, setSelectedVehicleScope] = useState('all');

  // 新增 / 編輯 Modal 狀態
  const [showModal, setShowModal] = useState(false);
  const [editingService, setEditingService] = useState<ServiceCatalogItem | null>(null);
  const [editingPart, setEditingPart] = useState<PartCatalogItem | null>(null);

  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formVehicleType, setFormVehicleType] = useState('all');
  const [formNotesOrSpec, setFormNotesOrSpec] = useState('');
  const [formLifespanDate, setFormLifespanDate] = useState('');
  const [formLifespanMileage, setFormLifespanMileage] = useState('');
  const [formUnitPrice, setFormUnitPrice] = useState('');
  const [formSortOrder, setFormSortOrder] = useState('100');
  const [formActive, setFormActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // 刪除確認
  const [deletingTarget, setDeletingTarget] = useState<{
    id: number;
    kind: 'service' | 'part';
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchCatalog = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const res = await fetch('/api/admin/catalog');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('loadError'));
      setServices(data.services || []);
      setParts(data.parts || []);
    } catch (err: any) {
      setErrorMsg(err.message || tCommon('loadFailed'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalog();
  }, []);

  useEffect(() => {
    setSearchTerm('');
    setSelectedCategory('all');
    setSelectedVehicleScope('all');
  }, [mode]);

  const handleSyncFromHistory = async () => {
    setSyncing(true);
    setFeedback('');
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync_from_history' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('syncError'));
      setFeedback(data.message || t('syncSuccess'));
      await fetchCatalog();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSyncing(false);
    }
  };

  const openCreateModal = () => {
    setEditingService(null);
    setEditingPart(null);
    setFormName('');
    setFormCategory(mode === 'services' ? SERVICE_CATEGORIES[0] : PART_CATEGORIES[0]);
    setFormVehicleType('all');
    setFormNotesOrSpec('');
    setFormLifespanDate('');
    setFormLifespanMileage('');
    setFormUnitPrice('');
    setFormSortOrder('50');
    setFormActive(true);
    setModalError('');
    setShowModal(true);
  };

  const openEditServiceModal = (item: ServiceCatalogItem) => {
    setEditingService(item);
    setEditingPart(null);
    setFormName(item.service_name);
    setFormCategory(item.category || SERVICE_CATEGORIES[0]);
    setFormVehicleType(item.vehicle_type || 'all');
    setFormNotesOrSpec(item.default_notes || '');
    setFormSortOrder(String(item.sort_order ?? 100));
    setFormActive(Number(item.is_active) === 1);
    setModalError('');
    setShowModal(true);
  };

  const openEditPartModal = (item: PartCatalogItem) => {
    setEditingPart(item);
    setEditingService(null);
    setFormName(item.part_name);
    setFormCategory(item.category || PART_CATEGORIES[0]);
    setFormVehicleType(item.vehicle_type || 'all');
    setFormNotesOrSpec(item.default_spec || '');
    setFormLifespanDate(item.default_lifespan_date || '');
    setFormLifespanMileage(item.default_lifespan_mileage ? String(item.default_lifespan_mileage) : '');
    setFormUnitPrice(item.default_unit_price ? String(item.default_unit_price) : '');
    setFormSortOrder(String(item.sort_order ?? 100));
    setFormActive(Number(item.is_active) === 1);
    setModalError('');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    setSubmitting(true);

    try {
      const isService = mode === 'services';
      const isEdit = isService ? !!editingService : !!editingPart;
      const editId = isService ? editingService?.id : editingPart?.id;

      const endpoint = isEdit ? `/api/admin/catalog/${editId}` : '/api/admin/catalog';
      const method = isEdit ? 'PUT' : 'POST';

      const payload = isService
        ? {
            kind: 'service',
            service_name: formName,
            category: formCategory,
            vehicle_type: formVehicleType,
            default_notes: formNotesOrSpec,
            sort_order: Number(formSortOrder) || 100,
            is_active: formActive ? 1 : 0,
          }
        : {
            kind: 'part',
            part_name: formName,
            category: formCategory,
            vehicle_type: formVehicleType,
            default_spec: formNotesOrSpec,
            default_lifespan_date: formLifespanDate,
            default_lifespan_mileage: formLifespanMileage ? Number(formLifespanMileage) : 0,
            default_unit_price: formUnitPrice ? Number(formUnitPrice) : 0,
            sort_order: Number(formSortOrder) || 100,
            is_active: formActive ? 1 : 0,
          };

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('saveFailed'));

      setShowModal(false);
      setFeedback(data.message || t('saveSuccess'));
      await fetchCatalog();
    } catch (err: any) {
      setModalError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (kind: 'service' | 'part', id: number, currentActive: number) => {
    try {
      const res = await fetch(`/api/admin/catalog/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, is_active: currentActive === 1 ? 0 : 1 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('toggleError'));
      await fetchCatalog();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/admin/catalog/${deletingTarget.id}?kind=${encodeURIComponent(deletingTarget.kind)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('deleteFailed'));
      setDeletingTarget(null);
      setFeedback(t('removedMessage', { name: deletingTarget.name }));
      await fetchCatalog();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const categories = mode === 'services' ? SERVICE_CATEGORIES : PART_CATEGORIES;
  const formatCategoryLabel = (cat?: string | null) => {
    if (!cat) return '';
    return KNOWN_CATALOG_CATEGORIES.has(cat) ? t(`categories.${cat}` as any) : cat;
  };
  const formatVehicleScopeLabel = (scope?: string | null) => {
    const val = scope || 'all';
    return KNOWN_VEHICLE_SCOPES.has(val) ? t(`vehicleScopes.${val}` as any) : val;
  };

  const filteredServices = services.filter((s) => {
    if (selectedCategory !== 'all' && s.category !== selectedCategory) return false;
    if (selectedVehicleScope !== 'all' && (s.vehicle_type || 'all') !== selectedVehicleScope) return false;
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      s.service_name.toLowerCase().includes(term) ||
      (s.category || '').toLowerCase().includes(term) ||
      (s.default_notes || '').toLowerCase().includes(term)
    );
  });

  const filteredParts = parts.filter((p) => {
    if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
    if (selectedVehicleScope !== 'all' && (p.vehicle_type || 'all') !== selectedVehicleScope) return false;
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      p.part_name.toLowerCase().includes(term) ||
      (p.category || '').toLowerCase().includes(term) ||
      (p.default_spec || '').toLowerCase().includes(term)
    );
  });

  const activeCount =
    mode === 'services'
      ? services.filter((s) => Number(s.is_active) === 1).length
      : parts.filter((p) => Number(p.is_active) === 1).length;
  const totalCount = mode === 'services' ? services.length : parts.length;

  return (
    <div className="space-y-6">
      {/* 統計與操作工具列 */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            {mode === 'services' ? <Wrench className="h-5 w-5" /> : <Package className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">
              {mode === 'services' ? t('serviceTitle') : t('partTitle')}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {t('statsDesc', { total: totalCount, active: activeCount })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchCatalog}
            title={tCommon('refresh')}
            className="p-2.5 rounded-xl border border-border bg-background hover:bg-muted text-muted-foreground transition-colors cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncFromHistory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            <DownloadCloud className="h-4 w-4 text-primary" />
            {syncing ? t('syncingBtn') : t('syncBtn')}
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs sm:text-sm font-bold shadow-md shadow-primary/20 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {mode === 'services' ? t('addService') : t('addPart')}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback('')} className="hover:opacity-70 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-xs sm:text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 分類篩選與搜尋 */}
      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={
                  mode === 'services' ? t('searchServicePlaceholder') : t('searchPartPlaceholder')
                }
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div className="text-xs sm:text-sm text-muted-foreground">
              {tCommon('resultsCount', { count: mode === 'services' ? filteredServices.length : filteredParts.length })}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1 rounded-full text-xs font-bold border shrink-0 transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground border-border hover:bg-muted'
              }`}
            >
              {t('allCategories')}
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-bold border shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background text-muted-foreground border-border hover:bg-muted'
                }`}
              >
                {formatCategoryLabel(cat)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedVehicleScope('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 transition-colors cursor-pointer ${
                selectedVehicleScope === 'all'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40'
                  : 'bg-background text-muted-foreground border-border hover:bg-muted'
              }`}
            >
              {t('allVehicleTypes')}
            </button>
            {CATALOG_VEHICLE_SCOPES.filter((sc) => sc !== 'all').map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setSelectedVehicleScope(sc)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 transition-colors cursor-pointer ${
                  selectedVehicleScope === sc
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40'
                    : 'bg-background text-muted-foreground border-border hover:bg-muted'
                }`}
              >
                {formatVehicleScopeLabel(sc)}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-muted-foreground text-sm">{t('loading')}</div>
        ) : mode === 'services' ? (
          filteredServices.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground text-sm">
              {t('emptyServices')}
            </div>
          ) : (
            <>
              {/* 行動端卡片清單 (< 768px) */}
              <div className="md:hidden divide-y divide-border">
                {filteredServices.map((s) => (
                  <div key={s.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-base font-bold text-foreground">{s.service_name}</div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/20">
                            {formatCategoryLabel(s.category)}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            {formatVehicleScopeLabel(s.vehicle_type)}
                          </span>
                          <span className="text-xs text-muted-foreground">{t('usageCount', { count: s.usage_count || 0 })}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleActive('service', s.id, Number(s.is_active))}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 cursor-pointer ${
                          Number(s.is_active) === 1
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                            : 'bg-muted text-muted-foreground border-border'
                        }`}
                      >
                        {Number(s.is_active) === 1 ? t('activeLabel') : t('disabledLabel')}
                      </button>
                    </div>
                    {s.default_notes && (
                      <p className="text-xs text-muted-foreground">{s.default_notes}</p>
                    )}
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openEditServiceModal(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-xs font-semibold cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" /> {tCommon('edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTarget({ id: s.id, kind: 'service', name: s.service_name })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-destructive/30 text-destructive text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> {tCommon('delete')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm sm:text-[15px]">
                <thead className="bg-muted/50 border-b border-border text-xs sm:text-sm uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3.5 font-bold">{t('colSort')}</th>
                    <th className="px-4 py-3.5 font-bold">{t('colServiceName')}</th>
                    <th className="px-4 py-3.5 font-bold">{t('colCategory')}</th>
                    <th className="px-4 py-3.5 font-bold">{t('colVehicleType')}</th>
                    <th className="px-4 py-3.5 font-bold">{t('colDefaultNotes')}</th>
                    <th className="px-4 py-3.5 font-bold text-center">{t('colUsage')}</th>
                    <th className="px-4 py-3.5 font-bold text-center">{t('colActiveStatus')}</th>
                    <th className="px-4 py-3.5 font-bold text-right">{tCommon('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredServices.map((s) => (
                    <tr key={s.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3.5 font-mono text-xs sm:text-sm text-muted-foreground">
                        {s.sort_order}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-foreground">{s.service_name}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/20">
                          {formatCategoryLabel(s.category)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          {formatVehicleScopeLabel(s.vehicle_type)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs sm:text-sm text-muted-foreground max-w-xs truncate">
                        {s.default_notes || '--'}
                      </td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs sm:text-sm text-muted-foreground">
                        {t('usageCell', { count: s.usage_count || 0 })}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleActive('service', s.id, Number(s.is_active))}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                            Number(s.is_active) === 1
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                              : 'bg-muted text-muted-foreground border-border'
                          }`}
                        >
                          {Number(s.is_active) === 1 ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" /> {t('activeLabel')}
                            </>
                          ) : (
                            <>
                              <XCircle className="h-3.5 w-3.5" /> {t('disabledLabel')}
                            </>
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            title={tCommon('edit')}
                            onClick={() => openEditServiceModal(s)}
                            className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title={tCommon('delete')}
                            onClick={() =>
                              setDeletingTarget({ id: s.id, kind: 'service', name: s.service_name })
                            }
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
          )
        ) : filteredParts.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm">
            {t('emptyParts')}
          </div>
        ) : (
          <>
            {/* 行動端零件卡片清單 (< 768px) */}
            <div className="md:hidden divide-y divide-border">
              {filteredParts.map((p) => (
                <div key={p.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-base font-bold text-foreground">{p.part_name}</div>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/20">
                          {formatCategoryLabel(p.category)}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          {formatVehicleScopeLabel(p.vehicle_type)}
                        </span>
                        <span className="text-xs text-muted-foreground">{t('usageCount', { count: p.usage_count || 0 })}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleActive('part', p.id, Number(p.is_active))}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 cursor-pointer ${
                        Number(p.is_active) === 1
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : 'bg-muted text-muted-foreground border-border'
                      }`}
                    >
                      {Number(p.is_active) === 1 ? t('activeLabel') : t('disabledLabel')}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-xs bg-muted/25 rounded-xl p-2.5">
                    <div className="col-span-2 truncate text-muted-foreground">
                      {t('specPrefix')}<span className="text-foreground">{p.default_spec || '--'}</span>
                    </div>
                    <div>
                      {t('lifespanPrefix')}<span className="text-foreground">{p.default_lifespan_date || '--'}</span>
                    </div>
                    <div>
                      {t('mileagePrefix')}<span className="font-mono text-foreground">{p.default_lifespan_mileage > 0 ? `${Number(p.default_lifespan_mileage).toLocaleString()} km` : '--'}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-mono font-bold text-emerald-500">
                      {p.default_unit_price > 0 ? `${t('refPricePrefix')}${Number(p.default_unit_price).toLocaleString()}` : ''}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEditPartModal(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-xs font-semibold cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" /> {tCommon('edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTarget({ id: p.id, kind: 'part', name: p.part_name })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-destructive/30 text-destructive text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> {tCommon('delete')}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-[15px]">
              <thead className="bg-muted/50 border-b border-border text-xs sm:text-sm uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3.5 font-bold">{t('colSort')}</th>
                  <th className="px-4 py-3.5 font-bold">{t('colPartName')}</th>
                  <th className="px-4 py-3.5 font-bold">{t('colCategory')}</th>
                  <th className="px-4 py-3.5 font-bold">{t('colVehicleType')}</th>
                  <th className="px-4 py-3.5 font-bold">{t('colDefaultSpec')}</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">{t('colLifespanDate')}</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">{t('colLifespanMileage')}</th>
                  <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">{t('colRefPrice')}</th>
                  <th className="px-4 py-3.5 font-bold text-center whitespace-nowrap">{t('colUsage')}</th>
                  <th className="px-4 py-3.5 font-bold text-center">{t('colStatus')}</th>
                  <th className="px-4 py-3.5 font-bold text-right">{tCommon('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredParts.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3.5 font-mono text-xs sm:text-sm text-muted-foreground">
                      {p.sort_order}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-foreground">{p.part_name}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/20">
                        {formatCategoryLabel(p.category)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        {formatVehicleScopeLabel(p.vehicle_type)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs sm:text-sm text-muted-foreground max-w-[200px] truncate">
                      {p.default_spec || '--'}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs sm:text-sm text-muted-foreground">
                      {p.default_lifespan_date || '--'}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs sm:text-sm text-foreground">
                      {p.default_lifespan_mileage > 0
                        ? `${Number(p.default_lifespan_mileage).toLocaleString()} km`
                        : '--'}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-right font-mono text-xs sm:text-sm text-emerald-500 font-semibold">
                      {p.default_unit_price > 0 ? `$${Number(p.default_unit_price).toLocaleString()}` : '--'}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-center font-mono text-xs sm:text-sm text-muted-foreground">
                      {t('usageCell', { count: p.usage_count || 0 })}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive('part', p.id, Number(p.is_active))}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                          Number(p.is_active) === 1
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                            : 'bg-muted text-muted-foreground border-border'
                        }`}
                      >
                        {Number(p.is_active) === 1 ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" /> {t('activeLabel')}
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5" /> {t('disabledLabel')}
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title={tCommon('edit')}
                          onClick={() => openEditPartModal(p)}
                          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title={tCommon('delete')}
                          onClick={() =>
                            setDeletingTarget({ id: p.id, kind: 'part', name: p.part_name })
                          }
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

      {/* 新增 / 編輯 Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-lg font-bold text-foreground">
                {mode === 'services'
                  ? editingService
                    ? t('editServiceModal')
                    : t('createServiceModal')
                  : editingPart
                  ? t('editPartModal')
                  : t('createPartModal')}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-muted-foreground hover:bg-muted p-1.5 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-xs sm:text-sm flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground">
                  {mode === 'services' ? t('fieldServiceName') : t('fieldPartName')}
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={mode === 'services' ? t('placeholderServiceName') : t('placeholderPartName')}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">{t('fieldCategory')}</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatCategoryLabel(cat)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">{t('fieldVehicleType')}</label>
                  <select
                    value={formVehicleType}
                    onChange={(e) => setFormVehicleType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {CATALOG_VEHICLE_SCOPES.map((sc) => (
                      <option key={sc} value={sc}>
                        {formatVehicleScopeLabel(sc)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">{t('fieldSortOrder')}</label>
                  <input
                    type="number"
                    value={formSortOrder}
                    onChange={(e) => setFormSortOrder(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground font-mono focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              {mode === 'services' ? (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">{t('fieldDefaultNotes')}</label>
                  <textarea
                    rows={3}
                    value={formNotesOrSpec}
                    onChange={(e) => setFormNotesOrSpec(e.target.value)}
                    placeholder={t('placeholderDefaultNotes')}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              ) : (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">{t('fieldDefaultSpec')}</label>
                    <input
                      type="text"
                      value={formNotesOrSpec}
                      onChange={(e) => setFormNotesOrSpec(e.target.value)}
                      placeholder={t('placeholderDefaultSpec')}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-muted-foreground">{t('fieldDefaultLifespanDate')}</label>
                      <input
                        type="text"
                        value={formLifespanDate}
                        onChange={(e) => setFormLifespanDate(e.target.value)}
                        placeholder={t('placeholderDefaultLifespanDate')}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-muted-foreground">{t('fieldDefaultLifespanMileage')}</label>
                      <input
                        type="number"
                        min="0"
                        value={formLifespanMileage}
                        onChange={(e) => setFormLifespanMileage(e.target.value)}
                        placeholder="10000"
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground font-mono focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-muted-foreground">{t('fieldRefUnitPrice')}</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={formUnitPrice}
                        onChange={(e) => setFormUnitPrice(e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground font-mono focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>
                </>
              )}

              <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                {t('enableCheckbox')}
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-border text-xs sm:text-sm font-bold text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  {tCommon('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold shadow-md cursor-pointer disabled:opacity-50"
                >
                  {submitting ? tCommon('saving') : t('submitSave')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 刪除確認 Modal */}
      {deletingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-foreground">{t('deleteConfirmTitle')}</h3>
            <p className="text-sm text-muted-foreground">
              {t('deleteConfirmBody', { name: deletingTarget.name })}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingTarget(null)}
                className="px-4 py-2 rounded-xl border border-border text-xs sm:text-sm font-bold hover:bg-muted cursor-pointer"
              >
                {tCommon('cancel')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl bg-destructive text-destructive-foreground text-xs sm:text-sm font-bold hover:bg-destructive/90 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? tCommon('deleting') : t('deleteConfirmBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
