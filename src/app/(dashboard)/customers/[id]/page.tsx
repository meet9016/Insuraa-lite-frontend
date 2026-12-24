/**
 * Customer 360 (GET /v1/app/customers/:id/profile; agents: only their own customers and the customers
 * of their policies; the backend refuses the rest as "not found").
 *
 * Header with the ids, group, agent and the everyday actions as buttons (Edit, Add note, Follow-up,
 * Upload document, Add policy, each by permission); four key figures; then tabs (?tab=):
 *   Overview, Policies, Claims (claims.read), Renewals, Premium, Documents, Family, Activity.
 * Overview opens with "Needs attention": each item says what is wrong and has the button that fixes it.
 * Documents: a KYC checklist, the agency's documents, and what the customer shared from the app.
 * Family: the family group and the insured persons across policies.
 * Activity: every note, follow-up, renewal update, document and change, with a filter.
 * Possible duplicates open in a dialog (from Needs attention or the menu); merging needs
 * customers.delete and a confirmation. Anything added reloads the figures and the other tabs.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Bell, CalendarClock, CheckCircle2, CircleAlert, Download, Eye, FilePlus2, FileText, History, IdCard, MessageSquarePlus, MessageSquareText, Pencil, RefreshCw, ShieldCheck, Upload, User, Users, Wallet } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { useAuth } from '../../../../context/AuthContext';
import { Customer, CustomerProfile, PolicyStatus } from '../../../../types';
import { compactInr, CustomerFile, CustomerPremium, daysText, inr, isOpenStage, RenewalRow } from '../../../../lib/crm';
import { agentLabel, indiaDateTime } from '../../../../lib/workflow';
import { cn, formatDate } from '../../../../lib/utils';
import { control } from '../../../../lib/ui';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { Badge, StatusBadge } from '../../../../components/ui/Badge';
import { Modal } from '../../../../components/ui/Modal';
import { Dropdown } from '../../../../components/ui/Dropdown';
import { SearchInput } from '../../../../components/ui/SearchInput';
import { SortTh, useSort } from '../../../../components/ui/Table';
import { TabItem, TabPanel, Tabs, useTab } from '../../../../components/ui/Tabs';
import { ActionMenu } from '../../../../components/ui/ActionMenu';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, LoadingBlock } from '../../../../components/ui/States';
import { useToast } from '../../../../components/ui/Toast';
import { downloadPolicyDocument, openPolicyDocument, prefetchPolicyDocument } from '../../../../lib/insurers';
import { CustomerFormModal } from '../../../../components/customers/CustomerFormModal';
import { ClaimsPanel } from '../../../../components/crm/ClaimsPanel';
import { AppAccessPanel } from '../../../../components/customers/AppAccessPanel';
import { CustomerDocumentsPanel } from '../../../../components/customers/CustomerDocumentsPanel';
import { FollowUpModal } from '../../../../components/policies/actions/FollowUpModal';
import { asPolicy } from '../../../../components/crm/asPolicy';
import { CodeChip, ContactButtons, Detail, Figures, GroupChip, LinkButton, Muted, Section, StageBadge } from '../../../../components/crm/parts';
import { NoteModal } from '../../../../components/crm/NoteModal';
import { Timeline } from '../../../../components/crm/Timeline';
import { FilesPanel, UploadFileModal } from '../../../../components/crm/FilesPanel';
import { GroupPanel } from '../../../../components/crm/GroupPanel';
import { PaymentBadge, ReceiptList } from '../../../../components/crm/PremiumPanel';
import { RenewalTable } from '../../../../components/crm/RenewalTable';

type TabKey = 'overview' | 'policies' | 'claims' | 'renewals' | 'premium' | 'documents' | 'group' | 'activity';
type ProfilePolicy = CustomerProfile['policies'][number];
type Go = (t: TabKey) => void;
/** What the header's buttons and the Needs attention list can open. */
interface Actions { go: Go; edit?: () => void; duplicates: () => void }

const FREQUENCY: Record<string, string> = { Monthly: 'Monthly', Quarterly: 'Quarterly', HalfYearly: 'Half-yearly', Yearly: 'Yearly', Single: 'Single' };

/** What needs attention, from the customer's own records, each with the action that deals with it. */
const attentionOf = (d: CustomerProfile, a: Actions) => {
  const out: { tone: 'danger' | 'warning'; text: React.ReactNode; action?: { label: string; onClick: () => void } }[] = [];
  const overdue = d.renewalItems.filter((r) => r.stage === 'Expired');
  if (overdue.length) out.push({ tone: 'danger', text: <>{overdue.length} renewal{overdue.length === 1 ? ' is' : 's are'} past the expiry date</>, action: { label: 'Open renewals', onClick: () => a.go('renewals') } });
  const due = d.renewalItems.filter((r) => r.kind === 'renewal' && isOpenStage(r.stage) && r.daysLeft >= 0 && r.daysLeft <= 30);
  if (due.length) out.push({ tone: 'warning', text: <>{due.length} renewal{due.length === 1 ? ' is' : 's are'} due within 30 days</>, action: { label: 'Open renewals', onClick: () => a.go('renewals') } });
  const late = d.followUps.filter((f) => f.effectiveStatus === 'Overdue').length + d.reminders.filter((r) => new Date(r.dueAt).getTime() < Date.now()).length;
  if (late) out.push({ tone: 'danger', text: <>{late} follow-up{late === 1 ? ' is' : 's are'} overdue</>, action: { label: 'Open activity', onClick: () => a.go('activity') } });
  const p = d.metrics.premium;
  if (p.tracked && p.outstandingPaise > 0) out.push({ tone: 'danger', text: <>{inr(p.outstandingPaise)} premium outstanding</>, action: { label: 'Open premium', onClick: () => a.go('premium') } });
  if (!d.customer.reachable) out.push({ tone: 'warning', text: 'No usable mobile number on file', action: a.edit && { label: 'Edit customer', onClick: a.edit } });
  if (d.customer.customerType !== 'Corporate' && !d.customer.pan && !d.customer.aadhaarLast4) out.push({ tone: 'warning', text: 'No PAN or Aadhaar on record (KYC)', action: { label: 'Open documents', onClick: () => a.go('documents') } });
  const same = d.duplicates.filter((x) => x.confidence !== 'Low').length;
  if (same) out.push({ tone: 'warning', text: <>{same} possible duplicate customer record{same === 1 ? '' : 's'}</>, action: { label: 'Review', onClick: a.duplicates } });
  return out;
};

