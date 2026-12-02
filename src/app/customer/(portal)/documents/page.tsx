/**
 * Document vault (/customer/documents): the customer's private documents.
 *   My documents        list by category / search, storage used, upload (GET /vault, GET /documents)
 *   Agency requests     documents the agency asked for (GET /document-requests)
 *   Shared access       what the customer has shared and with whom; revoke (GET /grants)
 *   Activity            who opened or changed what (GET /activity)
 */
'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, FileImage, FileText, FolderLock, Inbox, Plus, Search, Share2 } from 'lucide-react';
import { capi, unwrap, unwrapPage } from '../../../../lib/customerApi';
import { categoryLabel, CATEGORY_LABEL, DocumentRequestItem, DocumentShare, fmtBytes, fmtDate, humanize, VAULT_CATEGORIES, VaultDocumentBrief, VaultSummary } from '../../../../lib/customerTypes';
import { ActivityList } from '../../../../components/customer/ActivityList';
import { Async, List, PageTitle, Panel, Status, useCustomerData } from '../../../../components/customer/kit';
import { UploadDocumentModal } from '../../../../components/customer/UploadDocumentModal';
import { Button } from '../../../../components/ui/Button';
import { Badge } from '../../../../components/ui/Badge';
import { EmptyState } from '../../../../components/ui/States';
import { Tabs, TabPanel, useTab } from '../../../../components/ui/Tabs';
import { useToast } from '../../../../components/ui/Toast';
import { useConfirm } from '../../../../components/ui/ConfirmDialog';
import { cn } from '../../../../lib/utils';

type TabKey = 'documents' | 'requests' | 'shared' | 'activity';

