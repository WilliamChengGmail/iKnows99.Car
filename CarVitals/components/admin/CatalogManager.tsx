'use client';

import { useState, useEffect, useMemo } from 'react';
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
  Copy,
  GitMerge,
  Download,
  Upload,
  Layers,
} from 'lucide-react';
import {
  SERVICE_CATEGORIES,
  PART_CATEGORIES,
  type ServiceCatalogItem,
  type PartCatalogItem,
  type ServiceCategoryItem,
  type CategorySuggestionItem,
} from '@/lib/catalog-helpers';
import { CATALOG_VEHICLE_SCOPES } from '@/lib/vehicle-types';
import CatalogMergeModal, { type MergeCandidate } from './CatalogMergeModal';
import CatalogImportModal, { exportCatalogFile } from './CatalogImportExportModal';
import ServiceCategoriesPanel from './ServiceCategoriesPanel';

const KNOWN_CATALOG_CATEGORIES = new Set<string>([...SERVICE_CATEGORIES, ...PART_CATEGORIES]);
const KNOWN_VEHICLE_SCOPES = new Set<string>([...CATALOG_VEHICLE_SCOPES]);

type QualityFilter = 'all' | 'used' | 'missingPrice' | 'missingLifespan' | 'inactive';
type SortMode = 'sortOrder' | 'usageDesc' | 'priceDesc';

interface EditablePresetPart {
  part_id: number;
  part_name: string;
  default_quantity: number;
}

