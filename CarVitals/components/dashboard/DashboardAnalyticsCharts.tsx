'use client';

import { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { BarChart3, PieChart as PieIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePreferences } from '@/components/PreferencesProvider';
import { useViewport } from '@/components/ViewportProvider';
import { formatCurrency, getCurrencySymbol } from '@/lib/preferences';

interface MonthlyItem {
  month: string;
  maintenance: number;
  refueling: number;
  expenses: number;
  total: number;
}

interface YearlyItem {
  year: string;
  maintenance: number;
  refueling: number;
  expenses: number;
  total: number;
}

interface Breakdown {
  maintenanceTotal: number;
  refuelingTotal: number;
  expensesTotal: number;
  grandTotal: number;
}

const COLORS = {
  maintenance: '#10b981', // 翡翠綠
  refueling: '#f59e0b',   // 琥珀黃
  expenses: '#8b5cf6',    // 極光紫
};

export default function DashboardAnalyticsCharts({ vehicleId }: { vehicleId?: string }) {
  const t = useTranslations('dashboard.charts');
  const { preferences } = usePreferences();
  const { isMobile } = useViewport();
  const currency = preferences.currency;
  const currencySymbol = getCurrencySymbol(currency);

  const [mode, setMode] = useState<'yearly' | 'monthly'>('yearly');
  const [monthlyTrend, setMonthlyTrend] = useState<MonthlyItem[]>([]);
  const [yearlyTrend, setYearlyTrend] = useState<YearlyItem[]>([]);
  const [breakdown, setBreakdown] = useState<Breakdown | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchAnalytics = async () => {
      try {
        setLoading(true);
        const url = vehicleId
          ? `/api/analytics/overview?vehicleId=${encodeURIComponent(vehicleId)}`
          : '/api/analytics/overview';
        const res = await fetch(url);
        if (res.ok && active) {
          const data = await res.json();
          setMonthlyTrend(data.monthlyTrend || []);
          setYearlyTrend(data.yearlyTrend || []);
          setBreakdown(data.breakdown || null);
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchAnalytics();
    return () => {
      active = false;
    };
  }, [vehicleId]);

  const pieData = breakdown
    ? [
        { name: t('maintenanceLabel'), value: breakdown.maintenanceTotal, color: COLORS.maintenance },
        { name: t('refuelingLabel'), value: breakdown.refuelingTotal, color: COLORS.refueling },
        { name: t('expensesLabel'), value: breakdown.expensesTotal, color: COLORS.expenses },
      ].filter((d) => d.value > 0)
    : [];

  const chartData = mode === 'yearly' ? yearlyTrend : monthlyTrend;
  const xKey = mode === 'yearly' ? 'year' : 'month';

  if (loading && !breakdown) {
    return (
      <div className="p-8 rounded-3xl border border-border bg-card text-center text-sm text-muted-foreground">
        {t('loading')}
      </div>
    );
  }

  if (!breakdown || breakdown.grandTotal === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* 左側 2 欄：年度 / 月度養護支出堆疊長條圖 */}
      <div className="lg:col-span-2 p-6 rounded-3xl border border-border bg-card shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-black text-foreground flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              {t('trendTitle')}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {mode === 'yearly' ? t('trendYearlyDesc') : t('trendMonthlyDesc')}
            </p>
          </div>

          <div className="flex rounded-xl bg-muted p-1 text-xs font-bold self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setMode('yearly')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                mode === 'yearly' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('yearlyBtn')}
            </button>
            <button
              type="button"
              onClick={() => setMode('monthly')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                mode === 'monthly' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('monthlyBtn')}
            </button>
          </div>
        </div>

        <div className="h-56 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: isMobile ? 6 : 12, left: isMobile ? -16 : 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey={xKey}
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: isMobile ? 10 : 11 }}
                axisLine={{ stroke: 'hsl(var(--border))' }}
                tickLine={false}
                minTickGap={isMobile ? 24 : 12}
              />
              <YAxis
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) => `${currencySymbol}${val >= 1000 ? `${Math.round(val / 1000)}k` : val}`}
              />
              <Tooltip
                cursor={{ fill: 'hsl(var(--muted) / 0.4)' }}
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  borderColor: 'hsl(var(--border))',
                  borderRadius: '0.75rem',
                  color: 'hsl(var(--foreground))',
                  fontSize: '12px',
                }}
                formatter={(value: any, name: string) => [formatCurrency(Number(value), currency), name]}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              <Bar dataKey="maintenance" name={t('maintenanceLabel')} stackId="cost" fill={COLORS.maintenance} radius={[0, 0, 0, 0]} />
              <Bar dataKey="refueling" name={t('refuelingLabel')} stackId="cost" fill={COLORS.refueling} radius={[0, 0, 0, 0]} />
              <Bar dataKey="expenses" name={t('expensesLabel')} stackId="cost" fill={COLORS.expenses} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 右側 1 欄：歷史支出結構環形圖 */}
      <div className="p-6 rounded-3xl border border-border bg-card shadow-sm flex flex-col justify-between space-y-4">
        <div>
          <h3 className="text-lg font-black text-foreground flex items-center gap-2">
            <PieIcon className="h-5 w-5 text-primary" />
            {t('breakdownTitle')}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('grandTotal', { amount: formatCurrency(breakdown.grandTotal, currency) })}
          </p>
        </div>

        <div className="h-48 sm:h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={isMobile ? 42 : 52}
                outerRadius={isMobile ? 66 : 78}
                paddingAngle={4}
                dataKey="value"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  borderColor: 'hsl(var(--border))',
                  borderRadius: '0.75rem',
                  color: 'hsl(var(--foreground))',
                  fontSize: '12px',
                }}
                formatter={(value: any, name: string) => [
                  `${formatCurrency(Number(value), currency)} (${Math.round((Number(value) / breakdown.grandTotal) * 100)}%)`,
                  name,
                ]}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="space-y-2 pt-2 border-t border-border">
          {pieData.map((item) => (
            <div key={item.name} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span className="font-medium text-muted-foreground">{item.name}</span>
              </div>
              <div className="font-bold font-mono text-foreground">
                {formatCurrency(item.value, currency)}{' '}
                <span className="text-[11px] font-normal text-muted-foreground">
                  ({Math.round((item.value / breakdown.grandTotal) * 100)}%)
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
