// lib/image-compress.ts
// 客戶端圖片智慧壓縮工具：縮小超高解析度手機照片並轉為高畫質 JPEG，確保本機與 Vercel Serverless 順暢上傳

export interface CompressedImage {
  fileName: string;
  mimeType: string;
  fileSize: number;
  dataUrl: string;
}

export async function compressImageFile(
  file: File,
  maxDimension = 1440,
  quality = 0.78
): Promise<CompressedImage> {
  const isImageMime = file.type ? file.type.startsWith('image/') : false;
  const isImageExt = /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name || '');
  if (!isImageMime && !isImageExt) {
    throw new Error(`檔案「${file.name}」不是支援的圖片格式`);
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`無法讀取檔案 ${file.name}`));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(`無法解析圖片 ${file.name}`));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('瀏覽器不支援 Canvas 壓縮'));
          return;
        }

        // 填入白色背景避免 PNG 透明底轉 JPEG 變黑
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        // 若壓縮後仍接近伺服器上限，逐步調降 JPEG 品質確保可順利儲存
        for (const fallbackQuality of [0.6, 0.45, 0.3]) {
          if (dataUrl.length <= 2_600_000) break;
          dataUrl = canvas.toDataURL('image/jpeg', fallbackQuality);
        }
        const estimatedBytes = Math.round((dataUrl.length * 3) / 4);

        const baseName = file.name.replace(/\.[^.]+$/, '');
        resolve({
          fileName: `${baseName}.jpg`,
          mimeType: 'image/jpeg',
          fileSize: estimatedBytes,
          dataUrl,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** 批次壓縮並上傳單據照片至指定紀錄 */
export async function uploadRecordAttachments(
  type: 'maintenance' | 'refueling' | 'expenses',
  recordId: string,
  files: File[]
): Promise<void> {
  for (const file of files) {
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
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `上傳「${file.name}」失敗`);
    }
  }
}
