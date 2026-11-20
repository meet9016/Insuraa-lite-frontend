/**
 * Customer requests inbox (customerRequests.read): what customers asked for in the Insuraa Customer app.
 *   Profile & family  profile / contact changes and family changes — approve (applied with the usual
 *                     customer and family rules) or reject with a reason the customer sees.
 *   Claim help        claim assistance requests (open the request to reply, ask for information, update status).
 *   Document requests documents you asked customers for, and documents they shared with you.
 * Agents see only their own customers (enforced by the backend).
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Eye, Download, Inbox, RotateCw, X } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { formatDate } from '../../../lib/utils';
import {
  ASSIST_STATUS, CLAIM_TYPES, ClaimAssistance, CustomerRequest, DOC_REQUEST_STATUS, DocumentRequest, REQUEST_STATUS, REQUEST_TYPE_LABELS, SharedDocument,
  approvalPermission, categoryLabel, formatBytes, openSharedDocument, requestChanges,
} from '../../../lib/customerWork';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { Pagination, usePagedRows } from '../../../components/ui/Pagination';
import { ErrorState, LoadingBlock } from '../../../components/ui/States';
import { FieldLabel } from '../../../components/ui/FieldLabel';

type Tab = 'changes' | 'claims' | 'documents';

const Empty = ({ text }: { text: string }) => (
  <div className="py-12 text-center">
    <Inbox className="mx-auto h-8 w-8 text-slate-300" />
    <p className="mt-2 text-[13.5px] text-slate-500">{text}</p>
  </div>
);

export default function CustomerRequestsPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>('changes');
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: 'changes', label: 'Profile & family', show: can('customerRequests.read') },
    { key: 'claims', label: 'Claim help', show: can('customerRequests.read') },
    { key: 'documents', label: 'Document requests', show: can('documents.request') || can('documents.sharedRead') },
  ];
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-slate-900">Customer requests</h1>
          <p className="mt-1 text-[13.5px] text-slate-600">Changes and help your customers asked for in the Insuraa Customer app. Nothing changes in your records until you approve it.</p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-900/[0.08] bg-white p-1 text-[13px]">
          {(['open', 'closed'] as const).map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={`rounded-lg px-3 py-1.5 font-semibold ${status === s ? 'bg-primary-600 text-white' : 'text-slate-600 hover:text-slate-900'}`}>{s === 'open' ? 'Open' : 'Closed'}</button>
          ))}
        </div>
      </div>
      <div className="flex gap-1 border-b border-slate-900/[0.08]">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`-mb-px border-b-2 px-4 py-2.5 text-[13.5px] font-semibold ${tab === t.key ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{t.label}</button>
        ))}
      </div>
      {tab === 'changes' && <ChangeRequests status={status} />}
      {tab === 'claims' && <ClaimHelp status={status} />}
      {tab === 'documents' && <DocumentWork status={status} />}
    </div>
  );
}

function useList<T>(url: string, params: Record<string, string>) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(params);
  const load = useCallback(async () => {
    setError(null);
    try {
      setRows((await api.get(url, { params: JSON.parse(key) })).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load.'));
    }
  }, [url, key]);
  useEffect(() => {
    setRows(null);
    load();
  }, [load]);
  return { rows, error, load };
}

const ListState = ({ error, onRetry }: { error: string | null; onRetry: () => void }) =>
  error ? (
    <ErrorState message={error} onRetry={onRetry} />
  ) : (
    <Card className="p-5"><LoadingBlock lines={4} /></Card>
  );

function ChangeRequests({ status }: { status: 'open' | 'closed' }) {
  const { can } = useAuth();
  const toast = useToast();
  const { rows, error, load } = useList<CustomerRequest>('/v1/app/customer-requests', { status });
  const [approving, setApproving] = useState<CustomerRequest | null>(null);
  const [rejecting, setRejecting] = useState<CustomerRequest | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);
  const { pageRows, pager } = usePagedRows(rows, 10);

  if (!rows) return <ListState error={error} onRetry={load} />;
  if (rows.length === 0) return <Card><Empty text={status === 'open' ? 'No pending requests. You’re all caught up.' : 'No decided requests yet.'} /></Card>;

  const reject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) return setRejectError('Tell the customer why (at least a few words).');
    setBusy(true);
    setRejectError(null);
    try {
      await api.post(`/v1/app/customer-requests/${rejecting!.id}/reject`, { reason: reason.trim() });
      toast.success('Request rejected. The customer sees your reason in the app.');
      setRejecting(null);
      load();
    } catch (err) {
      setRejectError(getErrorMessage(err, 'Could not reject.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {pageRows.map((r) => {
        const st = REQUEST_STATUS[r.status];
        const mayDecide = r.status === 'Pending' && can('customerRequests.manage') && can(approvalPermission(r.type) as never);
        return (
          <Card key={r.id} className="p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[15px] font-semibold text-slate-900">{REQUEST_TYPE_LABELS[r.type]}</p>
                <p className="text-[13px] text-slate-600"><Link href={`/customers/${r.customerId}`} className="font-semibold text-primary-700 hover:underline">{r.customerName}</Link>{r.familyGroupName ? <> · <Link href={`/family-groups/${r.familyGroupId}`} className="hover:underline">{r.familyGroupName}</Link></> : null} · {formatDate(r.createdAt)}</p>
              </div>
              <Badge variant={st.variant}>{st.label}</Badge>
            </div>
            <table className="w-full text-[13px]">
              <tbody>
                {requestChanges(r).map((c) => (
                  <tr key={c.label} className="border-t border-slate-900/[0.06]">
                    <td className="py-1.5 pr-3 text-slate-500 w-40">{c.label}</td>
                    <td className="py-1.5 pr-3 text-slate-400 line-through">{c.from ?? ''}</td>
                    <td className="py-1.5 font-semibold text-slate-900">{c.to}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {r.note && <p className="rounded-xl bg-slate-100/70 px-3 py-2 text-[13px] text-slate-700">“{r.note}”</p>}
            {r.decision && <p className="text-[12.5px] text-slate-500">{r.status} by {r.decision.by} on {formatDate(r.decision.at)}{r.decision.reason ? ` — ${r.decision.reason}` : ''}</p>}
            {mayDecide && (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setApproving(r)}><Check className="w-3.5 h-3.5 mr-1" />Approve & apply</Button>
                <Button size="sm" variant="outline" onClick={() => { setReason(''); setRejectError(null); setRejecting(r); }}><X className="w-3.5 h-3.5 mr-1" />Reject</Button>
              </div>
            )}
          </Card>
        );
      })}
      <Pagination {...pager} pageSizeOptions={[10, 20, 50]} itemLabel={rows.length === 1 ? 'request' : 'requests'} />
      <ConfirmDialog isOpen={!!approving} title="Approve and apply this change?" tone="primary" confirmLabel="Approve & apply"
        message={approving ? <>The change is applied to {approving.customerName}’s {approving.type === 'profile_update' ? 'customer record' : 'family group'} with the usual checks, and the customer is notified.</> : ''}
        onConfirm={async () => { await api.post(`/v1/app/customer-requests/${approving!.id}/approve`, {}); toast.success('Approved and applied.'); load(); }}
        onClose={() => setApproving(null)} />
      <Modal isOpen={!!rejecting} onClose={() => setRejecting(null)} busy={busy} title="Reject the request" description="The customer sees this reason in the app."
        footer={<><Button variant="outline" onClick={() => setRejecting(null)} disabled={busy}>Cancel</Button><Button variant="danger" type="submit" form="reject-form" isLoading={busy}>Reject request</Button></>}>
        <form id="reject-form" onSubmit={reject} className="space-y-2">
          <FieldLabel htmlFor="reject-reason" required>Reason</FieldLabel>
          <textarea id="reject-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 py-2 text-[13.5px] focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20" placeholder="e.g. Please share an address proof for the new address." />
          {rejectError && <p className="text-[13px] text-rose-700">{rejectError}</p>}
        </form>
      </Modal>
    </div>
  );
}

function ClaimHelp({ status }: { status: 'open' | 'closed' }) {
  const { rows, error, load } = useList<ClaimAssistance>('/v1/app/claim-assistance', { status });
  const { pageRows, pager } = usePagedRows(rows, 20);
  if (!rows) return <ListState error={error} onRetry={load} />;
  if (rows.length === 0) return <Card><Empty text={status === 'open' ? 'No open claim help requests.' : 'No closed requests yet.'} /></Card>;
  return (
    <div className="space-y-3">
    <Card className="p-0 overflow-x-auto">
      <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
        <thead><tr><th className="py-3 px-4">Reference</th><th className="py-3 px-4">Customer</th><th className="py-3 px-4">Policy</th><th className="py-3 px-4">Type</th><th className="py-3 px-4">Incident</th><th className="py-3 px-4">Status</th><th className="py-3 px-4">Updated</th></tr></thead>
        <tbody>
          {pageRows.map((r) => (
            <tr key={r.id}>
              <td className="py-3 px-4"><Link href={`/customer-requests/claims/${r.id}`} className="font-mono font-semibold text-primary-700 hover:underline">{r.reference}</Link></td>
              <td className="py-3 px-4">{r.customerName}</td>
              <td className="py-3 px-4">{r.policy.policyNumber ?? '—'}<span className="block text-[12px] text-slate-500">{r.policy.insurer}</span></td>
              <td className="py-3 px-4">{CLAIM_TYPES[r.claimType] ?? r.claimType}</td>
              <td className="py-3 px-4">{formatDate(r.incidentDate)}</td>
              <td className="py-3 px-4"><Badge variant={ASSIST_STATUS[r.status].variant}>{ASSIST_STATUS[r.status].label}</Badge></td>
              <td className="py-3 px-4">{formatDate(r.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
    <Pagination {...pager} itemLabel={rows.length === 1 ? 'request' : 'requests'} />
    </div>
  );
}

function DocumentWork({ status }: { status: 'open' | 'closed' }) {
  const { can } = useAuth();
  const toast = useToast();
  const requests = useList<DocumentRequest>('/v1/app/document-requests', { status: status === 'open' ? 'open' : 'all' });
  const shared = useList<SharedDocument>('/v1/app/shared-documents', {});
  const visible = requests.rows?.filter((r) => (status === 'open' ? r.status === 'Pending' : r.status !== 'Pending')) ?? null;
  const open = async (d: SharedDocument, download: boolean) => {
    try {
      await openSharedDocument(d.grantId, download, d.documentName);
    } catch (err) {
      toast.error(getErrorMessage(err, 'The document could not be opened. The customer may have revoked access.'));
      shared.load();
    }
  };
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {can('documents.request') && (
        <Card className="p-5 space-y-3">
          <h2 className="text-[15px] font-semibold text-slate-900">Requests you sent</h2>
          {!visible ? (requests.error ? <ErrorState compact message={requests.error} onRetry={requests.load} /> : <LoadingBlock />) : visible.length === 0 ? <Empty text="No document requests here. Ask for a document from a customer’s page." /> : (
            <ul className="divide-y divide-slate-900/[0.06] text-[13px]">
              {visible.map((r) => (
                <li key={r.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span><Link href={`/customers/${r.customerId}`} className="font-semibold text-primary-700 hover:underline">{r.title}</Link><span className="block text-slate-500">{categoryLabel(r.category)} · asked {formatDate(r.createdAt)}{r.response?.rejectReason ? ` · “${r.response.rejectReason}”` : ''}</span></span>
                  <Badge variant={DOC_REQUEST_STATUS[r.status].variant}>{DOC_REQUEST_STATUS[r.status].label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {can('documents.sharedRead') && (
        <Card className="p-5 space-y-3">
          <h2 className="text-[15px] font-semibold text-slate-900">Documents shared with you</h2>
          <p className="text-[12.5px] text-slate-500">Customers decide who sees their documents. Access ends when it expires or the customer revokes it.</p>
          {!shared.rows ? (shared.error ? <ErrorState compact message={shared.error} onRetry={shared.load} /> : <LoadingBlock />) : shared.rows.length === 0 ? <Empty text="Nothing shared with you right now." /> : (
            <ul className="divide-y divide-slate-900/[0.06] text-[13px]">
              {shared.rows.map((d) => (
                <li key={d.grantId} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span><span className="font-semibold text-slate-900">{d.documentName}</span><span className="block text-slate-500">{d.customerName} · {categoryLabel(d.category)} · {formatBytes(d.sizeBytes)}{d.expiresAt ? ` · until ${formatDate(d.expiresAt)}` : ''}</span></span>
                  <span className="flex gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => open(d, false)}><Eye className="w-3.5 h-3.5 mr-1" />View</Button>
                    {d.permissions.download && <Button size="sm" variant="outline" onClick={() => open(d, true)}><Download className="w-3.5 h-3.5" /></Button>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
