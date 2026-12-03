'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { usePreferences } from '@/components/PreferencesProvider';
import { convertDistance, getDistanceUnitLabel } from '@/lib/preferences';
import {
  Car,
  Plus,
  X,
  Gauge,
  Fuel,
  AlertCircle,
  ShieldAlert,
  UserCheck,
  Wrench,
  Receipt,
  Activity,
  ChevronRight,
  CheckCircle2,
  Edit3,
  Calendar,
} from 'lucide-react';

export default function VehiclesClient({ locale }: { locale: string }) {
  const router = useRouter();
  const { preferences } = usePreferences();
  const distUnit = preferences.distanceUnit;
  const distLabel = getDistanceUnitLabel(distUnit);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  // 登記新車 Modal
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 新增表單欄位
  const [plateNumber, setPlateNumber] = useState('');
  const [nickname, setNickname] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [currentMileage, setCurrentMileage] = useState('');
  const [fuelType, setFuelType] = useState('95無鉛汽油');

  // 維護細節 / 編輯 Modal 狀態
  const [activeVehicle, setActiveVehicle] = useState<any>(null);
  const [editNickname, setEditNickname] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editMileage, setEditMileage] = useState('');
  const [editFuelType, setEditFuelType] = useState('95無鉛汽油');
  const [editDisplacement, setEditDisplacement] = useState('');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [updateSuccess, setUpdateSuccess] = useState('');

  const fetchVehicles = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/vehicles');
      if (res.ok) {
        const data = await res.json();
        setVehicles(data.vehicles || []);
        setIsAdmin(!!data.isAdmin);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, []);

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/vehicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate_number: plateNumber,
          nickname,
          brand,
          model,
          current_mileage: currentMileage ? Number(currentMileage) : 0,
          fuel_type: fuelType,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '新增失敗');

      setPlateNumber('');
      setNickname('');
      setBrand('');
      setModel('');
      setCurrentMileage('');
      setShowModal(false);
      fetchVehicles();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDetail = (v: any) => {
    setActiveVehicle(v);
    setEditNickname(v.nickname || '');
    setEditBrand(v.brand || '');
    setEditModel(v.model || '');
    setEditMileage(String(v.current_mileage || ''));
    setEditFuelType(v.fuel_type || '95無鉛汽油');
    setEditDisplacement(v.displacement || '');
    setUpdateError('');
    setUpdateSuccess('');
  };

  const handleUpdateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVehicle) return;
    setUpdateError('');
    setUpdateSuccess('');
    setUpdating(true);

    try {
      const res = await fetch('/api/vehicles', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicle_id: activeVehicle.vehicle_id,
          nickname: editNickname,
          brand: editBrand,
          model: editModel,
          current_mileage: editMileage ? Number(editMileage) : 0,
          fuel_type: editFuelType,
          displacement: editDisplacement,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '更新失敗');

      setUpdateSuccess('車籍資料已成功更新！');
      fetchVehicles();
      setTimeout(() => {
        setActiveVehicle(null);
      }, 1000);
    } catch (err: any) {
      setUpdateError(err.message);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">車籍資料管理</h1>
            {isAdmin && (
              <span className="px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-500 text-xs font-bold border border-purple-500/20">
                管理者唯讀監控
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {isAdmin
              ? '系統管理員模式：檢視全系統各車主名下之車輛檔案，管理員不可在此登記私人車輛'
              : '管理您所屬的所有車輛檔案與行駛里程'}
          </p>
        </div>

        {!isAdmin && (
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold shadow-md shadow-primary/20 transition-all cursor-pointer w-fit"
          >
            <Plus className="h-4 w-4" />
            登記新車輛
          </button>
        )}
      </div>

      {isAdmin && (
        <div className="p-4 rounded-2xl border border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-300 flex items-center gap-3 text-sm font-medium">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>
            管理者提示：系統管理員（admin）專門負責系統權限維運與數據監管，不持有私人車輛。如需登記車輛與保養維修，請登入車主帳號（例如: william）。
          </span>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-muted-foreground">載入車輛資料中...</div>
      ) : vehicles.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-3">
          <Car className="h-12 w-12 mx-auto text-muted-foreground/40" />
          <h3 className="text-lg font-bold text-foreground">目前尚無車輛資料</h3>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? '系統內尚無登記車輛' : '立即新增第一台車輛，開始記錄保養工單與油耗！'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {vehicles.map((v) => (
            <div
              key={v.vehicle_id}
              className="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-lg">
                      <Car className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="text-lg sm:text-xl font-black text-foreground">{v.nickname || v.plate_number}</h3>
                      <p className="text-xs sm:text-sm text-muted-foreground">{v.brand} {v.model}</p>
                    </div>
                  </div>
                  <span className="font-mono text-xs sm:text-sm px-2.5 py-1 rounded-md bg-muted text-foreground font-bold">
                    {v.plate_number}
                  </span>
                </div>

                {isAdmin && v.owner_username && (
                  <div className="px-3 py-1.5 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-300 text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                    <UserCheck className="h-4 w-4" />
                    車主帳號: <span className="font-bold">{v.owner_username}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/60">
                  <div className="space-y-0.5">
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Gauge className="h-3.5 w-3.5" /> 目前里程
                    </span>
                    <p className="text-base sm:text-lg font-extrabold font-mono text-foreground">
                      {convertDistance(Number(v.current_mileage || 0), distUnit).toLocaleString()} <span className="text-xs sm:text-sm font-normal text-muted-foreground">{distLabel}</span>
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Fuel className="h-3.5 w-3.5" /> 燃油種類
                    </span>
                    <p className="text-sm sm:text-base font-semibold text-foreground truncate">
                      {v.fuel_type || '無鉛汽油'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between text-xs sm:text-sm">
                <span className="text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  建檔: {v.created_at ? v.created_at.split(' ')[0] : '-'}
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenDetail(v)}
                  className="text-primary font-bold hover:underline cursor-pointer flex items-center gap-1 group/btn"
                >
                  <span>維護細節</span>
                  <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-0.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && !isAdmin && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border bg-card p-6 sm:p-7 shadow-2xl space-y-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-foreground">登記新車輛</h3>
                <p className="text-xs text-muted-foreground mt-0.5">建立專屬車籍，該車輛數據僅由您本人存取</p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleCreateVehicle} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    車牌號碼 *
                  </label>
                  <input
                    type="text"
                    required
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value)}
                    placeholder="例如: ABC-1234"
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-mono uppercase focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    車輛暱稱
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="例如: 小銀 / 上班代步車"
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    廠牌品牌
                  </label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="例如: Toyota / Honda"
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    車型型號
                  </label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="例如: RAV4 / Civic"
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    目前里程 (公里)
                  </label>
                  <input
                    type="number"
                    value={currentMileage}
                    onChange={(e) => setCurrentMileage(e.target.value)}
                    placeholder="例如: 45000"
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-mono focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    燃油類別
                  </label>
                  <select
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    <option value="95無鉛汽油">95無鉛汽油</option>
                    <option value="98無鉛汽油">98無鉛汽油</option>
                    <option value="92無鉛汽油">92無鉛汽油</option>
                    <option value="柴油">柴油</option>
                    <option value="油電混合">油電混合</option>
                    <option value="純電">純電</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-md shadow-primary/20 transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? '儲存中...' : '確認登記車輛'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 愛車維護細節與快捷導覽 Modal */}
      {activeVehicle && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border bg-card p-5 sm:p-8 shadow-2xl space-y-6 animate-in fade-in zoom-in-95 duration-200">
            {/* Modal 標題區 */}
            <div className="flex items-start justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-xl">
                  <Car className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs sm:text-sm px-2.5 py-0.5 rounded-md bg-muted text-foreground font-bold">
                      {activeVehicle.plate_number}
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black text-foreground">
                      {activeVehicle.nickname || activeVehicle.plate_number}
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                    車籍詳細資訊檢視、里程資料維護與專屬履歷快速導覽
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveVehicle(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* 專屬履歷快捷跳轉區 (Quick Access) */}
            <div className="space-y-2.5">
              <span className="text-xs sm:text-sm font-bold text-muted-foreground uppercase tracking-wider">
                此車專屬履歷快捷查詢
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => router.push(`/${locale}/maintenance?vehicleId=${activeVehicle.vehicle_id}`)}
                  className="p-3.5 rounded-xl border border-border bg-muted/30 hover:bg-muted hover:border-primary/40 transition-all text-left flex items-center justify-between group/link cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
                      <Wrench className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">保養工單</div>
                      <div className="text-xs text-muted-foreground">歷次保養與細項</div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover/link:translate-x-0.5 transition-transform" />
                </button>

                <button
                  type="button"
                  onClick={() => router.push(`/${locale}/refueling?vehicleId=${activeVehicle.vehicle_id}`)}
                  className="p-3.5 rounded-xl border border-border bg-muted/30 hover:bg-muted hover:border-primary/40 transition-all text-left flex items-center justify-between group/link cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500">
                      <Fuel className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">加油油耗</div>
                      <div className="text-xs text-muted-foreground">油耗與油資花費</div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover/link:translate-x-0.5 transition-transform" />
                </button>

                <button
                  type="button"
                  onClick={() => router.push(`/${locale}/expenses?vehicleId=${activeVehicle.vehicle_id}`)}
                  className="p-3.5 rounded-xl border border-border bg-muted/30 hover:bg-muted hover:border-primary/40 transition-all text-left flex items-center justify-between group/link cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-purple-500/10 text-purple-500">
                      <Receipt className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">其他費用</div>
                      <div className="text-xs text-muted-foreground">稅金/停車/保險</div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover/link:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </div>

            {/* 提示訊息 */}
            {updateError && (
              <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{updateError}</span>
              </div>
            )}

            {updateSuccess && (
              <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-sm font-semibold flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{updateSuccess}</span>
              </div>
            )}

            {/* 車籍維護編輯表單 */}
            <form onSubmit={handleUpdateVehicle} className="space-y-4 pt-2 border-t border-border">
              <div className="flex items-center gap-2">
                <Edit3 className="h-4 w-4 text-primary" />
                <span className="text-xs font-bold text-foreground uppercase tracking-wider">
                  修改與校正車籍資料
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    車輛暱稱 (例如: 白玉苦瓜)
                  </label>
                  <input
                    type="text"
                    value={editNickname}
                    onChange={(e) => setEditNickname(e.target.value)}
                    placeholder="自訂愛車暱稱"
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none font-semibold"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    當前總里程 (km)
                  </label>
                  <input
                    type="number"
                    value={editMileage}
                    onChange={(e) => setEditMileage(e.target.value)}
                    placeholder="目前累積里程數"
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-mono font-bold focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    車輛廠牌 (Brand)
                  </label>
                  <input
                    type="text"
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    placeholder="例如: Toyota"
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    車型款式 (Model)
                  </label>
                  <input
                    type="text"
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    placeholder="例如: RAV4"
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    燃油類別
                  </label>
                  <select
                    value={editFuelType}
                    onChange={(e) => setEditFuelType(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    <option value="95無鉛汽油">95無鉛汽油</option>
                    <option value="98無鉛汽油">98無鉛汽油</option>
                    <option value="92無鉛汽油">92無鉛汽油</option>
                    <option value="柴油">柴油</option>
                    <option value="油電混合">油電混合</option>
                    <option value="純電">純電</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground">
                    排氣量 (c.c.)
                  </label>
                  <input
                    type="text"
                    value={editDisplacement}
                    onChange={(e) => setEditDisplacement(e.target.value)}
                    placeholder="例如: 1987"
                    className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                <button
                  type="button"
                  onClick={() => setActiveVehicle(null)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  關閉
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-md shadow-primary/20 transition-all cursor-pointer disabled:opacity-50"
                >
                  {updating ? '儲存中...' : '儲存車籍修改'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
