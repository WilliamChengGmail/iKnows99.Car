'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { GitMerge, X, AlertCircle } from 'lucide-react';

export interface MergeCandidate {
  id: number;
  name: string;
  usage_count?: number;
}

interface CatalogMergeModalProps {
  kind: 'service' | 'part';
  candidates: MergeCandidate[];
  onClose: () => void;
  onMerged: (message: string) => void;
}

export default function CatalogMergeModal({
  kind,
  candidates,
  onClose,
  onMerged,
}: CatalogMergeModalProps) {
  const t = useTranslations('admin.catalog.mergeModal');
  const tCommon = useTranslations('common');

  // 預設以使用次數最多者作為主項目
  const sorted = [...candidates].sort((a, b) => Number(b.usage_count || 0) - Number(a.usage_count || 0));
  const [targetId, setTargetId] = useState<number>(sorted[0]?.id || 0);
  const [updateHistory, setUpdateHistory] = useState(true);
  const [deleteSource, setDeleteSource] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    const sourceIds = candidates.map((c) => c.id).filter((id) => id !== targetId);
    if (!targetId || sourceIds.length === 0) return;

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/admin/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'merge',
          kind,
          targetId,
          sourceIds,
          updateHistory,
          deleteSource,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('mergeFailed'));
      onMerged(data.message || t('mergeSuccess'));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <GitMerge className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-bold text-foreground">{t('title')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-muted-foreground">{t('description')}</p>

        {error && (
          <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-2 max-h-56 overflow-y-auto">
          <label className="text-xs font-bold text-muted-foreground block">
            {t('chooseMasterLabel')}
          </label>
          {candidates.map((c) => (
            <label
              key={c.id}
              className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${
                targetId === c.id
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-background hover:bg-muted/40'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <input
                  type="radio"
                  name="merge-master-target"
                  checked={targetId === c.id}
                  onChange={() => setTargetId(c.id)}
                  className="text-primary focus:ring-primary"
                />
                <span className="font-bold text-sm text-foreground">{c.name}</span>
              </div>
              <span className="text-xs font-mono text-muted-foreground">
                {t('usageTag', { count: c.usage_count || 0 })}
              </span>
            </label>
          ))}
        </div>

        <div className="space-y-2 pt-2 border-t border-border text-xs sm:text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={updateHistory}
              onChange={(e) => setUpdateHistory(e.target.checked)}
              className="rounded border-border text-primary"
            />
            <span>{t('updateHistoryCheckbox')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={deleteSource}
              onChange={(e) => setDeleteSource(e.target.checked)}
              className="rounded border-border text-primary"
            />
            <span>{t('deleteSourceCheckbox')}</span>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs sm:text-sm font-bold hover:bg-muted cursor-pointer"
          >
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            disabled={submitting || candidates.length < 2}
            onClick={handleConfirm}
            className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold shadow-md disabled:opacity-50 cursor-pointer"
          >
            {submitting ? t('merging') : t('confirmBtn')}
          </button>
        </div>
      </div>
    </div>
  );
}
