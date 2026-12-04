'use client';

import { useState, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { X, Search, Check, Plus, Minus, Package } from 'lucide-react';
import { formatCurrency, type UserPreferences } from '@/lib/preferences';
import {
  PART_CATEGORIES,
  getLocalizedPartName,
  getLocalizedPartSpec,
  type PartCatalogItem,
} from '@/lib/catalog-helpers';

const KNOWN_PART_CATEGORIES = new Set<string>([...PART_CATEGORIES]);

export interface PickedPartSelection {
  part: PartCatalogItem;
  quantity: number;
}

interface PartCatalogPickerModalProps {
  parts: PartCatalogItem[];
  locale: string;
  currency: UserPreferences['currency'];
  onClose: () => void;
  onConfirm: (selections: PickedPartSelection[]) => void;
}

export default function PartCatalogPickerModal({
  parts,
  locale,
  currency,
  onClose,
  onConfirm,
}: PartCatalogPickerModalProps) {
  const t = useTranslations('maintenance.itemsEditor.pickerModal');
  const tCat = useTranslations('admin.catalog.categories');
  const tCommon = useTranslations('common');

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedQtyMap, setSelectedQtyMap] = useState<Record<number, number>>({});

  const availableCategories = useMemo(() => {
    const present = new Set(parts.map((p) => p.category).filter(Boolean));
    return PART_CATEGORIES.filter((c) => present.has(c));
  }, [parts]);

  const filteredParts = useMemo(() => {
    return parts.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        p.part_name.toLowerCase().includes(term) ||
        (p.part_name_en || '').toLowerCase().includes(term) ||
        (p.default_spec || '').toLowerCase().includes(term) ||
        (p.category || '').toLowerCase().includes(term)
      );
    });
  }, [parts, selectedCategory, searchTerm]);

  const toggleSelect = (partId: number) => {
    setSelectedQtyMap((prev) => {
      if (prev[partId]) {
        const next = { ...prev };
        delete next[partId];
        return next;
      }
      return { ...prev, [partId]: 1 };
    });
  };

  const adjustQty = (partId: number, delta: number) => {
    setSelectedQtyMap((prev) => {
      const nextVal = Math.max(1, (prev[partId] || 1) + delta);
      return { ...prev, [partId]: nextVal };
    });
  };

  const selectedCount = Object.keys(selectedQtyMap).length;

  const handleConfirm = () => {
    const selections: PickedPartSelection[] = [];
    for (const p of parts) {
      const qty = selectedQtyMap[p.id];
      if (qty && qty > 0) {
        selections.push({ part: p, quantity: qty });
      }
    }
    onConfirm(selections);
  };

  const formatCat = (cat: string) =>
    KNOWN_PART_CATEGORIES.has(cat) ? tCat(cat as any) : cat;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/20">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            <h3 className="text-base sm:text-lg font-bold text-foreground">{t('title')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 border-b border-border space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('searchPlaceholder')}
              autoFocus
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1 rounded-full text-xs font-bold border shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground border-border hover:bg-muted'
              }`}
            >
              {t('allCategories')} ({parts.length})
            </button>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-bold border shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background text-muted-foreground border-border hover:bg-muted'
                }`}
              >
                {formatCat(cat)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filteredParts.length === 0 ? (
            <div className="col-span-full py-10 text-center text-sm text-muted-foreground">
              {t('empty')}
            </div>
          ) : (
            filteredParts.map((p) => {
              const selectedQty = selectedQtyMap[p.id];
              const isSelected = Boolean(selectedQty);
              const displayName = getLocalizedPartName(p, locale);
              const displaySpec = getLocalizedPartSpec(p, locale);

              return (
                <div
                  key={p.id}
                  onClick={() => toggleSelect(p.id)}
                  className={`rounded-2xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    isSelected
                      ? 'border-primary bg-primary/10 ring-1 ring-primary/30'
                      : 'border-border bg-background hover:bg-muted/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-foreground truncate">{displayName}</div>
                      {displaySpec && (
                        <div className="text-xs text-muted-foreground truncate">{displaySpec}</div>
                      )}
                    </div>
                    <div
                      className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-primary border-primary text-primary-foreground'
                          : 'border-border bg-card'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                      <span className="px-1.5 py-0.5 rounded bg-muted font-semibold">
                        {formatCat(p.category)}
                      </span>
                      {p.default_lifespan_mileage > 0 && (
                        <span className="font-mono">
                          {t('lifespanKmTag', { km: Number(p.default_lifespan_mileage).toLocaleString() })}
                        </span>
                      )}
                      {p.default_unit_price > 0 && (
                        <span className="font-mono font-bold text-emerald-500">
                          {formatCurrency(Number(p.default_unit_price), currency)}
                        </span>
                      )}
                    </div>

                    {isSelected && (
                      <div
                        className="inline-flex items-center gap-1 bg-card border border-border rounded-lg px-1 py-0.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => adjustQty(p.id, -1)}
                          className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="font-mono font-bold px-1.5 text-foreground">{selectedQty}</span>
                        <button
                          type="button"
                          onClick={() => adjustQty(p.id, 1)}
                          className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-border bg-muted/15">
          <div className="text-xs sm:text-sm font-semibold text-muted-foreground">
            {t('selectedTotal', { count: selectedCount })}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border text-xs sm:text-sm font-bold hover:bg-muted cursor-pointer"
            >
              {tCommon('cancel')}
            </button>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={handleConfirm}
              className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold shadow-md disabled:opacity-50 cursor-pointer"
            >
              {t('addBtn', { count: selectedCount })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
