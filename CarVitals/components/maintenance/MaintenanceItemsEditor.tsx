'use client';

import { Plus, Trash2, Package, Sparkles, Calculator, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatCurrency, getCurrencySymbol, type UserPreferences } from '@/lib/preferences';
import type { PartCatalogItem } from '@/lib/catalog-helpers';

export interface EditableMaintenanceItem {
  localId: string;
  item_name: string;
  spec_detail: string;
  lifespan_date: string;
  lifespan_mileage: string;
  unit_price: string;
  quantity: string;
  subtotal: string;
  remarks: string;
}

const COMMON_ITEM_SUGGESTIONS = [
  '機油',
  '機油芯',
  '放油塞',
  '空氣濾清器芯子',
  '冷氣濾網',
  '變速箱油',
  '煞車油',
  '煞車來令片',
  '輪胎',
  '電瓶',
  '水箱精',
  '火星塞',
  '雨刷片',
];

const COMMON_LIFESPAN_SUGGESTIONS = ['3個月', '6個月', '1年', '2年', '3年'];

let seqCounter = 0;
function nextLocalId() {
  seqCounter += 1;
  return `mi-${Date.now()}-${seqCounter}`;
}

export function createEmptyMaintenanceItem(
  partial: Partial<Omit<EditableMaintenanceItem, 'localId'>> = {}
): EditableMaintenanceItem {
  return {
    localId: nextLocalId(),
    item_name: partial.item_name ?? '',
    spec_detail: partial.spec_detail ?? '',
    lifespan_date: partial.lifespan_date ?? '',
    lifespan_mileage: partial.lifespan_mileage ?? '',
    unit_price: partial.unit_price ?? '',
    quantity: partial.quantity ?? '1',
    subtotal: partial.subtotal ?? '',
    remarks: partial.remarks ?? '',
  };
}

export function mapRecordItemsToEditable(rows: any[]): EditableMaintenanceItem[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  return rows.map((row) =>
    createEmptyMaintenanceItem({
      item_name: row.item_name ? String(row.item_name) : '',
      spec_detail: row.spec_detail ? String(row.spec_detail) : '',
      lifespan_date: row.lifespan_date ? String(row.lifespan_date) : '',
      lifespan_mileage:
        row.lifespan_mileage !== null && row.lifespan_mileage !== undefined && Number(row.lifespan_mileage) > 0
          ? String(row.lifespan_mileage)
          : '',
      unit_price:
        row.unit_price !== null && row.unit_price !== undefined && Number(row.unit_price) > 0
          ? String(row.unit_price)
          : '',
      quantity:
        row.quantity !== null && row.quantity !== undefined ? String(row.quantity) : '1',
      subtotal:
        row.subtotal !== null && row.subtotal !== undefined && Number(row.subtotal) > 0
          ? String(row.subtotal)
          : '',
      remarks: row.remarks ? String(row.remarks) : '',
    })
  );
}

export function calculateItemsSubtotalSum(items: EditableMaintenanceItem[]): number {
  const sum = items.reduce((acc, item) => {
    if (!item.item_name.trim()) return acc;
    const sub = Number(item.subtotal);
    if (Number.isFinite(sub) && item.subtotal !== '') {
      return acc + sub;
    }
    const price = Number(item.unit_price) || 0;
    const qty = Number(item.quantity) || 1;
    return acc + price * qty;
  }, 0);
  return Math.round(sum * 100) / 100;
}

function isRowBlank(item: EditableMaintenanceItem): boolean {
  return (
    !item.item_name.trim() &&
    !item.spec_detail.trim() &&
    !item.lifespan_date.trim() &&
    !item.lifespan_mileage.trim() &&
    !item.unit_price.trim() &&
    !item.subtotal.trim() &&
    !item.remarks.trim()
  );
}

interface MaintenanceItemsEditorProps {
  items: EditableMaintenanceItem[];
  onChange: (next: EditableMaintenanceItem[]) => void;
  currency: UserPreferences['currency'];
  partCatalog?: PartCatalogItem[];
  loading?: boolean;
  onApplyTotal?: (sum: number) => void;
}

