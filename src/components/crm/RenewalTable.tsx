/**
 * Renewals as a table, with the actions of each one: used by the premium calendar (with customer,
 * group and agent columns and server sorting) and by Customer 360 (one customer).
 */
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CalendarClock, FileText, Mail, MessageCircle, MessageSquarePlus, Phone, RefreshCw, User, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api, { getErrorMessage } from '../../lib/api';
import { useToast } from '../ui/Toast';
import { PaymentBadge } from './PremiumPanel';
import { BulkModal } from './BulkRenewals';
import { callLink, daysText, inr, isOpenStage, KIND_LABEL, reminderText, RenewalRow, whatsAppLink } from '../../lib/crm';
import { indiaDateTime } from '../../lib/workflow';
import { cn, formatCurrency, formatDate } from '../../lib/utils';
import { ActionMenu } from '../ui/ActionMenu';
import { Badge } from '../ui/Badge';
import { SortTh, type SortState } from '../ui/Table';
import { TableMessage, TableSkeleton } from '../ui/States';
import { FollowUpModal } from '../policies/actions/FollowUpModal';
import { asPolicy } from './asPolicy';
import { NoteModal } from './NoteModal';
import { StageModal } from './StageModal';
import { GroupChip, StageBadge } from './parts';

export type RenewalSortKey = 'date' | 'customer' | 'insurer' | 'premium' | 'estimated' | 'stage';

/** The actions of one renewal and the dialogs they open. */
export const useRenewalActions = (onChanged: () => void) => {
  const { can, tenant } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState<{ what: 'stage' | 'followup' | 'note' | 'email'; row: RenewalRow } | null>(null);
  const mayRemind = (r: RenewalRow) => r.kind === 'renewal' && isOpenStage(r.stage) && can('followups.manage') && can('customers.update');
  /** Opens the person's WhatsApp with the text, and records that a reminder was opened. */
  const whatsAppReminder = async (r: RenewalRow) => {
    window.open(whatsAppLink(r.customer?.phone, reminderText(r, tenant?.name))!, '_blank', 'noopener');
    try {
      await api.post('/v1/app/renewals/reminders', { items: [{ policyId: r.policyId, cycleEnd: r.date.slice(0, 10) }], channel: 'whatsapp' });
      onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, 'The reminder could not be added to the timeline.'));
    }
  };
  const items = (r: RenewalRow) => {
    const [call, wa] = [callLink(r.customer?.phone), whatsAppLink(r.customer?.phone)];
    return [
      r.kind === 'renewal' && can('followups.manage') && { label: 'Update renewal', icon: RefreshCw, onClick: () => setOpen({ what: 'stage', row: r }) },
      can('followups.read') && { label: 'Follow-up', icon: CalendarClock, onClick: () => setOpen({ what: 'followup', row: r }) },
      r.customer && can('customers.update') && { label: 'Add note', icon: MessageSquarePlus, onClick: () => setOpen({ what: 'note', row: r }) },
      mayRemind(r) && wa && { label: 'WhatsApp reminder', icon: MessageCircle, onClick: () => whatsAppReminder(r) },
      mayRemind(r) && r.customer?.email && { label: 'Email reminder', icon: Mail, onClick: () => setOpen({ what: 'email', row: r }) },
      call && { label: 'Call', icon: Phone, href: call, external: true },
      wa && { label: 'WhatsApp', icon: MessageCircle, href: wa, external: true },
      r.customer?.email && { label: 'Email', icon: Mail, href: `mailto:${r.customer.email}`, external: true },
      r.customer && can('customers.read') && { label: 'Open customer', icon: User, href: `/customers/${r.customer._id}` },
      { label: 'Open policy', icon: FileText, href: `/policies/${r.policyId}` },
      r.group && can('familyGroups.read') && { label: 'Open group', icon: Users, href: `/family-groups/${r.group._id}` },
    ];
  };
  const close = () => setOpen(null);
  const dialogs = open && (
    <>
      {open.what === 'email' && <BulkModal what="email" rows={[open.row]} onClose={close} onDone={onChanged} />}
      {open.what === 'stage' && <StageModal row={open.row} onClose={close} onSaved={onChanged} />}
      {open.what === 'followup' && <FollowUpModal policy={asPolicy({ _id: open.row.policyId, policyNumber: open.row.policyNumber, type: open.row.type, insurer: open.row.insurer, endDate: open.row.date, customerName: open.row.customer?.name, agent: open.row.agent })} onClose={close} onChanged={onChanged} />}
      {open.what === 'note' && open.row.customer && <NoteModal customerId={open.row.customer._id} customerName={open.row.customer.name} policies={[{ _id: open.row.policyId, policyNumber: open.row.policyNumber, typeName: open.row.typeName }]} policyId={open.row.policyId} onClose={close} onSaved={onChanged} />}
    </>
  );
  return { items, dialogs, openStage: (row: RenewalRow) => setOpen({ what: 'stage', row }) };
};

