/**
 * One vault document (/customer/documents/:id): open / download any version, upload a new version,
 * edit the details, share with someone at the agency (view or view + download, for N days), stop
 * sharing, see its activity, delete. Endpoints: /documents/:id[/content|/versions|/grants|/activity].
 */
'use client';

import React, { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Eye, Pencil, Share2, Trash2, UploadCloud } from 'lucide-react';
import { capi, openCustomerFile, unwrap } from '../../../../../lib/customerApi';
import { CATEGORY_LABEL, categoryLabel, DocumentShare, fmtBytes, fmtDate, fmtDateTime, humanize, ShareTarget, VAULT_CATEGORIES, VaultDocumentDetail } from '../../../../../lib/customerTypes';
import { Async, Facts, PageTitle, Panel, Status, useCustomerData } from '../../../../../components/customer/kit';
import { UploadDocumentModal } from '../../../../../components/customer/UploadDocumentModal';
import { ActivityList } from '../../../../../components/customer/ActivityList';
import { Button } from '../../../../../components/ui/Button';
import { Modal } from '../../../../../components/ui/Modal';
import { Input, Textarea } from '../../../../../components/ui/Input';
import { Select } from '../../../../../components/ui/Select';
import { ErrorState, LoadingBlock } from '../../../../../components/ui/States';
import { useToast } from '../../../../../components/ui/Toast';
import { useConfirm } from '../../../../../components/ui/ConfirmDialog';
import { getErrorMessage } from '../../../../../lib/api';

const EditModal = ({ doc, onClose, onSaved }: { doc: VaultDocumentDetail; onClose: () => void; onSaved: (d: VaultDocumentDetail) => void }) => {
  const [name, setName] = useState(doc.name);
  const [category, setCategory] = useState(doc.category);
  const [expiry, setExpiry] = useState(doc.expiryDate ?? '');
  const [notes, setNotes] = useState(doc.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter a name.');
    setBusy(true);
    try {
      onSaved(await unwrap<VaultDocumentDetail>(capi.patch(`/documents/${doc.id}`, { name: name.trim(), category, expiryDate: expiry || null, notes: notes.trim() || null })));
    } catch (err) {
      setError(getErrorMessage(err, 'The changes could not be saved.'));
      setBusy(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} busy={busy} title="Edit details">
      <form onSubmit={save} className="space-y-4" noValidate>
        {error && <ErrorState message={error} compact />}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Name *" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)} options={VAULT_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} />
          <Input label="Expiry date" optional type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </div>
        <Textarea label="Notes" optional rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" isLoading={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  );
};

const ShareModal = ({ doc, onClose, onShared }: { doc: VaultDocumentDetail; onClose: () => void; onShared: () => void }) => {
  const targets = useCustomerData(() => unwrap<ShareTarget[]>(capi.get('/share-targets')));
  const [userId, setUserId] = useState('');
  const [download, setDownload] = useState(false);
  const [days, setDays] = useState('30');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const share = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return setError('Choose who to share with.');
    setBusy(true);
    try {
      await capi.post(`/documents/${doc.id}/grants`, { userId, download, expiresInDays: Number(days) });
      onShared();
    } catch (err) {
      setError(getErrorMessage(err, 'The document could not be shared.'));
      setBusy(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} busy={busy} title={`Share “${doc.name}”`} description={`They will see version ${doc.version}. You can stop sharing at any time.`}>
      <form onSubmit={share} className="space-y-4" noValidate>
        {error && <ErrorState message={error} compact />}
        {targets.data === null ? (
          targets.error ? <ErrorState message={targets.error} compact /> : <LoadingBlock lines={2} />
        ) : targets.data.length === 0 ? (
          <p className="text-[13px] text-slate-500">There is no one at your agency to share with yet.</p>
        ) : (
          <Select label="Share with" required placeholder="Choose a person" value={userId} onChange={(e) => setUserId(e.target.value)} options={targets.data.map((t) => ({ value: t.userId, label: `${t.name} (${humanize(t.role)})` }))} />
        )}
        <Select label="For how long" value={days} onChange={(e) => setDays(e.target.value)} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['365', '1 year']].map(([value, label]) => ({ value, label }))} />
        <label className="flex items-center gap-2.5 text-[13.5px] text-slate-700">
          <input type="checkbox" checked={download} onChange={(e) => setDownload(e.target.checked)} className="h-4 w-4" />
          Also allow downloading (otherwise view only)
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" isLoading={busy} disabled={!targets.data?.length}>Share</Button>
        </div>
      </form>
    </Modal>
  );
};

