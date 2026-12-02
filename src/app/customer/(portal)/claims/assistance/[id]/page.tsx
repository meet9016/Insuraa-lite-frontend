/**
 * One claim-help request (/customer/claims/assistance/:id): the conversation with the agency, reply
 * (text + vault documents), progress history and cancel while open.
 */
'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { Paperclip } from 'lucide-react';
import { capi, unwrap } from '../../../../../../lib/customerApi';
import { ASSIST_TYPE_LABEL, ClaimAssistance, fmtDate, fmtDateTime, humanize, rupees } from '../../../../../../lib/customerTypes';
import { Async, Facts, PageTitle, Panel, Status, useCustomerData } from '../../../../../../components/customer/kit';
import { VaultPicker } from '../../../../../../components/customer/VaultPicker';
import { Textarea } from '../../../../../../components/ui/Input';
import { Button } from '../../../../../../components/ui/Button';
import { useToast } from '../../../../../../components/ui/Toast';
import { useConfirm } from '../../../../../../components/ui/ConfirmDialog';
import { cn } from '../../../../../../lib/utils';

export default function AssistancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const confirm = useConfirm();
  const q = useCustomerData(() => unwrap<ClaimAssistance>(capi.get(`/claim-assistance/${id}`)), [id]);
  const [text, setText] = useState('');
  const [docs, setDocs] = useState<string[]>([]);
  const [attach, setAttach] = useState(false);
  const [busy, setBusy] = useState(false);

  const reply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !docs.length) return;
    setBusy(true);
    try {
      q.set(await unwrap<ClaimAssistance>(capi.post(`/claim-assistance/${id}/messages`, { text: text.trim(), ...(docs.length ? { documentIds: docs } : {}) })));
      setText('');
      setDocs([]);
      setAttach(false);
    } catch (err) {
      toast.apiError(err, 'Your message could not be sent.');
    } finally {
      setBusy(false);
    }
  };

  const cancel = () =>
    confirm({
      title: 'Cancel this request?',
      message: 'Your agency will stop working on it. You can always ask for help again.',
      confirmLabel: 'Cancel request',
      cancelLabel: 'Keep it',
      action: async () => q.set(await unwrap<ClaimAssistance>(capi.post(`/claim-assistance/${id}/cancel`))),
    });

  return (
    <Async q={q} lines={8}>
      {(a) => (
        <>
          <PageTitle
            back="/customer/claims"
            title={<span className="flex flex-wrap items-center gap-3">{a.reference} <Status s={a.status} /></span>}
            subtitle={`${ASSIST_TYPE_LABEL[a.claimType] ?? humanize(a.claimType)}${a.policy.policyNumber ? ` · Policy ${a.policy.policyNumber}` : ''}`}
            action={a.open ? <Button variant="outline" onClick={cancel}>Cancel request</Button> : undefined}
          />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Panel title="Conversation">
              <div className="space-y-3">
                <div className="rounded-xl bg-slate-50 p-3.5 text-[13.5px]">
                  <p className="mb-1 text-[12px] font-semibold text-slate-500">You · {fmtDateTime(a.createdAt)}</p>
                  <p className="whitespace-pre-wrap text-slate-800">{a.description}</p>
                </div>
                {a.messages.map((m) => {
                  const mine = m.from.kind === 'customer';
                  return (
                    <div key={m.id} className={cn('rounded-xl p-3.5 text-[13.5px]', mine ? 'ml-8 bg-primary-50' : 'mr-8 border border-slate-900/[0.08] bg-white', m.requestsInfo && 'border-amber-300 bg-amber-50')}>
                      <p className="mb-1 text-[12px] font-semibold text-slate-500">{mine ? 'You' : m.from.name} · {fmtDateTime(m.at)}{m.requestsInfo ? ' · needs your reply' : ''}</p>
                      {m.text && <p className="whitespace-pre-wrap text-slate-800">{m.text}</p>}
                      {m.attachments.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {m.attachments.map((f) => (
                            <li key={`${f.documentId}-${f.version}`}>
                              <Link href={`/customer/documents/${f.documentId}`} className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-primary-600"><Paperclip className="h-3.5 w-3.5" />{f.name}</Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
              {a.open ? (
                <form onSubmit={reply} className="mt-5 space-y-3 border-t border-slate-900/[0.07] pt-4">
                  <Textarea label="Reply to your agency" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
                  {attach && <VaultPicker value={docs} onChange={setDocs} />}
                  <div className="flex flex-wrap justify-between gap-2">
                    <Button type="button" variant="ghost" onClick={() => setAttach((v) => !v)}><Paperclip className="mr-2 h-4 w-4" />{attach ? 'Hide documents' : `Attach documents${docs.length ? ` (${docs.length})` : ''}`}</Button>
                    <Button type="submit" isLoading={busy} disabled={!text.trim() && !docs.length}>Send</Button>
                  </div>
                </form>
              ) : (
                <p className="mt-5 border-t border-slate-900/[0.07] pt-4 text-[13px] text-slate-500">This request is closed.</p>
              )}
            </Panel>
            <div className="space-y-6">
              <Panel title="Details">
                <Facts rows={[['Incident date', fmtDate(a.incidentDate)], ['Estimated amount', a.estimatedAmountPaise != null ? rupees(a.estimatedAmountPaise) : null], ['Insurer', a.policy.insurer]]} />
                <Link href={`/customer/policies/${a.policy.id}`} className="mt-4 inline-block text-[13px] font-semibold text-primary-600">Open the policy</Link>
              </Panel>
              <Panel title="History">
                <ol className="space-y-2.5">
                  {a.history.map((h, i) => (
                    <li key={i} className="text-[13px]">
                      <span className="font-semibold text-slate-900">{humanize(h.status)}</span>
                      <span className="text-slate-500"> · {fmtDateTime(h.at)}</span>
                      {h.note && <p className="text-slate-600">{h.note}</p>}
                    </li>
                  ))}
                </ol>
              </Panel>
            </div>
          </div>
        </>
      )}
    </Async>
  );
}