export default function MaintenanceItemsEditor({
  items,
  onChange,
  currency,
  partCatalog = [],
  loading = false,
  onApplyTotal,
}: MaintenanceItemsEditorProps) {
  const t = useTranslations('maintenance.itemsEditor');
  const currencySymbol = getCurrencySymbol(currency);
  const itemsSum = calculateItemsSubtotalSum(items);
  const namedCount = items.filter((item) => item.item_name.trim().length > 0).length;
  const catalogPartNames =
    partCatalog.length > 0
      ? partCatalog.map((p) => p.part_name)
      : COMMON_ITEM_SUGGESTIONS;

  const updateItemField = (
    localId: string,
    field: keyof Omit<EditableMaintenanceItem, 'localId'>,
    value: string
  ) => {
    const next = items.map((item) => {
      if (item.localId !== localId) return item;
      const updated = { ...item, [field]: value };

      // 若品項名稱符合後台零件品項主檔，自動帶入尚為空白之預設規格、壽命與單價
      if (field === 'item_name' && value.trim()) {
        const matchedPart = partCatalog.find(
          (p) => p.part_name.trim().toLowerCase() === value.trim().toLowerCase()
        );
        if (matchedPart) {
          if (!updated.spec_detail && matchedPart.default_spec) {
            updated.spec_detail = matchedPart.default_spec;
          }
          if (!updated.lifespan_date && matchedPart.default_lifespan_date) {
            updated.lifespan_date = matchedPart.default_lifespan_date;
          }
          if (!updated.lifespan_mileage && matchedPart.default_lifespan_mileage > 0) {
            updated.lifespan_mileage = String(matchedPart.default_lifespan_mileage);
          }
          if (!updated.unit_price && matchedPart.default_unit_price > 0) {
            updated.unit_price = String(matchedPart.default_unit_price);
            const qty = Number(updated.quantity || 1) || 1;
            updated.subtotal = String(Math.round(matchedPart.default_unit_price * qty * 100) / 100);
          }
        }
      }

      // 當單價或數量異動時自動計算小計
      if (field === 'unit_price' || field === 'quantity') {
        const priceStr = field === 'unit_price' ? value : updated.unit_price;
        const qtyStr = field === 'quantity' ? value : updated.quantity;
        if (priceStr === '') {
          updated.subtotal = '';
        } else {
          const price = Number(priceStr);
          const qty = qtyStr === '' ? 1 : Number(qtyStr);
          if (Number.isFinite(price) && Number.isFinite(qty)) {
            updated.subtotal = String(Math.round(price * qty * 100) / 100);
          }
        }
      }
      return updated;
    });
    onChange(next);
  };

  const handleAddBlankRow = () => {
    onChange([...items, createEmptyMaintenanceItem()]);
  };

  const handleDuplicateRow = (item: EditableMaintenanceItem) => {
    onChange([
      ...items,
      createEmptyMaintenanceItem({
        item_name: item.item_name,
        spec_detail: item.spec_detail,
        lifespan_date: item.lifespan_date,
        lifespan_mileage: item.lifespan_mileage,
        unit_price: item.unit_price,
        quantity: item.quantity,
        subtotal: item.subtotal,
        remarks: item.remarks,
      }),
    ]);
  };

  const handleRemoveRow = (localId: string) => {
    onChange(items.filter((item) => item.localId !== localId));
  };

  const handleAppendBasicPreset = () => {
    const presets: EditableMaintenanceItem[] = [
      createEmptyMaintenanceItem({
        item_name: '機油',
        spec_detail: '5W/20',
        lifespan_date: '6個月',
        lifespan_mileage: '10000',
        quantity: '4',
      }),
      createEmptyMaintenanceItem({
        item_name: '機油芯',
        lifespan_date: '1年',
        lifespan_mileage: '10000',
        quantity: '1',
      }),
      createEmptyMaintenanceItem({
        item_name: '放油塞',
        quantity: '1',
      }),
    ];
    const nonBlank = items.filter((it) => !isRowBlank(it));
    onChange([...nonBlank, ...presets]);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-muted/20 p-4 sm:p-5">
      <datalist id="common-maintenance-items">
        {catalogPartNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="common-lifespan-dates">
        {COMMON_LIFESPAN_SUGGESTIONS.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>

      {/* 頂部標題與快速批次操作 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h4 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
            <Package className="h-4 w-4 text-primary" />
            {t('title')}
            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-bold">
              {t('filledBadge', { count: namedCount })}
            </span>
          </h4>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAppendBasicPreset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-300 text-xs font-bold transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {t('presetBtn')}
          </button>
          <button
            type="button"
            onClick={handleAddBlankRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 text-xs font-bold transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('addRowBtn')}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs sm:text-sm text-muted-foreground">
          {t('loadingItems')}
        </div>
      ) : items.length === 0 ? (
        <div className="py-6 px-4 rounded-xl border border-dashed border-border bg-card/50 text-center space-y-2">
          <p className="text-xs sm:text-sm text-muted-foreground">
            {t('emptyHint')}
          </p>
          <button
            type="button"
            onClick={handleAddBlankRow}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('addFirstBtn')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={item.localId}
              className="rounded-xl border border-border bg-card p-3.5 sm:p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
                <span className="text-xs sm:text-sm font-bold text-primary font-mono">
                  {t('rowIndexTitle', { index: idx + 1 })}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title={t('duplicateTooltip')}
                    onClick={() => handleDuplicateRow(item)}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title={t('removeTooltip')}
                    onClick={() => handleRemoveRow(item.localId)}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* 第一列：品項名稱、規格說明、時間壽命、里程壽命 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {t('itemNameLabel')}
                  </label>
                  <input
                    type="text"
                    list="common-maintenance-items"
                    value={item.item_name}
                    onChange={(e) => updateItemField(item.localId, 'item_name', e.target.value)}
                    placeholder={t('itemNamePlaceholder')}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-semibold focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {t('specLabel')}
                  </label>
                  <input
                    type="text"
                    value={item.spec_detail}
                    onChange={(e) => updateItemField(item.localId, 'spec_detail', e.target.value)}
                    placeholder={t('specPlaceholder')}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {t('lifespanDateLabel')}
                  </label>
                  <input
                    type="text"
                    list="common-lifespan-dates"
                    value={item.lifespan_date}
                    onChange={(e) => updateItemField(item.localId, 'lifespan_date', e.target.value)}
                    placeholder={t('lifespanDatePlaceholder')}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {t('lifespanMileageLabel')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={item.lifespan_mileage}
                    onChange={(e) => updateItemField(item.localId, 'lifespan_mileage', e.target.value)}
                    placeholder={t('lifespanMileagePlaceholder')}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* 第二列：單價、數量、小計、備註 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {t('unitPriceLabel', { symbol: currencySymbol })}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={item.unit_price}
                    onChange={(e) => updateItemField(item.localId, 'unit_price', e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {t('quantityLabel')}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={item.quantity}
                    onChange={(e) => updateItemField(item.localId, 'quantity', e.target.value)}
                    placeholder="1"
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {t('subtotalLabel', { symbol: currencySymbol })}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={item.subtotal}
                    onChange={(e) => updateItemField(item.localId, 'subtotal', e.target.value)}
                    placeholder={t('subtotalPlaceholder')}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-emerald-600 dark:text-emerald-400 text-sm font-mono font-bold focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1 col-span-2 sm:col-span-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {t('remarksLabel')}
                  </label>
                  <input
                    type="text"
                    value={item.remarks}
                    onChange={(e) => updateItemField(item.localId, 'remarks', e.target.value)}
                    placeholder={t('remarksPlaceholder')}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 底部合計與一鍵套用 */}
      {items.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-border/70">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground">
            <Calculator className="h-4 w-4 text-emerald-500" />
            <span>
              {t('sumLabel')}
              <strong className="font-mono text-emerald-500 ml-1">
                {formatCurrency(itemsSum, currency)}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onApplyTotal && itemsSum > 0 && (
              <button
                type="button"
                onClick={() => onApplyTotal(itemsSum)}
                className="px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold transition-colors cursor-pointer"
              >
                {t('applyTotalBtn')}
              </button>
            )}
            <button
              type="button"
              onClick={handleAddBlankRow}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('addAnotherBtn')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
