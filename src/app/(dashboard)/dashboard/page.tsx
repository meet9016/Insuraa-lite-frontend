/**
 * Dashboard (Overview): the first page after signing in. Real data only.
 *
 *   Greeting, workspace, plan / trial state and quick actions.
 *   "Upload a policy PDF" card: the main action, with the credits this member can still use.
 *   Policy credits: the company's plan total, used, remaining, allocated to agents and unallocated
 *   (GET /v1/app/policy-credits/me); an agent sees the credits their company allocated to them.
 *   KPI tiles: active policies, premium in force, renewals due in 30 days, customers.
 *   "Policies added" bar chart (last 6 months; count or premium) and "Policy mix" by type.
 *   Renewals due (next 30 days) and the latest policies.
 *   Policy slots (trial) from the session (/auth/me).
 *
 * Policy figures come from GET /v1/app/policies/summary (policies.read); the customer count from
 * the customers list total (customers.read). Without those permissions the tiles are left out.
 * Agents see "Your business" instead of the KPI tiles (GET /v1/app/agents/me/dashboard): their
 * assigned policies (and their sub-agents'), active ones, renewals due, today's / pending /
 * overdue follow-ups, total premium, and their own commission (pending, approved, paid). The
 * backend works these out from their authorised records only.
 * While the workspace is still being prepared only the plan and allowances are shown.
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { UploadCloud, Files, Users, FileText, Clock3, ArrowRight, ShieldCheck, IndianRupee, CalendarClock, Plus, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../lib/api';
import { AgentDashboard, Allowance, LifecycleState, Permission, PolicyCredits, PolicySummary, PolicySummaryRow } from '../../../types';
import { CreditSummary } from '../../../components/credits/CreditSummary';
import { DriveAccountAdvice } from '../../../components/settings/DriveSetupPrompt';
import { blockedReason, getMyCredits, num, usableCredits } from '../../../lib/credits';
import { StatCard } from '../../../components/ui/StatCard';
import { StatusBadge } from '../../../components/ui/Badge';
import { cn, formatDate } from '../../../lib/utils';

const STATE_TEXT: Partial<Record<LifecycleState, { label: string; tone: string }>> = {
  ACTIVE_TRIAL: { label: 'Free trial', tone: 'bg-primary-50 text-primary-700' },
  TRIAL_EXPIRING: { label: 'Trial ends soon', tone: 'bg-amber-50 text-amber-800' },
  ACTIVE_PAID: { label: 'Paid plan', tone: 'bg-sky-50 text-sky-700' },
  PROVISIONING: { label: 'Workspace being prepared', tone: 'bg-amber-50 text-amber-800' },
};

const inr = (paise: number) => {
  const r = paise / 100;
  if (r >= 1e7) return `₹${+(r / 1e7).toFixed(2)}Cr`;
  if (r >= 1e5) return `₹${+(r / 1e5).toFixed(2)}L`;
  return `₹${Math.round(r).toLocaleString('en-IN')}`;
};
const monthLabel = (ym: string) => new Date(`${ym}-15T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });
const daysLeft = (end: string) => Math.max(0, Math.ceil((new Date(end).getTime() - Date.now()) / 86_400_000));
const initials = (name?: string) => (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/* ---------- small building blocks ---------- */

