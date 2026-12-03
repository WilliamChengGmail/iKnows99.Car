'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  ScrollText,
  AlertTriangle,
  ShieldAlert,
  Bug,
  CheckCircle2,
  Clock,
  Search,
  RefreshCw,
  CheckCheck,
  Download,
  Trash2,
  X,
  Eye,
  Monitor,
  Server,
} from 'lucide-react';

interface SystemLogRow {
  log_id: number;
  user_id: number | null;
  username: string | null;
  level: 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL' | 'SECURITY' | string;
  source: 'api' | 'client' | 'auth' | 'system' | string;
  action: string;
  target: string | null;
  detail: string | null;
  ip_address: string | null;
  method: string | null;
  path: string | null;
  status_code: number;
  duration_ms: number;
  stack_trace: string | null;
  user_agent: string | null;
  is_resolved: number;
  resolved_by: string | null;
  resolved_at: string | null;
  resolve_note: string | null;
  created_at: string;
}

interface LogStats {
  totalLogs: number;
  unresolvedAnomalies: number;
  errors24h: number;
  security24h: number;
  unresolvedClientErrors: number;
}

export default function SystemLogsManager({
  onStatsUpdated,
}: {
  onStatsUpdated?: (unresolvedCount: number) => void;
}) {
  const [logs, setLogs] = useState<SystemLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<LogStats>({
    totalLogs: 0,
    unresolvedAnomalies: 0,
    errors24h: 0,
    security24h: 0,
    unresolvedClientErrors: 0,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // 篩選條件（預設進入先突顯異常紀錄，可隨時切換全部完整 Log）
  const [viewMode, setViewMode] = useState<'anomalies' | 'all'>('anomalies');
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [resolvedFilter, setResolvedFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  // 詳細檢視 Modal
  const [activeLog, setActiveLog] = useState<SystemLogRow | null>(null);
  const [resolveNote, setResolveNote] = useState('');
  const [updatingResolve, setUpdatingResolve] = useState(false);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const params = new URLSearchParams({
        mode: viewMode,
        level: levelFilter,
        source: sourceFilter,
        resolved: resolvedFilter,
        q: searchTerm,
        page: String(page),
        pageSize: String(pageSize),
      });
      const res = await fetch(`/api/admin/logs?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '讀取日誌失敗');

      setLogs(data.logs || []);
      setTotal(Number(data.total || 0));
      if (data.stats) {
        setStats(data.stats);
        if (onStatsUpdated) {
          onStatsUpdated(Number(data.stats.unresolvedAnomalies || 0));
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || '載入日誌失敗');
    } finally {
      setLoading(false);
    }
  }, [viewMode, levelFilter, sourceFilter, resolvedFilter, searchTerm, page, onStatsUpdated]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleResolveSingle = async (row: SystemLogRow, nextResolved: number) => {
    setUpdatingResolve(true);
    try {
      const res = await fetch('/api/admin/logs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logId: row.log_id,
          is_resolved: nextResolved,
          resolve_note: resolveNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '更新狀態失敗');
      setFeedback(data.message || '已更新追蹤狀態');
      setActiveLog(null);
      setResolveNote('');
      await fetchLogs();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setUpdatingResolve(false);
    }
  };

  const handleResolveAll = async () => {
    if (!confirm('確定要將目前所有未處理的異常與警示紀錄標記為「已解決」嗎？')) return;
    try {
      const res = await fetch('/api/admin/logs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resolve_all_anomalies',
          resolve_note: '管理員於後台批次確認結案',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '批次結案失敗');
      setFeedback(data.message);
      await fetchLogs();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handlePruneResolved = async () => {
    if (!confirm('確定清除 7 天前所有「已解決」之歷史日誌以釋放資料庫空間嗎？')) return;
    try {
      const res = await fetch('/api/admin/logs?mode=prune_resolved', {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '清理失敗');
      setFeedback(data.message);
      await fetchLogs();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `carvitals-logs-${viewMode}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getLevelBadgeClass = (lvl: string) => {
    switch (lvl) {
      case 'CRITICAL':
      case 'ERROR':
        return 'bg-destructive/15 text-destructive border-destructive/30';
      case 'SECURITY':
        return 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30';
      case 'WARN':
        return 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30';
      default:
        return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      {/* 1. 即時監控 KPI 摘要卡片 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl border border-border bg-card shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase">待處理異常數</p>
            <p
              className={`text-3xl font-black ${
                stats.unresolvedAnomalies > 0 ? 'text-destructive' : 'text-emerald-500'
              }`}
            >
              {stats.unresolvedAnomalies}
            </p>
            <p className="text-xs text-muted-foreground">尚未結案之警示／錯誤／資安</p>
          </div>
          <div
            className={`h-12 w-12 rounded-xl flex items-center justify-center ${
              stats.unresolvedAnomalies > 0
                ? 'bg-destructive/10 text-destructive'
                : 'bg-emerald-500/10 text-emerald-500'
            }`}
          >
            <AlertTriangle className="h-6 w-6" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-border bg-card shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase">近 24h 系統錯誤</p>
            <p className="text-3xl font-black text-foreground">{stats.errors24h}</p>
            <p className="text-xs text-muted-foreground">ERROR / CRITICAL 例外事件</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <Bug className="h-6 w-6" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-border bg-card shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase">近 24h 資安攔截</p>
            <p className="text-3xl font-black text-purple-500">{stats.security24h}</p>
            <p className="text-xs text-muted-foreground">未授權 401 / 越權 403 / 登入失敗</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-border bg-card shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase">累積系統日誌總數</p>
            <p className="text-3xl font-black text-foreground">{stats.totalLogs.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">
              前端未處理崩潰：{stats.unresolvedClientErrors} 筆
            </p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
            <ScrollText className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* 2. 視角切換與全域操作列 */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-muted p-1 w-fit">
            <button
              type="button"
              onClick={() => {
                setViewMode('anomalies');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                viewMode === 'anomalies'
                  ? 'bg-card text-destructive shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
              僅檢視異常與安全警示
              {stats.unresolvedAnomalies > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-destructive text-destructive-foreground text-[11px] font-black">
                  {stats.unresolvedAnomalies}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('all');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                viewMode === 'all'
                  ? 'bg-card text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <ScrollText className="h-4 w-4" />
              完整網站操作 Log
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchLogs}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              重新整理
            </button>
            {stats.unresolvedAnomalies > 0 && (
              <button
                type="button"
                onClick={handleResolveAll}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm font-bold cursor-pointer"
              >
                <CheckCheck className="h-4 w-4" />
                全部異常標記已解決
              </button>
            )}
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Download className="h-4 w-4" />
              匯出 JSON
            </button>
            <button
              type="button"
              onClick={handlePruneResolved}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-destructive/10 hover:text-destructive text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
              清理 7 天前已結案日誌
            </button>
          </div>
        </div>

        {/* 搜尋與多維度過濾列 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-border">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="搜尋動作、路徑、訊息、帳號、IP..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <select
            value={levelFilter}
            onChange={(e) => {
              setLevelFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="ALL">等級：全部</option>
            <option value="CRITICAL">CRITICAL（嚴重崩潰）</option>
            <option value="ERROR">ERROR（系統錯誤）</option>
            <option value="SECURITY">SECURITY（安全攔截）</option>
            <option value="WARN">WARN（驗證警告）</option>
            <option value="INFO">INFO（一般操作軌跡）</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="all">來源端：全部</option>
            <option value="api">後端 API</option>
            <option value="client">前端瀏覽器異常</option>
            <option value="auth">驗證授權模組</option>
            <option value="system">系統維運排程</option>
          </select>

          <select
            value={resolvedFilter}
            onChange={(e) => {
              setResolvedFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="all">處理狀態：全部</option>
            <option value="unresolved">僅看未處理異常</option>
            <option value="resolved">僅看已解決／歸檔</option>
          </select>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm font-semibold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback('')} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-xs sm:text-sm">
          {errorMsg}
        </div>
      )}

      {/* 3. 日誌清單表格 */}
      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-muted-foreground">正在載入系統日誌...</div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center space-y-2 text-muted-foreground">
            <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-500/50" />
            <p className="font-bold text-foreground">
              {viewMode === 'anomalies' ? '目前查無符合條件的異常紀錄' : '目前查無日誌紀錄'}
            </p>
            <p className="text-xs sm:text-sm">可切換至「完整網站操作 Log」或調整上方篩選條件</p>
          </div>
        ) : (
          <>
            {/* 行動端日誌卡片清單 (< 768px) */}
            <div className="md:hidden divide-y divide-border">
              {logs.map((row) => (
                <div
                  key={row.log_id}
                  onClick={() => {
                    setActiveLog(row);
                    setResolveNote(row.resolve_note || '');
                  }}
                  className="p-4 space-y-2.5 hover:bg-muted/20 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border ${getLevelBadgeClass(
                          row.level
                        )}`}
                      >
                        {row.level}
                      </span>
                      <span className="text-xs font-mono text-muted-foreground">{row.created_at}</span>
                    </div>
                    {Number(row.is_resolved) === 1 ? (
                      <span className="text-xs font-bold text-emerald-500 shrink-0">已處理</span>
                    ) : (
                      <span className="text-xs font-bold text-destructive shrink-0">待處理</span>
                    )}
                  </div>

                  <div>
                    <div className="font-bold text-foreground text-sm">{row.action}</div>
                    <div className="text-xs font-mono text-muted-foreground truncate mt-0.5">
                      {row.method || 'SYS'} {row.path || row.target} ({row.status_code}) · {row.username || 'anonymous'}
                    </div>
                  </div>

                  <p className="text-xs text-foreground line-clamp-2">{row.detail || '--'}</p>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-[15px]">
              <thead className="bg-muted/50 border-b border-border text-xs sm:text-sm uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">時間 / 來源</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">等級</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">帳號 / IP</th>
                  <th className="px-4 py-3.5 font-bold">動作與端點路徑</th>
                  <th className="px-4 py-3.5 font-bold">詳細訊息摘要</th>
                  <th className="px-4 py-3.5 font-bold text-center whitespace-nowrap">狀態</th>
                  <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((row) => {
                  const isClient = row.source === 'client';
                  return (
                    <tr
                      key={row.log_id}
                      onClick={() => {
                        setActiveLog(row);
                        setResolveNote(row.resolve_note || '');
                      }}
                      className="hover:bg-muted/30 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-xs sm:text-sm font-mono text-foreground">
                          {row.created_at}
                        </div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                          {isClient ? (
                            <Monitor className="h-3 w-3 text-amber-500" />
                          ) : (
                            <Server className="h-3 w-3 text-blue-500" />
                          )}
                          <span className="uppercase">{row.source}</span>
                          {row.duration_ms > 0 && (
                            <span className="ml-1 font-mono">· {row.duration_ms}ms</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${getLevelBadgeClass(
                            row.level
                          )}`}
                        >
                          {row.level}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-semibold text-foreground text-xs sm:text-sm">
                          {row.username || 'anonymous'}
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {row.ip_address || '--'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-bold text-foreground text-xs sm:text-sm">
                          {row.action}
                        </div>
                        <div className="text-xs font-mono text-muted-foreground flex items-center gap-1.5 mt-0.5">
                          <span className="px-1.5 py-0.2 rounded bg-muted text-foreground font-bold">
                            {row.method || 'SYS'}
                          </span>
                          <span className="truncate max-w-[220px]">{row.path || row.target}</span>
                          {row.status_code ? (
                            <span
                              className={`font-bold ${
                                row.status_code >= 500
                                  ? 'text-destructive'
                                  : row.status_code >= 400
                                  ? 'text-amber-500'
                                  : 'text-emerald-500'
                              }`}
                            >
                              {row.status_code}
                            </span>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 max-w-xs">
                        <p className="text-xs sm:text-sm text-foreground truncate">
                          {row.detail || '--'}
                        </p>
                        {row.stack_trace && (
                          <span className="text-[11px] text-destructive font-semibold">
                            含堆疊追蹤 (點擊檢視)
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        {Number(row.is_resolved) === 1 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            已處理
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-destructive/10 text-destructive">
                            <Clock className="h-3.5 w-3.5" />
                            待處理
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveLog(row);
                            setResolveNote(row.resolve_note || '');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-muted text-xs font-semibold cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          詳情
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* 分頁控制列 */}
        {total > 0 && (
          <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs sm:text-sm text-muted-foreground">
            <span>
              第 {page} / {totalPages} 頁（共 {total.toLocaleString()} 筆）
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-border hover:bg-muted disabled:opacity-40 cursor-pointer"
              >
                上一頁
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded-lg border border-border hover:bg-muted disabled:opacity-40 cursor-pointer"
              >
                下一頁
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. 日誌詳細診斷與異常結案 Modal */}
      {activeLog && (
        <div
          onClick={() => setActiveLog(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border bg-card p-5 sm:p-7 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="flex items-start justify-between border-b border-border pb-4 gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getLevelBadgeClass(
                      activeLog.level
                    )}`}
                  >
                    {activeLog.level}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    Log #{activeLog.log_id} · {activeLog.created_at}
                  </span>
                </div>
                <h3 className="text-xl font-black text-foreground mt-1.5">{activeLog.action}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveLog(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs sm:text-sm">
              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <div className="text-muted-foreground text-xs">操作帳號</div>
                <div className="font-bold text-foreground mt-0.5">{activeLog.username || 'anonymous'}</div>
              </div>
              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <div className="text-muted-foreground text-xs">來源與狀態</div>
                <div className="font-bold font-mono text-foreground mt-0.5">
                  {activeLog.source} · {activeLog.method} {activeLog.status_code}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <div className="text-muted-foreground text-xs">來源 IP 位址</div>
                <div className="font-mono font-bold text-foreground mt-0.5">{activeLog.ip_address || '--'}</div>
              </div>
              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <div className="text-muted-foreground text-xs">執行耗時</div>
                <div className="font-mono font-bold text-foreground mt-0.5">{activeLog.duration_ms} ms</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-muted-foreground uppercase">請求路徑與目標資源</div>
              <div className="p-3 rounded-xl bg-muted/30 border border-border font-mono text-xs sm:text-sm text-foreground break-all">
                {activeLog.path || activeLog.target || '--'}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-muted-foreground uppercase">訊息明細 (Detail)</div>
              <div className="p-3.5 rounded-xl bg-muted/30 border border-border text-sm text-foreground whitespace-pre-wrap break-words">
                {activeLog.detail || '--'}
              </div>
            </div>

            {activeLog.stack_trace && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-destructive uppercase">錯誤堆疊追蹤 (Stack Trace)</div>
                <pre className="p-3.5 rounded-xl bg-black/90 text-emerald-300 border border-border text-xs font-mono overflow-x-auto max-h-60 whitespace-pre-wrap">
                  {activeLog.stack_trace}
                </pre>
              </div>
            )}

            {activeLog.user_agent && (
              <div className="space-y-1">
                <div className="text-xs font-bold text-muted-foreground uppercase">瀏覽器 / User-Agent</div>
                <div className="p-2.5 rounded-xl bg-muted/20 border border-border text-xs font-mono text-muted-foreground break-all">
                  {activeLog.user_agent}
                </div>
              </div>
            )}

            {/* 異常處置與備註 */}
            <div className="pt-3 border-t border-border space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs sm:text-sm font-bold text-foreground">
                  異常追蹤處置備註
                </label>
                {activeLog.resolved_by && (
                  <span className="text-xs text-muted-foreground">
                    由 <strong>{activeLog.resolved_by}</strong> 於 {activeLog.resolved_at} 處理
                  </span>
                )}
              </div>
              <textarea
                rows={2}
                value={resolveNote}
                onChange={(e) => setResolveNote(e.target.value)}
                placeholder="記錄排查結果或修復說明（選填）..."
                className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <div className="flex items-center justify-end gap-2">
                {Number(activeLog.is_resolved) === 1 ? (
                  <button
                    type="button"
                    disabled={updatingResolve}
                    onClick={() => handleResolveSingle(activeLog, 0)}
                    className="px-4 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    重新開啟為未處理
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={updatingResolve}
                    onClick={() => handleResolveSingle(activeLog, 1)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    標記為已解決
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
