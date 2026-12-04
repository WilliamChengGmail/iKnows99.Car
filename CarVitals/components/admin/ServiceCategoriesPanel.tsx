'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Tags,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  X,
  AlertCircle,
  Sparkles,
  Archive,
} from 'lucide-react';
import type { ServiceCategoryItem, CategorySuggestionItem } from '@/lib/catalog-helpers';

interface ServiceCategoriesPanelProps {
  categories: ServiceCategoryItem[];
  suggestions: CategorySuggestionItem[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

export default function ServiceCategoriesPanel({
  categories,
  suggestions,
  loading,
  onRefresh,
}: ServiceCategoriesPanelProps) {
  const t = useTranslations('admin.catalog');
  const tCommon = useTranslations('common');

  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingCat, setEditingCat] = useState<ServiceCategoryItem | null>(null);
  const [adoptingRawSuggestion, setAdoptingRawSuggestion] = useState<string | null>(null);
  const [migrateSuggestedRecords, setMigrateSuggestedRecords] = useState(true);

  const [formName, setFormName] = useState('');
  const [formNameEn, setFormNameEn] = useState('');
  const [formSortOrder, setFormSortOrder] = useState('100');
  const [formActive, setFormActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  const [deletingTarget, setDeletingTarget] = useState<ServiceCategoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeCount = categories.filter((c) => Number(c.is_active) === 1).length;

  const openCreateModal = () => {
    setEditingCat(null);
    setAdoptingRawSuggestion(null);
    setFormName('');
    setFormNameEn('');
    setFormSortOrder(String((categories.length + 1) * 10));
    setFormActive(true);
    setModalError('');
    setShowModal(true);
  };

  const openAdoptModal = (s: CategorySuggestionItem) => {
    setEditingCat(null);
    setAdoptingRawSuggestion(s.suggested_name);
    setMigrateSuggestedRecords(true);
    setFormName(s.suggested_name);
    setFormNameEn('');
    setFormSortOrder(String((categories.length + 1) * 10));
    setFormActive(true);
    setModalError('');
    setShowModal(true);
  };

  const openEditModal = (c: ServiceCategoryItem) => {
    setEditingCat(c);
    setAdoptingRawSuggestion(null);
    setFormName(c.category_name);
    setFormNameEn(c.category_name_en || '');
    setFormSortOrder(String(c.sort_order ?? 100));
    setFormActive(Number(c.is_active) === 1);
    setModalError('');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    setSubmitting(true);
    try {
      let res: Response;
      if (adoptingRawSuggestion !== null) {
        res = await fetch('/api/admin/catalog', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'adopt_suggested_category',
            rawSuggestion: adoptingRawSuggestion,
            newCategoryName: formName,
            category_name_en: formNameEn,
            sort_order: Number(formSortOrder) || 100,
            migrateRecords: migrateSuggestedRecords,
          }),
        });
      } else {
        const endpoint = editingCat ? `/api/admin/catalog/${editingCat.id}` : '/api/admin/catalog';
        const method = editingCat ? 'PUT' : 'POST';
        res = await fetch(endpoint, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: 'category',
            category_name: formName,
            category_name_en: formNameEn,
            sort_order: Number(formSortOrder) || 100,
            is_active: formActive ? 1 : 0,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('saveFailed'));
      setShowModal(false);
      setAdoptingRawSuggestion(null);
      setFeedback(data.message || t('saveSuccess'));
      await onRefresh();
    } catch (err: any) {
      setModalError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDismissSuggestion = async (rawSuggestion: string) => {
    try {
      setErrorMsg('');
      const res = await fetch('/api/admin/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dismiss_suggested_category',
          rawSuggestion,
          preserveInNotes: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('saveFailed'));
      setFeedback(data.message || t('inlineUpdated'));
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleInlineUpdate = async (id: number, fields: Record<string, any>) => {
    try {
      setErrorMsg('');
      const res = await fetch(`/api/admin/catalog/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'category', ...fields }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('saveFailed'));
      setFeedback(t('inlineUpdated'));
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/catalog/${deletingTarget.id}?kind=category`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tCommon('deleteFailed'));
      setDeletingTarget(null);
      setFeedback(t('removedMessage', { name: deletingTarget.category_name }));
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Tags className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">{t('categoryTitle')}</h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {t('categoryStatsDesc', { total: categories.length, active: activeCount })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            title={tCommon('refresh')}
            className="p-2.5 rounded-xl border border-border bg-background hover:bg-muted text-muted-foreground transition-colors cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs sm:text-sm font-bold shadow-md shadow-primary/20 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {t('addCategory')}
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

      {/* 車主於「其他維修」填寫的補充建議主要項目整理區 */}
      {suggestions.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-500" />
                {t('suggestionsInboxTitle', { count: suggestions.length })}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">{t('suggestionsInboxDesc')}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {suggestions.map((s) => (
              <div
                key={s.suggested_name}
                className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-foreground">{s.suggested_name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[11px] font-bold">
                      {t('suggestionCountTag', { count: s.request_count })}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {t('suggestionSamplesLabel')}{s.sample_titles || '--'}
                  </div>
                  <div className="text-[11px] text-muted-foreground font-mono">
                    {s.plates} · {s.latest_date}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border/60">
                  <button
                    type="button"
                    onClick={() => handleDismissSuggestion(s.suggested_name)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs font-semibold text-muted-foreground hover:bg-muted cursor-pointer"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    {t('dismissSuggestionBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => openAdoptModal(s)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold shadow-sm hover:bg-primary/90 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t('adoptSuggestionBtn')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-muted-foreground text-sm">{t('loading')}</div>
        ) : categories.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm">{t('emptyCategories')}</div>
        ) : (
          <>
            {/* 行動端卡片列表 */}
            <div className="md:hidden divide-y divide-border">
              {categories.map((c) => (
                <div key={c.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-base font-bold text-foreground">{c.category_name}</div>
                      {c.category_name_en && (
                        <div className="text-xs text-muted-foreground">{c.category_name_en}</div>
                      )}
                      <div className="text-xs text-muted-foreground mt-1">
                        {t('usageCount', { count: c.usage_count || 0 })} · {t('colSort')}: {c.sort_order}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInlineUpdate(c.id, { is_active: Number(c.is_active) === 1 ? 0 : 1 })}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 cursor-pointer ${
                        Number(c.is_active) === 1
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : 'bg-muted text-muted-foreground border-border'
                      }`}
                    >
                      {Number(c.is_active) === 1 ? t('activeLabel') : t('disabledLabel')}
                    </button>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-xs font-semibold cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" /> {tCommon('edit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingTarget(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-destructive/30 text-destructive text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> {tCommon('delete')}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* 桌面表格 */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-[15px]">
                <thead className="bg-muted/50 border-b border-border text-xs sm:text-sm uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3.5 font-bold w-24">{t('colSort')}</th>
                    <th className="px-4 py-3.5 font-bold">{t('colCategoryName')}</th>
                    <th className="px-4 py-3.5 font-bold">{t('colCategoryNameEn')}</th>
                    <th className="px-4 py-3.5 font-bold text-center">{t('colUsage')}</th>
                    <th className="px-4 py-3.5 font-bold text-center">{t('colActiveStatus')}</th>
                    <th className="px-4 py-3.5 font-bold text-right">{tCommon('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {categories.map((c) => (
                    <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          defaultValue={c.sort_order}
                          key={`cat-sort-${c.id}-${c.sort_order}`}
                          onBlur={(e) => {
                            const next = Number(e.target.value) || 100;
                            if (next !== Number(c.sort_order)) {
                              handleInlineUpdate(c.id, { sort_order: next });
                            }
                          }}
                          className="w-16 px-2 py-1 rounded-lg border border-transparent hover:border-border focus:border-primary bg-transparent focus:bg-background font-mono text-xs text-muted-foreground focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-3 font-bold text-foreground">{c.category_name}</td>
                      <td className="px-4 py-3 text-xs sm:text-sm text-muted-foreground">
                        {c.category_name_en || '--'}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs sm:text-sm text-muted-foreground">
                        {t('usageCell', { count: c.usage_count || 0 })}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleInlineUpdate(c.id, { is_active: Number(c.is_active) === 1 ? 0 : 1 })}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                            Number(c.is_active) === 1
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                              : 'bg-muted text-muted-foreground border-border'
                          }`}
                        >
                          {Number(c.is_active) === 1 ? (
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
                            title={tCommon('edit')}
                            onClick={() => openEditModal(c)}
                            className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title={tCommon('delete')}
                            onClick={() => setDeletingTarget(c)}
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

      {/* 新增 / 編輯 / 採納主要項目 Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-lg font-bold text-foreground">
                {adoptingRawSuggestion !== null
                  ? t('adoptModalTitle')
                  : editingCat
                  ? t('editCategoryModal')
                  : t('createCategoryModal')}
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
              <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground">{t('fieldCategoryName')}</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={t('placeholderCategoryName')}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground">{t('fieldCategoryNameEn')}</label>
                <input
                  type="text"
                  value={formNameEn}
                  onChange={(e) => setFormNameEn(e.target.value)}
                  placeholder={t('placeholderCategoryNameEn')}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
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

              {adoptingRawSuggestion !== null ? (
                <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={migrateSuggestedRecords}
                    onChange={(e) => setMigrateSuggestedRecords(e.target.checked)}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  {t('adoptMigrateCheckbox')}
                </label>
              ) : (
                <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  {t('enableCategoryCheckbox')}
                </label>
              )}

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
                  className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold shadow-md disabled:opacity-50 cursor-pointer"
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
              {t('deleteConfirmBody', { name: deletingTarget.category_name })}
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
