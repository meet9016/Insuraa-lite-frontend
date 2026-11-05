/**
 * Family groups (familyGroups.read): households the company looks after together.
 *
 * - Figures (GET /family-groups/summary): families, members, linked policies, policies without a
 *   family, average family size — all counted from stored records.
 * - Suggested households (GET /family-groups/discover): customers sharing a full mobile number or
 *   email, and policies insuring several people, that are not in a family yet. Each shows why;
 *   Create family opens the wizard pre-filled (nothing is created until it is confirmed), Ignore
 *   hides it until the household changes (POST /discover/ignore, familyGroups.manage).
 * - Directory: search (family, contact, member name or mobile), size filter, grid or table view
 *   (remembered on this device), paging, Export (CSV for Excel).
 * - familyGroups.manage: Create family (the three-step wizard); ?new=1 opens it.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Download, Home, LayoutGrid, List, Plus, RefreshCw, Search, Sparkles, Users, X } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { FamilyGroup, FamilySummary, HouseholdProposal } from '../../../types';
import { cn, formatDate } from '../../../lib/utils';
import { downloadExport } from '../../../lib/workflow';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { useToast } from '../../../components/ui/Toast';
import { CreateFamilyWizard, WizardSeed, fromProposal } from '../../../components/familyGroups/CreateFamilyWizard';
import { control } from '../../../lib/ui';
import { SortTh, type SortState } from '../../../components/ui/Table';
import { Dropdown } from '../../../components/ui/Dropdown';

const VIEW_KEY = 'insuraa.families.view';

function FamilyGroups() {
  const { can } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const canManage = can('familyGroups.manage');
  const [rows, setRows] = useState<FamilyGroup[] | null>(null);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [summary, setSummary] = useState<FamilySummary | null>(null);
  const [proposals, setProposals] = useState<HouseholdProposal[] | null>(null);
  const [showProposals, setShowProposals] = useState(false);
  const [page, setPage] = useState(1);
  // Column sort, done by the server across all pages (off = the list's default order).
  const [sort, setSort] = useState<SortState<'name' | 'members' | 'policies' | 'createdAt'>>({ key: null, dir: 'asc' });
  const onSort = (s: SortState<'name' | 'members' | 'policies' | 'createdAt'>) => { setPage(1); setSort(s); };
  const sortParams: Record<string, string> = sort.key ? { sortBy: sort.key, sortDir: sort.dir } : {};
  const [search, setSearch] = useState('');
  const [size, setSize] = useState<'all' | 'small' | 'large' | 'nopolicies'>('all');
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [error, setError] = useState<string | null>(null);
  const [wizard, setWizard] = useState<{ seed: WizardSeed | null; proposal: HouseholdProposal | null } | null>(null);

  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY);
      if (v === 'grid' || v === 'table') setView(v);
    } catch {
      /* storage unavailable */
    }
  }, []);
  const chooseView = (v: 'grid' | 'table') => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* ignore */
    }
  };
  useEffect(() => {
    if (params.get('new') === '1' && canManage) setWizard({ seed: null, proposal: null });
  }, [params, canManage]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get('/v1/app/family-groups', { params: { page, limit: 24, size, ...sortParams, ...(search.trim() ? { search: search.trim() } : {}) } });
      setRows(res.data.data);
      setMeta({ page: res.data.meta.page, totalPages: res.data.meta.totalPages || 1, total: res.data.meta.total });
    } catch (err) {
      setRows([]);
      setError(getErrorMessage(err, 'Could not load family groups.'));
    }
  }, [page, search, size, sort]);
  const loadSide = useCallback(() => {
    api.get('/v1/app/family-groups/summary').then((r) => setSummary(r.data.data), () => setSummary(null));
    api.get('/v1/app/family-groups/discover').then((r) => setProposals(r.data.data), () => setProposals([]));
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => loadSide(), [loadSide]);

  const refresh = () => {
    load();
    loadSide();
  };
  const ignore = async (p: HouseholdProposal) => {
    try {
      await api.post('/v1/app/family-groups/discover/ignore', { key: p.key, customerIds: p.ignoreIds });
      setProposals((list) => (list ?? []).filter((x) => x.key !== p.key));
      toast.success('Suggestion hidden.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not hide the suggestion.'));
    }
  };
  const exportCsv = async () => {
    try {
      await downloadExport('/v1/app/family-groups/export', {}, 'family-groups.csv');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not export.'));
    }
  };

  if (!can('familyGroups.read')) return <p className="text-[13.5px] text-slate-600">Your role can’t view family groups.</p>;

  const pending = proposals?.length ?? 0;
  const filtered = !!search.trim() || size !== 'all';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><Home className="w-6 h-6 text-primary-600" />Family groups</h1>
          <p className="text-[13px] text-slate-500 mt-1">Households you look after together: members and all their policies, whoever the policyholder is.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={refresh}><RefreshCw className="w-4 h-4 mr-1.5" />Refresh</Button>
          <Button variant="outline" onClick={exportCsv}><Download className="w-4 h-4 mr-1.5" />Export</Button>
          {canManage && <Button variant="outline" onClick={() => setShowProposals(true)}><Sparkles className="w-4 h-4 mr-1.5" />Suggested families{pending ? ` (${pending})` : ''}</Button>}
          {canManage && <Button onClick={() => setWizard({ seed: null, proposal: null })}><Plus className="w-4 h-4 mr-1.5" />Create family</Button>}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        {[
          { label: 'Families', value: summary?.families, tone: 'bg-tile-1' },
          { label: 'Members', value: summary?.members, tone: 'bg-tile-2' },
          { label: 'Linked policies', value: summary?.linkedPolicies, tone: 'bg-tile-3' },
          { label: 'Policies without a family', value: summary?.policiesWithoutFamily, tone: 'bg-tile-4' },
          { label: 'Average family size', value: summary ? summary.averageSize.toLocaleString('en-IN') : undefined, tone: 'bg-tile-1' },
        ].map((t) => (
          <div key={t.label} className={`ins-kpi ${t.tone}`}>
            <p className="text-[13px] font-semibold opacity-70">{t.label}</p>
            <p className="mt-3 text-[24px] font-semibold tracking-tight leading-none tabular-nums">{t.value ?? '—'}</p>
          </div>
        ))}
      </div>

      {canManage && pending > 0 && !showProposals && (
        <Card className="p-4 flex flex-wrap items-center justify-between gap-3 border-primary-200">
          <p className="flex items-center gap-2 text-[13.5px] text-slate-700"><Sparkles className="w-4 h-4 text-primary-600" /><span><span className="font-semibold">{pending} possible household{pending === 1 ? '' : 's'}</span> found from shared mobile numbers, emails and family policies.</span></p>
          <Button size="sm" onClick={() => setShowProposals(true)}>Review suggestions</Button>
        </Card>
      )}

      {showProposals && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"><Sparkles className="w-4 h-4 text-primary-600" />Suggested families</h2>
            <button type="button" aria-label="Close suggestions" onClick={() => setShowProposals(false)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="w-4 h-4" /></button>
          </div>
          <p className="text-[12.5px] text-slate-500">Only strong signals are used here (the same full mobile number or email, or one policy insuring several people). Nothing is created or merged until you confirm.</p>
          {proposals === null ? (
            <p className="text-[13px] text-slate-500">Looking for households...</p>
          ) : proposals.length === 0 ? (
            <p className="text-[13px] text-slate-600">No suggestions right now.</p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {proposals.map((p) => (
                <li key={p.key} className="rounded-xl border border-slate-900/[0.08] p-4 space-y-2">
                  <p className="text-[14px] font-semibold text-slate-900">{p.kind === 'existing' && p.group ? <>Add to <Link href={`/family-groups/${p.group.id}`} className="text-primary-700 hover:underline">{p.group.name}</Link></> : p.suggestedName}</p>
                  <p className="text-[13px] text-slate-700">{[...p.customers.map((c) => c.name), ...p.people.map((x) => `${x.name} (${x.relationship})`)].join(', ')}</p>
                  {p.policies.length > 0 && <p className="text-[12.5px] text-slate-500">Policies: {p.policies.map((x) => x.policyNumber).join(', ')}</p>}
                  <ul className="list-disc pl-4 text-[12.5px] text-slate-600">{p.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {p.kind === 'existing' && p.group ? (
                      <Link href={`/family-groups/${p.group.id}`}><Button size="sm">Open family to add</Button></Link>
                    ) : (
                      <Button size="sm" onClick={() => setWizard({ seed: fromProposal(p), proposal: p })}>Create family</Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => ignore(p)}>Ignore</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card className="p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input aria-label="Search family groups" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Family name, contact, member name or mobile" className={`${control} w-full pl-9`} />
        </div>
        <div className="flex flex-wrap gap-3">
          <Dropdown aria-label="Family size" value={size} onChange={(e) => { setSize(e.target.value as typeof size); setPage(1); }} className={control}>
            <option value="all">All families</option>
            <option value="small">1–2 members</option>
            <option value="large">3 or more members</option>
            <option value="nopolicies">No linked policy</option>
          </Dropdown>
          <div role="group" aria-label="View" className="inline-flex rounded-xl border border-slate-900/[0.12] bg-white p-0.5">
            <button type="button" aria-pressed={view === 'grid'} onClick={() => chooseView('grid')} className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold', view === 'grid' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}><LayoutGrid className="w-4 h-4" />Grid</button>
            <button type="button" aria-pressed={view === 'table'} onClick={() => chooseView('table')} className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold', view === 'table' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}><List className="w-4 h-4" />Table</button>
          </div>
        </div>
      </Card>

      {error && <div role="alert" className="p-3 text-[13px] rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}

      {rows === null ? (
        <Card className="p-10 text-center text-[13.5px] text-slate-500">Loading family groups...</Card>
      ) : rows.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Users className="w-10 h-10 mx-auto text-primary-500" />
          <p className="text-[15px] font-semibold text-slate-900">{filtered ? 'No family groups match.' : 'No family groups yet'}</p>
          {!filtered && <p className="text-[13px] text-slate-500 max-w-md mx-auto">Group a household’s members and policies together{pending ? `, or start from the ${pending} suggested famil${pending === 1 ? 'y' : 'ies'}` : ''}.</p>}
          {!filtered && canManage && (
            <div className="flex flex-wrap justify-center gap-2">
              {pending > 0 && <Button variant="outline" onClick={() => setShowProposals(true)}><Sparkles className="w-4 h-4 mr-1.5" />Suggested families</Button>}
              <Button onClick={() => setWizard({ seed: null, proposal: null })}><Plus className="w-4 h-4 mr-1.5" />Create family</Button>
            </div>
          )}
        </Card>
      ) : view === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((g) => (
            <Link key={g._id} href={`/family-groups/${g._id}`} className="block rounded-2xl border border-slate-900/[0.08] bg-white p-5 shadow-card hover:border-primary-300 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-slate-900">{g.name}</p>
                  <p className="text-[12.5px] text-slate-500">{g.primaryContactName || 'No primary contact'}{g.primaryContactMobile ? ` · ${g.primaryContactMobile}` : ''}</p>
                </div>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700"><Home className="w-5 h-5" /></span>
              </div>
              <p className="mt-3 line-clamp-2 text-[13px] text-slate-700">{g.members.length ? g.members.map((m) => `${m.name} (${m.relationship})`).join(', ') : 'No members yet'}</p>
              <div className="mt-4 flex items-center gap-4 border-t border-slate-900/[0.06] pt-3 text-[12.5px] text-slate-600">
                <span><span className="font-semibold text-slate-900 tabular-nums">{g.memberCount ?? g.members.length}</span> members</span>
                <span><span className="font-semibold text-slate-900 tabular-nums">{g.policyCount ?? 0}</span> policies</span>
                <span className="ml-auto">{formatDate(g.createdAt)}</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <Card className="p-0 overflow-x-auto">
          <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
            <thead>
              <tr><SortTh className="py-3 px-4" label="Family" sortKey="name" sort={sort} onSort={onSort} /><th className="py-3 px-4">Primary contact</th><th className="py-3 px-4">Mobile</th><SortTh className="py-3 px-4" align="right" label="Members" sortKey="members" sort={sort} onSort={onSort} /><SortTh className="py-3 px-4" align="right" label="Policies" sortKey="policies" sort={sort} onSort={onSort} /><SortTh className="py-3 px-4" label="Created" sortKey="createdAt" sort={sort} onSort={onSort} /><th className="py-3 px-4" /></tr>
            </thead>
            <tbody>
              {rows.map((g) => (
                <tr key={g._id} className="hover:bg-slate-100/60">
                  <td className="py-3 px-4"><Link href={`/family-groups/${g._id}`} className="font-semibold text-slate-900 hover:underline">{g.name}</Link></td>
                  <td className="py-3 px-4 text-slate-700">{g.primaryContactName || '—'}</td>
                  <td className="py-3 px-4 text-slate-700">{g.primaryContactMobile || '—'}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{g.memberCount ?? g.members.length}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{g.policyCount ?? 0}</td>
                  <td className="py-3 px-4 text-slate-600">{formatDate(g.createdAt)}</td>
                  <td className="py-3 px-4"><Link href={`/family-groups/${g._id}`} className="rounded-lg border border-slate-900/[0.1] px-2.5 py-1 text-slate-700 hover:bg-slate-100">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {rows && rows.length > 0 && (
        <div className="flex items-center justify-between text-[13px] text-slate-600">
          <span>{meta.total} famil{meta.total === 1 ? 'y' : 'ies'}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span>Page {meta.page} of {meta.totalPages}</span>
            <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      )}

      <CreateFamilyWizard
        isOpen={!!wizard}
        seed={wizard?.seed ?? null}
        onClose={() => setWizard(null)}
        onCreated={(g) => {
          setWizard(null);
          toast.success(`Family “${g.name}” created.`);
          router.push(`/family-groups/${g._id}`);
        }}
      />
    </div>
  );
}

export default function FamilyGroupsPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading family groups...</div>}>
      <FamilyGroups />
    </Suspense>
  );
}
