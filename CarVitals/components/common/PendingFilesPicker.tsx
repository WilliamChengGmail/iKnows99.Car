'use client';

import { useEffect, useMemo, useRef } from 'react';
import { Camera, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatFileSize } from '@/lib/image-compress';
import { usePreferences } from '@/components/PreferencesProvider';
import UploadPermissionNotice from './UploadPermissionNotice';

interface PendingFilesPickerProps {
  files: File[];
  onChange: (next: File[]) => void;
  label?: string;
  placeholder?: string;
}

/**
 * 新增表單專用待上傳照片選取器：
 * 在清空 input.value 前同步複製 FileList，避免 React 18 延遲更新時取得空陣列。
 */
export default function PendingFilesPicker({
  files,
  onChange,
  label,
  placeholder,
}: PendingFilesPickerProps) {
  const t = useTranslations('attachments');
  const { canUpload, loaded } = usePreferences();
  const inputRef = useRef<HTMLInputElement>(null);

  const effectiveLabel = label || t('pendingDefaultLabel');
  const effectivePlaceholder = placeholder || t('pendingDefaultPlaceholder');

  const previews = useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files]
  );

  useEffect(() => {
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [previews]);

  if (loaded && !canUpload) {
    return (
      <div className="space-y-2">
        <label className="text-xs sm:text-sm font-bold text-muted-foreground flex items-center gap-1.5">
          <Camera className="h-4 w-4 text-muted-foreground" />
          {effectiveLabel}
        </label>
        <UploadPermissionNotice compact />
      </div>
    );
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canUpload) {
      e.target.value = '';
      return;
    }
    const selected = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (selected.length > 0) {
      onChange([...files, ...selected]);
    }
  };

  return (
    <div className="space-y-2">
      <label className="text-xs sm:text-sm font-bold text-muted-foreground flex items-center gap-1.5">
        <Camera className="h-4 w-4 text-primary" />
        {effectiveLabel}
      </label>

      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-dashed border-border hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
      >
        <span className="text-xs sm:text-sm text-muted-foreground">
          {files.length > 0
            ? t('selectedCount', { count: files.length })
            : effectivePlaceholder}
        </span>
        <span className="px-3 py-1 rounded-lg bg-muted text-foreground font-bold text-xs shrink-0">
          {t('choosePhotos')}
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {previews.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
          {previews.map(({ file, url }, idx) => (
            <div
              key={`${file.name}-${file.size}-${idx}`}
              className="relative rounded-xl border border-border bg-muted/30 overflow-hidden group"
            >
              <div className="aspect-[4/3] bg-black/10 overflow-hidden">
                <img
                  src={url}
                  alt={file.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="px-2 py-1.5 text-xs truncate bg-card text-foreground font-medium">
                {file.name}
                {file.size > 0 && (
                  <span className="block text-[11px] text-muted-foreground">
                    {formatFileSize(file.size)}
                  </span>
                )}
              </div>
              <button
                type="button"
                title={t('removePhoto')}
                onClick={() => onChange(files.filter((_, i) => i !== idx))}
                className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white hover:bg-destructive transition-colors cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