export default function VaultDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const q = useCustomerData(() => unwrap<VaultDocumentDetail>(capi.get(`/documents/${id}`)), [id]);
  const [dialog, setDialog] = useState<'edit' | 'share' | 'version' | null>(null);

  const open = (d: VaultDocumentDetail, version?: number, download = false) =>
    openCustomerFile(`/documents/${d.id}/content`, { download, fileName: `${d.name}${d.mimeType === 'application/pdf' ? '.pdf' : d.mimeType === 'image/png' ? '.png' : '.jpg'}`, params: version ? { version } : {} }).catch((e) => toast.apiError(e, 'The document could not be opened.'));

  const remove = (d: VaultDocumentDetail) =>
    confirm({ title: 'Delete this document?', message: 'All versions are removed and anyone you shared it with loses access.', confirmLabel: 'Delete', action: async () => { await capi.delete(`/documents/${d.id}`); toast.success('Document deleted.'); router.replace('/customer/documents'); } });

  const revoke = (g: DocumentShare) =>
    confirm({ title: 'Stop sharing?', message: `${g.grantee.name} will no longer be able to open this document.`, confirmLabel: 'Stop sharing', action: async () => { await capi.post(`/grants/${g.id}/revoke`); toast.success('Access removed.'); q.reload(); } });

  return (
    <Async q={q} lines={8}>
      {(d) => (
        <>
          <PageTitle
            back="/customer/documents"
            title={d.name}
            subtitle={`${categoryLabel(d.category)} · version ${d.version} · ${fmtBytes(d.sizeBytes)}`}
            action={
              <>
                <Button variant="outline" disabled={!d.available} onClick={() => open(d)}><Eye className="mr-2 h-4 w-4" />Open</Button>
                <Button variant="outline" disabled={!d.available} onClick={() => setDialog('share')}><Share2 className="mr-2 h-4 w-4" />Share</Button>
              </>
            }
          />
          {!d.available && <ErrorState message={d.scanStatus === 'pending_scan' ? 'This file is still being checked. Try again in a minute.' : 'This file can’t be opened because it failed the safety check.'} />}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-6">
              <Panel title="Details" action={<Button size="sm" variant="ghost" onClick={() => setDialog('edit')}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit</Button>}>
                <Facts rows={[['Category', categoryLabel(d.category)], ['Expiry date', d.expiryDate ? fmtDate(d.expiryDate) : null], ['Added', fmtDateTime(d.createdAt)], ['Last changed', fmtDateTime(d.updatedAt)], ['Notes', d.notes]]} />
              </Panel>
              <Panel title="Versions" action={<Button size="sm" variant="ghost" onClick={() => setDialog('version')}><UploadCloud className="mr-1.5 h-3.5 w-3.5" />New version</Button>} flush>
                <ul className="divide-y divide-slate-900/[0.06]">
                  {[...d.versions].sort((a, b) => b.version - a.version).map((v) => (
                    <li key={v.version} className="flex items-center gap-3 px-5 py-3">
                      <div className="min-w-0 flex-1 text-[13.5px]">
                        <p className="font-semibold text-slate-900">Version {v.version}{v.version === d.version ? ' (current)' : ''}</p>
                        <p className="text-[12px] text-slate-500">{fmtBytes(v.sizeBytes)}{v.pages ? ` · ${v.pages} pages` : ''} · {fmtDateTime(v.uploadedAt)}{v.uploadedBy ? ` · ${v.uploadedBy}` : ''}</p>
                      </div>
                      {!v.available && <Status s={v.scanStatus} />}
                      <button type="button" disabled={!v.available} onClick={() => open(d, v.version)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40" aria-label={`Open version ${v.version}`}><Eye className="h-4 w-4" /></button>
                      <button type="button" disabled={!v.available} onClick={() => open(d, v.version, true)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40" aria-label={`Download version ${v.version}`}><Download className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title="Activity" flush><ActivityList documentId={d.id} /></Panel>
            </div>
            <div className="space-y-6">
              <Panel title="Shared with" flush>
                {d.grants.length ? (
                  <ul className="divide-y divide-slate-900/[0.06]">
                    {d.grants.map((g) => (
                      <li key={g.id} className="px-5 py-3 text-[13px]">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-slate-900">{g.grantee.name}</p>
                          <Status s={g.status} />
                        </div>
                        <p className="text-slate-500">{humanize(g.grantee.role)} · v{g.version} · {g.permissions.download ? 'view + download' : 'view only'}{g.expiresAt ? ` · until ${fmtDate(g.expiresAt)}` : ''}</p>
                        {g.status === 'active' && <button type="button" onClick={() => revoke(g)} className="mt-1 text-[12.5px] font-semibold text-rose-600 hover:text-rose-700">Stop sharing</button>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-5 py-6 text-[13px] text-slate-500">Only you can see this document.</p>
                )}
              </Panel>
              <Button variant="danger" className="w-full" onClick={() => remove(d)}><Trash2 className="mr-2 h-4 w-4" />Delete document</Button>
            </div>
          </div>
          {dialog === 'edit' && <EditModal doc={d} onClose={() => setDialog(null)} onSaved={(n) => { q.set(n); setDialog(null); toast.success('Saved.'); }} />}
          {dialog === 'share' && <ShareModal doc={d} onClose={() => setDialog(null)} onShared={() => { setDialog(null); toast.success('Shared.'); q.reload(); }} />}
          {dialog === 'version' && <UploadDocumentModal documentId={d.id} onClose={() => setDialog(null)} onDone={(n) => { q.set(n); setDialog(null); toast.success('New version uploaded.'); }} />}
        </>
      )}
    </Async>
  );
}
