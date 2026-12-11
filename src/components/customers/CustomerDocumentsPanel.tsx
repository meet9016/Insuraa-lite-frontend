/**
 * "Documents" on the customer page: ask the customer for a document (documents.request) and open the
 * documents they shared with you (documents.sharedRead). Staff never see a customer's vault on their
 * own: only what the customer chose to share, until it expires or is revoked.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, FileLock2, Plus } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { formatDate } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';
import { DOC_REQUEST_STATUS, DocumentRequest, SharedDocument, VAULT_CATEGORIES, categoryLabel, formatBytes, openSharedDocument } from '../../lib/customerWork';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { useToast } from '../ui/Toast';
import { FieldLabel } from '../ui/FieldLabel';

export function CustomerDocumentsPanel({ customerId, customerName }: { customerId: string; customerName: string }) {
  const { can } = useAuth();
  const toast = useToast();
  const [requests, setRequests] = useState<DocumentRequest[] | null>(null);
  const [shared, setShared] = useState<SharedDocument[] | null>(null);
  const [linked, setLinked] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'identity', reason: '', download: false, accessDays: '30', dueInDays: '14' });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [r, s, access] = await Promise.all([
      can('documents.request') ? api.get('/v1/app/document-requests', { params: { customerId, status: 'all' } }).then((x) => x.data.data, () => []) : Promise.resolve([]),
      can('documents.sharedRead') ? api.get('/v1/app/shared-documents', { params: { customerId } }).then((x) => x.data.data, () => []) : Promise.resolve([]),
      api.get(`/v1/app/customers/${customerId}/app-access`).then((x) => !!x.data.data.link, () => false),
    ]);
    setRequests(r);
    setShared(s);
    setLinked(access);
  }, [customerId, can]);
  useEffect(() => {
    load();
  }, [load]);

  if (!can('documents.request') && !can('documents.sharedRead')) return null;
  const firstName = customerName.split(' ')[0];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 3) return setFormError('Name the document you need (e.g. “PAN card”).');
    if (form.reason.trim().length < 5) return setFormError('Tell the customer why you need it.');
    setBusy(true);
    setFormError(null);
    try {
      await api.post('/v1/app/document-requests', { customerId, title: form.title.trim(), category: form.category, reason: form.reason.trim(), download: form.download, accessDays: Number(form.accessDays), dueInDays: Number(form.dueInDays) });
      toast.success(`Request sent. ${firstName} is notified in the app.`);
      setOpen(false);
      load();
    } catch (err) {
      setFormError(getErrorMessage(err, 'The request could not be sent.'));
    } finally {
      setBusy(false);
    }
  };
  const view = async (d: SharedDocument, download: boolean) => {
    try {
      await openSharedDocument(d.grantId, download, d.documentName);
    } catch (err) {
      toast.error(getErrorMessage(err, 'The document is no longer shared with you.'));
      load();
    }
  };
  const cancel = async (id: string) => {
    try {
      await api.post(`/v1/app/document-requests/${id}/cancel`);
      toast.success('Request cancelled.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not cancel.'));
    }
  };

  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"><FileLock2 className="w-4 h-4 text-primary-600" />Shared by the customer</h2>
        {can('documents.request') && linked && <Button size="sm" variant="outline" onClick={() => { setForm({ title: '', category: 'identity', reason: '', download: false, accessDays: '30', dueInDays: '14' }); setFormError(null); setOpen(true); }}><Plus className="w-3.5 h-3.5 mr-1" />Request a document</Button>}
      </div>
      {!linked && <p className="text-[13px] text-slate-600">{firstName} doesn’t use the Customer app yet, so documents can’t be requested here.</p>}
      {shared && shared.length > 0 && (
        <ul className="divide-y divide-slate-900/[0.06] text-[13px]">
          {shared.map((d) => (
            <li key={d.grantId} className="py-2 flex items-center justify-between gap-2">
              <span><span className="font-semibold text-slate-900">{d.documentName}</span><span className="block text-slate-500">{categoryLabel(d.category)} · {formatBytes(d.sizeBytes)}{d.expiresAt ? ` · until ${formatDate(d.expiresAt)}` : ''}</span></span>
              <span className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => view(d, false)} aria-label="View"><Eye className="w-3.5 h-3.5" /></Button>
                {d.permissions.download && <Button size="sm" variant="ghost" onClick={() => view(d, true)} aria-label="Download"><Download className="w-3.5 h-3.5" /></Button>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {shared && shared.length === 0 && linked && <p className="text-[13px] text-slate-500">Nothing shared with you. {firstName} decides what to share.</p>}
      {requests && requests.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[12px] font-semibold text-slate-500">Requests</p>
          <ul className="divide-y divide-slate-900/[0.06] text-[13px]">
            {requests.slice(0, 6).map((r) => (
              <li key={r.id} className="py-2 flex items-center justify-between gap-2">
                <span>{r.title}<span className="block text-slate-500">{r.requestedBy.name} · {formatDate(r.createdAt)}{r.response?.rejectReason ? ` · “${r.response.rejectReason}”` : ''}</span></span>
                <span className="flex items-center gap-1.5">
                  <Badge variant={DOC_REQUEST_STATUS[r.status].variant}>{DOC_REQUEST_STATUS[r.status].label}</Badge>
                  {r.status === 'Pending' && <Button size="sm" variant="ghost" className="text-rose-700" onClick={() => cancel(r.id)}>Cancel</Button>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Modal isOpen={open} onClose={() => setOpen(false)} busy={busy} title="Request a document" description={`${customerName} gets a notification in the app and decides whether to share. Nothing is shared until they approve.`}
        footer={<><Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button><Button type="submit" form="doc-request-form" isLoading={busy}>Send request</Button></>}>
        <form id="doc-request-form" onSubmit={submit} className="space-y-3">
          <Input label="Document *" value={form.title} maxLength={80} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. PAN card" />
          <Select label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} options={VAULT_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))} />
          <div className="space-y-1.5">
            <FieldLabel htmlFor="doc-reason" required>Why you need it</FieldLabel>
            <textarea id="doc-reason" rows={2} maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 py-2 text-[13.5px]" placeholder="e.g. Needed for the health policy renewal" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Access for" value={form.accessDays} onChange={(e) => setForm({ ...form, accessDays: e.target.value })} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']].map(([value, label]) => ({ value, label }))} />
            <Select label="Answer within" value={form.dueInDays} onChange={(e) => setForm({ ...form, dueInDays: e.target.value })} options={[['3', '3 days'], ['7', '7 days'], ['14', '14 days'], ['30', '30 days']].map(([value, label]) => ({ value, label }))} />
          </div>
          <label className="flex items-center gap-2 text-[13px] text-slate-700"><input type="checkbox" checked={form.download} onChange={(e) => setForm({ ...form, download: e.target.checked })} />I also need to download a copy (otherwise view only)</label>
          {formError && <p className="text-[13px] text-rose-700">{formError}</p>}
        </form>
      </Modal>
    </Card>
  );
}
