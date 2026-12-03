'use client';

import { useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { PieChart as PieIcon, BarChart3 } from 'lucide-react';
import { usePreferences } from '@/components/PreferencesProvider';
import { useViewport } from '@/components/ViewportProvider';
import { formatCurrency, getCurrencySymbol } from '@/lib/preferences';

const PALETTE = [
  '#3b82f6',
  '#10b981',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#f43f5e',
  '#64748b',
];

interface ExpenseChartRecord {
  expense_date: string;
  expense_category: string;
  total_amount: number;
}

export default function ExpenseCharts({
  records,
  categoryTotals,
  totalSpent,
}: {
  records: ExpenseChartRecord[];
  categoryTotals: Record<string, number>;
  totalSpent: number;
}) {
  const { preferences } = usePreferences();
  const { isMobile } = useViewport();
  const currency = preferences.currency;
  const currencySymbol = getCurrencySymbol(currency);

  const { pieData, yearlyData } = useMemo(() => {
    const pie = Object.entries(categoryTotals)
      .map(([name, value], idx) => ({
        name,
        value: Math.round(Number(value) || 0),
        color: PALETTE[idx % PALETTE.length],
      }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);

    const yearMap = new Map<string, number>();
    records.forEach((r) => {
      const year = String(r.expense_date || '').slice(0, 4);
      if (!year || year.length < 4) return;
      yearMap.set(year, (yearMap.get(year) || 0) + (Number(r.total_amount) || 0));
    });

    const yearly = Array.from(yearMap.entries())
      .map(([year, amount]) => ({ year, amount: Math.round(amount) }))
      .sort((a, b) => a.year.localeCompare(b.year));

    return { pieData: pie, yearlyData: yearly };
  }, [records, categoryTotals]);

  if (pieData.length === 0 && yearlyData.length === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 左側：年度支出分布長條圖 */}
      <div className="p-5 rounded-2xl bg-card border border-border shadow-sm space-y-4">
        <div>
          <h3 className="text-base font-black text-foreground flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" />
            歷年其他費用支出趨勢
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            各年度規費、保險、停車與雜項合計金額
          </p>
        </div>

        <div className="h-52 sm:h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={yearlyData} margin={{ top: 10, right: isMobile ? 6 : 12, left: isMobile ? -16 : 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="year"
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                axisLine={{ stroke: 'hsl(var(--border))' }}
                tickLine={false}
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
                formatter={(value: any) => [formatCurrency(Number(value), currency), '年度費用']}
              />
              <Bar dataKey="amount" name="年度支出" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 右側：費用類別佔比環形圖 */}
      <div className="p-5 rounded-2xl bg-card border border-border shadow-sm space-y-4">
        <div>
          <h3 className="text-base font-black text-foreground flex items-center gap-2">
            <PieIcon className="h-4 w-4 text-primary" />
            各類費用佔比視覺分析
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            共計 {pieData.length} 個費用類別，總額 {formatCurrency(totalSpent, currency)}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
          <div className="h-44 sm:h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={isMobile ? 38 : 45}
                  outerRadius={isMobile ? 60 : 72}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {pieData.map((entry, idx) => (
                    <Cell key={`exp-cell-${idx}`} fill={entry.color} stroke="none" />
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
                    `${formatCurrency(Number(value), currency)} (${totalSpent > 0 ? Math.round((Number(value) / totalSpent) * 100) : 0}%)`,
                    name,
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {pieData.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 truncate">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                  <span className="font-medium text-foreground truncate">{item.name}</span>
                </div>
                <span className="font-mono font-bold text-muted-foreground shrink-0 ml-2">
                  {totalSpent > 0 ? Math.round((item.value / totalSpent) * 100) : 0}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
