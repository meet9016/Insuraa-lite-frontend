/**
 * One report (GET /v1/app/reports/:key): KPI tiles, small bar charts, notes on how the figures are
 * worked out, and the register itself as a searchable, sortable-by-server, paged table. "Export to
 * Excel" downloads the whole report (with the current search) as CSV.
 */
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, BarChart3, ChevronLeft, ChevronRight, Download, Info, Loader2, Search } from 'lucide-react';
import { getErrorMessage } from '../../../../lib/api';
import { REPORT_META, ReportChart, ReportView, exportReport, formatCell, getReport } from '../../../../lib/reports';
import { StatCard } from '../../../../components/ui/StatCard';
import { useToast } from '../../../../components/ui/Toast';
import { cn } from '../../../../lib/utils';

const PAGE_SIZES = [25, 50, 100];
const STATUS_TONE: Record<string, string> = {
  Active: 'bg-emerald-50 text-emerald-700',
  Paid: 'bg-emerald-50 text-emerald-700',
  Received: 'bg-emerald-50 text-emerald-700',
  Completed: 'bg-emerald-50 text-emerald-700',
  Overdue: 'bg-rose-50 text-rose-700',
  Expired: 'bg-slate-100 text-slate-600',
  'This week': 'bg-amber-50 text-amber-800',
  Pending: 'bg-amber-50 text-amber-800',
  Due: 'bg-amber-50 text-amber-800',
  Estimated: 'bg-sky-50 text-sky-700',
  Upcoming: 'bg-sky-50 text-sky-700',
  'Not scheduled': 'bg-slate-100 text-slate-600',
  Refund: 'bg-emerald-50 text-emerald-700',
  'Credits granted': 'bg-primary-50 text-primary-700',
};
const PILL_COLUMNS = new Set(['status', 'bucket', 'receivable', 'followUp', 'entry']);

