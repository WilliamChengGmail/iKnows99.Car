'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Upload,
  Trash2,
  ZoomIn,
  X,
  Download,
  ImageIcon,
  AlertCircle,
  Loader2,
  Lock,
} from 'lucide-react';
import { compressImageFile, formatFileSize } from '@/lib/image-compress';
import type { AttachmentType } from '@/lib/attachment-helpers';
import { useTranslations } from 'next-intl';
import { usePreferences } from '@/components/PreferencesProvider';
import UploadPermissionNotice from './UploadPermissionNotice';

export interface AttachmentItem {
  attachment_id: number;
  record_id: string;
  file_url: string;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
  created_at?: string;
}

export default function AttachmentManager({
  type,
  recordId,
  onChanged,
}: {
  type: AttachmentType;
  recordId: string;
  onChanged?: () => void;
}) {
  const t = useTranslations('attachments');
  const tCommon = useTranslations('common');
  const tMembership = useTranslations('membership');
  const { canUpload, loaded } = usePreferences();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [previewItem, setPreviewItem] = useState<AttachmentItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchAttachments = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch(
        `/api/attachments?type=${encodeURIComponent(type)}&recordId=${encodeURIComponent(recordId)}`
      );
      if (res.ok) {
        const data = await res.json();
        setAttachments(data.attachments || []);
      }
    } catch (e: any) {
      setError(e.message || t('loadError'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (recordId) {
      fetchAttachments();
    }
  }, [type, recordId]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!canUpload) {
      setError(tMembership('uploadRestrictionFallback'));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setError('');
    setUploading(true);

    try {
      for (const file of Array.from(files)) {
        const compressed = await compressImageFile(file);
        const res = await fetch('/api/attachments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type,
            recordId,
            fileName: compressed.fileName,
            mimeType: compressed.mimeType,
            fileSize: compressed.fileSize,
            dataUrl: compressed.dataUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || t('uploadItemError', { name: file.name }));
        }
      }
      await fetchAttachments();
      if (onChanged) onChanged();
    } catch (err: any) {
      setError(err.message || t('uploadError'));
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDelete = async (attachmentId: number) => {
    setDeletingId(attachmentId);
    setError('');
    try {
      const res = await fetch(
        `/api/attachments/${attachmentId}?type=${encodeURIComponent(type)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || tCommon('deleteFailed'));
      }
      setConfirmDeleteId(null);
      if (previewItem?.attachment_id === attachmentId) {
        setPreviewItem(null);
      }
      await fetchAttachments();
      if (onChanged) onChanged();
    } catch (err: any) {
      setError(err.message || t('deleteError'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h4 className="text-base font-bold text-foreground flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-primary" />
          {t('headerCount', { count: attachments.length })}
        </h4>

        <div className="flex items-center gap-2">
          {canUpload ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs sm:text-sm font-bold border border-primary/20 transition-colors cursor-pointer disabled:opacity-50"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t('compressing')}
                  </>
                ) : (
                  <>
                    <Camera className="h-3.5 w-3.5" />
                    {t('uploadButton')}
                  </>
                )}
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-300 text-xs font-bold border border-amber-500/30">
              <Lock className="h-3.5 w-3.5" />
              {tMembership('uploadLockedBadge')}
            </span>
          )}
        </div>
      </div>

      {loaded && !canUpload && <UploadPermissionNotice compact />}

      {error && (
        <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 拖曳/點擊上傳提示區（尚無照片時） */}
      {loading ? (
        <div className="py-6 text-center text-xs text-muted-foreground">{t('loading')}</div>
      ) : attachments.length === 0 ? (
        canUpload ? (
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-6 px-4 rounded-2xl border-2 border-dashed border-border hover:border-primary/50 hover:bg-muted/30 transition-all flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
          >
            <Upload className="h-6 w-6 text-muted-foreground/60" />
            <span className="text-sm font-semibold text-foreground">{t('emptyTitle')}</span>
            <span className="text-xs text-muted-foreground">
              {t('emptySubtitle')}
            </span>
          </button>
        ) : (
          <div className="w-full py-5 px-4 rounded-2xl border border-dashed border-border bg-muted/20 text-center text-xs sm:text-sm text-muted-foreground">
            {t('emptyNoPermission')}
          </div>
        )
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {attachments.map((item) => (
            <div
              key={item.attachment_id}
              className="group relative rounded-2xl border border-border bg-muted/20 overflow-hidden flex flex-col"
            >
              <div
                onClick={() => setPreviewItem(item)}
                className="relative aspect-[4/3] bg-black/10 overflow-hidden cursor-pointer"
              >
                <img
                  src={item.file_url}
                  alt={item.file_name || t('photoAlt')}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                  <ZoomIn className="h-6 w-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>

              <div className="p-2.5 flex items-center justify-between gap-1.5 text-xs bg-card">
                <div className="truncate">
                  <div className="font-semibold text-foreground truncate">
                    {item.file_name || t('photoAlt')}
                  </div>
                  {item.file_size ? (
                    <div className="text-[11px] text-muted-foreground">
                      {formatFileSize(item.file_size)}
                    </div>
                  ) : null}
                </div>

                {confirmDeleteId === item.attachment_id ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={deletingId === item.attachment_id}
                      onClick={() => handleDelete(item.attachment_id)}
                      className="px-2 py-0.5 rounded bg-destructive text-destructive-foreground text-[10px] font-bold cursor-pointer"
                    >
                      {deletingId === item.attachment_id ? '...' : tCommon('confirm')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px] cursor-pointer"
                    >
                      {tCommon('cancel')}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    title={t('deleteTooltip')}
                    onClick={() => setConfirmDeleteId(item.attachment_id)}
                    className="p-1 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 燈箱大圖預覽 Modal */}
      {previewItem && (
        <div
          onClick={() => setPreviewItem(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full max-h-[90vh] flex flex-col rounded-2xl bg-card border border-border overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card">
              <div className="truncate pr-4">
                <span className="text-sm font-bold text-foreground">
                  {previewItem.file_name || t('previewFallback')}
                </span>
                {previewItem.file_size ? (
                  <span className="ml-2 text-xs text-muted-foreground">
                    ({formatFileSize(previewItem.file_size)})
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewItem.file_url}
                  download={previewItem.file_name || 'receipt.jpg'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t('download')}
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-black/90 flex items-center justify-center p-4">
              <img
                src={previewItem.file_url}
                alt={previewItem.file_name || t('photoAlt')}
                className="max-w-full max-h-[75vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
