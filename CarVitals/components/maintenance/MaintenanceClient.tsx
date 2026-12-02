'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Wrench, Calendar, Gauge, Plus, X, Search, ChevronRight, AlertCircle, Package, Pencil, Trash2, Paperclip, Camera } from 'lucide-react';
import { usePreferences } from '@/components/PreferencesProvider';
import { convertDistance, getDistanceUnitLabel, formatCurrency, getCurrencySymbol } from '@/lib/preferences';
import AttachmentManager from '@/components/common/AttachmentManager';
import { uploadRecordAttachments } from '@/lib/image-compress';

export default function MaintenanceClient({ locale }: { locale: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlVehicleId = searchParams.get('vehicleId') || '';

  const { preferences } = usePreferences();
  const distUnit = preferences.distanceUnit;
  const distLabel = getDistanceUnitLabel(distUnit);
  const currency = preferences.currency;
  const currencySymbol = getCurrencySymbol(currency);

  const [records, setRecords] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(urlVehicleId);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // 工單詳細 Modal
  const [activeRecord, setActiveRecord] = useState<any>(null);
  const [activeItems, setActiveItems] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // 新增 / 編輯工單 Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<any>(null);
  const [newVehicleId, setNewVehicleId] = useState(urlVehicleId);
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
  const [newMileage, setNewMileage] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newPaymentMethod, setNewPaymentMethod] = useState('現金');
  const [newNotes, setNewNotes] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 刪除確認 Modal
  const [deletingRecord, setDeletingRecord] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchRecords = async (vId = selectedVehicleId) => {
    try {
      setLoading(true);
      const url = vId ? `/api/maintenance?vehicleId=${vId}` : '/api/maintenance';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setRecords(data.records || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchVehicles = async () => {
    try {
      const res = await fetch('/api/vehicles');
      if (res.ok) {
        const data = await res.json();
        const vList = data.vehicles || [];
        setVehicles(vList);
        if (vList.length > 0) {
          setNewVehicleId((prev) => prev || urlVehicleId || vList[0].vehicle_id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, []);

  useEffect(() => {
    setSelectedVehicleId(urlVehicleId);
    if (urlVehicleId) {
      setNewVehicleId(urlVehicleId);
    }
    fetchRecords(urlVehicleId);
  }, [urlVehicleId]);

  const handleFilterVehicle = (vId: string) => {
    setSelectedVehicleId(vId);
    if (vId) {
      setNewVehicleId(vId);
      router.replace(`${pathname}?vehicleId=${encodeURIComponent(vId)}`, { scroll: false });
    } else {
      router.replace(pathname, { scroll: false });
    }
    fetchRecords(vId);
  };

  const handleOpenDetail = async (recordId: string) => {
    try {
      setLoadingDetail(true);
      const res = await fetch(`/api/maintenance/${recordId}`);
      if (res.ok) {
        const data = await res.json();
        setActiveRecord(data.record);
        setActiveItems(data.items || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingDetail(false);
    }
  };

  const openCreateModal = () => {
    setEditingRecord(null);
    setNewVehicleId(selectedVehicleId || vehicles[0]?.vehicle_id || '');
    setNewDate(new Date().toISOString().split('T')[0]);
    setNewMileage('');
    setNewTitle('');
    setNewAmount('');
    setNewPaymentMethod('現金');
    setNewNotes('');
    setPendingFiles([]);
    setError('');
    setShowAddModal(true);
  };

  const openEditModal = (r: any) => {
    setEditingRecord(r);
    setNewVehicleId(r.vehicle_id);
    setNewDate(r.record_date ? String(r.record_date).split(' ')[0] : new Date().toISOString().split('T')[0]);
    setNewMileage(r.mileage !== undefined && r.mileage !== null ? String(r.mileage) : '');
    setNewTitle(r.title || '');
    setNewAmount(r.total_amount !== undefined && r.total_amount !== null ? String(r.total_amount) : '');
    setNewPaymentMethod(r.payment_method || '現金');
    setNewNotes(r.notes || '');
    setPendingFiles([]);
    setError('');
    setShowAddModal(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const isEdit = !!editingRecord;
      const endpoint = isEdit ? `/api/maintenance/${editingRecord.record_id}` : '/api/maintenance';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicle_id: newVehicleId,
          record_date: newDate,
          mileage: newMileage ? Number(newMileage) : 0,
          title: newTitle,
          total_amount: newAmount ? Number(newAmount) : 0,
          payment_method: newPaymentMethod,
          notes: newNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || (isEdit ? '更新失敗' : '新增失敗'));

      const targetRecordId = isEdit ? editingRecord.record_id : data.record_id;
      if (pendingFiles.length > 0 && targetRecordId) {
        await uploadRecordAttachments('maintenance', targetRecordId, pendingFiles);
      }

      setShowAddModal(false);
      setEditingRecord(null);
      setPendingFiles([]);
      if (activeRecord && isEdit && activeRecord.record_id === editingRecord.record_id) {
        handleOpenDetail(editingRecord.record_id);
      }
      fetchRecords(selectedVehicleId);
      fetchVehicles();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!deletingRecord) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/maintenance/${deletingRecord.record_id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || '刪除失敗');
      }
      if (activeRecord?.record_id === deletingRecord.record_id) {
        setActiveRecord(null);
      }
      setDeletingRecord(null);
      fetchRecords(selectedVehicleId);
      fetchVehicles();
    } catch (err: any) {
      console.error(err);
    } finally {
      setDeleting(false);
    }
  };

  const filteredRecords = records.filter(r => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      r.title?.toLowerCase().includes(term) ||
      r.plate_number?.toLowerCase().includes(term) ||
      r.nickname?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* 標題與操作區 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground flex items-center gap-2">
            <Wrench className="h-6 w-6 text-primary" />
            維修保養履歷
          </h1>
          <p className="text-sm text-muted-foreground mt-1">完整追蹤保養工單主檔與所有更換之零件工單細項</p>
        </div>

        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold shadow-md shadow-primary/20 transition-all cursor-pointer w-fit"
        >
          <Plus className="h-4 w-4" />
          登記新保養工單
        </button>
      </div>

      {/* 車輛切換與搜尋列 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* 車輛快速篩選 */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => handleFilterVehicle('')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all shrink-0 ${
              selectedVehicleId === ''
                ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                : 'bg-card border border-border text-muted-foreground hover:bg-muted'
            }`}
          >
            全部愛車 ({records.length})
          </button>
          {vehicles.map((v) => (
            <button
              key={v.vehicle_id}
              onClick={() => handleFilterVehicle(v.vehicle_id)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all shrink-0 flex items-center gap-2 ${
                selectedVehicleId === v.vehicle_id
                  ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                  : 'bg-card border border-border text-muted-foreground hover:bg-muted'
              }`}
            >
              <span>{v.plate_number}</span>
              {v.nickname && <span className="text-xs opacity-80">({v.nickname})</span>}
            </button>
          ))}
        </div>

        {/* 搜尋框 */}
        <div className="relative w-full md:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="搜尋工單標題、車牌或車輛暱稱..."
            className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-border bg-card text-foreground text-xs focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>
      </div>

      {/* 工單列表表格 */}
      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-muted-foreground text-sm">載入保養工單中...</div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Wrench className="h-10 w-10 text-muted-foreground/40 mx-auto" />
            <p className="text-base font-bold text-foreground">尚無維修保養紀錄</p>
            <p className="text-xs text-muted-foreground">點擊上方按鈕建立第一筆保養工單，追蹤零件消耗壽命！</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filteredRecords.map((r) => (
              <div
                key={r.record_id}
                onClick={() => handleOpenDetail(r.record_id)}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-muted/30 transition-all cursor-pointer group"
              >
                <div className="flex items-start gap-4">
                  <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-500 shrink-0 mt-0.5">
                    <Wrench className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-black text-foreground group-hover:text-primary transition-colors">
                        {r.title}
                      </span>
                      <span className="font-mono text-xs px-2.5 py-0.5 rounded-lg bg-muted text-foreground font-bold inline-flex items-center gap-1">
                        <span>{r.plate_number}</span>
                        {r.nickname && <span className="text-muted-foreground font-medium">({r.nickname})</span>}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" /> {r.record_date}
                      </span>
                      {r.mileage > 0 && (
                        <span className="flex items-center gap-1 font-mono">
                          <Gauge className="h-3.5 w-3.5" /> {convertDistance(Number(r.mileage), distUnit).toLocaleString()} {distLabel}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Package className="h-3.5 w-3.5" /> {r.item_count || 0} 項零件細項
                      </span>
                      {Number(r.attachment_count || 0) > 0 && (
                        <span className="flex items-center gap-1 text-primary font-semibold">
                          <Paperclip className="h-3.5 w-3.5" /> {r.attachment_count} 張單據
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3">
                  <div className="text-right mr-2">
                    <p className="text-[11px] text-muted-foreground">工單總金額</p>
                    <p className="text-lg font-black font-mono text-emerald-500">
                      {formatCurrency(Number(r.total_amount || 0), currency)}
                    </p>
                  </div>
                  <button
                    type="button"
                    title="編輯工單"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditModal(r);
                    }}
                    className="p-2 rounded-xl border border-border bg-card hover:bg-primary/10 hover:text-primary hover:border-primary/30 text-muted-foreground transition-colors cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="刪除工單"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeletingRecord(r);
                    }}
                    className="p-2 rounded-xl border border-border bg-card hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 text-muted-foreground transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:translate-x-1 group-hover:text-primary transition-all" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 工單詳細與零件細項 Modal */}
      {activeRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl border border-border bg-card p-6 sm:p-7 shadow-2xl space-y-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between border-b border-border pb-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="font-bold text-foreground font-mono">{activeRecord.plate_number}</span>
                  {activeRecord.nickname && <span>({activeRecord.nickname})</span>}
                </div>
                <h3 className="text-xl font-black text-foreground mt-0.5">{activeRecord.title}</h3>
                <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                  <span>日期: {activeRecord.record_date}</span>
                  <span>里程: {convertDistance(Number(activeRecord.mileage || 0), distUnit).toLocaleString()} {distLabel}</span>
                  <span>付款方式: {activeRecord.payment_method || '現金'}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  title="編輯工單"
                  onClick={() => openEditModal(activeRecord)}
                  className="p-2 rounded-lg border border-border text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="刪除工單"
                  onClick={() => setDeletingRecord(activeRecord)}
                  className="p-2 rounded-lg border border-border text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setActiveRecord(null)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* 零件工單細項表格 (8 欄詳細資訊) */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Package className="h-4 w-4 text-primary" />
                零件與保養細項清單 ({activeItems.length} 項)
              </h4>

              {activeItems.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">此工單無獨立細項零件記錄</p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/60 border-b border-border uppercase font-bold text-muted-foreground">
                      <tr>
                        <th className="px-3.5 py-3">品項名稱</th>
                        <th className="px-3 py-3">規格說明</th>
                        <th className="px-3 py-3">壽命 (天/月/年)</th>
                        <th className="px-3 py-3">壽命里程</th>
                        <th className="px-3 py-3 text-right">單價</th>
                        <th className="px-3 py-3 text-center">數量</th>
                        <th className="px-3 py-3 text-right">小計</th>
                        <th className="px-3 py-3">備註</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border font-medium">
                      {activeItems.map((item) => (
                        <tr key={item.item_id} className="hover:bg-muted/20">
                          <td className="px-3.5 py-3 font-bold text-foreground">{item.item_name}</td>
                          <td className="px-3 py-3 text-muted-foreground">{item.spec_detail || '-'}</td>
                          <td className="px-3 py-3 text-muted-foreground">{item.lifespan_date || '-'}</td>
                          <td className="px-3 py-3 font-mono">{item.lifespan_mileage ? `${convertDistance(Number(item.lifespan_mileage), distUnit).toLocaleString()} ${distLabel}` : '-'}</td>
                          <td className="px-3 py-3 text-right font-mono">{formatCurrency(Number(item.unit_price || 0), currency)}</td>
                          <td className="px-3 py-3 text-center font-mono">{item.quantity || 1}</td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-emerald-500">{formatCurrency(Number(item.subtotal || 0), currency)}</td>
                          <td className="px-3 py-3 text-muted-foreground">{item.remarks || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {activeRecord.notes && (
              <div className="p-3.5 rounded-xl bg-muted/50 border border-border text-xs text-muted-foreground">
                <span className="font-bold text-foreground">工單備註：</span> {activeRecord.notes}
              </div>
            )}

            <div className="pt-2 border-t border-border">
              <AttachmentManager
                type="maintenance"
                recordId={activeRecord.record_id}
                onChanged={() => fetchRecords(selectedVehicleId)}
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="text-sm font-bold text-foreground">工單合計金額</span>
              <span className="text-xl font-black font-mono text-emerald-500">{formatCurrency(Number(activeRecord.total_amount || 0), currency)}</span>
            </div>
          </div>
        </div>
      )}

      {/* 新增 / 編輯工單 Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-foreground">{editingRecord ? '編輯保養工單' : '登記保養工單'}</h3>
              <button onClick={() => setShowAddModal(false)} className="text-muted-foreground hover:bg-muted p-1 rounded-lg">
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSaveRecord} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-muted-foreground">選擇車輛 *</label>
                <select
                  value={newVehicleId}
                  disabled={!!editingRecord}
                  onChange={(e) => setNewVehicleId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none disabled:opacity-60"
                >
                  {vehicles.map((v) => (
                    <option key={v.vehicle_id} value={v.vehicle_id}>
                      {v.plate_number} {v.nickname ? `(${v.nickname})` : ''} - 目前里程: {convertDistance(Number(v.current_mileage || 0), distUnit).toLocaleString()} {distLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-muted-foreground">工單日期 *</label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-muted-foreground">保養時里程 (km 基準)</label>
                  <input
                    type="number"
                    value={newMileage}
                    onChange={(e) => setNewMileage(e.target.value)}
                    placeholder="例如: 50000"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-mono focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-muted-foreground">工單標題/主要項目 *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="例如: 定期小保養 (機油+機油芯更換)"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-muted-foreground">總金額 ({currencySymbol})</label>
                  <input
                    type="number"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    placeholder="例如: 2800"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-mono focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-muted-foreground">付款方式</label>
                  <select
                    value={newPaymentMethod}
                    onChange={(e) => setNewPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    <option value="現金">現金</option>
                    <option value="信用卡">信用卡</option>
                    <option value="轉帳">轉帳</option>
                    <option value="行動支付">行動支付</option>
                    <option value="其他">其他</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-muted-foreground">備註</label>
                <textarea
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  rows={2}
                  placeholder="保養廠名稱或注意事項"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-muted-foreground flex items-center gap-1.5">
                  <Camera className="h-3.5 w-3.5 text-primary" />
                  附加單據 / 施工照片（選填，將自動壓縮上傳）
                </label>
                <label className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-dashed border-border hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer">
                  <span className="text-xs text-muted-foreground">
                    {pendingFiles.length > 0
                      ? `已選取 ${pendingFiles.length} 張照片，將於儲存工單時一併上傳`
                      : '點擊選取圖片檔案（可多選）'}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-muted text-foreground font-bold text-[11px]">
                    選擇照片
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) {
                        setPendingFiles((prev) => [...prev, ...Array.from(e.target.files || [])]);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
                {pendingFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {pendingFiles.map((f, idx) => (
                      <span
                        key={`${f.name}-${idx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-medium"
                      >
                        {f.name}
                        <button
                          type="button"
                          onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="hover:text-destructive cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-md shadow-primary/20 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? '儲存中...' : editingRecord ? '儲存修改' : '確認建立工單'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 刪除確認 Modal */}
      {deletingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-foreground">確認刪除保養工單？</h3>
            <p className="text-sm text-muted-foreground">
              即將刪除「<span className="font-bold text-foreground">{deletingRecord.title}</span>」（{deletingRecord.record_date}），其關聯之零件細項亦會一併移除且無法復原。
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingRecord(null)}
                className="px-4 py-2 rounded-xl border border-border text-xs font-bold hover:bg-muted cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteRecord}
                className="px-4 py-2 rounded-xl bg-destructive text-destructive-foreground text-xs font-bold hover:bg-destructive/90 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? '刪除中...' : '確認刪除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

