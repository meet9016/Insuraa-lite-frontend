/**
 * A document the agency asked for (/customer/documents/requests/:id). While pending: share one of
 * the customer's documents (or upload one first), or decline with a reason.
 *   POST /document-requests/:id/approve { documentId, download }   POST /document-requests/:id/reject { reason }
 */
'use client';

import React, { use, useState } from 'react';
import { FileText, UploadCloud } from 'lucide-react';
import { capi, unwrap, unwrapPage } from '../../../../../../lib/customerApi';
import { categoryLabel, DocumentRequestItem, fmtDate, fmtDateTime, VaultDocumentBrief } from '../../../../../../lib/customerTypes';
import { Async, Facts, PageTitle, Panel, Status, useCustomerData } from '../../../../../../components/customer/kit';
import { UploadDocumentModal } from '../../../../../../components/customer/UploadDocumentModal';
import { Button } from '../../../../../../components/ui/Button';
import { Modal } from '../../../../../../components/ui/Modal';
import { Textarea } from '../../../../../../components/ui/Input';
import { ErrorState } from '../../../../../../components/ui/States';
import { useToast } from '../../../../../../components/ui/Toast';
import { getErrorMessage } from '../../../../../../lib/api';
import { cn } from '../../../../../../lib/utils';

export default function DocumentRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const q = useCustomerData(() => unwrap<DocumentRequestItem>(capi.get(`/document-requests/${id}`)), [id]);
  const docs = useCustomerData(() => unwrapPage<VaultDocumentBrief>(capi.get('/documents', { params: { limit: 100 } })));
  const [chosen, setChosen] = useState('');
  const [download, setDownload] = useState<boolean | null>(null);
  const [upload, setUpload] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const act = async (fn: () => Promise<DocumentRequestItem>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      q.set(await fn());
      toast.success(done);
      setRejecting(false);
    } catch (err) {
      setError(getErrorMessage(err, 'That did not work. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Async q={q} lines={6}>
      {(r) => {
        const allowDownload = download ?? r.requestedPermissions.download;
        const available = (docs.data?.items ?? []).filter((d) => d.available);
        const sorted = [...available].sort((a, b) => Number(b.category === r.category) - Number(a.category === r.category));
        return (
          <>
            <PageTitle back="/customer/documents?tab=requests" title={<span className="flex flex-wrap items-center gap-3">{r.title} <Status s={r.status} /></span>} subtitle={`Asked by ${r.requestedBy.name} on ${fmtDate(r.createdAt)}`} />
            <Panel title="The request">
              <Facts
                rows={[
                  ['Why they need it', r.reason],
                  ['Document type', categoryLabel(r.category)],
                  ['Access asked for', `${r.requestedPermissions.download ? 'View and download' : 'View only'}, for ${r.accessDays} days`],
                  ['Respond by', r.expiresAt ? fmtDate(r.expiresAt) : null],
                  ['Answered', r.response?.respondedAt ? fmtDateTime(r.response.respondedAt) : null],
                  ['Your reason', r.response?.rejectReason],
                ]}
              />
            </Panel>
            {r.status === 'Pending' && (
              <Panel title="Share a document">
                <div className="space-y-4">
                  {error && <ErrorState message={error} compact />}
                  {docs.data === null ? (
                    <p className="text-[13px] text-slate-500">Loading your documents…</p>
                  ) : sorted.length === 0 ? (
                    <p className="text-[13px] text-slate-500">Your vault is empty. Upload the document first.</p>
                  ) : (
                    <div className="grid max-h-72 gap-1.5 overflow-y-auto sm:grid-cols-2" role="radiogroup" aria-label="Your documents">
                      {sorted.map((d) => (
                        <button key={d.id} type="button" role="radio" aria-checked={chosen === d.id} onClick={() => setChosen(d.id)} className={cn('flex items-center gap-2.5 rounded-lg border p-2.5 text-left text-[13px]', chosen === d.id ? 'border-primary-500 bg-primary-50/60 ring-2 ring-primary-500/20' : 'border-slate-200 hover:border-slate-300')}>
                          <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-slate-900">{d.name}</span>
                            <span className="block text-[12px] text-slate-500">{categoryLabel(d.category)}{d.category === r.category ? ' · matches' : ''}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  <label className="flex items-center gap-2.5 text-[13.5px] text-slate-700">
                    <input type="checkbox" checked={allowDownload} onChange={(e) => setDownload(e.target.checked)} className="h-4 w-4" />
                    Allow downloading (otherwise view only)
                  </label>
                  <div className="flex flex-wrap justify-between gap-2">
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => setUpload(true)}><UploadCloud className="mr-2 h-4 w-4" />Upload new</Button>
                      <Button variant="ghost" onClick={() => setRejecting(true)}>Decline</Button>
                    </div>
                    <Button disabled={!chosen} isLoading={busy && !rejecting} onClick={() => act(() => unwrap<DocumentRequestItem>(capi.post(`/document-requests/${id}/approve`, { documentId: chosen, download: allowDownload })), 'Shared with your agency.')}>Share selected</Button>
                  </div>
                </div>
              </Panel>
            )}
            {upload && <UploadDocumentModal defaultCategory={r.category} onClose={() => setUpload(false)} onDone={(d) => { setUpload(false); setChosen(d.id); docs.reload(); }} />}
            {rejecting && (
              <Modal isOpen onClose={() => setRejecting(false)} busy={busy} title="Decline this request?" description="Your agency will see your reason.">
                <div className="space-y-4">
                  <Textarea label="Reason" optional rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setRejecting(false)} disabled={busy}>Back</Button>
                    <Button variant="danger" isLoading={busy} onClick={() => act(() => unwrap<DocumentRequestItem>(capi.post(`/document-requests/${id}/reject`, reason.trim() ? { reason: reason.trim() } : {})), 'Request declined.')}>Decline</Button>
                  </div>
                </div>
              </Modal>
            )}
          </>
        );
      }}
    </Async>
  );
}
