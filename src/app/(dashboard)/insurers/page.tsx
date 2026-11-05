/**
 * Company Master: the company's insurance companies and plans (/v1/app/insurers), linked to the
 * platform catalogue of LEGAL insurers and their groups (e.g. HDFC Life and HDFC ERGO are two legal
 * insurers in the HDFC group).
 *
 * - Filter by group or category, search (name, legal name, alias), show inactive entries.
 * - Add from the catalogue (policies.create): picks the legal insurer (linked automatically), or add
 *   another company by name (linked when the name is exactly a catalogue name).
 * - settings.manage: link an entry to its legal insurer, rename, aliases, activate / deactivate
 *   (inactive entries are hidden from new policies; old policies keep them), merge a duplicate entry
 *   into another (moves its policies; refused for two different legal insurers).
 * - Plans of each company: add (policies.create), remove when unused (policies.delete).
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, ChevronDown, ChevronRight, GitMerge, Link2, Pencil, Plus, Power, Search, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { addPlan, removeInsurer, removePlan } from '../../../lib/insurers';
import { useAuth } from '../../../context/AuthContext';
import { CatalogInsurer, InsuranceCompany } from '../../../types';
import { cn } from '../../../lib/utils';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Modal } from '../../../components/ui/Modal';
import { Input } from '../../../components/ui/Input';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { control } from '../../../lib/ui';
import { SortTh, useSort } from '../../../components/ui/Table';
import { Dropdown } from '../../../components/ui/Dropdown';

type Catalog = { groups: { id: string; code: string; name: string }[]; insurers: CatalogInsurer[] };

export default function CompanyMasterPage() {
  const { can } = useAuth();
  const toast = useToast();
  const canManage = can('settings.manage');
  const [rows, setRows] = useState<InsuranceCompany[] | null>(null);
  const [catalog, setCatalog] = useState<Catalog>({ groups: [], insurers: [] });
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [category, setCategory] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [planName, setPlanName] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [linking, setLinking] = useState<InsuranceCompany | null>(null);
  const [editing, setEditing] = useState<InsuranceCompany | null>(null);
  const [merging, setMerging] = useState<InsuranceCompany | null>(null);
  const [removing, setRemoving] = useState<InsuranceCompany | null>(null);

  const load = useCallback(async () => {
    try {
      const [list, cat] = await Promise.all([api.get('/v1/app/insurers', { params: { all: 'true' } }), api.get('/v1/app/insurers/catalog')]);
      setRows(list.data.data);
      setCatalog(cat.data.data);
    } catch (err) {
      setRows([]);
      setError(getErrorMessage(err, 'Could not load the insurance companies.'));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        (showInactive || r.active !== false) &&
        (!group || r.catalog?.group?.id === group) &&
        (!category || r.catalog?.category === category) &&
        (!s || [r.name, r.catalog?.legalName, r.catalog?.displayName, ...(r.aliases ?? [])].some((v) => v?.toLowerCase().includes(s)))
    );
  }, [rows, search, group, category, showInactive]);
  const { sorted, sort, setSort } = useSort(shown, {
    name: (r) => r.name,
    legal: (r) => r.catalog?.legalName,
    group: (r) => r.catalog?.group?.name,
    category: (r) => r.catalog?.category,
    policies: (r) => r.usage ?? 0,
  });

  const patch = async (r: InsuranceCompany, body: Record<string, unknown>, message: string) => {
    try {
      await api.patch(`/v1/app/insurers/${r.id}`, body);
      toast.success(message);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not save.'));
    }
  };
  const toggle = (id: string) => setOpen((s) => (s.has(id) ? (s.delete(id), new Set(s)) : new Set(s.add(id))));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><Building2 className="w-6 h-6 text-primary-600" />Insurance companies</h1>
          <p className="text-[13px] text-slate-500 mt-1">Your list of insurers, each linked to one legal insurer and its group. Names read from policy PDFs are matched here.</p>
        </div>
        {can('policies.create') && <Button onClick={() => setAdding(true)}><Plus className="w-4 h-4 mr-1.5" />Add insurance company</Button>}
      </div>

      <Card className="p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input aria-label="Search insurance companies" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, legal name or alias" className={`${control} w-full pl-9`} />
        </div>
        <Dropdown aria-label="Group" value={group} onChange={(e) => setGroup(e.target.value)} className={control}>
          <option value="">All groups</option>
          {catalog.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </Dropdown>
        <Dropdown aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className={control}>
          <option value="">All categories</option>
          {['Life', 'General', 'Health', 'Reinsurance'].map((c) => <option key={c}>{c}</option>)}
        </Dropdown>
        <label className="flex items-center gap-2 text-[13px] text-slate-700"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />Show inactive</label>
      </Card>

      {error && <div role="alert" className="p-3 text-[13px] rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}

      <Card className="p-0 overflow-x-auto">
        <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
          <thead>
            <tr><SortTh className="py-3 px-4" label="Insurance company" sortKey="name" sort={sort} onSort={setSort} /><SortTh className="py-3 px-4" label="Legal insurer" sortKey="legal" sort={sort} onSort={setSort} /><SortTh className="py-3 px-4" label="Group" sortKey="group" sort={sort} onSort={setSort} /><SortTh className="py-3 px-4" label="Category" sortKey="category" sort={sort} onSort={setSort} /><SortTh className="py-3 px-4" align="right" label="Policies" sortKey="policies" sort={sort} onSort={setSort} /><th className="py-3 px-4">Status</th><th className="py-3 px-4" /></tr>
          </thead>
          <tbody>
            {rows === null ? (
              <tr><td colSpan={7} className="py-10 text-center text-slate-500">Loading...</td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={7} className="py-12 text-center text-slate-500">{rows.length ? 'Nothing matches.' : 'No insurance companies yet. Add them from the catalogue, or they are added when you save a policy read from a PDF.'}</td></tr>
            ) : (
              sorted.map((r) => (
                <React.Fragment key={r.id}>
                  <tr className={cn(r.active === false && 'opacity-60')}>
                    <td className="py-3 px-4">
                      <button type="button" onClick={() => toggle(r.id)} className="inline-flex items-center gap-1.5 font-semibold text-slate-900" aria-expanded={open.has(r.id)}>
                        {open.has(r.id) ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}{r.name}
                      </button>
                      <span className="block pl-5 text-[12px] text-slate-500">{r.plans.length} plan{r.plans.length === 1 ? '' : 's'}{r.aliases?.length ? ` · also: ${r.aliases.join(', ')}` : ''}{r.source === 'pdf' ? ' · from a PDF' : ''}</span>
                    </td>
                    <td className="py-3 px-4">{r.catalog ? r.catalog.legalName : <Badge variant="warning">Not linked</Badge>}</td>
                    <td className="py-3 px-4">{r.catalog?.group?.name ?? '—'}</td>
                    <td className="py-3 px-4">{r.catalog?.category ?? '—'}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{r.usage ?? 0}</td>
                    <td className="py-3 px-4"><Badge variant={r.active === false ? 'neutral' : 'success'}>{r.active === false ? 'Inactive' : 'Active'}</Badge></td>
                    <td className="py-3 px-4">
                      <div className="flex justify-end gap-1">
                        {canManage && <Button size="sm" variant="ghost" onClick={() => setLinking(r)} aria-label={`Link ${r.name} to a legal insurer`}><Link2 className="w-3.5 h-3.5 mr-1" />{r.catalog ? 'Change link' : 'Link'}</Button>}
                        {canManage && <Button size="sm" variant="ghost" onClick={() => setEditing(r)} aria-label={`Edit ${r.name}`}><Pencil className="w-3.5 h-3.5" /></Button>}
                        {canManage && <Button size="sm" variant="ghost" onClick={() => patch(r, { active: r.active === false }, r.active === false ? `${r.name} is active.` : `${r.name} is inactive.`)} aria-label={`${r.active === false ? 'Activate' : 'Deactivate'} ${r.name}`}><Power className="w-3.5 h-3.5" /></Button>}
                        {canManage && <Button size="sm" variant="ghost" onClick={() => setMerging(r)} aria-label={`Merge ${r.name}`}><GitMerge className="w-3.5 h-3.5" /></Button>}
                        {can('policies.delete') && !r.usage && <Button size="sm" variant="ghost" className="text-rose-700" onClick={() => setRemoving(r)} aria-label={`Remove ${r.name}`}><Trash2 className="w-3.5 h-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                  {open.has(r.id) && (
                    <tr className="bg-slate-50/70">
                      <td colSpan={7} className="px-10 py-3">
                        <div className="flex flex-wrap gap-2">
                          {r.plans.map((p) => (
                            <span key={p.id} className="inline-flex items-center gap-1 rounded-full border border-slate-900/[0.1] bg-white py-1 pl-3 pr-1 text-[12.5px]">
                              {p.name}
                              {can('policies.delete') && <button type="button" aria-label={`Remove plan ${p.name}`} className="grid h-5 w-5 place-items-center rounded-full text-slate-500 hover:bg-slate-100" onClick={async () => { try { await removePlan(r.id, p.id); load(); } catch (err) { toast.error(getErrorMessage(err, 'Could not remove the plan.')); } }}><Trash2 className="w-3 h-3" /></button>}
                            </span>
                          ))}
                          {!r.plans.length && <span className="text-[12.5px] text-slate-500">No plans yet.</span>}
                        </div>
                        {can('policies.create') && (
                          <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const n = (planName[r.id] ?? '').trim(); if (n.length < 1) return; try { await addPlan(r.id, n); setPlanName((x) => ({ ...x, [r.id]: '' })); load(); } catch (err) { toast.error(getErrorMessage(err, 'Could not add the plan.')); } }}>
                            <input aria-label={`New plan for ${r.name}`} value={planName[r.id] ?? ''} onChange={(e) => setPlanName((x) => ({ ...x, [r.id]: e.target.value }))} placeholder="New plan name" className={`${control} h-9 w-64`} maxLength={120} />
                            <Button type="submit" size="sm" variant="outline"><Plus className="w-3.5 h-3.5 mr-1" />Add plan</Button>
                          </form>
                        )}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <AddInsurerModal isOpen={adding} catalog={catalog} onClose={() => setAdding(false)} onAdded={(name) => { setAdding(false); toast.success(`${name} is in your list.`); load(); }} />
      <LinkModal company={linking} catalog={catalog} onClose={() => setLinking(null)} onLinked={() => { setLinking(null); toast.success('Linked to the legal insurer.'); load(); }} />
      <EditModal company={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast.success('Saved.'); load(); }} />
      <MergeModal company={merging} rows={rows ?? []} onClose={() => setMerging(null)} onMerged={(n) => { setMerging(null); toast.success(`Merged: ${n} polic${n === 1 ? 'y' : 'ies'} moved.`); load(); }} />
      <ConfirmDialog isOpen={!!removing} title={`Remove ${removing?.name}?`} message="It has no policies, so it is removed from your list with its plans." confirmLabel="Remove" tone="danger"
        onConfirm={async () => { await removeInsurer(removing!.id); toast.success('Removed.'); load(); }} onClose={() => setRemoving(null)} />
    </div>
  );
}

const CatalogPicker = ({ catalog, onPick, busyId }: { catalog: Catalog; onPick: (i: CatalogInsurer) => void; busyId?: string | null }) => {
  const [q, setQ] = useState('');
  const s = q.trim().toLowerCase();
  const list = catalog.insurers.filter((i) => !s || [i.displayName, i.legalName, i.group?.name ?? '', ...(i.aliases ?? [])].some((v) => v.toLowerCase().includes(s)));
  return (
    <div className="space-y-2">
      <input aria-label="Search the catalogue" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search insurer or group, e.g. HDFC" className={`${control} w-full`} />
      <ul className="max-h-80 overflow-y-auto divide-y divide-slate-900/[0.06] rounded-xl border border-slate-900/[0.08]">
        {list.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]">
            <span className="min-w-0"><span className="block font-semibold text-slate-900">{i.displayName}{i.group ? <span className="font-normal text-slate-500"> · {i.group.name} group</span> : null}</span><span className="block truncate text-[12px] text-slate-500">{i.legalName} · {i.category}</span></span>
            <Button size="sm" variant="outline" disabled={busyId === i.id} onClick={() => onPick(i)}>{i.inMyList ? 'In your list' : 'Choose'}</Button>
          </li>
        ))}
        {!list.length && <li className="p-3 text-center text-[13px] text-slate-500">No insurer matches.</li>}
      </ul>
    </div>
  );
};

const AddInsurerModal = ({ isOpen, catalog, onClose, onAdded }: { isOpen: boolean; catalog: Catalog; onClose: () => void; onAdded: (name: string) => void }) => {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    if (isOpen) {
      setName('');
      setError(null);
    }
  }, [isOpen]);
  const fromCatalog = async (i: CatalogInsurer) => {
    setBusy(i.id);
    setError(null);
    try {
      await api.post('/v1/app/insurers/from-catalog', { catalogInsurerId: i.id });
      onAdded(i.displayName);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not add it.'));
    } finally {
      setBusy(null);
    }
  };
  const byName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return;
    setBusy('name');
    setError(null);
    try {
      await api.post('/v1/app/insurers', { name: name.trim() });
      onAdded(name.trim());
    } catch (err) {
      setError(getErrorMessage(err, 'Could not add it.'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="xl" title="Add insurance company" description="Choose the legal insurer from the catalogue, or add one that isn't there by name." footer={<Button variant="outline" onClick={onClose}>Close</Button>}>
      <div className="space-y-4">
        <CatalogPicker catalog={catalog} onPick={fromCatalog} busyId={busy} />
        <form onSubmit={byName} className="flex gap-2 border-t border-slate-900/[0.06] pt-4">
          <input aria-label="Other insurance company name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Not in the catalogue? Its name" className={`${control} flex-1`} maxLength={120} />
          <Button type="submit" variant="outline" isLoading={busy === 'name'}>Add by name</Button>
        </form>
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </div>
    </Modal>
  );
};

const LinkModal = ({ company, catalog, onClose, onLinked }: { company: InsuranceCompany | null; catalog: Catalog; onClose: () => void; onLinked: () => void }) => {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => setError(null), [company]);
  const link = async (catalogInsurerId: string | null) => {
    if (!company) return;
    setBusy(catalogInsurerId ?? 'none');
    setError(null);
    try {
      await api.patch(`/v1/app/insurers/${company.id}`, { catalogInsurerId });
      onLinked();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not link it.'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Modal isOpen={!!company} onClose={onClose} size="xl" title={`Legal insurer of “${company?.name}”`} description="Each entry links to one legal insurer. Two entries for the same insurer are duplicates: merge them instead."
      footer={<>{company?.catalog && <Button variant="outline" className="mr-auto" onClick={() => link(null)} isLoading={busy === 'none'}>Unlink</Button>}<Button variant="outline" onClick={onClose}>Close</Button></>}>
      <div className="space-y-3">
        {company?.catalog && <p className="rounded-xl bg-slate-100/70 p-3 text-[13px]">Now: <strong>{company.catalog.legalName}</strong></p>}
        <CatalogPicker catalog={{ ...catalog, insurers: catalog.insurers.map((i) => ({ ...i, inMyList: false })) }} onPick={(i) => link(i.id)} busyId={busy} />
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </div>
    </Modal>
  );
};

const EditModal = ({ company, onClose, onSaved }: { company: InsuranceCompany | null; onClose: () => void; onSaved: () => void }) => {
  const [name, setName] = useState('');
  const [aliases, setAliases] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setName(company?.name ?? '');
    setAliases((company?.aliases ?? []).join('\n'));
    setError(null);
  }, [company]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company) return;
    setBusy(true);
    try {
      await api.patch(`/v1/app/insurers/${company.id}`, { name: name.trim(), aliases: aliases.split('\n').map((a) => a.trim()).filter((a) => a.length >= 2) });
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal isOpen={!!company} onClose={onClose} busy={busy} title={`Edit ${company?.name}`} footer={<><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" form="insurer-edit" isLoading={busy}>Save</Button></>}>
      <form id="insurer-edit" onSubmit={save} className="space-y-3">
        <Input label="Name in your list" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        <div className="space-y-1.5">
          <label htmlFor="ins-aliases" className="block text-[13px] font-semibold text-slate-600">Other names (one per line)</label>
          <textarea id="ins-aliases" rows={4} value={aliases} onChange={(e) => setAliases(e.target.value)} className="w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 py-2 text-[13.5px]" />
          <p className="text-xs text-slate-500">Names printed on policies that mean this company; they are matched to it.</p>
        </div>
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </form>
    </Modal>
  );
};

const MergeModal = ({ company, rows, onClose, onMerged }: { company: InsuranceCompany | null; rows: InsuranceCompany[]; onClose: () => void; onMerged: (n: number) => void }) => {
  const [into, setInto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setInto('');
    setError(null);
  }, [company]);
  const others = rows.filter((r) => r.id !== company?.id && (!company?.catalog || !r.catalog || r.catalog.id === company.catalog.id));
  const merge = async () => {
    if (!company || !into) return;
    setBusy(true);
    try {
      const res = await api.post(`/v1/app/insurers/${company.id}/merge`, { intoId: into });
      onMerged(res.data.data.policiesMoved);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not merge.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal isOpen={!!company} onClose={onClose} busy={busy} title={`Merge “${company?.name}” into…`} description="Its policies and plans move to the entry you choose, its name becomes an alias there, and it is removed. Entries of different legal insurers can't be merged."
      footer={<><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="danger" onClick={merge} isLoading={busy} disabled={!into}>Merge</Button></>}>
      <div className="space-y-3">
        {others.length === 0 ? (
          <p className="p-3 rounded-lg bg-slate-100 text-slate-600 text-[13px]">
            No other entry can take its place: every other entry is linked to a different legal insurer{company?.catalog ? ` than ${company.catalog.legalName}` : ''}. There is no duplicate to merge.
          </p>
        ) : (
          <Dropdown aria-label="Merge into" value={into} onChange={(e) => setInto(e.target.value)} className={`${control} w-full`}>
            <option value="">Choose the entry to keep…</option>
            {others.map((r) => <option key={r.id} value={r.id}>{r.name}{r.catalog ? ` — ${r.catalog.legalName}` : ''}</option>)}
          </Dropdown>
        )}
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </div>
    </Modal>
  );
};
