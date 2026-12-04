'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Car, Bike, Zap, Wrench, AlertTriangle, CheckCircle, ShieldAlert, Clock, Gauge } from 'lucide-react';
import type { ComponentHealth } from '@/lib/health';
import { normalizeVehicleType, isMotorcycleVehicle } from '@/lib/vehicle-types';
import { usePreferences } from '@/components/PreferencesProvider';
import { convertDistance, getDistanceUnitLabel } from '@/lib/preferences';
import DashboardAnalyticsCharts from './DashboardAnalyticsCharts';

export default function DashboardHealthPanel({
  locale,
}: {
  locale: string;
}) {
  const t = useTranslations('dashboard');
  const tVehicles = useTranslations('vehicles');
  const searchParams = useSearchParams();
  const initialVehicleId = searchParams.get('vehicleId') || '';
  const { preferences } = usePreferences();
  const distUnit = preferences.distanceUnit;
  const distLabel = getDistanceUnitLabel(distUnit);

  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(initialVehicleId);
  const [components, setComponents] = useState<ComponentHealth[]>([]);
  const [summary, setSummary] = useState({
    dangerCount: 0,
    warningCount: 0,
    goodCount: 0,
    overallScore: 100,
  });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'alert' | 'good'>('all');

  const fetchHealthData = async (vId?: string) => {
    try {
      setLoading(true);
      const url = vId ? `/api/dashboard/status?vehicleId=${vId}` : '/api/dashboard/status';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setVehicles(data.vehicles || []);
        if (data.selectedVehicle) {
          setSelectedVehicleId(data.selectedVehicle.vehicle_id);
        }
        setComponents(data.components || []);
        if (data.summary) {
          setSummary(data.summary);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealthData(initialVehicleId || undefined);
  }, [initialVehicleId]);

  const handleSelectVehicle = (vId: string) => {
    setSelectedVehicleId(vId);
    fetchHealthData(vId);
  };

  const selectedVehicle = vehicles.find(v => v.vehicle_id === selectedVehicleId) || vehicles[0];

  const filteredComponents = components.filter(c => {
    if (filter === 'alert') return c.status === 'danger' || c.status === 'warning';
    if (filter === 'good') return c.status === 'good';
    return true;
  });

  const getLocalizedStatusText = (c: ComponentHealth) => t(`health.status.${c.status}`);
  const getLocalizedSuggestedAction = (c: ComponentHealth) => {
    if (c.status === 'good') return t('health.action.good');
    const isKmExpired = c.remainingKm !== null && c.remainingKm <= 0;
    const isDaysExpired = c.remainingDays !== null && c.remainingDays <= 0;
    if (c.status === 'danger') {
      if (isKmExpired && isDaysExpired) return t('health.action.dangerBoth');
      if (isKmExpired) {
        return t('health.action.dangerDistance', {
          distance: convertDistance(Math.abs(c.remainingKm || 0), distUnit).toLocaleString(),
          unit: distLabel,
        });
      }
      return t('health.action.dangerDays', { days: Math.abs(c.remainingDays || 0) });
    }
    if (c.remainingKm !== null && c.remainingKm <= (preferences.alertMileageThreshold || 1000)) {
      return t('health.action.warningDistance', {
        distance: convertDistance(Math.max(0, c.remainingKm), distUnit).toLocaleString(),
        unit: distLabel,
      });
    }
    return t('health.action.warningDays', { days: Math.max(0, c.remainingDays || 0) });
  };

  if (loading && vehicles.length === 0) {
    return <div className="p-8 text-center text-muted-foreground text-sm">{t('health.calculating')}</div>;
  }

  if (vehicles.length === 0) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* 1. 愛車切換分頁 */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-border">
        {vehicles.map((v) => {
          const isSelected = v.vehicle_id === selectedVehicleId;
          const vType = normalizeVehicleType(v.vehicle_type, v.fuel_type);
          return (
            <button
              key={v.vehicle_id}
              onClick={() => handleSelectVehicle(v.vehicle_id)}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                isSelected
                  ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20 scale-[1.02]'
                  : 'bg-card border border-border text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {isMotorcycleVehicle(vType) ? (
                <Bike className="h-4 w-4 shrink-0" />
              ) : vType === 'car_ev' ? (
                <Zap className="h-4 w-4 shrink-0" />
              ) : (
                <Car className="h-4 w-4 shrink-0" />
              )}
              <span>{v.nickname || v.plate_number}</span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                isSelected ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted/80 text-muted-foreground'
              }`}>
                {tVehicles(`types.${vType}` as any)}
              </span>
              <span className={`text-xs font-mono px-2 py-0.5 rounded ${
                isSelected ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
              }`}>
                {v.plate_number}
              </span>
            </button>
          );
        })}
      </div>

      {/* 2. 車輛即時健康狀態摘要看板 */}
      {selectedVehicle && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* 健康總分 */}
          <div className="p-6 rounded-3xl border border-border bg-card shadow-sm flex flex-col justify-between">
            <span className="text-xs sm:text-sm font-bold text-muted-foreground uppercase tracking-wider">{t('health.overallScore')}</span>
            <div className="flex items-baseline gap-2 my-2">
              <span className={`text-4xl font-black ${
                summary.overallScore >= 80 ? 'text-emerald-500' : summary.overallScore >= 60 ? 'text-amber-500' : 'text-destructive'
              }`}>
                {summary.overallScore}
              </span>
              <span className="text-sm font-bold text-muted-foreground">{t('health.scoreOutOf')}</span>
            </div>
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              {summary.overallScore >= 80 ? (
                <span className="text-emerald-500 flex items-center gap-1.5"><CheckCircle className="h-4 w-4" /> {t('health.stateGood')}</span>
              ) : summary.overallScore >= 60 ? (
                <span className="text-amber-500 flex items-center gap-1.5"><AlertTriangle className="h-4 w-4" /> {t('health.stateWarning')}</span>
              ) : (
                <span className="text-destructive flex items-center gap-1.5"><ShieldAlert className="h-4 w-4" /> {t('health.stateDanger')}</span>
              )}
            </div>
          </div>

          {/* 目前累積行駛里程 */}
          <div className="p-6 rounded-3xl border border-border bg-card shadow-sm flex flex-col justify-between">
            <span className="text-xs sm:text-sm font-bold text-muted-foreground uppercase tracking-wider">{t('health.accumulatedMileage')}</span>
            <div className="my-2">
              <span className="text-2xl sm:text-3xl font-black font-mono text-foreground">
                {convertDistance(Number(selectedVehicle.current_mileage || 0), distUnit).toLocaleString()}
              </span>
              <span className="text-sm text-muted-foreground ml-1.5">{distLabel}</span>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">{t('health.mileageBaselineDesc')}</p>
          </div>

          {/* 警示零件統計 */}
          <div className="p-6 rounded-3xl border border-border bg-card shadow-sm flex flex-col justify-between">
            <span className="text-xs sm:text-sm font-bold text-muted-foreground uppercase tracking-wider">{t('health.dueAndOverdue')}</span>
            <div className="flex items-center gap-3 my-2">
              <div className="flex items-center gap-1.5">
                <span className="text-3xl font-black text-destructive">{summary.dangerCount}</span>
                <span className="text-sm text-muted-foreground">{t('health.overdueShort')}</span>
              </div>
              <div className="h-6 w-px bg-border" />
              <div className="flex items-center gap-1.5">
                <span className="text-3xl font-black text-amber-500">{summary.warningCount}</span>
                <span className="text-sm text-muted-foreground">{t('health.warningShort')}</span>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">{t('health.suggestService')}</p>
          </div>

          {/* 正常零件統計 */}
          <div className="p-6 rounded-3xl border border-border bg-card shadow-sm flex flex-col justify-between">
            <span className="text-xs sm:text-sm font-bold text-muted-foreground uppercase tracking-wider">{t('health.goodComponents')}</span>
            <div className="my-2">
              <span className="text-3xl font-black text-emerald-500">{summary.goodCount}</span>
              <span className="text-sm text-muted-foreground ml-1.5">{t('health.componentsUnit')}</span>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">{t('health.withinLifespan')}</p>
          </div>
        </div>
      )}

      {/* 2.5 養護支出趨勢與花費結構統計圖表 */}
      <DashboardAnalyticsCharts vehicleId={selectedVehicleId} />

      {/* 3. 各零件即時消耗進度條面板 */}
      <div className="rounded-3xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg sm:text-xl font-black text-foreground flex items-center gap-2">
              <Wrench className="h-5 w-5 text-primary" />
              {t('health.monitorTitle')}
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              {t('health.monitorDesc')}
            </p>
          </div>

          {/* 快速篩選按鈕 */}
          <div className="flex rounded-xl bg-muted p-1 text-xs sm:text-sm font-bold">
            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                filter === 'all' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('health.filterAll', { count: components.length })}
            </button>
            <button
              onClick={() => setFilter('alert')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                filter === 'alert' ? 'bg-card text-amber-500 shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('health.filterAlert', { count: summary.dangerCount + summary.warningCount })}
            </button>
            <button
              onClick={() => setFilter('good')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                filter === 'good' ? 'bg-card text-emerald-500 shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('health.filterGood', { count: summary.goodCount })}
            </button>
          </div>
        </div>

        {filteredComponents.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm">
            {components.length === 0
              ? t('health.emptyNoItems')
              : t('health.emptyFiltered')}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filteredComponents.map((c, idx) => {
              const isDanger = c.status === 'danger';
              const isWarning = c.status === 'warning';

              return (
                <div key={idx} className="p-5 sm:p-6 hover:bg-muted/20 transition-colors space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-xl ${
                        isDanger ? 'bg-destructive/10 text-destructive' : isWarning ? 'bg-amber-500/10 text-amber-500' : 'bg-emerald-500/10 text-emerald-500'
                      }`}>
                        <Wrench className="h-4 w-4" />
                      </div>
                      <div>
                        <span className="text-base sm:text-lg font-extrabold text-foreground">{c.itemName}</span>
                        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground mt-0.5">
                          {c.lastReplacedDate && (
                            <span className="flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" /> {t('health.lastReplaced')}{c.lastReplacedDate.split(' ')[0]}
                            </span>
                          )}
                          {c.lastReplacedMileage > 0 && (
                            <span className="flex items-center gap-1 font-mono">
                              <Gauge className="h-3.5 w-3.5" /> @ {convertDistance(c.lastReplacedMileage, distUnit).toLocaleString()} {distLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-auto">
                      <div className="text-right">
                        <span className={`px-3 py-1 rounded-full text-xs sm:text-sm font-bold ${
                          isDanger
                            ? 'bg-destructive/10 text-destructive border border-destructive/20'
                            : isWarning
                            ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                            : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                        }`}>
                          {getLocalizedStatusText(c)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 壽命消耗進度條 */}
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm font-medium text-muted-foreground">
                      <span>{t('health.usedRatio')}<strong className="text-foreground">{c.percentageUsed}%</strong></span>
                      <span className="font-mono">
                        {c.remainingKm !== null && (
                          c.remainingKm <= 0
                            ? <span className="text-destructive font-bold">{t('health.overdueDistance', { distance: convertDistance(Math.abs(c.remainingKm), distUnit).toLocaleString(), unit: distLabel })}</span>
                            : <span>{t('health.remainingDistance', { distance: convertDistance(c.remainingKm, distUnit).toLocaleString(), unit: distLabel })}</span>
                        )}
                        {c.remainingDays !== null && (
                          <span className="ml-2">
                            {c.remainingDays <= 0
                              ? <span className="text-destructive font-bold">{t('health.overdueDays', { days: Math.abs(c.remainingDays) })}</span>
                              : <span>{t('health.remainingDays', { days: c.remainingDays })}</span>}
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="w-full h-3.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isDanger ? 'bg-destructive' : isWarning ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(5, c.percentageUsed))}%` }}
                      />
                    </div>
                  </div>

                  {/* 建議處置提示 */}
                  {(isDanger || isWarning) && (
                    <p className={`text-sm font-semibold flex items-center gap-1.5 ${
                      isDanger ? 'text-destructive' : 'text-amber-500'
                    }`}>
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      {getLocalizedSuggestedAction(c)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

