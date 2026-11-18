/**
 * Business Intelligence & Reports hub: one card per report this member may open (GET /v1/app/reports),
 * each with its live count, "View report" and a direct "Excel (.csv)" download. Agents only see the
 * reports about their own business.
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BarChart3, Download, Loader2, RefreshCw } from 'lucide-react';
import { getErrorMessage } from '../../../lib/api';
import { ReportCard, REPORT_META, exportReport, getReports } from '../../../lib/reports';
import { useToast } from '../../../components/ui/Toast';
import { cn } from '../../../lib/utils';

export default function ReportsHubPage() {
  const toast = useToast();
  const [reports, setReports] = useState<ReportCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const load = () => {
    setError(null);
    getReports().then(setReports, (err) => setError(getErrorMessage(err, 'Could not load the reports.')));
  };
  useEffect(load, []);

  const download = async (r: ReportCard) => {
    setDownloading(r.key);
    try {
      const truncated = await exportReport(r.key);
      toast.success(truncated ? `${r.title}: the first 10,000 rows were exported.` : `${r.title} downloaded.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not download the report.'));
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-slate-500">Business Intelligence</p>
          <h1 className="text-[26px] sm:text-[32px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5 mt-0.5"><BarChart3 className="w-7 h-7 text-primary-600" />Reports</h1>
          <p className="text-[14px] text-slate-500 mt-1.5 max-w-2xl">Registers and analytics built live from your records. Open one to see the figures, or download it for Excel.</p>
        </div>
        <button type="button" onClick={load} className="inline-flex items-center gap-2 h-10 rounded-full bg-white shadow-card px-4 text-[13px] font-semibold text-slate-700 hover:bg-slate-100 self-start sm:self-auto">
          <RefreshCw className="w-4 h-4" />Refresh
        </button>
      </header>

      {error && (
        <p className="flex items-center gap-2 rounded-xl bg-rose-50 text-rose-700 px-4 py-3 text-[13px]" role="alert">
          {error}
          <button type="button" onClick={load} className="font-semibold underline">Retry</button>
        </p>
      )}

      {!reports && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-56 rounded-[22px] bg-slate-100 animate-pulse" />)}
        </div>
      )}

      {reports && reports.length === 0 && <p className="ins-card px-5 py-10 text-center text-[13.5px] text-slate-500">No reports are available for your role.</p>}

      {reports && reports.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {reports.map((r) => {
            const meta = REPORT_META[r.key];
            const Icon = meta?.icon ?? BarChart3;
            return (
              <article key={r.key} className="group ins-card ins-fade-in p-5 sm:p-6 flex flex-col gap-4 transition-shadow hover:shadow-lift">
                <div className="flex items-start gap-3">
                  <span className={cn('w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-slate-900', meta?.tone ?? 'bg-slate-100')}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-[16px] font-semibold tracking-tight text-slate-900">{r.title}</h2>
                    <p className="text-[12.5px] font-semibold text-primary-700 mt-0.5 tabular-nums">{meta ? meta.unit(r.count) : r.count.toLocaleString('en-IN')}</p>
                  </div>
                </div>
                <p className="text-[13.5px] text-slate-500 leading-relaxed flex-1">{r.description}</p>
                <div className="flex items-center gap-2 pt-4 border-t border-slate-900/[0.06]">
                  <button
                    type="button"
                    onClick={() => download(r)}
                    disabled={downloading === r.key}
                    className="inline-flex items-center gap-1.5 h-9 rounded-full border border-slate-900/[0.1] px-3.5 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                  >
                    {downloading === r.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}Excel (.csv)
                  </button>
                  <Link href={`/reports/${r.key}`} className="ml-auto inline-flex items-center gap-1.5 h-9 rounded-full bg-primary-600 px-4 text-[12.5px] font-semibold text-white hover:bg-primary-700">
                    View report<ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
