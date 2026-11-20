/**
 * One claim assistance request (customerRequests.read): what happened, the conversation with the
 * customer, attached documents (opened through their grants, re-checked each time), and the status
 * history. With customerRequests.manage: reply, ask for more information, update the status.
 * This is NOT the insurer's claim: record a real claim in Claims and note it here.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Download, Eye, FileText, Send } from 'lucide-react';
import api, { getErrorMessage } from '../../../../../lib/api';
import { useAuth } from '../../../../../context/AuthContext';
import { formatDate } from '../../../../../lib/utils';
import { inr, indiaDateTime } from '../../../../../lib/workflow';
import { ASSIST_STATUS, CLAIM_TYPES, ClaimAssistStatus, ClaimAssistance, nextStatuses, openSharedDocument } from '../../../../../lib/customerWork';
import { Card } from '../../../../../components/ui/Card';
import { Badge } from '../../../../../components/ui/Badge';
import { Button } from '../../../../../components/ui/Button';
import { Select } from '../../../../../components/ui/Select';
import { useToast } from '../../../../../components/ui/Toast';
import { FieldLabel } from '../../../../../components/ui/FieldLabel';

export default function ClaimAssistancePage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<ClaimAssistance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [askInfo, setAskInfo] = useState(false);
  const [nextStatus, setNextStatus] = useState<ClaimAssistStatus | ''>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'message' | 'status' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData((await api.get(`/v1/app/claim-assistance/${id}`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Request not found.'));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <div className="space-y-3"><Link href="/customer-requests" className="inline-flex items-center text-[13px] text-slate-600 hover:text-slate-900"><ArrowLeft className="w-4 h-4 mr-1" />Customer requests</Link><p className="text-[13.5px] text-rose-700">{error}</p></div>;
  if (!data) return <p className="text-[13.5px] text-slate-500">Loading request...</p>;
  const manage = can('customerRequests.manage') && data.open;
  const st = ASSIST_STATUS[data.status];

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return setFormError('Write a message.');
    setBusy('message');
    setFormError(null);
    try {
      setData((await api.post(`/v1/app/claim-assistance/${id}/messages`, { text: text.trim(), requestInfo: askInfo })).data.data);
      setText('');
      setAskInfo(false);
      toast.success(askInfo ? 'Sent. The customer is asked for more information.' : 'Message sent to the customer.');
    } catch (err) {
      setFormError(getErrorMessage(err, 'Could not send.'));
    } finally {
      setBusy(null);
    }
  };
  const changeStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextStatus) return;
    setBusy('status');
    setFormError(null);
    try {
      setData((await api.post(`/v1/app/claim-assistance/${id}/status`, { status: nextStatus, ...(note.trim() ? { note: note.trim() } : {}) })).data.data);
      setNextStatus('');
      setNote('');
      toast.success('Status updated. The customer is notified.');
    } catch (err) {
      setFormError(getErrorMessage(err, 'Could not update the status.'));
    } finally {
      setBusy(null);
    }
  };
  const open = async (grantId: string, name: string, download: boolean) => {
    try {
      await openSharedDocument(grantId, download, name);
    } catch (err) {
      toast.error(getErrorMessage(err, 'The document is no longer available.'));
    }
  };

  return (
    <div className="space-y-5">
      <Link href="/customer-requests" className="inline-flex items-center text-[13px] text-slate-600 hover:text-slate-900"><ArrowLeft className="w-4 h-4 mr-1" />Customer requests</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-slate-900">Claim help · <span className="font-mono">{data.reference}</span></h1>
          <p className="mt-1 text-[13px] text-slate-600"><Link href={`/customers/${data.customerId}`} className="font-semibold text-primary-700 hover:underline">{data.customerName}</Link> · <Link href={`/policies/${data.policy.id}`} className="hover:underline">{data.policy.policyNumber}</Link> {data.policy.insurer ? `(${data.policy.insurer})` : ''}</p>
        </div>
        <Badge variant={st.variant}>{st.label}</Badge>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-5">
          <Card className="p-5 space-y-3">
            <h2 className="text-[15px] font-semibold text-slate-900">What happened</h2>
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[13px]">
              <div><dt className="text-slate-500">Type</dt><dd className="font-semibold">{CLAIM_TYPES[data.claimType] ?? data.claimType}</dd></div>
              <div><dt className="text-slate-500">Incident date</dt><dd className="font-semibold">{formatDate(data.incidentDate)}</dd></div>
              <div><dt className="text-slate-500">Estimated amount</dt><dd className="font-semibold">{data.estimatedAmountPaise != null ? inr(data.estimatedAmountPaise) : '—'}</dd></div>
            </dl>
            <p className="whitespace-pre-line text-[13.5px] text-slate-800">{data.description}</p>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-[15px] font-semibold text-slate-900">Conversation</h2>
            {data.messages.length === 0 && <p className="text-[13px] text-slate-500">No messages yet.</p>}
            <ol className="space-y-3">
              {data.messages.map((m) => (
                <li key={m.id} className={`rounded-xl p-3 text-[13px] ${m.from.kind === 'staff' ? 'bg-primary-50/70 ml-8' : 'bg-slate-100/70 mr-8'}`}>
                  <p className="text-[12px] text-slate-500"><strong className="text-slate-700">{m.from.name}</strong> · {indiaDateTime(m.at)}{m.requestsInfo ? ' · asked for information' : ''}</p>
                  {m.text && <p className="mt-1 whitespace-pre-line text-slate-800">{m.text}</p>}
                  {m.attachments.map((a) => (
                    <div key={a.grantId} className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2">
                      <span className="flex items-center gap-2"><FileText className="w-4 h-4 text-slate-400" />{a.name}</span>
                      <span className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => open(a.grantId, a.name, false)}><Eye className="w-3.5 h-3.5" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => open(a.grantId, a.name, true)}><Download className="w-3.5 h-3.5" /></Button>
                      </span>
                    </div>
                  ))}
                </li>
              ))}
            </ol>
            {manage && (
              <form onSubmit={send} className="space-y-2 border-t border-slate-900/[0.06] pt-4">
                <FieldLabel htmlFor="assist-message" required>Reply to the customer</FieldLabel>
                <textarea id="assist-message" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 py-2 text-[13.5px] focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20" placeholder="e.g. Please share the hospital bill and discharge summary." />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-[13px] text-slate-700"><input type="checkbox" checked={askInfo} onChange={(e) => setAskInfo(e.target.checked)} />Ask the customer for more information</label>
                  <Button type="submit" size="sm" isLoading={busy === 'message'}><Send className="w-3.5 h-3.5 mr-1" />Send</Button>
                </div>
              </form>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          {manage && nextStatuses(data.status).length > 0 && (
            <Card className="p-5">
              <form onSubmit={changeStatus} className="space-y-3">
                <h2 className="text-[15px] font-semibold text-slate-900">Update status</h2>
                <Select label="New status" required value={nextStatus} onChange={(e) => setNextStatus(e.target.value as ClaimAssistStatus)} placeholder="Choose..." options={nextStatuses(data.status).map((s) => ({ value: s, label: ASSIST_STATUS[s].label }))} />
                <textarea aria-label="Note for the customer" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 py-2 text-[13.5px]" placeholder="Note for the customer (optional)" />
                {nextStatus === 'Closed' && <p className="text-[12.5px] text-amber-700">Closing ends your access to the documents attached to this request.</p>}
                <Button type="submit" size="sm" disabled={!nextStatus} isLoading={busy === 'status'}>Update</Button>
              </form>
            </Card>
          )}
          {formError && <p className="text-[13px] text-rose-700">{formError}</p>}
          <Card className="p-5 space-y-3">
            <h2 className="text-[15px] font-semibold text-slate-900">History</h2>
            <ol className="space-y-2 text-[13px]">
              {data.history.map((h, i) => (
                <li key={i}><Badge variant={ASSIST_STATUS[h.status].variant}>{ASSIST_STATUS[h.status].label}</Badge><span className="ml-2 text-slate-500">{h.by} · {indiaDateTime(h.at)}</span>{h.note && <span className="block text-slate-700">{h.note}</span>}</li>
              ))}
            </ol>
            <p className="text-[12px] text-slate-500">This is the customer’s request for help, not the insurer’s claim. Record the actual claim in Claims.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
