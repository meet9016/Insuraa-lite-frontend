/**
 * Customer profile (GET /v1/app/customers/:id/profile; agents: only their own customers and the
 * customers of their policies — the backend refuses the rest as "not found").
 *
 * Shows: personal and contact details, address, owner / agents, totals, every policy (type,
 * insurer, premium, status, agent, insured persons, nominee), insured persons across policies,
 * family groups, renewal history (policy terms in date order), follow-ups, possible duplicates and
 * the customer portal and the Insuraa Customer app access (AppAccessPanel).
 * Actions: Edit (customers.update; agents can't rename company customers), Merge a duplicate into
 * this customer (customers.delete, with confirmation), Create / regenerate / revoke the portal link
 * (customers.update): the link and PIN are shown once.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Copy, Home, IdCard, Link2, Mail, MapPin, Pencil, Phone, ShieldCheck, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { useAuth } from '../../../../context/AuthContext';
import { Customer, CustomerProfile } from '../../../../types';
import { agentLabel, inr, indiaDateTime } from '../../../../lib/workflow';
import { formatDate } from '../../../../lib/utils';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { Badge, StatusBadge } from '../../../../components/ui/Badge';
import { Modal } from '../../../../components/ui/Modal';
import { Input } from '../../../../components/ui/Input';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { useToast } from '../../../../components/ui/Toast';
import { CustomerFormModal } from '../../../../components/customers/CustomerFormModal';
import { AppAccessPanel } from '../../../../components/customers/AppAccessPanel';
import { CustomerDocumentsPanel } from '../../../../components/customers/CustomerDocumentsPanel';

const Section = ({ title, icon, children, action }: { title: string; icon?: React.ReactNode; children: React.ReactNode; action?: React.ReactNode }) => (
  <Card className="p-5 space-y-3">
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">{icon}{title}</h2>
      {action}
    </div>
    {children}
  </Card>
);

export default function CustomerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<CustomerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [merging, setMerging] = useState<{ id: string; name: string } | null>(null);
  const [portalOpen, setPortalOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ url: string; pin: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData((await api.get(`/v1/app/customers/${id}/profile`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Customer not found.'));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const createLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin && !/^\d{4,8}$/.test(pin)) return setPinError('Use 4–8 digits, or leave it empty for a random PIN.');
    setSaving(true);
    setPinError(null);
    try {
      const res = await api.post(`/v1/app/customers/${id}/portal-links`, pin ? { pin } : {});
      setCreated({ url: res.data.data.url, pin: res.data.data.pin });
      await load();
    } catch (err) {
      setPinError(getErrorMessage(err, 'Could not create the link.'));
    } finally {
      setSaving(false);
    }
  };
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied.`);
    } catch {
      toast.error('Could not copy; select it and copy by hand.');
    }
  };

  if (error) return <div className="space-y-3"><Link href="/customers" className="inline-flex items-center text-[13px] text-slate-600 hover:text-slate-900"><ArrowLeft className="w-4 h-4 mr-1" />Customer Book</Link><p className="text-[13.5px] text-rose-700">{error}</p></div>;
  if (!data) return <p className="text-[13.5px] text-slate-500">Loading customer...</p>;
  const c = data.customer;
  const active = data.portalLinks.find((l) => l.status === 'active');
  const address = [c.address?.street, c.address?.city, c.address?.state, c.address?.zipCode].filter(Boolean).join(', ');

  return (
    <div className="space-y-5">
      <Link href="/customers" className="inline-flex items-center text-[13px] text-slate-600 hover:text-slate-900"><ArrowLeft className="w-4 h-4 mr-1" />Customer Book</Link>
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-slate-900">{c.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
            <StatusBadge status={c.status} />
            {!c.reachable && <Badge variant="danger">No usable mobile</Badge>}
            {c.owner && <span>Owner: <strong>{c.owner}</strong></span>}
            <span>Customer since {formatDate(c.createdAt)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('customers.update') && <Button variant="outline" onClick={() => setEditing(true)}><Pencil className="w-4 h-4 mr-1.5" />Edit</Button>}
          {can('customers.update') && <Button onClick={() => { setPin(''); setPinError(null); setCreated(null); setPortalOpen(true); }}><Link2 className="w-4 h-4 mr-1.5" />{active ? 'Regenerate portal link' : 'Create portal link'}</Button>}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Policies', value: String(data.totals.policies), note: `${data.totals.livePolicies} live` },
          { label: 'Total premium', value: inr(data.totals.premiumPaise), note: 'excluding cancelled' },
          { label: 'Insurers', value: String(data.totals.insurers.length), note: data.totals.insurers.join(', ') || '—' },
          { label: 'Families', value: String(data.families.length), note: data.families.map((f) => f.name).join(', ') || 'Not in a family' },
        ].map((t, i) => (
          <div key={t.label} className={`ins-kpi bg-tile-${(i % 4) + 1}`}>
            <p className="text-[13px] font-semibold opacity-70">{t.label}</p>
            <p className="mt-3 text-[22px] font-semibold tracking-tight leading-none tabular-nums">{t.value}</p>
            <p className="mt-auto pt-3 text-xs font-semibold opacity-70 truncate">{t.note}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Section title="Contact & personal" icon={<Users className="w-4 h-4 text-primary-600" />}>
          <dl className="space-y-2.5 text-[13.5px]">
            {c.pan && <div className="flex gap-2"><IdCard className="w-4 h-4 mt-0.5 text-slate-400" /><dd><span className="text-slate-500">PAN </span><span className="font-mono tracking-wide">{c.pan}</span></dd></div>}
            <div className="flex gap-2"><Phone className="w-4 h-4 mt-0.5 text-slate-400" /><dd>{c.phone}{!c.reachable && <span className="block text-[12px] text-rose-700">Masked or incomplete: replace it with the full number when you have it.</span>}</dd></div>
            <div className="flex gap-2"><Mail className="w-4 h-4 mt-0.5 text-slate-400" /><dd className="break-all">{c.email || '—'}</dd></div>
            <div className="flex gap-2"><MapPin className="w-4 h-4 mt-0.5 text-slate-400" /><dd>{address || '—'}</dd></div>
            <div><dt className="text-[12.5px] text-slate-500">Date of birth · gender</dt><dd>{c.dateOfBirth ? formatDate(c.dateOfBirth) : '—'} · {c.gender ?? '—'}</dd></div>
            {c.notes && <div><dt className="text-[12.5px] text-slate-500">Notes</dt><dd className="whitespace-pre-line">{c.notes}</dd></div>}
          </dl>
        </Section>

        <Section title="Family" icon={<Home className="w-4 h-4 text-primary-600" />} action={can('familyGroups.manage') ? <Link href="/family-groups?new=1" className="text-[13px] font-semibold text-primary-700 hover:underline">New family</Link> : undefined}>
          {data.families.length === 0 ? (
            <p className="text-[13px] text-slate-500">Not in a family group yet.</p>
          ) : (
            data.families.map((f) => (
              <div key={f._id} className="rounded-xl border border-slate-900/[0.08] p-3 text-[13px]">
                <Link href={`/family-groups/${f._id}`} className="font-semibold text-primary-700 hover:underline">{f.name}</Link>
                {f.relationship && <span className="text-slate-500"> · {f.relationship}</span>}
                <p className="mt-1 text-slate-600">{f.members.map((m) => `${m.name} (${m.relationship})`).join(', ')}</p>
              </div>
            ))
          )}
        </Section>

        <Section title="Customer portal" icon={<ShieldCheck className="w-4 h-4 text-primary-600" />}>
          {active ? (
            <div className="text-[13px] space-y-1.5">
              <p><Badge variant={active.locked ? 'warning' : 'success'}>{active.locked ? 'Locked (wrong PINs)' : 'Active'}</Badge> <span className="font-mono text-slate-600">{active.linkHint}</span></p>
              <p className="text-slate-600">Created {formatDate(active.createdAt)} · opened {active.accessCount} time{active.accessCount === 1 ? '' : 's'}{active.lastAccessAt ? `, last ${formatDate(active.lastAccessAt)}` : ''}</p>
              {can('customers.update') && <Button size="sm" variant="ghost" className="text-rose-700 -ml-2" onClick={() => setRevoking(active._id)}>Revoke link</Button>}
            </div>
          ) : (
            <p className="text-[13px] text-slate-600">No active link. Create one to give {c.name.split(' ')[0]} a private page with their policies and PDFs, opened with a PIN.</p>
          )}
          {data.portalLinks.filter((l) => l.status === 'revoked').length > 0 && <p className="text-[12px] text-slate-500">{data.portalLinks.filter((l) => l.status === 'revoked').length} earlier link(s) revoked.</p>}
        </Section>
        <AppAccessPanel key={`${c._id}-${c.email ?? ''}`} customerId={c._id} customerName={c.name} />
        <CustomerDocumentsPanel customerId={c._id} customerName={c.name} />
      </div>

      <Card className="p-0 overflow-x-auto">
        <h2 className="px-5 pt-5 pb-3 text-[15px] font-semibold text-slate-900">Policies</h2>
        <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
          <thead>
            <tr><th className="py-3 px-4">Policy no.</th><th className="py-3 px-4">Type</th><th className="py-3 px-4">Insurer</th><th className="py-3 px-4">Insured persons</th><th className="py-3 px-4">Nominee</th><th className="py-3 px-4 text-right">Premium</th><th className="py-3 px-4">Ends</th><th className="py-3 px-4">Status</th><th className="py-3 px-4">Agent</th></tr>
          </thead>
          <tbody>
            {data.policies.length === 0 ? (
              <tr><td colSpan={9} className="py-8 text-center text-slate-500">No policies you can see for this customer.</td></tr>
            ) : (
              data.policies.map((p) => (
                <tr key={p._id}>
                  <td className="py-3 px-4"><Link href={`/policies/${p._id}`} className="font-mono font-semibold text-primary-700 hover:underline">{p.policyNumber}</Link></td>
                  <td className="py-3 px-4">{p.typeName}</td>
                  <td className="py-3 px-4">{p.insurer}{p.planName ? <span className="block text-[12px] text-slate-500">{p.planName}</span> : null}</td>
                  <td className="py-3 px-4 whitespace-normal min-w-[180px]">{p.insuredPersons.map((i) => `${i.name}${i.relationship ? ` (${i.relationship})` : ''}`).join(', ') || '—'}</td>
                  <td className="py-3 px-4">{p.nominee ? `${p.nominee.name}${p.nominee.relationship ? ` (${p.nominee.relationship})` : ''}` : '—'}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{inr(p.premiumPaise)}</td>
                  <td className="py-3 px-4">{formatDate(p.endDate)}</td>
                  <td className="py-3 px-4"><StatusBadge status={p.status} /></td>
                  <td className="py-3 px-4">{agentLabel(p.agent)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Insured persons across policies">
          {data.insuredPersons.length === 0 ? <p className="text-[13px] text-slate-500">No insured persons recorded.</p> : (
            <ul className="divide-y divide-slate-900/[0.06] text-[13px]">
              {data.insuredPersons.map((p) => <li key={p.name} className="py-2 flex flex-wrap justify-between gap-2"><span className="font-semibold text-slate-900">{p.name}<span className="font-normal text-slate-500">{p.relationships.length ? ` · ${p.relationships.join(', ')}` : ''}</span></span><span className="text-slate-600">{p.policies.join(', ')}</span></li>)}
            </ul>
          )}
        </Section>
        <Section title="Renewal history">
          {data.renewals.length === 0 ? <p className="text-[13px] text-slate-500">No policy terms yet.</p> : (
            <ol className="space-y-2 text-[13px]">
              {data.renewals.map((r) => <li key={r.policyNumber} className="flex flex-wrap items-center justify-between gap-2"><span><span className="font-mono font-semibold">{r.policyNumber}</span> · {r.insurer}</span><span className="text-slate-600">{formatDate(r.startDate)} – {formatDate(r.endDate)} <StatusBadge status={r.status} /></span></li>)}
            </ol>
          )}
        </Section>
      </div>

      <Section title="Follow-ups">
        {data.followUps.length === 0 ? <p className="text-[13px] text-slate-500">No follow-ups for this customer’s policies. Schedule one from a policy’s Follow-up action.</p> : (
          <ul className="divide-y divide-slate-900/[0.06] text-[13px]">
            {data.followUps.map((f) => <li key={f._id} className="py-2 flex flex-wrap items-center justify-between gap-2"><span><strong>{indiaDateTime(f.dueAt)}</strong> · {f.type ?? 'General'}{f.policyNumber ? ` · ${f.policyNumber}` : ''}{f.notes ? <span className="block text-slate-600">{f.notes}</span> : null}</span><StatusBadge status={f.effectiveStatus} /></li>)}
          </ul>
        )}
      </Section>

      {data.duplicates.length > 0 && (
        <Section title="Possible duplicates">
          <p className="text-[12.5px] text-slate-500">Nothing is merged automatically. Merging moves the other record’s policies, family memberships and portal links to {c.name} and removes it.</p>
          <ul className="divide-y divide-slate-900/[0.06] text-[13px]">
            {data.duplicates.map((d) => (
              <li key={d.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span><Link href={`/customers/${d.id}`} className="font-semibold text-primary-700 hover:underline">{d.name}</Link> <span className="text-slate-500">{d.phone}{d.email ? ` · ${d.email}` : ''}</span> <Badge variant={d.confidence === 'High' ? 'danger' : d.confidence === 'Medium' ? 'warning' : 'neutral'}>{d.confidence}</Badge><span className="block text-slate-600">{d.reasons.join(' ')}</span></span>
                {can('customers.delete') && <Button size="sm" variant="outline" onClick={() => setMerging({ id: d.id, name: d.name })}>Merge into {c.name.split(' ')[0]}</Button>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <CustomerFormModal isOpen={editing} customer={c as Customer} canRename={c.canRename} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); toast.success('Customer saved.'); load(); }} />

      <Modal isOpen={portalOpen} onClose={() => setPortalOpen(false)} busy={saving} title={created ? 'Portal link ready' : active ? 'Regenerate portal link' : 'Create portal link'}
        description={created ? 'Share the link and the PIN with the customer separately. They are shown only now.' : active ? 'The current link stops working and a new link and PIN are made.' : `${c.name} sees their own policies and PDFs, after entering the PIN.`}
        footer={created ? <Button onClick={() => setPortalOpen(false)}>Done</Button> : <><Button variant="outline" onClick={() => setPortalOpen(false)} disabled={saving}>Cancel</Button><Button type="submit" form="portal-form" isLoading={saving}>{active ? 'Regenerate' : 'Create link'}</Button></>}>
        {created ? (
          <div className="space-y-3 text-[13.5px]">
            <div className="rounded-xl bg-slate-100/70 p-3"><p className="text-[12px] font-semibold text-slate-500">Link</p><p className="break-all font-mono text-[12.5px]">{created.url}</p><Button size="sm" variant="outline" className="mt-2" onClick={() => copy(created.url, 'Link')}><Copy className="w-3.5 h-3.5 mr-1" />Copy link</Button></div>
            <div className="rounded-xl bg-slate-100/70 p-3"><p className="text-[12px] font-semibold text-slate-500">PIN</p><p className="font-mono text-[20px] tracking-[0.3em]">{created.pin}</p><Button size="sm" variant="outline" className="mt-2" onClick={() => copy(created.pin, 'PIN')}><Copy className="w-3.5 h-3.5 mr-1" />Copy PIN</Button></div>
          </div>
        ) : (
          <form id="portal-form" onSubmit={createLink} className="space-y-3">
            <Input label="PIN (optional)" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} maxLength={8} placeholder="Leave empty for a random 6-digit PIN" error={pinError ?? undefined} />
            <p className="text-[12.5px] text-slate-500">Five wrong PINs lock the link for 15 minutes.</p>
          </form>
        )}
      </Modal>

      <ConfirmDialog isOpen={!!revoking} title="Revoke the portal link?" message={`The link stops working at once. You can create a new one later.`} confirmLabel="Revoke link" tone="danger"
        onConfirm={async () => { await api.post(`/v1/app/customers/portal-links/${revoking}/revoke`); toast.success('Portal link revoked.'); load(); }} onClose={() => setRevoking(null)} />
      <ConfirmDialog isOpen={!!merging} title={`Merge ${merging?.name} into ${c.name}?`} message={<>All policies, claims, family memberships and portal links of <strong>{merging?.name}</strong> move to <strong>{c.name}</strong>, empty details are filled in, and the other record is removed. This cannot be undone.</>} confirmLabel="Merge customers" tone="danger"
        onConfirm={async () => { const r = await api.post(`/v1/app/customers/${merging!.id}/merge`, { intoId: c._id }); toast.success(`Merged: ${r.data.data.moved.policies} polic${r.data.data.moved.policies === 1 ? 'y' : 'ies'} moved.`); load(); }} onClose={() => setMerging(null)} />
    </div>
  );
}
