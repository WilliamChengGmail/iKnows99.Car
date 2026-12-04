// lib/catalog-helpers.ts
// 維修項目與零件品項主檔分類、型別與雙語顯示輔助（支援汽車／電動車／機車）

export const SERVICE_CATEGORIES = [
  '定期保養',
  '引擎系統',
  '煞車底盤',
  '變速箱傳動',
  '電系空調',
  '輪胎定位',
  '外觀車體',
  '其他維修',
  '高壓電驅系統',
  '油水耗材更換',
  '驗車定檢召回',
  '美容清潔鍍膜',
  '道路救援急修',
] as const;

export interface ServiceCategoryItem {
  id: number;
  category_name: string;
  category_name_en?: string;
  is_active: number;
  sort_order: number;
  usage_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface CategorySuggestionItem {
  suggested_name: string;
  request_count: number;
  latest_date: string;
  sample_titles: string;
  plates: string;
}

export const PART_CATEGORIES = [
  '油品耗材',
  '濾網濾芯',
  '煞車系統',
  '引擎點火',
  '底盤輪胎',
  '電系照明',
  '工資與其他',
] as const;

export interface ServicePresetPart {
  part_id: number;
  part_name: string;
  part_name_en?: string;
  category?: string;
  vehicle_type?: string;
  default_spec?: string;
  default_spec_en?: string;
  default_lifespan_date?: string;
  default_lifespan_mileage?: number;
  default_unit_price?: number;
  default_quantity: number;
  sort_order: number;
}

export interface ServiceCatalogItem {
  id: number;
  service_name: string;
  service_name_en?: string;
  category: string;
  vehicle_type?: string;
  default_notes: string;
  default_notes_en?: string;
  is_active: number;
  sort_order: number;
  usage_count?: number;
  preset_parts?: ServicePresetPart[];
  created_at?: string;
  updated_at?: string;
}

export interface PartCatalogItem {
  id: number;
  part_name: string;
  part_name_en?: string;
  category: string;
  vehicle_type?: string;
  default_spec: string;
  default_spec_en?: string;
  default_lifespan_date: string;
  default_lifespan_mileage: number;
  default_unit_price: number;
  is_active: number;
  sort_order: number;
  usage_count?: number;
  created_at?: string;
  updated_at?: string;
}

/** 依當前語系優先取得目錄項目名稱，英文別名未填寫時自動退回原名稱 */
export function getLocalizedServiceName(
  item: { service_name: string; service_name_en?: string | null },
  locale: string
): string {
  if (locale === 'en' && item.service_name_en && item.service_name_en.trim()) {
    return item.service_name_en.trim();
  }
  return item.service_name;
}

export function getLocalizedCategoryName(
  item: { category_name: string; category_name_en?: string | null },
  locale: string
): string {
  if (locale === 'en' && item.category_name_en && item.category_name_en.trim()) {
    return item.category_name_en.trim();
  }
  return item.category_name;
}

export function getLocalizedServiceNotes(
  item: { default_notes?: string | null; default_notes_en?: string | null },
  locale: string
): string {
  if (locale === 'en' && item.default_notes_en && item.default_notes_en.trim()) {
    return item.default_notes_en.trim();
  }
  return item.default_notes || '';
}

export function getLocalizedPartName(
  item: { part_name: string; part_name_en?: string | null },
  locale: string
): string {
  if (locale === 'en' && item.part_name_en && item.part_name_en.trim()) {
    return item.part_name_en.trim();
  }
  return item.part_name;
}

export function getLocalizedPartSpec(
  item: { default_spec?: string | null; default_spec_en?: string | null },
  locale: string
): string {
  if (locale === 'en' && item.default_spec_en && item.default_spec_en.trim()) {
    return item.default_spec_en.trim();
  }
  return item.default_spec || '';
}

export function inferServiceCategory(name: string): string {
  const s = name || '';
  if (s.includes('煞車') || s.includes('剎車') || s.includes('碟盤') || s.includes('來令片') || s.includes('避震') || s.includes('三腳架') || s.includes('李子串')) return '煞車底盤';
  if (s.includes('變速箱') || s.includes('傳動') || s.includes('皮帶') || s.includes('普利') || s.includes('鏈條') || s.includes('鍊條') || s.includes('減速機')) return '變速箱傳動';
  if (s.includes('引擎') || s.includes('機油短少') || s.includes('積碳') || s.includes('節流閥') || s.includes('噴油嘴')) return '引擎系統';
  if (s.includes('輪胎') || s.includes('定位')) return '輪胎定位';
  if (s.includes('冷氣') || s.includes('空調') || s.includes('電瓶') || s.includes('大燈') || s.includes('燈泡') || s.includes('雨刷') || s.includes('車窗') || s.includes('後視鏡') || s.includes('後照鏡') || s.includes('電池') || s.includes('馬達') || s.includes('充電')) return '電系空調';
  if (s.includes('保養') || s.includes('定保') || s.includes('檢查') || s.includes('齒輪油')) return '定期保養';
  return '其他維修';
}

export function inferPartCategory(name: string): string {
  const s = name || '';
  if (s.includes('濾') || s.includes('芯') || s.toLowerCase().includes('hepa')) return '濾網濾芯';
  if (s.includes('機油') || s.includes('齒輪油') || s.includes('減速機') || s.includes('水箱精') || s.includes('冷卻液') || s.includes('清洗劑') || s.includes('添加劑') || s.includes('保養液') || s.includes('放油塞') || s.includes('墊片')) return '油品耗材';
  if (s.includes('煞車') || s.includes('剎車') || s.includes('來令')) return '煞車系統';
  if (s.includes('火星塞') || s.includes('考耳') || s.includes('皮帶') || s.includes('普利') || s.includes('進氣門') || s.includes('氣門') || s.includes('PCV') || s.includes('引擎')) return '引擎點火';
  if (s.includes('輪胎') || s.includes('傳動軸') || s.includes('避震') || s.includes('鏈條') || s.includes('鍊條') || s.includes('齒盤')) return '底盤輪胎';
  if (s.includes('電瓶') || s.includes('電池') || s.includes('燈泡') || s.includes('OSRAM') || s.includes('馬達') || s.includes('升降機') || s.includes('雨刷')) return '電系照明';
  if (s.includes('工資') || s.includes('平衡') || s.includes('校正') || s.includes('變速箱')) return '工資與其他';
  return '油品耗材';
}
