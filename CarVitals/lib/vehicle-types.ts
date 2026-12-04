// lib/vehicle-types.ts
// 車輛類型（燃油汽車 / 電動汽車 / 燃油機車 / 電動機車）與對應保養目錄規則

export const VEHICLE_TYPES = ['car_fuel', 'car_ev', 'moto_fuel', 'moto_ev'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const CATALOG_VEHICLE_SCOPES = [
  'all',
  'car_fuel',
  'car_ev',
  'moto_fuel',
  'moto_ev',
  'car',
  'motorcycle',
  'ev',
  'fuel',
] as const;
export type CatalogVehicleScope = (typeof CATALOG_VEHICLE_SCOPES)[number];

export function isValidVehicleType(val: string | null | undefined): val is VehicleType {
  return val === 'car_fuel' || val === 'car_ev' || val === 'moto_fuel' || val === 'moto_ev';
}

export function normalizeVehicleType(
  rawType: string | null | undefined,
  fuelType?: string | null | undefined
): VehicleType {
  if (isValidVehicleType(rawType)) {
    return rawType;
  }
  const f = String(fuelType || '').trim();
  if (f === '純電' || f.includes('EV') || f.includes('充電') || f.includes('換電')) {
    return 'car_ev';
  }
  return 'car_fuel';
}

export function isElectricVehicle(rawType: string | null | undefined, fuelType?: string | null): boolean {
  const normalized = normalizeVehicleType(rawType, fuelType);
  return normalized === 'car_ev' || normalized === 'moto_ev';
}

export function isMotorcycleVehicle(rawType: string | null | undefined): boolean {
  return rawType === 'moto_fuel' || rawType === 'moto_ev';
}

export function getDefaultFuelForVehicleType(type: VehicleType): string {
  switch (type) {
    case 'car_ev':
      return '純電';
    case 'moto_ev':
      return '換電 / 純電';
    case 'moto_fuel':
    case 'car_fuel':
    default:
      return '95無鉛汽油';
  }
}

export function getDefaultRefuelTypeForVehicleType(type: VehicleType): string {
  switch (type) {
    case 'car_ev':
      return '直流快充 (DC)';
    case 'moto_ev':
      return '換電 / 電池資費';
    case 'moto_fuel':
    case 'car_fuel':
    default:
      return '95無鉛';
  }
}

/** 判斷目錄項目適用範圍是否符合當前選擇之車輛類型 */
export function matchesCatalogVehicleScope(
  scope: string | null | undefined,
  vehicleType: VehicleType
): boolean {
  const s = (scope || 'all').trim();
  if (s === 'all' || s === '') return true;
  if (s === vehicleType) return true;
  if (s === 'car') return vehicleType === 'car_fuel' || vehicleType === 'car_ev';
  if (s === 'motorcycle') return vehicleType === 'moto_fuel' || vehicleType === 'moto_ev';
  if (s === 'ev') return vehicleType === 'car_ev' || vehicleType === 'moto_ev';
  if (s === 'fuel') return vehicleType === 'car_fuel' || vehicleType === 'moto_fuel';
  return false;
}

export interface MaintenancePresetSeed {
  item_name: string;
  spec_detail: string;
  lifespan_date: string;
  lifespan_mileage: string;
  quantity: string;
}

/** 依車型取得「一鍵帶入常用小保養」之零件細項範本 */
export function getSmallMaintenancePresets(vehicleType: VehicleType): MaintenancePresetSeed[] {
  switch (vehicleType) {
    case 'car_ev':
      return [
        {
          item_name: '高效空調濾網 (HEPA)',
          spec_detail: 'HEPA + 活性碳',
          lifespan_date: '1年',
          lifespan_mileage: '15000',
          quantity: '1',
        },
        {
          item_name: '減速機油',
          spec_detail: 'EV 專用驅動馬達齒輪油',
          lifespan_date: '2年',
          lifespan_mileage: '40000',
          quantity: '1',
        },
        {
          item_name: '煞車油',
          spec_detail: 'DOT 4 LV',
          lifespan_date: '2年',
          lifespan_mileage: '40000',
          quantity: '1',
        },
      ];
    case 'moto_fuel':
      return [
        {
          item_name: '機車機油',
          spec_detail: '10W-40',
          lifespan_date: '3個月',
          lifespan_mileage: '1000',
          quantity: '1',
        },
        {
          item_name: '齒輪油',
          spec_detail: '85W-140',
          lifespan_date: '6個月',
          lifespan_mileage: '2000',
          quantity: '1',
        },
        {
          item_name: '機車空氣濾清器',
          spec_detail: '原廠空濾',
          lifespan_date: '6個月',
          lifespan_mileage: '5000',
          quantity: '1',
        },
      ];
    case 'moto_ev':
      return [
        {
          item_name: '電動機車齒輪油',
          spec_detail: '專用齒輪油',
          lifespan_date: '1年',
          lifespan_mileage: '5000',
          quantity: '1',
        },
        {
          item_name: '高張力驅動鍊條 / 碳纖皮帶',
          spec_detail: '清潔潤滑／張力調整',
          lifespan_date: '1年',
          lifespan_mileage: '10000',
          quantity: '1',
        },
        {
          item_name: '電動機車碟煞來令片',
          spec_detail: '前／後煞車來令',
          lifespan_date: '1年',
          lifespan_mileage: '10000',
          quantity: '1',
        },
      ];
    case 'car_fuel':
    default:
      return [
        {
          item_name: '機油',
          spec_detail: '5W/20',
          lifespan_date: '6個月',
          lifespan_mileage: '10000',
          quantity: '4',
        },
        {
          item_name: '機油芯',
          spec_detail: '',
          lifespan_date: '1年',
          lifespan_mileage: '10000',
          quantity: '1',
        },
        {
          item_name: '放油塞',
          spec_detail: '',
          lifespan_date: '',
          lifespan_mileage: '',
          quantity: '1',
        },
      ];
  }
}