const MyDocuments = ({ summary }: { summary: VaultSummary | null }) => {
  const router = useRouter();
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [upload, setUpload] = useState(false);
  const docs = useCustomerData(() => unwrapPage<VaultDocumentBrief>(capi.get('/documents', { params: { limit: 100, ...(category ? { category } : {}), ...(q ? { q } : {}) } })), [category, q]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={(e) => { e.preventDefault(); setQ(search.trim()); }} className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} onBlur={() => setQ(search.trim())} maxLength={80} placeholder="Search documents" aria-label="Search documents" className="h-10 w-full rounded-xl border border-slate-900/[0.12] bg-white pl-9 pr-3 text-[13.5px] focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20" />
        </form>
        <Button onClick={() => setUpload(true)}><Plus className="mr-2 h-4 w-4" />Upload</Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {['', ...VAULT_CATEGORIES].map((c) => (
          <button key={c || 'all'} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={cn('rounded-full border px-3 py-1 text-[13px] font-semibold', category === c ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300')}>
            {c ? CATEGORY_LABEL[c] : 'All'}{c && summary?.counts?.[c] ? ` · ${summary.counts[c]}` : ''}
          </button>
        ))}
      </div>
      <Async q={docs}>
        {(r) => (
          <Panel flush>
            <List empty={<EmptyState icon={FolderLock} title={q || category ? 'No documents match' : 'Your vault is empty'} description="Keep your ID, address proof, medical papers and more in one private place." action={<Button onClick={() => setUpload(true)}>Upload a document</Button>} />}>
              {r.items.map((d) => (
                <Link key={d.id} href={`/customer/documents/${d.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                  {d.mimeType === 'application/pdf' ? <FileText className="h-5 w-5 shrink-0 text-rose-500" /> : <FileImage className="h-5 w-5 shrink-0 text-sky-500" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-slate-900">{d.name}</p>
                    <p className="truncate text-[12.5px] text-slate-500">{categoryLabel(d.category)} · {fmtBytes(d.sizeBytes)}{d.version > 1 ? ` · version ${d.version}` : ''}{d.expiryDate ? ` · expires ${fmtDate(d.expiryDate)}` : ''}</p>
                  </div>
                  {d.sharedCount > 0 && <Badge variant="info"><Share2 className="h-3 w-3" />Shared</Badge>}
                  {!d.available && <Status s={d.scanStatus} />}
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </Link>
              ))}
            </List>
          </Panel>
        )}
      </Async>
      {upload && <UploadDocumentModal maxBytes={summary?.maxFileBytes} defaultCategory={category || undefined} onClose={() => setUpload(false)} onDone={(d) => router.push(`/customer/documents/${d.id}`)} />}
    </>
  );
};

const AgencyRequests = () => {
  const q = useCustomerData(() => unwrap<DocumentRequestItem[]>(capi.get('/document-requests')));
  return (
    <Async q={q}>
      {(rows) => (
        <Panel flush>
          <List empty={<EmptyState icon={Inbox} title="No requests" description="When your agency asks you for a document, it appears here." />}>
            {rows.map((r) => (
              <Link key={r.id} href={`/customer/documents/requests/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-slate-900">{r.title}</p>
                  <p className="truncate text-[12.5px] text-slate-500">{r.requestedBy.name} · {categoryLabel(r.category)} · {fmtDate(r.createdAt)}</p>
                </div>
                <Status s={r.status} />
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </Link>
            ))}
          </List>
        </Panel>
      )}
    </Async>
  );
};

const SharedAccess = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useCustomerData(() => unwrap<DocumentShare[]>(capi.get('/grants')));
  const revoke = (g: DocumentShare) =>
    confirm({ title: 'Stop sharing?', message: `${g.grantee.name} will no longer be able to open “${g.documentName ?? 'this document'}”.`, confirmLabel: 'Stop sharing', action: async () => { await capi.post(`/grants/${g.id}/revoke`); toast.success('Access removed.'); q.reload(); } });
  return (
    <Async q={q}>
      {(rows) => (
        <Panel flush>
          <List empty={<EmptyState icon={Share2} title="Nothing shared" description="Documents you share with your agency appear here, and you can stop sharing at any time." />}>
            {rows.map((g) => (
              <div key={g.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/customer/documents/${g.documentId}`} className="block truncate text-[14px] font-semibold text-slate-900 hover:text-primary-600">{g.documentName ?? 'Document'} <span className="font-normal text-slate-500">v{g.version}</span></Link>
                  <p className="truncate text-[12.5px] text-slate-500">{g.grantee.name} ({humanize(g.grantee.role)}) · {g.permissions.download ? 'view and download' : 'view only'} · {g.expiresAt ? `until ${fmtDate(g.expiresAt)}` : 'no end date'}</p>
                </div>
                <Status s={g.status} />
                {g.status === 'active' && <Button size="sm" variant="ghost" onClick={() => revoke(g)}>Stop sharing</Button>}
              </div>
            ))}
          </List>
        </Panel>
      )}
    </Async>
  );
};

function Documents() {
  const summary = useCustomerData(() => unwrap<VaultSummary>(capi.get('/vault')));
  const s = summary.data;
  const tabs = [
    { key: 'documents' as const, label: 'My documents', count: s?.total },
    { key: 'requests' as const, label: 'Agency requests', count: s?.pendingRequests || undefined },
    { key: 'shared' as const, label: 'Shared access' },
    { key: 'activity' as const, label: 'Activity' },
  ];
  const [tab, setTab] = useTab<TabKey>(tabs, 'documents');
  const used = s ? Math.min(100, Math.round((s.usedBytes / Math.max(1, s.quotaBytes)) * 100)) : 0;

  return (
    <>
      <PageTitle
        title="My documents"
        subtitle="Your private vault. Your agency sees a document only when you share it."
        action={s ? <div className="w-56 text-right"><p className="text-[12.5px] text-slate-500">{fmtBytes(s.usedBytes)} of {fmtBytes(s.quotaBytes)} used</p><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className={cn('h-full', used > 90 ? 'bg-rose-500' : 'bg-primary-500')} style={{ width: `${used}%` }} /></div></div> : undefined}
      />
      {s && s.pendingRequests > 0 && tab !== 'requests' && (
        <button type="button" onClick={() => setTab('requests')} className="flex w-full items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-[13.5px] text-amber-900">
          <Inbox className="h-4 w-4" /> Your agency is waiting for {s.pendingRequests} document{s.pendingRequests > 1 ? 's' : ''}. <span className="font-semibold underline">Review</span>
        </button>
      )}
      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Documents" />
      <TabPanel value={tab}>
        {tab === 'documents' && <MyDocuments summary={s} />}
        {tab === 'requests' && <AgencyRequests />}
        {tab === 'shared' && <SharedAccess />}
        {tab === 'activity' && <Panel flush><ActivityList /></Panel>}
      </TabPanel>
    </>
  );
}

export default function CustomerDocumentsPage() {
  return (
    <Suspense>
      <Documents />
    </Suspense>
  );
}
