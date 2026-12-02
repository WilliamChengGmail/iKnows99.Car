'use client';

import { Lock, Sparkles } from 'lucide-react';

interface UploadPermissionNoticeProps {
  compact?: boolean;
}

/**
 * 單據圖片上傳權限受限提示卡（僅限高級會員與系統管理者使用）
 */
export default function UploadPermissionNotice({ compact = false }: UploadPermissionNoticeProps) {
  return (
    <div
      className={`rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 ${
        compact ? 'p-3.5' : 'p-4'
      } flex items-start gap-3`}
    >
      <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5">
        <Lock className="h-4 w-4" />
      </div>
      <div className="space-y-1 text-xs sm:text-sm leading-relaxed">
        <div className="flex flex-wrap items-center gap-2 font-bold text-foreground">
          <span>單據圖片上傳功能僅限「高級會員」與「系統管理者」使用</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <Sparkles className="h-3 w-3" />
            需升級會員等級
          </span>
        </div>
        <p className="text-muted-foreground text-xs sm:text-sm">
          您目前的群組等級為「<strong className="text-foreground">一般會員 (Lv.1)</strong>」，無法透過表單或附件面板上傳單據照片。如需開通圖片上傳功能，請聯繫系統管理員至後台為您的帳號提升為「高級會員」。
        </p>
      </div>
    </div>
  );
}
