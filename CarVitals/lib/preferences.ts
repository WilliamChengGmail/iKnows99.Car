// lib/preferences.ts
// 使用者環境偏好型別定義、預設值、強調色色票對照與單位換算工具

export interface UserPreferences {
  theme: 'dark' | 'light' | 'system' | string;
  accentColor: 'blue' | 'emerald' | 'violet' | 'amber' | 'rose' | 'cyan' | string;
  locale: 'zh-TW' | 'en' | string;
  distanceUnit: 'km' | 'mi' | string;
  volumeUnit: 'L' | 'gal' | string;
  fuelEconomyUnit: 'km/L' | 'L/100km' | 'mpg' | string;
  currency: 'TWD' | 'USD' | 'EUR' | 'JPY' | string;
  defaultLanding: string;
  alertMileageThreshold: number;
  alertDaysThreshold: number;
  modules: {
    notifications?: {
      maintenanceAlerts?: boolean;
      fuelLogsReminder?: boolean;
      monthlyDigest?: boolean;
    };
    [key: string]: any;
  };
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  accentColor: 'blue',
  locale: 'zh-TW',
  distanceUnit: 'km',
  volumeUnit: 'L',
  fuelEconomyUnit: 'km/L',
  currency: 'TWD',
  defaultLanding: '/dashboard',
  alertMileageThreshold: 1000,
  alertDaysThreshold: 30,
  modules: {
    notifications: {
      maintenanceAlerts: true,
      fuelLogsReminder: true,
      monthlyDigest: true,
    },
  },
};

export const ACCENT_THEME_MAP: Record<
  string,
  {
    light: { primary: string; primaryForeground: string; ring: string };
    dark: { primary: string; primaryForeground: string; ring: string };
  }
> = {
  blue: {
    light: { primary: '220 90% 56%', primaryForeground: '210 20% 98%', ring: '220 90% 56%' },
    dark: { primary: '217.2 91.2% 59.8%', primaryForeground: '222.2 47.4% 11.2%', ring: '217.2 91.2% 59.8%' },
  },
  emerald: {
    light: { primary: '160 84% 39%', primaryForeground: '210 20% 98%', ring: '160 84% 39%' },
    dark: { primary: '158 64% 52%', primaryForeground: '160 80% 10%', ring: '158 64% 52%' },
  },
  violet: {
    light: { primary: '262 83% 58%', primaryForeground: '210 20% 98%', ring: '262 83% 58%' },
    dark: { primary: '263 70% 65%', primaryForeground: '260 60% 10%', ring: '263 70% 65%' },
  },
  amber: {
    light: { primary: '38 92% 45%', primaryForeground: '210 20% 98%', ring: '38 92% 45%' },
    dark: { primary: '43 96% 56%', primaryForeground: '35 80% 10%', ring: '43 96% 56%' },
  },
  rose: {
    light: { primary: '347 77% 50%', primaryForeground: '210 20% 98%', ring: '347 77% 50%' },
    dark: { primary: '349 89% 60%', primaryForeground: '350 70% 10%', ring: '349 89% 60%' },
  },
  cyan: {
    light: { primary: '192 91% 36%', primaryForeground: '210 20% 98%', ring: '192 91% 36%' },
    dark: { primary: '188 94% 48%', primaryForeground: '195 80% 10%', ring: '188 94% 48%' },
  },
};

export function mergePreferences(rawJson: string | null | undefined, fallbackTheme?: string | null, fallbackLocale?: string | null): UserPreferences {
  let parsed: any = {};
  if (rawJson) {
    try {
      parsed = JSON.parse(String(rawJson));
    } catch {
      parsed = {};
    }
  }
  return {
    ...DEFAULT_PREFERENCES,
    ...parsed,
    theme: parsed.theme || fallbackTheme || DEFAULT_PREFERENCES.theme,
    locale: parsed.locale || fallbackLocale || DEFAULT_PREFERENCES.locale,
    alertMileageThreshold: Number(parsed.alertMileageThreshold) > 0 ? Number(parsed.alertMileageThreshold) : DEFAULT_PREFERENCES.alertMileageThreshold,
    alertDaysThreshold: Number(parsed.alertDaysThreshold) > 0 ? Number(parsed.alertDaysThreshold) : DEFAULT_PREFERENCES.alertDaysThreshold,
    modules: {
      ...DEFAULT_PREFERENCES.modules,
      ...(parsed.modules || {}),
      notifications: {
        ...DEFAULT_PREFERENCES.modules.notifications,
        ...(parsed.modules?.notifications || {}),
      },
    },
  };
}

const KM_TO_MI = 0.621371;
const L_TO_GAL = 0.264172;
const KML_TO_MPG = 2.35215;

export function convertDistance(km: number, unit: string): number {
  if (!km) return 0;
  return unit === 'mi' ? Math.round(km * KM_TO_MI) : Math.round(km);
}

export function getDistanceUnitLabel(unit: string): string {
  return unit === 'mi' ? 'mi' : 'km';
}

export function formatDistance(km: number, unit: string): string {
  return `${convertDistance(km, unit).toLocaleString()} ${getDistanceUnitLabel(unit)}`;
}

export function convertVolume(liters: number, unit: string): number {
  if (!liters) return 0;
  const val = unit === 'gal' ? liters * L_TO_GAL : liters;
  return Math.round(val * 100) / 100;
}

export function getVolumeUnitLabel(unit: string): string {
  return unit === 'gal' ? 'gal' : 'L';
}

export function convertFuelEconomy(kmPerLiter: number, unit: string): number {
  if (!kmPerLiter || kmPerLiter <= 0) return 0;
  if (unit === 'L/100km') {
    return Math.round((100 / kmPerLiter) * 100) / 100;
  }
  if (unit === 'mpg') {
    return Math.round(kmPerLiter * KML_TO_MPG * 100) / 100;
  }
  return Math.round(kmPerLiter * 100) / 100;
}

export function getFuelEconomyUnitLabel(unit: string): string {
  if (unit === 'L/100km') return 'L/100km';
  if (unit === 'mpg') return 'MPG';
  return 'km/L';
}

export function getCurrencySymbol(currency: string): string {
  switch (currency) {
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    case 'JPY':
      return '¥';
    case 'TWD':
    default:
      return 'NT$';
  }
}

export function formatCurrency(amount: number, currency: string): string {
  const symbol = getCurrencySymbol(currency);
  return `${symbol} ${Math.round(amount || 0).toLocaleString()}`;
}