export default function CatalogManager({ mode }: { mode: 'services' | 'parts' | 'categories' }) {
  const t = useTranslations('admin.catalog');
  const tCommon = useTranslations('common');
  const [services, setServices] = useState<ServiceCatalogItem[]>([]);
  const [parts, setParts] = useState<PartCatalogItem[]>([]);
  const [serviceCategories, setServiceCategories] = useState<ServiceCategoryItem[]>([]);
  const [categorySuggestions, setCategorySuggestions] = useState<CategorySuggestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // 篩選、排序與批次勾選狀態
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedVehicleScope, setSelectedVehicleScope] = useState('all');
  const [qualityFilter, setQualityFilter] = useState<QualityFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('sortOrder');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // 輔助 Modal 狀態
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  // 新增 / 編輯 Modal 狀態
  const [showModal, setShowModal] = useState(false);
  const [editingService, setEditingService] = useState<ServiceCatalogItem | null>(null);
  const [editingPart, setEditingPart] = useState<PartCatalogItem | null>(null);

  const [formName, setFormName] = useState('');
  const [formNameEn, setFormNameEn] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formVehicleType, setFormVehicleType] = useState('all');
  const [formNotesOrSpec, setFormNotesOrSpec] = useState('');
  const [formNotesOrSpecEn, setFormNotesOrSpecEn] = useState('');
  const [formLifespanDate, setFormLifespanDate] = useState('');
  const [formLifespanMileage, setFormLifespanMileage] = useState('');
  const [formUnitPrice, setFormUnitPrice] = useState('');
  const [formSortOrder, setFormSortOrder] = useState('100');
  const [formActive, setFormActive] = useState(true);
  const [formPresetParts, setFormPresetParts] = useState<EditablePresetPart[]>([]);
  const [presetPartToAdd, setPresetPartToAdd] = useState('');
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
      setServiceCategories(data.categories || []);
      setCategorySuggestions(data.categorySuggestions || []);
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
    setQualityFilter('all');
    setSortMode('sortOrder');
    setSelectedIds([]);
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

  const handleInlineUpdate = async (
    kind: 'service' | 'part',
    id: number,
    fields: Record<string, any>
  ) => {
    try {
      setErrorMsg('');
      const res = await fetch(`/api/admin/catalog/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, ...fields }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('saveFailed'));
      setFeedback(t('inlineUpdated'));
      if (kind === 'service') {
        setServices((prev) => prev.map((s) => (s.id === id ? { ...s, ...fields } : s)));
      } else {
        setParts((prev) => prev.map((p) => (p.id === id ? { ...p, ...fields } : p)));
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleBulkUpdate = async (updates: {
    vehicle_type?: string;
    category?: string;
    is_active?: number;
  }) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulk_update',
          kind: mode === 'services' ? 'service' : 'part',
          ids: selectedIds,
          updates,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('saveFailed'));
      setFeedback(data.message || t('saveSuccess'));
      setSelectedIds([]);
      await fetchCatalog();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const openCreateModal = () => {
    setEditingService(null);
    setEditingPart(null);
    setFormName('');
    setFormNameEn('');
    setFormCategory(mode === 'services' ? SERVICE_CATEGORIES[0] : PART_CATEGORIES[0]);
    setFormVehicleType('all');
    setFormNotesOrSpec('');
    setFormNotesOrSpecEn('');
    setFormLifespanDate('');
    setFormLifespanMileage('');
    setFormUnitPrice('');
    setFormSortOrder('50');
    setFormActive(true);
    setFormPresetParts([]);
    setPresetPartToAdd('');
    setModalError('');
    setShowModal(true);
  };

  const openEditServiceModal = (item: ServiceCatalogItem, asClone = false) => {
    setEditingService(asClone ? null : item);
    setEditingPart(null);
    setFormName(asClone ? `${item.service_name} (${t('copySuffix')})` : item.service_name);
    setFormNameEn(item.service_name_en || '');
    setFormCategory(item.category || SERVICE_CATEGORIES[0]);
    setFormVehicleType(item.vehicle_type || 'all');
    setFormNotesOrSpec(item.default_notes || '');
    setFormNotesOrSpecEn(item.default_notes_en || '');
    setFormSortOrder(String(item.sort_order ?? 100));
    setFormActive(Number(item.is_active) === 1);
    setFormPresetParts(
      (item.preset_parts || []).map((pp) => ({
        part_id: pp.part_id,
        part_name: pp.part_name,
        default_quantity: pp.default_quantity || 1,
      }))
    );
    setPresetPartToAdd('');
    setModalError('');
    setShowModal(true);
  };

  const openEditPartModal = (item: PartCatalogItem, asClone = false) => {
    setEditingPart(asClone ? null : item);
    setEditingService(null);
    setFormName(asClone ? `${item.part_name} (${t('copySuffix')})` : item.part_name);
    setFormNameEn(item.part_name_en || '');
    setFormCategory(item.category || PART_CATEGORIES[0]);
    setFormVehicleType(item.vehicle_type || 'all');
    setFormNotesOrSpec(item.default_spec || '');
    setFormNotesOrSpecEn(item.default_spec_en || '');
    setFormLifespanDate(item.default_lifespan_date || '');
    setFormLifespanMileage(item.default_lifespan_mileage ? String(item.default_lifespan_mileage) : '');
    setFormUnitPrice(item.default_unit_price ? String(item.default_unit_price) : '');
    setFormSortOrder(String(item.sort_order ?? 100));
    setFormActive(Number(item.is_active) === 1);
    setModalError('');
    setShowModal(true);
  };

  const handleAddPresetPart = (partIdStr: string) => {
    const partId = Number(partIdStr);
    if (!partId || formPresetParts.some((pp) => pp.part_id === partId)) return;
    const partObj = parts.find((p) => p.id === partId);
    if (!partObj) return;
    setFormPresetParts((prev) => [
      ...prev,
      { part_id: partId, part_name: partObj.part_name, default_quantity: 1 },
    ]);
    setPresetPartToAdd('');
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
            service_name_en: formNameEn,
            category: formCategory,
            vehicle_type: formVehicleType,
            default_notes: formNotesOrSpec,
            default_notes_en: formNotesOrSpecEn,
            sort_order: Number(formSortOrder) || 100,
            is_active: formActive ? 1 : 0,
            preset_parts: formPresetParts.map((pp, idx) => ({
              part_id: pp.part_id,
              default_quantity: Number(pp.default_quantity) || 1,
              sort_order: (idx + 1) * 10,
            })),
          }
        : {
            kind: 'part',
            part_name: formName,
            part_name_en: formNameEn,
            category: formCategory,
            vehicle_type: formVehicleType,
            default_spec: formNotesOrSpec,
            default_spec_en: formNotesOrSpecEn,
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
      const nextActive = currentActive === 1 ? 0 : 1;
      const res = await fetch(`/api/admin/catalog/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, is_active: nextActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('toggleError'));
      if (kind === 'service') {
        setServices((prev) => prev.map((s) => (s.id === id ? { ...s, is_active: nextActive } : s)));
      } else {
        setParts((prev) => prev.map((p) => (p.id === id ? { ...p, is_active: nextActive } : p)));
      }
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

  const activeDbServiceCategoryNames = useMemo(() => {
    const active = serviceCategories
      .filter((c) => Number(c.is_active) === 1)
      .map((c) => c.category_name);
    return active.length > 0 ? active : [...SERVICE_CATEGORIES];
  }, [serviceCategories]);

  const categories = mode === 'services' ? activeDbServiceCategoryNames : [...PART_CATEGORIES];
  const formatCategoryLabel = (cat?: string | null) => {
    if (!cat) return '';
    return KNOWN_CATALOG_CATEGORIES.has(cat) ? t(`categories.${cat}` as any) : cat;
  };
  const formatVehicleScopeLabel = (scope?: string | null) => {
    const val = scope || 'all';
    return KNOWN_VEHICLE_SCOPES.has(val) ? t(`vehicleScopes.${val}` as any) : val;
  };

  const filteredServices = useMemo(() => {
    const list = services.filter((s) => {
      if (selectedCategory !== 'all' && s.category !== selectedCategory) return false;
      if (selectedVehicleScope !== 'all' && (s.vehicle_type || 'all') !== selectedVehicleScope) return false;
      if (qualityFilter === 'used' && Number(s.usage_count || 0) <= 0) return false;
      if (qualityFilter === 'inactive' && Number(s.is_active) === 1) return false;
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        s.service_name.toLowerCase().includes(term) ||
        (s.service_name_en || '').toLowerCase().includes(term) ||
        (s.category || '').toLowerCase().includes(term) ||
        (s.default_notes || '').toLowerCase().includes(term)
      );
    });

    if (sortMode === 'usageDesc') {
      return [...list].sort((a, b) => Number(b.usage_count || 0) - Number(a.usage_count || 0));
    }
    return [...list].sort((a, b) => Number(a.sort_order ?? 100) - Number(b.sort_order ?? 100));
  }, [services, selectedCategory, selectedVehicleScope, qualityFilter, sortMode, searchTerm]);

  const filteredParts = useMemo(() => {
    const list = parts.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (selectedVehicleScope !== 'all' && (p.vehicle_type || 'all') !== selectedVehicleScope) return false;
      if (qualityFilter === 'used' && Number(p.usage_count || 0) <= 0) return false;
      if (qualityFilter === 'missingPrice' && Number(p.default_unit_price || 0) > 0) return false;
      if (
        qualityFilter === 'missingLifespan' &&
        (Boolean(p.default_lifespan_date) || Number(p.default_lifespan_mileage || 0) > 0)
      ) {
        return false;
      }
      if (qualityFilter === 'inactive' && Number(p.is_active) === 1) return false;
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        p.part_name.toLowerCase().includes(term) ||
        (p.part_name_en || '').toLowerCase().includes(term) ||
        (p.category || '').toLowerCase().includes(term) ||
        (p.default_spec || '').toLowerCase().includes(term)
      );
    });

    if (sortMode === 'usageDesc') {
      return [...list].sort((a, b) => Number(b.usage_count || 0) - Number(a.usage_count || 0));
    }
    if (sortMode === 'priceDesc') {
      return [...list].sort((a, b) => Number(b.default_unit_price || 0) - Number(a.default_unit_price || 0));
    }
    return [...list].sort((a, b) => Number(a.sort_order ?? 100) - Number(b.sort_order ?? 100));
  }, [parts, selectedCategory, selectedVehicleScope, qualityFilter, sortMode, searchTerm]);

  const visibleIds = (mode === 'services' ? filteredServices : filteredParts).map((i) => i.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleSelectId = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const mergeCandidates: MergeCandidate[] = useMemo(() => {
    if (mode === 'services') {
      return services
        .filter((s) => selectedIds.includes(s.id))
        .map((s) => ({ id: s.id, name: s.service_name, usage_count: s.usage_count }));
    }
    return parts
      .filter((p) => selectedIds.includes(p.id))
      .map((p) => ({ id: p.id, name: p.part_name, usage_count: p.usage_count }));
  }, [mode, services, parts, selectedIds]);

  const activeCount =
    mode === 'services'
      ? services.filter((s) => Number(s.is_active) === 1).length
      : parts.filter((p) => Number(p.is_active) === 1).length;
  const totalCount = mode === 'services' ? services.length : parts.length;

  if (mode === 'categories') {
    return (
      <ServiceCategoriesPanel
        categories={serviceCategories}
        suggestions={categorySuggestions}
        loading={loading}
        onRefresh={fetchCatalog}
      />
    );
  }

  const catalogMode: 'services' | 'parts' = mode;

  return (
    <div className="space-y-5">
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
            onClick={() => exportCatalogFile('csv', catalogMode, filteredServices, filteredParts)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-bold transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-emerald-500" />
            {t('exportCsvBtn')}
          </button>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-bold transition-colors cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-blue-500" />
            {t('importBtn')}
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

      {/* 多選批次操作列 */}
      {selectedIds.length > 0 && (
        <div className="sticky top-2 z-20 rounded-2xl border border-primary/40 bg-primary/10 backdrop-blur-md p-3.5 shadow-lg flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-primary">
            <Layers className="h-4 w-4" />
            <span>{t('selectedCount', { count: selectedIds.length })}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              disabled={bulkBusy}
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleBulkUpdate({ vehicle_type: e.target.value });
                e.target.value = '';
              }}
              className="px-2.5 py-1.5 rounded-xl border border-border bg-card text-xs font-bold text-foreground cursor-pointer"
            >
              <option value="">{t('bulkVehiclePlaceholder')}</option>
              {CATALOG_VEHICLE_SCOPES.map((sc) => (
                <option key={sc} value={sc}>
                  {formatVehicleScopeLabel(sc)}
                </option>
              ))}
            </select>

            <select
              disabled={bulkBusy}
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleBulkUpdate({ category: e.target.value });
                e.target.value = '';
              }}
              className="px-2.5 py-1.5 rounded-xl border border-border bg-card text-xs font-bold text-foreground cursor-pointer"
            >
              <option value="">{t('bulkCategoryPlaceholder')}</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {formatCategoryLabel(cat)}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkUpdate({ is_active: 1 })}
              className="px-2.5 py-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-bold cursor-pointer"
            >
              {t('bulkEnableBtn')}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkUpdate({ is_active: 0 })}
              className="px-2.5 py-1.5 rounded-xl border border-border bg-card text-muted-foreground text-xs font-bold cursor-pointer"
            >
              {t('bulkDisableBtn')}
            </button>
            {selectedIds.length >= 2 && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setShowMergeModal(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <GitMerge className="h-3.5 w-3.5" />
                {t('bulkMergeBtn')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {t('bulkClearBtn')}
            </button>
          </div>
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

            <div className="flex flex-wrap items-center gap-2 justify-between sm:justify-end">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-muted-foreground font-semibold">{t('sortLabel')}</span>
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="px-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="sortOrder">{t('sortDefault')}</option>
                  <option value="usageDesc">{t('sortUsageDesc')}</option>
                  {mode === 'parts' && <option value="priceDesc">{t('sortPriceDesc')}</option>}
                </select>
              </div>
              <div className="text-xs sm:text-sm text-muted-foreground">
                {tCommon('resultsCount', { count: visibleIds.length })}
              </div>
            </div>
          </div>

          {/* 品質快速篩選膠囊 */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: t('qualityAll') },
                { key: 'used', label: t('qualityUsed') },
                ...(mode === 'parts'
                  ? [
                      { key: 'missingPrice' as const, label: t('qualityMissingPrice') },
                      { key: 'missingLifespan' as const, label: t('qualityMissingLifespan') },
                    ]
                  : []),
                { key: 'inactive', label: t('qualityInactive') },
              ] as Array<{ key: QualityFilter; label: string }>
            ).map((qf) => (
              <button
                key={qf.key}
                type="button"
                onClick={() => setQualityFilter(qf.key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  qualityFilter === qf.key
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/40'
                    : 'bg-background text-muted-foreground border-border hover:bg-muted'
                }`}
              >
                {qf.label}
              </button>
            ))}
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
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(s.id)}
                          onChange={() => toggleSelectId(s.id)}
                          className="mt-1 rounded border-border text-primary cursor-pointer"
                        />
                        <div>
                          <div className="text-base font-bold text-foreground">{s.service_name}</div>
                          {s.service_name_en && (
                            <div className="text-[11px] text-muted-foreground">{s.service_name_en}</div>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/20">
                              {formatCategoryLabel(s.category)}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              {formatVehicleScopeLabel(s.vehicle_type)}
                            </span>
                            {(s.preset_parts?.length || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/20">
                                {t('presetBadge', { count: s.preset_parts!.length })}
                              </span>
                            )}
                            <span className="text-xs text-muted-foreground">{t('usageCount', { count: s.usage_count || 0 })}</span>
                          </div>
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
                      <p className="text-xs text-muted-foreground pl-6">{s.default_notes}</p>
                    )}
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openEditServiceModal(s, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-xs font-semibold cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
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
                      <th className="px-3 py-3.5 w-10">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAllVisible}
                          className="rounded border-border text-primary cursor-pointer"
                        />
                      </th>
                      <th className="px-3 py-3.5 font-bold w-20">{t('colSort')}</th>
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
                        <td className="px-3 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s.id)}
                            onChange={() => toggleSelectId(s.id)}
                            className="rounded border-border text-primary cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <input
                            type="number"
                            defaultValue={s.sort_order}
                            key={`svc-sort-${s.id}-${s.sort_order}`}
                            onBlur={(e) => {
                              const next = Number(e.target.value) || 100;
                              if (next !== Number(s.sort_order)) {
                                handleInlineUpdate('service', s.id, { sort_order: next });
                              }
                            }}
                            className="w-16 px-2 py-1 rounded-lg border border-transparent hover:border-border focus:border-primary bg-transparent focus:bg-background font-mono text-xs text-muted-foreground focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-foreground flex items-center gap-2 flex-wrap">
                            <span>{s.service_name}</span>
                            {(s.preset_parts?.length || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/20">
                                {t('presetBadge', { count: s.preset_parts!.length })}
                              </span>
                            )}
                          </div>
                          {s.service_name_en && (
                            <div className="text-xs text-muted-foreground">{s.service_name_en}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/20">
                            {formatCategoryLabel(s.category)}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <select
                            value={s.vehicle_type || 'all'}
                            onChange={(e) =>
                              handleInlineUpdate('service', s.id, { vehicle_type: e.target.value })
                            }
                            className="px-2 py-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold focus:outline-none cursor-pointer"
                          >
                            {CATALOG_VEHICLE_SCOPES.map((sc) => (
                              <option key={sc} value={sc}>
                                {formatVehicleScopeLabel(sc)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-xs sm:text-sm text-muted-foreground max-w-xs truncate">
                          {s.default_notes || '--'}
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-xs sm:text-sm text-muted-foreground">
                          {t('usageCell', { count: s.usage_count || 0 })}
                        </td>
                        <td className="px-4 py-3 text-center">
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
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title={t('duplicateTooltip')}
                              onClick={() => openEditServiceModal(s, true)}
                              className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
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
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={() => toggleSelectId(p.id)}
                        className="mt-1 rounded border-border text-primary cursor-pointer"
                      />
                      <div>
                        <div className="text-base font-bold text-foreground">{p.part_name}</div>
                        {p.part_name_en && (
                          <div className="text-[11px] text-muted-foreground">{p.part_name_en}</div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/20">
                            {formatCategoryLabel(p.category)}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            {formatVehicleScopeLabel(p.vehicle_type)}
                          </span>
                          <span className="text-xs text-muted-foreground">{t('usageCount', { count: p.usage_count || 0 })}</span>
                        </div>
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
                        onClick={() => openEditPartModal(p, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-xs font-semibold cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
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
                    <th className="px-3 py-3.5 w-10">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        className="rounded border-border text-primary cursor-pointer"
                      />
                    </th>
                    <th className="px-3 py-3.5 font-bold w-20">{t('colSort')}</th>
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
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={() => toggleSelectId(p.id)}
                          className="rounded border-border text-primary cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="number"
                          defaultValue={p.sort_order}
                          key={`part-sort-${p.id}-${p.sort_order}`}
                          onBlur={(e) => {
                            const next = Number(e.target.value) || 100;
                            if (next !== Number(p.sort_order)) {
                              handleInlineUpdate('part', p.id, { sort_order: next });
                            }
                          }}
                          className="w-16 px-2 py-1 rounded-lg border border-transparent hover:border-border focus:border-primary bg-transparent focus:bg-background font-mono text-xs text-muted-foreground focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-foreground">{p.part_name}</div>
                        {p.part_name_en && (
                          <div className="text-xs text-muted-foreground">{p.part_name_en}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/20">
                          {formatCategoryLabel(p.category)}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <select
                          value={p.vehicle_type || 'all'}
                          onChange={(e) =>
                            handleInlineUpdate('part', p.id, { vehicle_type: e.target.value })
                          }
                          className="px-2 py-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold focus:outline-none cursor-pointer"
                        >
                          {CATALOG_VEHICLE_SCOPES.map((sc) => (
                            <option key={sc} value={sc}>
                              {formatVehicleScopeLabel(sc)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-xs sm:text-sm text-muted-foreground max-w-[180px] truncate">
                        {p.default_spec || '--'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs sm:text-sm text-muted-foreground">
                        {p.default_lifespan_date || '--'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <input
                          type="number"
                          min="0"
                          defaultValue={p.default_lifespan_mileage || ''}
                          key={`part-km-${p.id}-${p.default_lifespan_mileage}`}
                          placeholder="km"
                          onBlur={(e) => {
                            const next = Number(e.target.value) || 0;
                            if (next !== Number(p.default_lifespan_mileage || 0)) {
                              handleInlineUpdate('part', p.id, { default_lifespan_mileage: next });
                            }
                          }}
                          className="w-24 px-2 py-1 rounded-lg border border-transparent hover:border-border focus:border-primary bg-transparent focus:bg-background font-mono text-xs sm:text-sm text-foreground focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          defaultValue={p.default_unit_price || ''}
                          key={`part-price-${p.id}-${p.default_unit_price}`}
                          placeholder="$0"
                          onBlur={(e) => {
                            const next = Number(e.target.value) || 0;
                            if (next !== Number(p.default_unit_price || 0)) {
                              handleInlineUpdate('part', p.id, { default_unit_price: next });
                            }
                          }}
                          className="w-24 text-right px-2 py-1 rounded-lg border border-transparent hover:border-border focus:border-primary bg-transparent focus:bg-background font-mono text-xs sm:text-sm text-emerald-500 font-semibold focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-center font-mono text-xs sm:text-sm text-muted-foreground">
                        {t('usageCell', { count: p.usage_count || 0 })}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-center">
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
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title={t('duplicateTooltip')}
                            onClick={() => openEditPartModal(p, true)}
                            className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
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
          <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">
                    {t('fieldNameEn')}
                  </label>
                  <input
                    type="text"
                    value={formNameEn}
                    onChange={(e) => setFormNameEn(e.target.value)}
                    placeholder={t('placeholderNameEn')}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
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
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-muted-foreground">{t('fieldDefaultNotes')}</label>
                      <textarea
                        rows={2}
                        value={formNotesOrSpec}
                        onChange={(e) => setFormNotesOrSpec(e.target.value)}
                        placeholder={t('placeholderDefaultNotes')}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-muted-foreground">{t('fieldNotesEn')}</label>
                      <textarea
                        rows={2}
                        value={formNotesOrSpecEn}
                        onChange={(e) => setFormNotesOrSpecEn(e.target.value)}
                        placeholder={t('placeholderNotesEn')}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>

                  {/* 保養套餐預設搭配零件 */}
                  <div className="rounded-2xl border border-border bg-muted/20 p-4 space-y-3">
                    <div>
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Package className="h-3.5 w-3.5 text-primary" />
                        {t('presetPartsTitle')}
                      </h4>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{t('presetPartsSubtitle')}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={presetPartToAdd}
                        onChange={(e) => {
                          setPresetPartToAdd(e.target.value);
                          if (e.target.value) handleAddPresetPart(e.target.value);
                        }}
                        className="flex-1 px-3 py-2 rounded-xl border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
                      >
                        <option value="">{t('presetSelectPlaceholder')}</option>
                        {parts
                          .filter((p) => Number(p.is_active) === 1 && !formPresetParts.some((pp) => pp.part_id === p.id))
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              [{formatCategoryLabel(p.category)}] {p.part_name} ({formatVehicleScopeLabel(p.vehicle_type)})
                            </option>
                          ))}
                      </select>
                    </div>

                    {formPresetParts.length === 0 ? (
                      <div className="text-xs text-muted-foreground py-2">{t('presetEmpty')}</div>
                    ) : (
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {formPresetParts.map((pp) => (
                          <div
                            key={pp.part_id}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-border bg-card text-xs"
                          >
                            <span className="font-bold text-foreground truncate">{pp.part_name}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-muted-foreground">{t('presetQtyLabel')}</span>
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={pp.default_quantity}
                                onChange={(e) => {
                                  const q = Number(e.target.value) || 1;
                                  setFormPresetParts((prev) =>
                                    prev.map((x) =>
                                      x.part_id === pp.part_id ? { ...x, default_quantity: q } : x
                                    )
                                  );
                                }}
                                className="w-16 px-2 py-1 rounded-lg border border-border bg-background font-mono text-center"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setFormPresetParts((prev) =>
                                    prev.filter((x) => x.part_id !== pp.part_id)
                                  )
                                }
                                className="p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-muted-foreground">{t('fieldSpecEn')}</label>
                      <input
                        type="text"
                        value={formNotesOrSpecEn}
                        onChange={(e) => setFormNotesOrSpecEn(e.target.value)}
                        placeholder={t('placeholderSpecEn')}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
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

      {/* 合併重複／同義項目 Modal */}
      {showMergeModal && mergeCandidates.length >= 2 && (
        <CatalogMergeModal
          kind={mode === 'services' ? 'service' : 'part'}
          candidates={mergeCandidates}
          onClose={() => setShowMergeModal(false)}
          onMerged={async (msg) => {
            setShowMergeModal(false);
            setSelectedIds([]);
            setFeedback(msg);
            await fetchCatalog();
          }}
        />
      )}

      {/* 批次匯入 Modal */}
      {showImportModal && (
        <CatalogImportModal
          mode={catalogMode}
          onClose={() => setShowImportModal(false)}
          onImported={async (msg) => {
            setShowImportModal(false);
            setFeedback(msg);
            await fetchCatalog();
          }}
        />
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