const PolicyLine = ({ p }: { p: ProfilePolicy }) => (
  <li className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[13px]">
    <span className="min-w-0"><Link href={`/policies/${p._id}`} className="font-mono font-semibold text-primary-700 hover:underline">{p.policyNumber}</Link><span className="block truncate text-slate-500">{p.typeName} · {p.insurer}</span></span>
    <span className="flex items-center gap-3"><span className="tabular-nums">{inr(p.premiumPaise)}</span><StatusBadge status={p.status} /></span>
  </li>
);

const Overview = ({ d, a, refresh, onChanged, onFollowUp, onNote }: { d: CustomerProfile; a: Actions; refresh: number; onChanged: () => void; onFollowUp: () => void; onNote: () => void }) => {
  const { can } = useAuth();
  const { go } = a;
  const c = d.customer;
  const attention = attentionOf(d, a);
  const address = [c.address?.street, c.address?.city, c.address?.state, c.address?.zipCode].filter(Boolean).join(', ');
  const renewals = d.renewalItems.filter((r) => r.kind === 'renewal' && isOpenStage(r.stage) && (r.daysLeft <= 90)).slice(0, 5);
  const work = [
    ...d.followUps.filter((f) => f.status === 'Pending').map((f) => ({ id: f._id, dueAt: f.dueAt, title: `${f.type ?? 'General'}${f.policyNumber ? ` · ${f.policyNumber}` : ''}`, text: f.notes, late: f.effectiveStatus === 'Overdue' })),
    ...d.reminders.map((r) => ({ id: r.noteId, dueAt: r.dueAt, title: 'Reminder', text: r.content, late: new Date(r.dueAt).getTime() < Date.now() })),
  ].sort((x, y) => x.dueAt.localeCompare(y.dueAt)).slice(0, 5);
  const group = d.families[0];
  return (
    <>
      {attention.length > 0 && (
        <Section title={<>Needs attention <span className="font-normal text-slate-500">{attention.length}</span></>} icon={AlertTriangle} flush>
          <ul className="divide-y divide-slate-900/[0.06]" aria-label="Needs attention">
            {attention.map((x, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[13px]">
                <span className={cn('flex items-center gap-2 font-medium', x.tone === 'danger' ? 'text-rose-800' : 'text-amber-900')}><CircleAlert className={cn('h-4 w-4 shrink-0', x.tone === 'danger' ? 'text-rose-600' : 'text-amber-600')} />{x.text}</span>
                {x.action && <Button size="sm" variant="outline" onClick={x.action.onClick}>{x.action.label}</Button>}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="min-w-0 space-y-5 xl:col-span-2">
          <Section title="Upcoming renewals" icon={RefreshCw} action={<LinkButton onClick={() => go('renewals')}>All renewals</LinkButton>} flush>
            {renewals.length === 0 ? <div className="px-5 pb-3"><Muted>Nothing to renew in the next 90 days.</Muted></div> : (
              <ul className="divide-y divide-slate-900/[0.06]">
                {renewals.map((r) => (
                  <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[13px]">
                    <span className="min-w-0"><Link href={`/policies/${r.policyId}?tab=renewals`} className="font-mono font-semibold text-primary-700 hover:underline">{r.policyNumber}</Link><span className="block truncate text-slate-500">{r.typeName} · {r.insurer}</span></span>
                    <span className="flex flex-wrap items-center gap-3"><span className="text-right">{formatDate(r.date)}<span className={cn('block text-[12px]', r.daysLeft < 0 ? 'text-rose-700' : r.daysLeft <= 30 ? 'text-amber-700' : 'text-slate-500')}>{daysText(r.daysLeft)}</span></span><span className="tabular-nums">{inr(r.estimatedPremiumPaise)}</span><StageBadge stage={r.stage} /></span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Policies" icon={ShieldCheck} action={<LinkButton onClick={() => go('policies')}>All policies</LinkButton>} flush>
            {d.policies.length === 0 ? <div className="px-5 pb-3"><Muted>No policies you can see for this customer.</Muted></div> : <ul className="divide-y divide-slate-900/[0.06]">{d.policies.slice(0, 5).map((p) => <PolicyLine key={p._id} p={p} />)}</ul>}
          </Section>
          <ClaimsPanel customerId={c._id} policies={d.policies} refresh={refresh} onChanged={onChanged} limit={3} onShowAll={() => go('claims')} />
          <Section title="Recent activity" icon={History} action={<LinkButton onClick={() => go('activity')}>All activity</LinkButton>}>
            <Timeline compact customerId={c._id} customerName={c.name} limit={5} refresh={refresh} empty={<Muted>No activity yet.</Muted>} />
          </Section>
        </div>
        <div className="min-w-0 space-y-5">
          <Section title="Customer" icon={User} action={a.edit ? <LinkButton onClick={a.edit}>Edit</LinkButton> : undefined}>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Detail label="Mobile">{c.phone}{!c.reachable && <span className="block text-[12px] text-rose-700">Masked or incomplete</span>}</Detail>
              <Detail label="Email"><span className="break-all">{c.email}</span></Detail>
              <Detail label={c.customerType === 'Corporate' ? 'Incorporated' : 'Date of birth'}>{c.dateOfBirth ? formatDate(c.dateOfBirth) : null}</Detail>
              {c.customerType === 'Corporate' ? <Detail label="Type">Corporate</Detail> : <Detail label="Gender">{c.gender}</Detail>}
              <Detail label="PAN">{c.pan && <span className="font-mono">{c.pan}</span>}</Detail>
              <Detail label="Aadhaar">{c.aadhaarLast4 && <span className="font-mono">XXXX XXXX {c.aadhaarLast4}</span>}</Detail>
              <Detail label="Address" className="col-span-2">{address}</Detail>
              {(c.maritalStatus || c.education || c.height || c.weightKg) && <Detail label="Personal" className="col-span-2">{[c.maritalStatus, c.education, c.height, c.weightKg ? `${c.weightKg} kg` : null].filter(Boolean).join(' · ')}</Detail>}
              {c.source && <Detail label="Source" className="col-span-2">{c.source}</Detail>}
              {c.notes && <Detail label="Remark on record" className="col-span-2"><span className="whitespace-pre-line">{c.notes}</span></Detail>}
            </dl>
          </Section>
          {can('followups.read') && (
            <Section title="Follow-ups" icon={Bell} action={can('followups.manage') ? <LinkButton onClick={onFollowUp}>Add</LinkButton> : undefined}>
              {work.length === 0 ? <Muted>No follow-ups planned.</Muted> : (
                <ul className="space-y-2.5">
                  {work.map((w) => <li key={w.id} className="text-[13px]"><p className="flex flex-wrap items-center gap-2"><span className="font-semibold text-slate-900">{indiaDateTime(w.dueAt)}</span>{w.late && <Badge variant="danger">Overdue</Badge>}</p><p className="text-slate-500">{w.title}</p>{w.text && <p className="line-clamp-2 text-slate-700">{w.text}</p>}</li>)}
                </ul>
              )}
            </Section>
          )}
          <Section title="Latest notes" icon={MessageSquareText} action={can('customers.update') ? <LinkButton onClick={onNote}>Add note</LinkButton> : undefined}>
            <Timeline compact kinds={['note']} customerId={c._id} customerName={c.name} limit={3} refresh={refresh} empty={<Muted>No notes yet.</Muted>} />
          </Section>
          <Section title="Family" icon={Users} action={<LinkButton onClick={() => go('group')}>{group || !can('familyGroups.read') ? 'Open' : 'Set up'}</LinkButton>}>
            {!group ? <Muted>This customer is not in a family group.</Muted> : (
              <div className="space-y-1.5 text-[13px]">
                <p className="flex flex-wrap items-center gap-2"><GroupChip group={group} link={can('familyGroups.read')} /><span className="font-semibold text-slate-900">{group.name}</span><span className="text-slate-500">{group.groupType}</span></p>
                <p className="text-slate-600">{group.members.map((m) => `${m.name} (${m.relationship})`).join(', ')}</p>
              </div>
            )}
          </Section>
          <AppAccessPanel key={`${c._id}-${c.email ?? ''}`} customerId={c._id} customerName={c.name} />
        </div>
      </div>
    </>
  );
};

/** KYC on record: PAN and Aadhaar on the customer, and a KYC and an identity document uploaded. */
const KycChecklist = ({ d, files, onEdit, onUpload }: { d: CustomerProfile; files: CustomerFile[] | null; onEdit?: () => void; onUpload?: (category: string) => void }) => {
  const c = d.customer;
  const has = (cat: string) => (files ?? []).some((f) => f.category === cat);
  const items: { label: string; done: boolean; doc?: boolean; detail?: React.ReactNode; fix?: { label: string; onClick: () => void } }[] = [
    { label: 'PAN', done: !!c.pan, detail: c.pan && <span className="font-mono">{c.pan}</span>, fix: onEdit && { label: 'Add PAN', onClick: onEdit } },
    ...(c.customerType === 'Corporate' ? [] : [{ label: 'Aadhaar (last 4 digits)', done: !!c.aadhaarLast4, detail: c.aadhaarLast4 && <span className="font-mono">XXXX XXXX {c.aadhaarLast4}</span>, fix: onEdit && { label: 'Add Aadhaar', onClick: onEdit } }]),
    { label: 'KYC document', doc: true, done: has('KYC'), fix: onUpload && { label: 'Upload', onClick: () => onUpload('KYC') } },
    { label: 'Identity document', doc: true, done: has('Identity'), fix: onUpload && { label: 'Upload', onClick: () => onUpload('Identity') } },
  ];
  const done = items.filter((i) => i.done).length;
  return (
    <Section title={<>KYC checklist <span className="font-normal text-slate-500">{files === null ? '' : `${done} of ${items.length}`}</span></>} icon={IdCard} flush>
      <ul className="divide-y divide-slate-900/[0.06]">
        {items.map((i) => (
          <li key={i.label} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[13px]">
            <span className="flex items-center gap-2">
              {i.done ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="Done" /> : <CircleAlert className="h-4 w-4 text-amber-600" aria-label="Missing" />}
              <span className="font-medium text-slate-900">{i.label}</span>
              {i.done ? i.detail && <span className="text-slate-600">{i.detail}</span> : <span className="text-slate-500">{i.doc && files === null ? 'Checking…' : 'Missing'}</span>}
            </span>
            {!i.done && i.fix && !(i.doc && files === null) && <Button size="sm" variant="outline" onClick={i.fix.onClick}>{i.fix.label}</Button>}
          </li>
        ))}
      </ul>
    </Section>
  );
};

/** View and Download of a policy's own PDF ("—" when none is attached). */
const PolicyPdf = ({ policyId, doc, onError }: { policyId: string; doc?: { documentId: string; fileName: string; sizeBytes: number }; onError: (err: unknown) => void }) => {
  if (!doc) return <span className="text-slate-400">—</span>;
  const warm = () => prefetchPolicyDocument(policyId, doc.documentId, doc.sizeBytes);
  const btn = 'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/[0.1] text-slate-600 hover:bg-slate-100 hover:text-slate-900';
  return (
    <span className="inline-flex gap-1">
      <button type="button" className={btn} title="View policy PDF" aria-label={`View ${doc.fileName}`} onMouseEnter={warm} onFocus={warm} onClick={() => openPolicyDocument(policyId, doc.documentId).catch(onError)}><Eye className="h-4 w-4" /></button>
      <button type="button" className={btn} title="Download policy PDF" aria-label={`Download ${doc.fileName}`} onMouseEnter={warm} onFocus={warm} onClick={() => downloadPolicyDocument(policyId, doc.documentId, doc.fileName).catch(onError)}><Download className="h-4 w-4" /></button>
    </span>
  );
};

const Policies = ({ d }: { d: CustomerProfile }) => {
  const { can, role } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const stageOf = useMemo(() => new Map(d.renewalItems.filter((r) => r.kind === 'renewal').map((r) => [`${r.policyId}:${r.date}`, r.stage])), [d.renewalItems]);
  const shown = d.policies.filter((p) => (!status || p.status === status) && (!type || p.typeName === type) && [p.policyNumber, p.insurer, p.planName, p.typeName, ...p.insuredPersons.map((i) => i.name)].some((t) => t?.toLowerCase().includes(search.trim().toLowerCase())));
  const { sorted, sort, setSort } = useSort(shown, { number: (p) => p.policyNumber, insurer: (p) => p.insurer, start: (p) => p.startDate, end: (p) => p.endDate, premium: (p) => p.premiumPaise, sum: (p) => p.sumInsuredPaise, status: (p) => p.status });
  const add = can('policies.create') && (role === 'agent' ? <Link href="/policies/upload"><Button size="sm"><Upload className="mr-1.5 h-3.5 w-3.5" />Upload policy</Button></Link> : <Link href={`/policies/new?customerId=${d.customer._id}`}><Button size="sm"><FilePlus2 className="mr-1.5 h-3.5 w-3.5" />Add policy</Button></Link>);
  if (!d.policies.length) return <Card><EmptyState icon={ShieldCheck} title="No policies" description="No policies you can see for this customer yet." action={add || undefined} /></Card>;
  const statuses = [...new Set(d.policies.map((p) => p.status))] as PolicyStatus[];
  const types = [...new Set(d.policies.map((p) => p.typeName))].sort();
  const th = 'px-4 py-3';
  return (
    <Section title="Policies" icon={ShieldCheck} action={add || undefined} flush>
      <div className="flex flex-col gap-2 px-5 pb-3 sm:flex-row">
        <SearchInput aria-label="Search policies" value={search} onChange={setSearch} placeholder="Policy number, insurer, product or insured person" />
        <Dropdown aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={control}><option value="">Any status</option>{statuses.map((s) => <option key={s} value={s}>{s}</option>)}</Dropdown>
        <Dropdown aria-label="Insurance type" value={type} onChange={(e) => setType(e.target.value)} className={control}><option value="">Any type</option>{types.map((t) => <option key={t} value={t}>{t}</option>)}</Dropdown>
      </div>
      <div className="overflow-x-auto">
        <table className="ins-table w-full text-left text-[13px]">
          <thead><tr><SortTh className={th} label="Policy" sortKey="number" sort={sort} onSort={setSort} /><SortTh className={th} label="Insurer" sortKey="insurer" sort={sort} onSort={setSort} /><SortTh className={th} label="Start" sortKey="start" sort={sort} onSort={setSort} /><SortTh className={th} label="Expiry" sortKey="end" sort={sort} onSort={setSort} /><SortTh className={th} align="right" label="Premium" sortKey="premium" sort={sort} onSort={setSort} /><SortTh className={th} align="right" label="Sum insured" sortKey="sum" sort={sort} onSort={setSort} /><SortTh className={th} label="Status" sortKey="status" sort={sort} onSort={setSort} /><th className={th}>Renewal</th><th className={th}>Agent</th><th className={th}>Policy PDF</th></tr></thead>
          <tbody>
            {sorted.length === 0 ? <tr><td colSpan={10} className="px-4 py-8 text-center text-slate-500">No policy matches.</td></tr> : sorted.map((p) => (
              <tr key={p._id}>
                <td className="px-4 py-2.5"><Link href={`/policies/${p._id}`} className="whitespace-nowrap font-mono font-semibold text-primary-700 hover:underline">{p.policyNumber}</Link><span className="block max-w-[220px] truncate text-[12px] text-slate-500" title={p.planName ?? undefined}>{p.typeName}{p.planName ? ` · ${p.planName}` : ''}</span></td>
                <td className="px-4 py-2.5">{p.insurer}</td>
                <td className="whitespace-nowrap px-4 py-2.5">{formatDate(p.startDate)}</td>
                <td className="whitespace-nowrap px-4 py-2.5">{formatDate(p.endDate)}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right">{inr(p.premiumPaise)}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right">{p.sumInsuredPaise ? compactInr(p.sumInsuredPaise) : '—'}</td>
                <td className="px-4 py-2.5"><StatusBadge status={p.status} /></td>
                <td className="px-4 py-2.5"><StageBadge stage={stageOf.get(`${p._id}:${p.endDate}`) ?? null} /></td>
                <td className="px-4 py-2.5">{agentLabel(p.agent)}</td>
                <td className="px-4 py-2.5"><PolicyPdf policyId={p._id} doc={p.documents?.[0]} onError={(err) => toast.error(getErrorMessage(err, 'The policy PDF could not be opened.'))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
};

const Renewals = ({ d, onChanged, refresh }: { d: CustomerProfile; onChanged: () => void; refresh: number }) => {
  const renewals = d.renewalItems.filter((r) => r.kind === 'renewal');
  const coming = renewals.filter((r) => isOpenStage(r.stage) && r.daysLeft >= 0);
  const expired = renewals.filter((r) => r.stage === 'Expired').reverse();
  const closed = renewals.filter((r) => !isOpenStage(r.stage)).reverse();
  const part = (title: string, rows: RenewalRow[], empty: string) => <Section title={<>{title} <span className="font-normal text-slate-500">{rows.length}</span></>} icon={RefreshCw} flush><RenewalTable oneCustomer rows={rows} onChanged={onChanged} empty={empty} /></Section>;
  return (
    <>
      {part('Upcoming', coming, 'No upcoming renewals.')}
      {expired.length > 0 && part('Past the expiry date', expired, '')}
      {closed.length > 0 && part('Renewed and lost', closed, '')}
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Policy terms" icon={FileText} flush>
          {d.renewals.length === 0 ? <div className="px-5 pb-3"><Muted>No policy terms yet.</Muted></div> : (
            <ol className="divide-y divide-slate-900/[0.06]">{d.renewals.map((r, i) => <li key={`${r.policyNumber}-${i}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[13px]"><span><span className="font-mono font-semibold">{r.policyNumber}</span> <span className="text-slate-500">{r.insurer}</span></span><span className="flex items-center gap-2 text-slate-600">{formatDate(r.startDate)} to {formatDate(r.endDate)}<StatusBadge status={r.status} /></span></li>)}</ol>
          )}
        </Section>
        <Section title="Follow-up history" icon={CalendarClock}>
          <Timeline compact kinds={['followup', 'renewal']} customerId={d.customer._id} customerName={d.customer.name} limit={20} refresh={refresh} empty={<Muted>No follow-ups or renewal updates yet.</Muted>} />
        </Section>
      </div>
    </>
  );
};

const Premium = ({ d, refresh, onChanged }: { d: CustomerProfile; refresh: number; onChanged: () => void }) => {
  const [data, setData] = useState<CustomerPremium | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = d.customer._id;
  const load = useCallback(async () => {
    setError(null);
    try {
      setData((await api.get(`/v1/app/premium-receipts/customers/${id}`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'The premium could not be loaded.'));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load, refresh]);
  const dues = d.renewalItems.filter((r) => r.kind === 'premium');
  const rows = d.policies.filter((p) => p.status !== 'Cancelled' && p.status !== 'Draft');
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <LoadingBlock lines={5} />;
  const of = (policyId: string) => data.policies.find((x) => x.policyId === policyId);
  return (
    <>
      {data.tracked && <Figures items={[{ label: 'Received', value: inr(data.receivedPaise) }, { label: 'Outstanding', value: inr(data.outstandingPaise), tone: data.outstandingPaise ? 'danger' : 'success' }]} />}
      <Section title="Premium by policy" icon={Wallet} flush>
        {rows.length === 0 ? <div className="px-5 pb-3"><Muted>No premium recorded yet.</Muted></div> : (
          <div className="overflow-x-auto">
            <table className="ins-table w-full whitespace-nowrap text-left text-[13px]">
              <thead><tr><th className="px-4 py-3">Policy</th><th className="px-4 py-3">Insurer</th><th className="px-4 py-3 text-right">Premium</th><th className="px-4 py-3">Frequency</th><th className="px-4 py-3 text-right">Received</th><th className="px-4 py-3 text-right">Outstanding</th><th className="px-4 py-3">Next premium</th><th className="px-4 py-3">Status</th></tr></thead>
              <tbody>
                {rows.map((p) => {
                  const x = of(p._id);
                  return <tr key={p._id}><td className="px-4 py-2.5"><Link href={`/policies/${p._id}?tab=premium`} className="font-mono font-semibold text-primary-700 hover:underline">{p.policyNumber}</Link><span className="block text-[12px] text-slate-500">{p.typeName}</span></td><td className="px-4 py-2.5">{p.insurer}</td><td className="px-4 py-2.5 text-right">{inr(p.premiumPaise)}</td><td className="px-4 py-2.5">{FREQUENCY[p.premiumFrequency] ?? p.premiumFrequency}</td><td className="px-4 py-2.5 text-right">{x?.tracked ? inr(x.receivedPaise) : '—'}</td><td className={cn('px-4 py-2.5 text-right', x?.outstandingPaise && 'font-semibold text-rose-700')}>{x?.tracked ? inr(x.outstandingPaise) : '—'}</td><td className="px-4 py-2.5">{x?.nextDue ? formatDate(x.nextDue.date) : '—'}</td><td className="px-4 py-2.5"><StatusBadge status={p.status} /></td></tr>;
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="px-5 py-3 text-[12.5px] text-slate-500">Receipts are recorded on a policy’s Premium tab. Outstanding is counted from the first premium recorded for each policy.</p>
      </Section>
      {dues.length > 0 && (
        <Section title="Premium dates in the next 12 months" icon={CalendarClock} flush>
          <ul className="divide-y divide-slate-900/[0.06]">{dues.map((r) => <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[13px]"><span><span className="font-semibold text-slate-900">{formatDate(r.date)}</span> <span className="text-slate-500">{daysText(r.daysLeft)} · {r.policyNumber} · {r.insurer}</span></span><span className="flex items-center gap-3 tabular-nums">{inr(r.premiumPaise)}{r.payment && <PaymentBadge status={r.payment} />}</span></li>)}</ul>
        </Section>
      )}
      {data.receipts.length > 0 && <Section title="Receipts" icon={History} flush><ReceiptList receipts={data.receipts} /></Section>}
      <FilesPanel customerId={id} policies={[]} onlyCategory="Receipt" title="Receipt documents" refresh={refresh} onChanged={onChanged} />
    </>
  );
};

export default function Customer360Page() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can, role } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<CustomerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [dialog, setDialog] = useState<'edit' | 'note' | 'upload' | 'followup' | 'customer-followup' | 'duplicates' | null>(null);
  const [uploadCategory, setUploadCategory] = useState<string | undefined>(undefined);
  const [followUp, setFollowUp] = useState<ProfilePolicy | null>(null);
  const [merging, setMerging] = useState<{ id: string; name: string } | null>(null);
  const [files, setFiles] = useState<CustomerFile[] | null>(null);

  const load = useCallback(async () => {
    try {
      setData((await api.get(`/v1/app/customers/${id}/profile`)).data.data);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Customer not found.'));
    }
  }, [id]);
  useEffect(() => {
    setData(null);
    setFiles(null);
    load();
  }, [load]);
  /** Something changed: the figures here and every open list reload. */
  const changed = useCallback(() => {
    load();
    setRefresh((n) => n + 1);
  }, [load]);

  const tabs = useMemo<TabItem<TabKey>[]>(() => {
    const open = data?.renewalItems.filter((r) => r.kind === 'renewal' && isOpenStage(r.stage)).length;
    return [
      { key: 'overview', label: 'Overview' },
      { key: 'policies', label: 'Policies', count: data?.metrics.policies },
      ...(can('claims.read') ? [{ key: 'claims' as const, label: 'Claims' }] : []),
      { key: 'renewals', label: 'Renewals', count: open },
      { key: 'premium', label: 'Premium' },
      { key: 'documents', label: 'Documents' },
      { key: 'group', label: 'Family' },
      { key: 'activity', label: 'Activity' },
    ];
  }, [data, can]);
  const [tab, setTab] = useTab<TabKey>(tabs, 'overview');

  const back = <Link href="/customers" onClick={(e) => { if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) { e.preventDefault(); router.back(); } }} className="inline-flex items-center text-[13px] text-slate-600 hover:text-slate-900"><ArrowLeft className="mr-1 h-4 w-4" />Customer Book</Link>;
  if (error && !data) return <div className="space-y-3">{back}<ErrorState message={error} onRetry={load} /></div>;
  if (!data) return <div className="space-y-3">{back}<Card className="p-5"><LoadingBlock lines={5} /></Card></div>;

  const c = data.customer;
  const m = data.metrics;
  const group = data.families[0] ?? null;
  const canNote = can('customers.update');
  const agents = [...new Set([...(c.owner ? [c.owner] : []), ...data.policies.map((p) => p.agent?.name).filter(Boolean)])];
  const open = data.policies.filter((p) => p.status !== 'Cancelled');
  // Without a policy the follow-up is about the customer.
  const startFollowUp = () => setDialog(open.length ? 'followup' : 'customer-followup');
  const upload = (category?: string) => { setUploadCategory(category); setDialog('upload'); };
  const notePolicies = data.policies.map((p) => ({ _id: p._id, policyNumber: p.policyNumber, typeName: p.typeName }));
  const actions: Actions = { go: setTab, edit: canNote ? () => setDialog('edit') : undefined, duplicates: () => setDialog('duplicates') };
  const addPolicy = can('policies.create') && (role === 'agent' ? { label: 'Upload policy', icon: Upload, href: '/policies/upload' } : { label: 'Add policy', icon: FilePlus2, href: `/policies/new?customerId=${c._id}` });
  const dupCount = data.duplicates.length;

  return (
    <div className="space-y-4">
      {back}
      {error && <ErrorState compact message={error} onRetry={load} />}
      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <h1 className="flex flex-wrap items-center gap-2.5 text-[22px] font-semibold tracking-tight text-slate-900 sm:text-[24px]">{c.name}<StatusBadge status={c.status} /></h1>
            <p className="flex flex-wrap items-center gap-2 text-[13px] text-slate-600"><CodeChip code={c.code} title="Customer ID" /><GroupChip group={group} link={can('familyGroups.read')} /><span className={cn(!c.reachable && 'text-rose-700')}>{c.phone}</span>{c.email && <span className="break-all">{c.email}</span>}</p>
            <p className="text-[12.5px] text-slate-500">{agents.length ? `Agent: ${agents.join(', ')}` : 'No agent'} · Added {formatDate(c.createdAt)} · {m.lastInteraction ? `Last interaction ${formatDate(m.lastInteraction)}` : 'No interaction recorded'}</p>
          </div>
          <ContactButtons phone={c.phone} email={c.email} />
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-900/[0.06] pt-3">
          {canNote && <Button size="sm" onClick={() => setDialog('note')}><MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" />Add note</Button>}
          {can('followups.manage') && <Button size="sm" variant="outline" onClick={startFollowUp}><CalendarClock className="mr-1.5 h-3.5 w-3.5" />Follow-up</Button>}
          {canNote && <Button size="sm" variant="outline" onClick={() => upload()}><Upload className="mr-1.5 h-3.5 w-3.5" />Upload document</Button>}
          {addPolicy && <Link href={addPolicy.href}><Button size="sm" variant="outline"><addPolicy.icon className="mr-1.5 h-3.5 w-3.5" />{addPolicy.label}</Button></Link>}
          {canNote && <Button size="sm" variant="outline" onClick={() => setDialog('edit')}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit</Button>}
          <ActionMenu
            label="More actions"
            items={[
              { label: group ? 'View family' : can('familyGroups.read') ? 'Add to a family group' : 'Family and insured persons', icon: Users, onClick: () => setTab('group') },
              { label: dupCount ? `Possible duplicates (${dupCount})` : 'Possible duplicates', icon: IdCard, onClick: () => setDialog('duplicates') },
            ]}
          >
            More
          </ActionMenu>
        </div>
      </Card>

      <Figures
        items={[
          { label: 'Policies', value: m.policies, note: [`${m.active} active`, m.expiredOrLapsed ? `${m.expiredOrLapsed} expired or lapsed` : null].filter(Boolean).join(' · ') },
          { label: 'Renewals in 90 days', value: m.upcomingRenewals, tone: m.overdueRenewals ? 'danger' : m.upcomingRenewals ? 'warning' : undefined, note: m.overdueRenewals ? `${m.overdueRenewals} past expiry` : m.nextRenewal ? `Next ${formatDate(m.nextRenewal.date)}` : undefined },
          { label: 'Active premium', value: inr(m.activePremiumPaise), note: 'Per year' },
          m.premium.tracked
            ? { label: 'Outstanding', value: inr(m.premium.outstandingPaise), note: m.nextPremiumDue ? `Next premium ${formatDate(m.nextPremiumDue.date)}` : `${inr(m.premium.receivedPaise)} received`, tone: m.premium.outstandingPaise ? ('danger' as const) : undefined }
            : { label: 'Next premium date', value: m.nextPremiumDue ? formatDate(m.nextPremiumDue.date) : '—', note: m.nextPremiumDue ? inr(m.nextPremiumDue.premiumPaise) : undefined },
        ]}
      />

      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Customer" />
      <TabPanel value={tab}>
        {tab === 'overview' && <Overview d={data} a={actions} refresh={refresh} onChanged={changed} onFollowUp={startFollowUp} onNote={() => setDialog('note')} />}
        {tab === 'policies' && <Policies d={data} />}
        {tab === 'claims' && <ClaimsPanel customerId={c._id} policies={data.policies} refresh={refresh} onChanged={changed} />}
        {tab === 'renewals' && <Renewals d={data} onChanged={changed} refresh={refresh} />}
        {tab === 'premium' && <Premium d={data} refresh={refresh} onChanged={changed} />}
        {tab === 'documents' && (
          <>
            <KycChecklist d={data} files={files} onEdit={actions.edit} onUpload={canNote ? upload : undefined} />
            <FilesPanel customerId={c._id} policies={notePolicies} refresh={refresh} onChanged={changed} title="Agency documents" onLoaded={setFiles} />
            <CustomerDocumentsPanel customerId={c._id} customerName={c.name} />
          </>
        )}
        {tab === 'group' && (
          <>
            {can('familyGroups.read') && <GroupPanel customer={{ _id: c._id, name: c.name }} group={group} refresh={refresh} onChanged={changed} />}
            <Section title="Insured persons across policies" icon={Users}>
              {data.insuredPersons.length === 0 ? <Muted>No insured persons recorded.</Muted> : <ul className="divide-y divide-slate-900/[0.06] text-[13px]">{data.insuredPersons.map((p) => <li key={p.name} className="flex flex-wrap justify-between gap-2 py-2"><span className="font-semibold text-slate-900">{p.name}<span className="font-normal text-slate-500">{p.relationships.length ? ` · ${p.relationships.join(', ')}` : ''}</span></span><span className="text-slate-600">{p.policies.join(', ')}</span></li>)}</ul>}
            </Section>
          </>
        )}
        {tab === 'activity' && (
          <Section title="Activity" icon={MessageSquareText} action={canNote ? <Button size="sm" onClick={() => setDialog('note')}><MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" />Add note</Button> : undefined}>
            <p className="-mt-1 mb-3 text-[12.5px] text-slate-500">Notes, follow-ups, renewal updates, documents and every change to the customer and their policies. Use the filter to see one kind.</p>
            <Timeline customerId={c._id} customerName={c.name} refresh={refresh} onChanged={changed} empty={<EmptyState icon={MessageSquareText} title="No activity yet" description="Notes, follow-ups, renewals, documents and policy changes appear here." />} />
          </Section>
        )}
      </TabPanel>

      <CustomerFormModal isOpen={dialog === 'edit'} customer={c as Customer} canRename={c.canRename} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); toast.success('Customer saved.'); changed(); }} />
      {dialog === 'note' && <NoteModal customerId={c._id} customerName={c.name} policies={notePolicies} onClose={() => setDialog(null)} onSaved={changed} />}
      {dialog === 'upload' && <UploadFileModal customerId={c._id} policies={notePolicies} category={uploadCategory} onClose={() => setDialog(null)} onSaved={changed} />}
      <Modal isOpen={dialog === 'followup'} onClose={() => setDialog(null)} title="Add follow-up" description="What is it about?">
        <ul className="-mx-2 max-h-[50vh] overflow-y-auto">
          <li><button type="button" onClick={() => setDialog('customer-followup')} className="flex w-full rounded-lg px-3 py-2.5 text-left text-[13px] font-semibold text-slate-900 hover:bg-slate-100">The customer, not one policy</button></li>
          {open.map((p) => <li key={p._id}><button type="button" onClick={() => { setDialog(null); setFollowUp(p); }} className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] hover:bg-slate-100"><span><span className="block font-mono font-semibold text-slate-900">{p.policyNumber}</span><span className="text-slate-500">{p.typeName} · {p.insurer} · ends {formatDate(p.endDate)}</span></span><StatusBadge status={p.status} /></button></li>)}
        </ul>
      </Modal>
      {dialog === 'customer-followup' && <FollowUpModal customer={{ _id: c._id, name: c.name, phone: c.phone }} onClose={() => setDialog(null)} onChanged={changed} />}
      {followUp && <FollowUpModal policy={asPolicy({ ...followUp, customerName: c.name })} onClose={() => setFollowUp(null)} onChanged={changed} />}
      <Modal isOpen={dialog === 'duplicates'} onClose={() => setDialog(null)} size="2xl" title="Possible duplicates" description={`Other customer records that look like ${c.name}. Nothing is merged automatically.`}
        footer={<Button variant="outline" onClick={() => setDialog(null)}>Close</Button>}>
        {data.duplicates.length === 0 ? <Muted>No other customer looks like this one.</Muted> : (
          <>
            {can('customers.delete') && <p className="text-[12.5px] text-slate-500">Merging moves the other record’s policies, claims, notes, documents and group memberships to {c.name} and removes it.</p>}
            <ul className="divide-y divide-slate-900/[0.06]">
              {data.duplicates.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px]">
                  <div className="min-w-0 space-y-0.5">
                    <p className="flex flex-wrap items-center gap-2"><Link href={`/customers/${x.id}`} onClick={() => setDialog(null)} className="font-semibold text-primary-700 hover:underline">{x.name}</Link><CodeChip code={x.code} /><GroupChip group={x.group} link={can('familyGroups.read')} /><Badge variant={x.confidence === 'High' ? 'danger' : x.confidence === 'Medium' ? 'warning' : 'neutral'}>{x.confidence}</Badge></p>
                    <p className="text-slate-600">{[x.phone, x.email, x.agent && `Agent ${x.agent}`].filter(Boolean).join(' · ')}</p>
                    <p className="text-slate-600">{x.policies.length ? x.policies.slice(0, 3).join(', ') + (x.policies.length > 3 ? ` and ${x.policies.length - 3} more` : '') : 'No policies'}</p>
                    <p className="text-slate-500">{x.reasons.join(' ')}</p>
                  </div>
                  {can('customers.delete') && <Button size="sm" variant="outline" onClick={() => { setDialog(null); setMerging({ id: x.id, name: x.name }); }}>Merge into this customer</Button>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal>
      <ConfirmDialog isOpen={!!merging} title={`Merge ${merging?.name} into ${c.name}?`} message={<>All policies, claims, notes, documents and group memberships of <strong>{merging?.name}</strong> move to <strong>{c.name}</strong> ({c.code}), empty details are filled in, and the other record is removed. This cannot be undone.</>} confirmLabel="Merge customers" tone="danger"
        onConfirm={async () => { const r = await api.post(`/v1/app/customers/${merging!.id}/merge`, { intoId: c._id }); toast.success(`Merged: ${r.data.data.moved.policies} polic${r.data.data.moved.policies === 1 ? 'y' : 'ies'} moved.`); changed(); }} onClose={() => setMerging(null)} />
    </div>
  );
}
