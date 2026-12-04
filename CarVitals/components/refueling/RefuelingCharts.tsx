'use client';

import { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { TrendingUp, Fuel } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePreferences } from '@/components/PreferencesProvider';
import { useViewport } from '@/components/ViewportProvider';
import {
  convertFuelEconomy,
  getFuelEconomyUnitLabel,
  getCurrencySymbol,
} from '@/lib/preferences';

interface RefuelChartRecord {
  refuel_date: string;
  plate_number: string;
  fuel_efficiency: number;
  unit_price: number;
  total_amount: number;
  liters: number;
}

export default function RefuelingCharts({
  records,
  avgEfficiency,
}: {
  records: RefuelChartRecord[];
  avgEfficiency: number;
}) {
  const t = useTranslations('refueling.charts');
  const { preferences } = usePreferences();
  const { isMobile } = useViewport();
  const ecoUnit = preferences.fuelEconomyUnit;
  const ecoLabel = getFuelEconomyUnitLabel(ecoUnit);
  const currencySymbol = getCurrencySymbol(preferences.currency);

  // 取最近 35 筆時間正序的有效紀錄繪製趨勢
  const { efficiencySeries, priceSeries } = useMemo(() => {
    const chronological = [...records].reverse();

    const eff = chronological
      .filter((r) => r.fuel_efficiency > 0 && r.fuel_efficiency < 120)
      .slice(-35)
      .map((r) => ({
        date: r.refuel_date?.slice(2) || '',
        efficiency: convertFuelEconomy(r.fuel_efficiency, ecoUnit),
        plate: r.plate_number,
      }));

    const price = chronological
      .filter((r) => r.unit_price > 0)
      .slice(-35)
      .map((r) => ({
        date: r.refuel_date?.slice(2) || '',
        unitPrice: Number(r.unit_price),
        totalAmount: Math.round(Number(r.total_amount) || 0),
        plate: r.plate_number,
      }));

    return { efficiencySeries: eff, priceSeries: price };
  }, [records, ecoUnit]);

  const convertedAvg = avgEfficiency > 0 ? convertFuelEconomy(avgEfficiency, ecoUnit) : 0;

  if (efficiencySeries.length < 2 && priceSeries.length < 2) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 左側：區間油耗趨勢圖 */}
      {efficiencySeries.length >= 2 && (
        <div className="p-5 rounded-2xl bg-card border border-border shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-500" />
                {t('efficiencyTitle', { unit: ecoLabel })}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('efficiencySubtitle', { count: efficiencySeries.length, avg: convertedAvg, unit: ecoLabel })}
              </p>
            </div>
          </div>

          <div className="h-52 sm:h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={efficiencySeries} margin={{ top: 10, right: isMobile ? 6 : 12, left: isMobile ? -20 : -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="effGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                  axisLine={{ stroke: 'hsl(var(--border))' }}
                  tickLine={false}
                  minTickGap={20}
                />
                <YAxis
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  domain={['auto', 'auto']}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.75rem',
                    color: 'hsl(var(--foreground))',
                    fontSize: '12px',
                  }}
                  formatter={(value: any) => [`${value} ${ecoLabel}`, t('efficiencySeriesName')]}
                />
                {convertedAvg > 0 && (
                  <ReferenceLine
                    y={convertedAvg}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="efficiency"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#effGradient)"
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 右側：油價波動趨勢圖 */}
      {priceSeries.length >= 2 && (
        <div className="p-5 rounded-2xl bg-card border border-border shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <Fuel className="h-4 w-4 text-amber-500" />
                {t('priceTitle', { symbol: currencySymbol })}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('priceSubtitle', { count: priceSeries.length })}
              </p>
            </div>
          </div>

          <div className="h-52 sm:h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={priceSeries} margin={{ top: 10, right: isMobile ? 6 : 12, left: isMobile ? -20 : -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                  axisLine={{ stroke: 'hsl(var(--border))' }}
                  tickLine={false}
                  minTickGap={20}
                />
                <YAxis
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  domain={['auto', 'auto']}
                  tickFormatter={(v) => `${currencySymbol}${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.75rem',
                    color: 'hsl(var(--foreground))',
                    fontSize: '12px',
                  }}
                  formatter={(value: any) => [`${currencySymbol} ${value} /L`, t('priceSeriesName')]}
                />
                <Line
                  type="monotone"
                  dataKey="unitPrice"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 2.5, fill: '#f59e0b' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
