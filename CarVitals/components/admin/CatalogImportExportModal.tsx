'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { X, Upload, AlertCircle, FileSpreadsheet } from 'lucide-react';
import type { ServiceCatalogItem, PartCatalogItem } from '@/lib/catalog-helpers';

/** 解析含雙引號與逗號的簡易 CSV（第一列為欄位名稱標頭） */
function parseCsvRows(raw: string): Record<string, string>[] {
  const lines: string[] = [];
  let current = '';
  let inQuotes = false;
  const text = raw.replace(/^\uFEFF/, '').trim();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (current.trim().length > 0) lines.push(current);
      current = '';
      if (ch === '\r' && text[i + 1] === '\n') i++;
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) lines.push(current);
  if (lines.length < 2) return [];

  const splitLine = (line: string) => {
    const cols: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (ch === ',' && !quoted) {
        cols.push(cell.trim());
        cell = '';
      } else {
        cell += ch;
      }
    }
    cols.push(cell.trim());
    return cols;
  };

  const headers = splitLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) row[h] = vals[idx] ?? '';
    });
    return row;
  });
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportCatalogFile(
  format: 'csv' | 'json',
  mode: 'services' | 'parts',
  services: ServiceCatalogItem[],
  parts: PartCatalogItem[]
) {
  const dateStamp = new Date().toISOString().slice(0, 10);
  if (format === 'json') {
    const data = mode === 'services' ? services : parts;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `carvitals_${mode}_${dateStamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  let headers: string[] = [];
  let rows: string[][] = [];
  if (mode === 'services') {
    headers = ['service_name', 'service_name_en', 'category', 'vehicle_type', 'default_notes', 'default_notes_en', 'sort_order', 'is_active'];
    rows = services.map((s) => [
      s.service_name,
      s.service_name_en || '',
      s.category || '',
      s.vehicle_type || 'all',
      s.default_notes || '',
      s.default_notes_en || '',
      String(s.sort_order ?? 100),
      String(s.is_active ?? 1),
    ]);
  } else {
    headers = ['part_name', 'part_name_en', 'category', 'vehicle_type', 'default_spec', 'default_spec_en', 'default_lifespan_date', 'default_lifespan_mileage', 'default_unit_price', 'sort_order', 'is_active'];
    rows = parts.map((p) => [
      p.part_name,
      p.part_name_en || '',
      p.category || '',
      p.vehicle_type || 'all',
      p.default_spec || '',
      p.default_spec_en || '',
      p.default_lifespan_date || '',
      String(p.default_lifespan_mileage ?? 0),
      String(p.default_unit_price ?? 0),
      String(p.sort_order ?? 100),
      String(p.is_active ?? 1),
    ]);
  }

  const csvBody = [headers.join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `carvitals_${mode}_${dateStamp}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

interface CatalogImportModalProps {
  mode: 'services' | 'parts';
  onClose: () => void;
  onImported: (message: string) => void;
}

export default function CatalogImportModal({
  mode,
  onClose,
  onImported,
}: CatalogImportModalProps) {
  const t = useTranslations('admin.catalog.importModal');
  const tCommon = useTranslations('common');
  const [rawText, setRawText] = useState('');
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [parseError, setParseError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleParse = (text: string) => {
    setRawText(text);
    setParseError('');
    const trimmed = text.trim();
    if (!trimmed) {
      setParsedRows([]);
      return;
    }
    try {
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        const json = JSON.parse(trimmed);
        const list = Array.isArray(json) ? json : [json];
        setParsedRows(list);
      } else {
        const csvRows = parseCsvRows(trimmed);
        if (csvRows.length === 0) {
          setParseError(t('invalidCsvError'));
          setParsedRows([]);
        } else {
          setParsedRows(csvRows);
        }
      }
    } catch (e: any) {
      setParseError(e.message || t('parseFailed'));
      setParsedRows([]);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => handleParse(String(reader.result || ''));
    reader.readAsText(file, 'utf-8');
  };

  const handleSubmit = async () => {
    if (parsedRows.length === 0) return;
    setSubmitting(true);
    setParseError('');
    try {
      const res = await fetch('/api/admin/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'batch_import',
          kind: mode === 'services' ? 'service' : 'part',
          rows: parsedRows,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('importFailed'));
      onImported(data.message || t('importSuccess'));
    } catch (err: any) {
      setParseError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const templateSnippet =
    mode === 'services'
      ? 'service_name,service_name_en,category,vehicle_type,default_notes,sort_order\n電動車電池健康檢測,EV Battery SOH Check,電系空調,car_ev,檢測壓差與模組溫度,30'
      : 'part_name,part_name_en,category,vehicle_type,default_spec,default_lifespan_date,default_lifespan_mileage,default_unit_price\n機車後避震器,Scooter Rear Shock,底盤輪胎,moto_fuel,雙槍可調,3年,30000,3200';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-bold text-foreground">
              {mode === 'services' ? t('titleServices') : t('titleParts')}
            </h3>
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

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-bold cursor-pointer">
            <Upload className="h-3.5 w-3.5 text-primary" />
            <span>{t('uploadFileBtn')}</span>
            <input
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => handleParse(templateSnippet)}
            className="text-xs font-bold text-primary hover:underline cursor-pointer"
          >
            {t('fillExampleBtn')}
          </button>
        </div>

        <textarea
          rows={6}
          value={rawText}
          onChange={(e) => handleParse(e.target.value)}
          placeholder={t('pastePlaceholder')}
          className="w-full p-3 rounded-xl border border-border bg-background text-foreground font-mono text-xs focus:outline-none focus:ring-2 focus:ring-primary"
        />

        {parseError && (
          <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {parsedRows.length > 0 && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs space-y-1.5">
            <div className="font-bold text-emerald-600 dark:text-emerald-400">
              {t('previewCount', { count: parsedRows.length })}
            </div>
            <div className="text-muted-foreground space-y-0.5 max-h-24 overflow-y-auto font-mono">
              {parsedRows.slice(0, 5).map((r, i) => (
                <div key={i} className="truncate">
                  {i + 1}. {r.service_name || r.part_name || r.name || '--'} ({r.category || '-'} / {r.vehicle_type || 'all'})
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs sm:text-sm font-bold hover:bg-muted cursor-pointer"
          >
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            disabled={parsedRows.length === 0 || submitting}
            onClick={handleSubmit}
            className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold shadow-md disabled:opacity-50 cursor-pointer"
          >
            {submitting ? t('importing') : t('confirmImportBtn', { count: parsedRows.length })}
          </button>
        </div>
      </div>
    </div>
  );
}