const Panel = ({ title, note, action, children, className }: { title: string; note?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={cn('ins-card ins-fade-in p-5 sm:p-6 min-w-0', className)}>
    <div className="flex items-start justify-between gap-3 mb-4">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
        {note && <p className="text-[13px] text-slate-500 mt-0.5">{note}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const Segmented = <T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) => (
  <div role="radiogroup" className="inline-flex rounded-xl bg-slate-100 p-[3px] shadow-ring shrink-0">
    {options.map((o) => (
      <button
        key={o.value}
        type="button"
        role="radio"
        aria-checked={value === o.value}
        onClick={() => onChange(o.value)}
        className={cn('h-7 px-3 rounded-[9px] text-xs font-semibold transition-colors', value === o.value ? 'bg-white text-slate-900 shadow-card' : 'text-slate-500 hover:text-slate-800')}
      >
        {o.label}
      </button>
    ))}
  </div>
);

/** Single-series column chart: one teal hue, 4px rounded tops on a baseline, hover tooltip per bar. */
const MonthlyBars = ({ data, metric }: { data: PolicySummary['monthly']; metric: 'count' | 'premium' }) => {
  const values = data.map((d) => (metric === 'count' ? d.count : d.premiumPaise));
  const max = Math.max(...values, 1);
  const fmt = (v: number) => (metric === 'count' ? `${v} ${v === 1 ? 'policy' : 'policies'}` : inr(v));
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? data.length - 1;
  return (
    <div>
      <div className="flex items-baseline gap-2 mb-3">
        <span className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900">{fmt(values[shown] ?? 0)}</span>
        <span className="text-[13px] font-medium text-slate-500">{data[shown] ? new Date(`${data[shown].month}-15T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : ''}</span>
      </div>
      <div className="relative h-44" onMouseLeave={() => setHover(null)}>
        {/* recessive gridlines: top (max) and middle */}
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-900/[0.08]" />
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-900/[0.08]" />
        <span className="absolute right-0 -top-2.5 bg-white pl-1 text-[12px] font-semibold text-slate-400 tabular-nums">{metric === 'count' ? max : inr(max)}</span>
        <div className="absolute inset-0 flex items-end gap-2 sm:gap-3 border-b border-slate-900/[0.12]">
          {data.map((d, i) => {
            const v = values[i]!;
            const pct = v === 0 ? 0 : Math.max(3, (v / max) * 100);
            return (
              <button
                key={d.month}
                type="button"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${monthLabel(d.month)}: ${fmt(v)}`}
                className="group relative flex-1 h-full flex items-end justify-center focus:outline-none"
              >
                <span
                  className={cn('w-full max-w-[44px] rounded-t-[4px] transition-colors duration-150', shown === i ? 'bg-primary-600' : 'bg-primary-200 group-hover:bg-primary-300')}
                  style={{ height: `${pct}%` }}
                />
                {hover === i && (
                  <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[12px] font-semibold text-slate-50 shadow-lift z-10" style={{ bottom: `calc(${pct}% + 6px)` }}>
                    {fmt(v)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex gap-2 sm:gap-3 mt-2">
        {data.map((d, i) => (
          <span key={d.month} className={cn('flex-1 text-center text-[13px] font-semibold', shown === i ? 'text-slate-900' : 'text-slate-500')}>
            {monthLabel(d.month)}
          </span>
        ))}
      </div>
    </div>
  );
};

const AllowanceRow = ({ icon: Icon, label, allowance, hint }: { icon: typeof Files; label: string; allowance?: Allowance; hint: string }) => {
  const unlimited = !allowance || allowance.assigned === null;
  const used = allowance?.used ?? 0;
  const pct = unlimited || !allowance?.assigned ? 0 : Math.min(100, Math.round((used / allowance.assigned) * 100));
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
          <Icon className="w-4 h-4 text-slate-500" /> {label}
        </span>
        <span className="text-[13px] font-semibold tabular-nums text-slate-900">{unlimited ? 'Unlimited' : `${Math.max(0, (allowance!.assigned as number) - used)} left`}</span>
      </div>
      {!unlimited && (
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${label} used`}>
          <div className={pct >= 90 ? 'h-full rounded-full bg-rose-500' : 'h-full rounded-full bg-primary-600'} style={{ width: `${pct}%` }} />
        </div>
      )}
      <p className="text-[13px] text-slate-500">
        {unlimited ? `${used} used. ` : `${used} of ${allowance!.assigned} used. `}
        {hint}
      </p>
    </div>
  );
};

const PersonRow = ({ p, right }: { p: PolicySummaryRow; right: React.ReactNode }) => (
  <Link href={`/policies/${p._id}`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 -mx-2 hover:bg-slate-100 transition-colors">
    <span className="w-9 h-9 rounded-[10px] bg-tile-2 text-slate-900 text-xs font-bold flex items-center justify-center shrink-0">{initials(p.customer?.name)}</span>
    <span className="min-w-0 flex-1 leading-tight">
      <span className="block text-[13.5px] font-semibold text-slate-900 truncate">{p.customer?.name ?? 'Unknown customer'}</span>
      <span className="block text-[12px] text-slate-500 truncate">
        {p.type} · {p.insurer} · <span className="font-mono">{p.policyNumber}</span>
      </span>
    </span>
    {right}
  </Link>
);

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-[13px] text-slate-500 py-6 text-center">{children}</p>;

const SHORTCUTS: { href: string; title: string; text: string; icon: typeof Files; permission?: Permission; staffOnly?: boolean }[] = [
  { href: '/policies/upload', title: 'Upload policy PDFs', text: 'The AI reads them and fills in the policy for you.', icon: UploadCloud, permission: 'policies.create' },
  { href: '/customers?new=1', title: 'Add a customer', text: 'Name and mobile are enough to start.', icon: Users, permission: 'customers.create' },
  { href: '/policies/new', title: 'Enter a policy by hand', text: 'For policies without a PDF.', icon: FileText, permission: 'policies.create', staffOnly: true },
];

/** The dashboard's main action: a large, clear "Upload policy" card with the credits left. */
const UploadHero = ({ credits }: { credits: PolicyCredits | null }) => {
  const blocked = credits ? blockedReason(credits) : null;
  const usable = credits ? usableCredits(credits) : null;
  return (
    <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 text-white shadow-lift ins-fade-in">
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 w-64 h-64 rounded-full bg-white/10" />
      <span aria-hidden="true" className="pointer-events-none absolute right-24 -bottom-24 w-56 h-56 rounded-full bg-white/[0.06]" />
      <div className="relative flex flex-col md:flex-row md:items-center gap-5 p-5 sm:p-7">
        <span className="w-14 h-14 rounded-2xl bg-white/15 ring-1 ring-white/25 flex items-center justify-center shrink-0">
          <UploadCloud className="w-7 h-7" />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-tight leading-tight">
              Upload a policy PDF
            </h2>

            {credits && (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold whitespace-nowrap',
                  blocked
                    ? 'bg-rose-500/20 text-rose-100 ring-1 ring-rose-400/30'
                    : credits.low
                      ? 'bg-amber-400/20 text-amber-100 ring-1 ring-amber-300/30'
                      : 'bg-white/10 text-white/90 ring-1 ring-white/15'
                )}
              >
                {(blocked || credits.low) && (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}

                {blocked
                  ? 'No credits available'
                  : usable === null
                    ? 'Unlimited policy credits'
                    : `${num(usable)} ${usable === 1 ? 'credit' : 'credits'} available${credits.low ? ' · running low' : ''}`}
              </span>
            )}
          </div>

          <p className="text-[13.5px] text-white/75 mt-2 leading-relaxed max-w-3xl">
            Upload one or multiple policy PDFs. AI extracts the policy details
            automatically, so you can review and save them with ease.
          </p>
        </div>
        <Link
          href="/policies/upload"
          className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-full bg-white text-primary-700 text-[14.5px] font-semibold shadow-card transition-all hover:bg-primary-50 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/40 w-full md:w-auto shrink-0"
        >
          <UploadCloud className="w-5 h-5" /> Upload policy
        </Link>
      </div>
      {blocked && <p className="relative px-5 sm:px-7 pb-5 -mt-1 text-[13px] text-white/90">{blocked}</p>}
    </section>
  );
};

/* ---------- page ---------- */

export default function DashboardPage() {
  const { user, tenant, role, can } = useAuth();
  const [summary, setSummary] = useState<PolicySummary | null>(null);
  const [customers, setCustomers] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [metric, setMetric] = useState<'count' | 'premium'>('count');
  const [mine, setMine] = useState<AgentDashboard | null>(null);
  const [credits, setCredits] = useState<PolicyCredits | null>(null);
  const isAgent = role === 'agent';

  const preparing = !!tenant && !['READY', 'LEGACY_SHARED'].includes(tenant.workspaceStatus);
  const canPolicies = can('policies.read');
  const canCustomers = can('customers.read');

  useEffect(() => {
    if (preparing) return;
    let live = true;
    if (canPolicies) {
      api
        .get('/v1/app/policies/summary')
        .then((res) => live && setSummary(res.data.data))
        .catch(() => live && setFailed(true));
    }
    if (isAgent) {
      api
        .get('/v1/app/agents/me/dashboard')
        .then((res) => live && setMine(res.data.data))
        .catch(() => live && setFailed(true));
    }
    getMyCredits().then((c) => live && setCredits(c), () => undefined);
    if (canCustomers) {
      api
        .get('/v1/app/customers', { params: { limit: 1 } })
        .then((res) => live && setCustomers(res.data.meta?.total ?? null))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [preparing, canPolicies, canCustomers, isAgent]);

  if (!tenant) return null;
  const state = STATE_TEXT[tenant.lifecycleState];
  const trialRunning = (tenant.lifecycleState === 'ACTIVE_TRIAL' || tenant.lifecycleState === 'TRIAL_EXPIRING') && tenant.trialDaysLeft !== null;
  const firstName = (user?.name ?? '').split(' ')[0] || 'there';
  const active = summary?.byStatus.Active;
  const nextRenewal = summary?.renewalsDue.policies[0];
  const isEmpty = summary && summary.totals.policies === 0;
  const shortcuts = SHORTCUTS.filter((s) => (!s.permission || can(s.permission)) && !(s.staffOnly && isAgent));
  const canUpload = can('policies.create');

  return (
    <div className="space-y-5">
      {/* Greeting */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 ins-fade-in">
        <div className="min-w-0">
          <p className="text-[13.5px] font-semibold text-slate-500">
            {greeting()}, {firstName}
          </p>
          <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-tight text-slate-900 leading-tight mt-0.5">Overview</h1>
          <div className="flex flex-wrap items-center gap-2 mt-2 text-[13px] text-slate-600">
            <span className="font-semibold text-slate-800">{tenant.name}</span>
            <span className="text-slate-400">·</span>
            <span className="capitalize">{role}</span>
            {state && <span className={`ins-pill ${state.tone}`}>{state.label}</span>}
            {trialRunning && (
              <span className="ins-pill bg-white text-slate-700 shadow-ring">
                <Clock3 className="w-3.5 h-3.5" /> {tenant.trialDaysLeft} {tenant.trialDaysLeft === 1 ? 'day' : 'days'} left
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('customers.create') && (
            <Link href="/customers?new=1" className="inline-flex items-center gap-2 h-10 rounded-full bg-white shadow-card px-4 text-[13px] font-semibold text-slate-800 hover:bg-slate-100">
              <Plus className="w-4 h-4" /> New customer
            </Link>
          )}
        </div>
      </section>

      {/* The main action: upload a policy PDF */}
      {canUpload && !preparing && <UploadHero credits={credits} />}

      {preparing && (
        <>
          <p className="ins-card px-5 py-4 text-[13.5px] text-amber-800 bg-amber-50">Your workspace is still being prepared. This usually takes a few minutes; policies and customers open when it is ready.</p>
          {/* Just after "Create my company": which Google account to have ready for documents, and why. */}
          {can('storage.manage') && <DriveAccountAdvice />}
        </>
      )}
      {failed && <p className="ins-card px-5 py-4 text-[13.5px] text-rose-700">Could not load the policy figures right now. Reload the page to try again.</p>}

      {/* Agents: their own business */}
      {!preparing && isAgent && (
        <section className="space-y-3" aria-label="Your business">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-[18px]">
            <StatCard tone={1} icon={<ShieldCheck />} title="Assigned policies" value={mine ? mine.policies.total : '—'} subtitle={mine ? (mine.policies.team ? `${mine.policies.mine} yours · ${mine.policies.team} your sub-agents’` : `${mine.policies.active} active`) : 'Loading…'} href="/policies" />
            <StatCard tone={2} icon={<IndianRupee />} title="Total business" value={mine ? inr(mine.policies.premiumPaise) : '—'} subtitle={mine ? `${mine.policies.active} active policies` : 'Premium of your policies'} />
            <StatCard tone={3} icon={<CalendarClock />} title="Renewals due" value={mine ? mine.policies.renewalsDue30 : '—'} subtitle="In the next 30 days" href="/policies" />
            <StatCard tone={4} icon={<Clock3 />} title="Today’s follow-ups" value={mine ? mine.followUps.today : '—'} subtitle={mine ? `${mine.followUps.overdue} overdue · ${mine.followUps.upcoming} later` : 'Loading…'} href="/follow-ups" />
          </div>
          {mine && can('commissions.read') && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: 'Commission pending', value: mine.commission.pendingPaise },
                { label: 'Commission approved', value: mine.commission.approvedPaise },
                { label: 'Commission paid', value: mine.commission.paidPaise },
              ].map((c) => (
                <Link key={c.label} href="/commissions" className="ins-card px-5 py-4 hover:bg-slate-50">
                  <p className="text-[12.5px] font-semibold text-slate-500">{c.label}</p>
                  <p className="mt-1 text-[20px] font-semibold tabular-nums text-slate-900">{inr(c.value)}</p>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* KPI tiles */}
      {!preparing && !isAgent && (canPolicies || canCustomers) && (
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-[18px]">
          {canPolicies && (
            <>
              <StatCard tone={1} icon={<ShieldCheck />} title="Active policies" value={summary ? (active?.count ?? 0) : '—'} subtitle={summary ? `${summary.totals.policies} in total` : 'Loading…'} href="/policies?status=Active" />
              <StatCard tone={2} icon={<IndianRupee />} title="Premium in force" value={summary ? inr(active?.premiumPaise ?? 0) : '—'} subtitle="Total premium of active policies" />
              <StatCard
                tone={3}
                icon={<CalendarClock />}
                title="Renewals due"
                value={summary ? summary.renewalsDue.count : '—'}
                subtitle={nextRenewal ? `Next: ${formatDate(nextRenewal.endDate)}` : 'In the next 30 days'}
              />
            </>
          )}
          {canCustomers && <StatCard tone={4} icon={<Users />} title="Customers" value={customers ?? '—'} subtitle="In your directory" href="/customers" />}
        </section>
      )}

      {/* Empty workspace: how to start */}
      {isEmpty && shortcuts.length > 0 && (
        <Panel title="Get started" note="Add your first policy — upload the PDFs and the details are read for you.">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {shortcuts.map((s) => (
              <Link key={s.href} href={s.href} className="group rounded-2xl bg-slate-100 p-4 flex items-start gap-3 hover:bg-slate-200/70 transition-colors">
                <span className="w-10 h-10 rounded-xl bg-white shadow-ring text-primary-700 flex items-center justify-center shrink-0">
                  <s.icon className="w-5 h-5" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13.5px] font-semibold text-slate-900">{s.title}</span>
                  <span className="block text-[13px] text-slate-500 mt-0.5">{s.text}</span>
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400 mt-1 transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        </Panel>
      )}

      {/* Trend + mix */}
      {summary && !isEmpty && (
        <section className="grid grid-cols-1 xl:grid-cols-3 gap-3 sm:gap-[18px]">
          <Panel
            className="xl:col-span-2"
            title="Policies added"
            note="Last 6 months, by the date they were added"
            action={
              <Segmented
                value={metric}
                onChange={setMetric}
                options={[
                  { value: 'count', label: 'Policies' },
                  { value: 'premium', label: 'Premium' },
                ]}
              />
            }
          >
            <MonthlyBars data={summary.monthly} metric={metric} />
          </Panel>

          <Panel title="Policy mix" note={`${summary.totals.policies} policies · ${inr(summary.totals.premiumPaise)} premium`}>
            <ul className="space-y-3.5">
              {summary.byType.map((t) => {
                const share = Math.round((t.count / Math.max(1, summary.totals.policies)) * 100);
                return (
                  <li key={t.type}>
                    <div className="flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="font-semibold text-slate-800">{t.type}</span>
                      <span className="text-slate-500 tabular-nums">
                        <span className="font-semibold text-slate-900">{t.count}</span> · {inr(t.premiumPaise)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden" title={`${share}% of policies`}>
                      <div className="h-full rounded-full bg-primary-600" style={{ width: `${Math.max(2, share)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-5 pt-4 border-t border-slate-900/[0.06] grid grid-cols-3 gap-2 text-center">
              {(['Draft', 'Lapsed', 'Expired'] as const).map((s) => (
                <Link key={s} href={`/policies?status=${s}`} className="rounded-xl py-2 hover:bg-slate-100">
                  <span className="block text-lg font-semibold tabular-nums text-slate-900">{summary.byStatus[s]?.count ?? 0}</span>
                  <span className="block text-[13px] font-semibold text-slate-500">{s}</span>
                </Link>
              ))}
            </div>
          </Panel>
        </section>
      )}

      {/* Renewals + latest */}
      {summary && !isEmpty && (
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-3 sm:gap-[18px]">
          <Panel title="Renewals due" note="Active policies ending in the next 30 days" action={<span className="ins-pill bg-amber-50 text-amber-800">{summary.renewalsDue.count}</span>}>
            {summary.renewalsDue.policies.length === 0 ? (
              <Empty>No renewals in the next 30 days.</Empty>
            ) : (
              <div className="divide-y divide-slate-900/[0.06]">
                {summary.renewalsDue.policies.map((p) => {
                  const d = daysLeft(p.endDate);
                  return (
                    <PersonRow
                      key={p._id}
                      p={p}
                      right={
                        <span className="text-right shrink-0 leading-tight">
                          <span className={cn('ins-pill', d <= 7 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800')}>{d === 0 ? 'Today' : `${d} ${d === 1 ? 'day' : 'days'}`}</span>
                          <span className="block text-[13px] text-slate-500 mt-1">{formatDate(p.endDate)}</span>
                        </span>
                      }
                    />
                  );
                })}
              </div>
            )}
          </Panel>

          <Panel
            title="Latest policies"
            note="Most recently added"
            action={
              <Link href="/policies" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary-700 hover:underline">
                View all <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            }
          >
            <div className="divide-y divide-slate-900/[0.06]">
              {summary.recent.map((p) => (
                <PersonRow
                  key={p._id}
                  p={p}
                  right={
                    <span className="text-right shrink-0 leading-tight space-y-1">
                      <span className="block text-[13px] font-semibold tabular-nums text-slate-900">{inr(p.premiumPaise)}</span>
                      <StatusBadge status={p.effectiveStatus} />
                    </span>
                  }
                />
              ))}
            </div>
          </Panel>
        </section>
      )}

      {/* Policy credits (+ policy slots on a trial) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-[18px]">
        <Panel
          className="lg:col-span-2"
          title={isAgent ? 'Your policy credits' : 'Policy credits'}
          note={isAgent ? 'Allocated to you by your company. One credit per policy PDF you upload.' : 'From your plan. One credit per policy PDF read; failed readings are refunded.'}
          action={
            !isAgent ? (
              <Link href="/billing" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary-700 hover:underline">
                Billing <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : undefined
          }
        >
          {credits ? (
            <CreditSummary credits={credits} manageHref={can('agents.manage') && credits.scope === 'company' ? '/agents#credits' : undefined} />
          ) : (
            <div className="space-y-3" aria-hidden="true">
              <div className="h-8 w-28 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-2 rounded-full bg-slate-100 animate-pulse" />
              <div className="h-10 rounded-lg bg-slate-100 animate-pulse" />
            </div>
          )}
          {!isAgent && tenant.entitlements?.policies && tenant.entitlements.policies.assigned !== null && (
            <div className="mt-6 pt-5 border-t border-slate-900/[0.06]">
              <AllowanceRow icon={FileText} label="Policy slots" allowance={tenant.entitlements.policies} hint="A slot is used when a policy is created; deleting it does not give it back." />
            </div>
          )}
        </Panel>
        {shortcuts.length > 0 && !isEmpty && (
          <Panel title="Shortcuts">
            <div className="space-y-1">
              {shortcuts.map((s) => (
                <Link key={s.href} href={s.href} className="group flex items-center gap-3 rounded-xl px-2 py-2 -mx-2 hover:bg-slate-100">
                  <span className="w-8 h-8 rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
                    <s.icon className="w-4 h-4" />
                  </span>
                  <span className="flex-1 text-[13px] font-semibold text-slate-800">{s.title}</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                </Link>
              ))}
            </div>
          </Panel>
        )}
      </section>
    </div>
  );
}