const daysTone = (r: RenewalRow) => (r.stage === 'Renewed' || r.stage === 'Lost' ? 'text-slate-500' : r.daysLeft < 0 ? 'text-rose-700' : r.daysLeft <= 30 ? 'text-amber-700' : 'text-slate-500');

export const RenewalTable = ({ rows, onChanged, oneCustomer, sort, onSort, empty, selected, onSelect }: { selected?: Set<string>; onSelect?: (keys: Set<string>) => void; rows: RenewalRow[] | null; onChanged: () => void; oneCustomer?: boolean; sort?: SortState<RenewalSortKey>; onSort?: (s: SortState<RenewalSortKey>) => void; empty: React.ReactNode }) => {
  const { can } = useAuth();
  const { items, dialogs, openStage } = useRenewalActions(onChanged);
  const th = (label: string, key: RenewalSortKey, align?: 'right') => (sort && onSort ? <SortTh className="px-2.5 py-3" label={label} sortKey={key} sort={sort} onSort={onSort} align={align} /> : <th className={cn('px-2.5 py-3', align === 'right' && 'text-right')}>{label}</th>);
  const cols = (oneCustomer ? 9 : 10) + (onSelect ? 1 : 0);
  const pickable = (rows ?? []).filter((r) => r.kind === 'renewal');
  const toggle = (key: string) => {
    const next = new Set(selected);
    if (!next.delete(key)) next.add(key);
    onSelect!(next);
  };
  const allPicked = pickable.length > 0 && pickable.every((r) => selected?.has(r.key));
  const box = (r: RenewalRow) => <input type="checkbox" aria-label={`Select ${r.policyNumber}`} checked={!!selected?.has(r.key)} onChange={() => toggle(r.key)} className="h-4 w-4 accent-primary-600" />;
  return (
    <>
      {/* Phones: one card per renewal. */}
      <ul className="divide-y divide-slate-900/[0.06] md:hidden">
        {rows === null && <li className="p-4 text-center text-[13px] text-slate-500">Loading renewals</li>}
        {rows?.length === 0 && <li className="p-4 text-center text-[13px] text-slate-500">{empty}</li>}
        {rows?.map((r) => (
          <li key={r.key} className="flex items-start gap-3 px-4 py-3 text-[13px]">
            {onSelect && r.kind === 'renewal' && <span className="pt-0.5">{box(r)}</span>}
            <div className="min-w-0 flex-1 space-y-0.5">
              {!oneCustomer && r.customer && <p className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900"><Link href={`/customers/${r.customer._id}`} className="truncate hover:underline">{r.customer.name}</Link><GroupChip group={r.group} link={can('familyGroups.read')} /></p>}
              <p className="truncate"><Link href={`/policies/${r.policyId}`} className="font-mono font-semibold text-primary-700">{r.policyNumber}</Link> · {r.insurer}</p>
              <p className={daysTone(r)}>{formatDate(r.date)} · {daysText(r.daysLeft)}</p>
              <p className="flex flex-wrap items-center gap-1.5">{r.kind === 'renewal' ? <StageBadge stage={r.stage} /> : <Badge>{KIND_LABEL[r.kind]}</Badge>}{r.payment && <PaymentBadge status={r.payment} />}<span>{r.kind === 'maturity' ? '' : inr(r.estimatedPremiumPaise)}</span></p>
            </div>
            <ActionMenu label={`Actions for ${r.policyNumber}`} items={items(r)} />
          </li>
        ))}
      </ul>
      <div className="relative hidden max-h-[72vh] overflow-auto md:block">
        <table className="ins-table w-full text-left text-[13px]">
          <thead className="sticky top-0 z-10">
            <tr>
              {onSelect && <th className="w-9 py-3 pl-3"><input type="checkbox" aria-label="Select all on this page" disabled={!pickable.length} checked={allPicked} onChange={() => onSelect(new Set(allPicked ? [] : pickable.map((r) => r.key)))} className="h-4 w-4 accent-primary-600" /></th>}
              {!oneCustomer && th('Customer', 'customer')}
              {!oneCustomer && <th className="px-2.5 py-3">Group</th>}
              <th className="px-2.5 py-3">Policy</th>
              {th('Insurer', 'insurer')}
              {th(oneCustomer ? 'Due' : 'Expiry', 'date')}
              {th('Premium', 'premium', 'right')}
              {th('Estimated', 'estimated', 'right')}
              <th className="px-2.5 py-3">Agent</th>
              {th('Status', 'stage')}
              {oneCustomer && <th className="px-2.5 py-3">Next follow-up</th>}
              <th className="sticky right-0 w-12 px-2.5 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows === null ? <TableSkeleton cols={cols} /> : rows.length === 0 ? <TableMessage cols={cols}>{empty}</TableMessage> : rows.map((r) => (
              <tr key={r.key}>
                {onSelect && <td className="py-2.5 pl-3">{r.kind === 'renewal' && box(r)}</td>}
                {!oneCustomer && <td className="px-2.5 py-2.5">{r.customer ? (can('customers.read') ? <Link href={`/customers/${r.customer._id}`} className="font-semibold text-slate-900 hover:underline">{r.customer.name}</Link> : <span className="font-semibold text-slate-900">{r.customer.name}</span>) : '—'}<span className="block font-mono text-[12px] text-slate-500">{r.customer?.code}</span></td>}
                {!oneCustomer && <td className="px-2.5 py-2.5"><GroupChip group={r.group} link={can('familyGroups.read')} /></td>}
                <td className="px-2.5 py-2.5"><Link href={`/policies/${r.policyId}`} className="whitespace-nowrap font-mono font-semibold text-primary-700 hover:underline">{r.policyNumber}</Link><span className="block max-w-[120px] truncate text-[12px] text-slate-500" title={r.planName ?? undefined}>{r.typeName}{r.planName ? ` · ${r.planName}` : ''}</span></td>
                <td className="max-w-[130px] truncate px-2.5 py-2.5" title={r.insurer}>{r.insurer}</td>
                <td className="whitespace-nowrap px-2.5 py-2.5">{formatDate(r.date)}<span className={cn('block text-[12px]', daysTone(r))}>{daysText(r.daysLeft)}</span></td>
                <td className="whitespace-nowrap px-2.5 py-2.5 text-right">{formatCurrency(r.premiumPaise / 100)}</td>
                <td className="whitespace-nowrap px-2.5 py-2.5 text-right">{r.kind === 'maturity' ? '—' : formatCurrency(r.estimatedPremiumPaise / 100)}</td>
                <td className="max-w-[110px] truncate px-2.5 py-2.5" title={r.agent?.name}>{r.agent?.name ?? <span className="text-slate-400">—</span>}</td>
                <td className="px-2.5 py-2.5">
                  {r.payment ? <PaymentBadge status={r.payment} /> : r.kind !== 'renewal' ? <Badge>{KIND_LABEL[r.kind]}</Badge> : can('followups.manage') ? <button type="button" onClick={() => openStage(r)} title="Update renewal" className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"><StageBadge stage={r.stage} /></button> : <StageBadge stage={r.stage} />}
                  {!oneCustomer && r.nextFollowUp && <span className="block whitespace-nowrap text-[12px] text-slate-500">Follow-up {formatDate(r.nextFollowUp.dueAt)}</span>}
                </td>
                {oneCustomer && <td className="whitespace-nowrap px-2.5 py-2.5 text-slate-600">{r.nextFollowUp ? indiaDateTime(r.nextFollowUp.dueAt) : '—'}</td>}
                <td className="sticky right-0 bg-white px-2.5 py-2.5 text-right"><ActionMenu label={`Actions for ${r.policyNumber}`} items={items(r)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {dialogs}
    </>
  );
};