const Bars = ({ chart }: { chart: ReportChart }) => {
  const max = Math.max(1, ...chart.points.map((p) => p.value));
  return (
    <section className="ins-card p-5">
      <h3 className="text-[13.5px] font-semibold text-slate-900 mb-4">{chart.title}</h3>
      {chart.points.length === 0 || chart.points.every((p) => !p.value) ? (
        <p className="text-[13px] text-slate-500 py-6 text-center">Nothing to show yet.</p>
      ) : (
        <ul className="space-y-2.5">
          {chart.points.map((p) => (
            <li key={p.label} className="grid grid-cols-[minmax(0,8.5rem)_1fr_auto] items-center gap-3 text-[12.5px]">
              <span className="truncate font-semibold text-slate-700" title={p.label}>{p.label}</span>
              <span className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <span className="block h-full rounded-full bg-primary-600 transition-[width] duration-500" style={{ width: `${p.value ? Math.max(2, (p.value / max) * 100) : 0}%` }} />
              </span>
              <span className="tabular-nums font-semibold text-slate-900">{formatCell(p.value, chart.kind, true)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default function ReportPage() {
  const { key } = useParams<{ key: string }>();
  const toast = useToast();
  const [data, setData] = useState<ReportView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [exporting, setExporting] = useState(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      setData(await getReport(key, { page, limit, search: query }, ctrl.signal));
    } catch (err) {
      if (!ctrl.signal.aborted) setError(getErrorMessage(err, 'Could not load this report.'));
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, [key, page, limit, query]);
  useEffect(() => {
    void load();
    return () => abort.current?.abort();
  }, [load]);

  const download = async () => {
    setExporting(true);
    try {
      const truncated = await exportReport(key, query);
      toast.success(truncated ? 'Exported the first 10,000 rows.' : `Exported ${data?.total.toLocaleString('en-IN') ?? ''} rows.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not export the report.'));
    } finally {
      setExporting(false);
    }
  };

  const meta = REPORT_META[key];
  const Icon = meta?.icon ?? BarChart3;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <Link href="/reports" className="inline-flex items-center text-[13px] font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4 mr-1" />Reports</Link>
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className={cn('w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-slate-900', meta?.tone ?? 'bg-slate-100')}><Icon className="w-6 h-6" /></span>
            <div className="min-w-0">
              <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-slate-900">{data?.title ?? (error ? 'Report' : 'Loading…')}</h1>
              <p className="text-[13.5px] text-slate-500 mt-1 max-w-3xl">{data?.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {data && <span className="text-[12px] text-slate-500">Updated {new Date(data.generatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>}
            <button type="button" onClick={download} disabled={exporting || !data || data.total === 0} className="inline-flex items-center gap-2 h-10 rounded-full bg-primary-600 px-5 text-[13px] font-semibold text-white shadow-card hover:bg-primary-700 disabled:opacity-50">
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}Export to Excel
            </button>
          </div>
        </div>
      </header>

      {error && (
        <p className="flex items-center gap-2 rounded-xl bg-rose-50 text-rose-700 px-4 py-3 text-[13px]" role="alert">
          {error}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </p>
      )}

      {/* KPIs */}
      {data ? (
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-[18px]">
          {data.kpis.map((k, i) => (
            <StatCard key={k.label} tone={((i % 4) + 1) as 1 | 2 | 3 | 4} icon={<Icon />} title={k.label} value={typeof k.value === 'number' ? formatCell(k.value, k.kind, true) : k.value} subtitle={k.note} />
          ))}
        </section>
      ) : (
        !error && <div className="grid grid-cols-2 xl:grid-cols-4 gap-3" aria-hidden="true">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-32 rounded-[22px] bg-slate-100 animate-pulse" />)}</div>
      )}

      {/* Charts + notes */}
      {data && (data.charts.length > 0 || data.notes.length > 0) && (
        <section className={cn('grid gap-3 sm:gap-[18px]', data.charts.length > 1 ? 'xl:grid-cols-2' : 'xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]')}>
          {data.charts.map((c) => <Bars key={c.title} chart={c} />)}
          {data.notes.length > 0 && (
            <aside className={cn('rounded-[22px] bg-slate-100 p-5 space-y-2', data.charts.length > 1 && 'xl:col-span-2')}>
              {data.notes.map((n) => (
                <p key={n} className="flex items-start gap-2 text-[12.5px] text-slate-600"><Info className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />{n}</p>
              ))}
            </aside>
          )}
        </section>
      )}

      {/* The register */}
      <section className="ins-card overflow-hidden" aria-label="Report rows">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-900/[0.06]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input aria-label="Search this report" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search any column…" className="w-full h-10 rounded-xl border border-slate-900/[0.12] bg-white pl-9 pr-3 text-[13px] focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20" />
          </div>
          <p className="sm:ml-auto text-[12.5px] text-slate-500 tabular-nums">
            {data ? `${data.total.toLocaleString('en-IN')} ${data.total === 1 ? 'row' : 'rows'}${query ? ` matching “${query}”` : ''}` : ''}
            {data?.truncated && ' · first 10,000 records'}
          </p>
        </div>
        <div className="overflow-x-auto relative">
          {loading && data && <div className="absolute inset-x-0 top-0 h-0.5 bg-primary-600 animate-pulse" aria-hidden="true" />}
          <table className="w-full text-left text-[13px] text-slate-700">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[12px] whitespace-nowrap">
              <tr>
                {(data?.columns ?? []).map((c) => (
                  <th key={c.key} className={cn('px-4 py-3', ['money', 'number', 'percent'].includes(c.kind) && 'text-right')}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className={cn('divide-y divide-slate-900/[0.06]', loading && data && 'opacity-60')}>
              {!data &&
                !error &&
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} aria-hidden="true"><td className="px-4 py-3"><div className="h-6 rounded-lg bg-slate-100 animate-pulse" /></td></tr>
                ))}
              {data?.rows.map((row, i) => (
                <tr key={i} className="hover:bg-slate-50 whitespace-nowrap">
                  {data.columns.map((c, n) => {
                    const v = row[c.key];
                    const text = formatCell(v, c.kind);
                    return (
                      <td key={c.key} className={cn('px-4 py-2.5', ['money', 'number', 'percent'].includes(c.kind) && 'text-right tabular-nums', n === 0 && 'font-semibold text-slate-900', c.key === 'touchpoint' || c.key === 'reason' || c.key === 'crossSell' ? 'max-w-[280px] truncate' : '')} title={c.key === 'touchpoint' || c.key === 'reason' || c.key === 'crossSell' ? text : undefined}>
                        {PILL_COLUMNS.has(c.key) && v ? <span className={cn('ins-pill', STATUS_TONE[String(v)] ?? 'bg-slate-100 text-slate-700')}>{text}</span> : text}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {data && data.rows.length === 0 && (
                <tr>
                  <td colSpan={data.columns.length} className="px-4 py-14 text-center text-[13.5px] text-slate-500">{query ? 'No rows match your search.' : 'Nothing to report yet. It fills in as you add policies.'}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {data && data.total > 0 && (
          <div className="flex flex-wrap items-center gap-3 px-4 sm:px-5 py-3 border-t border-slate-900/[0.06] text-[12.5px] text-slate-600">
            <label className="flex items-center gap-2">
              Rows
              <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }} className="h-8 rounded-lg border border-slate-900/[0.12] bg-white px-2">
                {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <span className="ml-auto tabular-nums">Page {page} of {pages}</span>
            <button type="button" aria-label="Previous page" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} className="w-8 h-8 rounded-lg border border-slate-900/[0.1] flex items-center justify-center hover:bg-slate-100 disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
            <button type="button" aria-label="Next page" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)} className="w-8 h-8 rounded-lg border border-slate-900/[0.1] flex items-center justify-center hover:bg-slate-100 disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
          </div>
        )}
      </section>
    </div>
  );
}
