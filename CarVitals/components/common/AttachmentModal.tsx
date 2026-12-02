'use client';

import { X, Paperclip } from 'lucide-react';
import AttachmentManager from './AttachmentManager';
import type { AttachmentType } from '@/lib/attachment-helpers';

export default function AttachmentModal({
  isOpen,
  onClose,
  type,
  recordId,
  title,
  subtitle,
  onChanged,
}: {
  isOpen: boolean;
  onClose: () => void;
  type: AttachmentType;
  recordId: string;
  title: string;
  subtitle?: string;
  onChanged?: () => void;
}) {
  if (!isOpen || !recordId) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200"
      >
        <div className="flex items-start justify-between border-b border-border pb-4 gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-primary/10 text-primary">
              <Paperclip className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-black text-foreground">{title}</h3>
              {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <AttachmentManager type={type} recordId={recordId} onChanged={onChanged} />
      </div>
    </div>
  );
}
