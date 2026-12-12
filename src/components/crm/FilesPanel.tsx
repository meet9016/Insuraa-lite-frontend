/**
 * The documents of a customer, or of one policy (GET /v1/app/customers/:id/files): files the agency
 * uploaded and the PDFs attached to policies, in one list. Upload (customers.update), preview,
 * download, search, category filter; the uploader (or an admin) can delete an uploaded file.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, Eye, FileText, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { hasRole } from '../../types';
import { CustomerFile, FILE_CATEGORIES, openAnyFile, prefetchAnyFile, uploadCustomerFile } from '../../lib/crm';
import { formatBytes } from '../../lib/customerWork';
import { STORAGE_BADGE } from '../../lib/driveStorage';
import { todayISO } from '../../lib/dates';
import { formatDate } from '../../lib/utils';
import { control } from '../../lib/ui';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { Input } from '../ui/Input';
import { DatePicker } from '../ui/DatePicker';
import { Dropdown } from '../ui/Dropdown';
import { SearchInput } from '../ui/SearchInput';
import { FieldError, FieldLabel } from '../ui/FieldLabel';
import { EmptyState, ErrorState, LoadingBlock } from '../ui/States';
import { useConfirm } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { NotePolicy } from './NoteModal';
import { Section } from './parts';

export const UploadFileModal = ({ customerId, policies, policyId, category, onClose, onSaved }: { customerId: string; policies: NotePolicy[]; policyId?: string; category?: string; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [v, setV] = useState({ category: category ?? (policyId ? 'Policy Schedule' : 'KYC'), name: '', policyId: policyId ?? '', documentDate: '' });
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return setMissing(true);
    setSaving(true);
    setError(null);
    try {
      await uploadCustomerFile(customerId, file, v);
      toast.success('Document uploaded.');
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'The document could not be uploaded.'));
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} busy={saving} size="lg" title="Upload document" description="PDF, JPG or PNG. Visible to your team, not to the customer."
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="upload-form" isLoading={saving}>Upload</Button></>}>
      <form id="upload-form" onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <FieldLabel htmlFor="upload-file" required>File</FieldLabel>
          <input id="upload-file" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => { setMissing(false); setFile(e.target.files?.[0] ?? null); }} className="block w-full rounded-xl border border-slate-900/[0.12] p-1.5 text-[13px] text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-1.5 file:text-[13px] file:font-semibold file:text-primary-700" />
          <FieldError>{missing ? 'Choose a file.' : undefined}</FieldError>
        </div>
        <Select label="Category" id="upload-category" value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} options={FILE_CATEGORIES.map((c) => ({ value: c, label: c }))} />
        {policyId ? null : <Select label="Related policy" id="upload-policy" value={v.policyId} onChange={(e) => setV({ ...v, policyId: e.target.value })} options={[{ value: '', label: 'Not about one policy' }, ...policies.map((p) => ({ value: p._id, label: `${p.policyNumber}${p.typeName ? ` · ${p.typeName}` : ''}` }))]} />}
        <Input label="Name" id="upload-name" optional maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder={file?.name ?? 'Uses the file name'} />
        <DatePicker label="Document date" id="upload-date" max={todayISO()} value={v.documentDate} onChange={(d) => setV({ ...v, documentDate: d })} />
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700 sm:col-span-2">{error}</p>}
      </form>
    </Modal>
  );
};

const iconButton = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40';

export const FilesPanel = ({ customerId, policyId, policies, refresh = 0, onChanged, onlyCategory, title = 'Documents', onLoaded }: { customerId: string; policyId?: string; policies: NotePolicy[]; refresh?: number; onChanged?: () => void; onlyCategory?: string; title?: string; onLoaded?: (files: CustomerFile[]) => void }) => {
  const { can, role } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [rows, setRows] = useState<CustomerFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const files: CustomerFile[] = (await api.get(`/v1/app/customers/${customerId}/files`, { params: policyId ? { policyId } : {} })).data.data;
      setRows(files);
      onLoaded?.(files);
    } catch (err) {
      setError(getErrorMessage(err, 'The documents could not be loaded.'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onLoaded is a callback for the parent, not an input
  }, [customerId, policyId]);
  useEffect(() => {
    load();
  }, [load, refresh]);
  const changed = () => (onChanged ? onChanged() : load());

  const inScope = useMemo(() => (rows ?? []).filter((f) => !onlyCategory || f.category === onlyCategory), [rows, onlyCategory]);
  const shown = inScope.filter((f) => (!category || f.category === category) && [f.name, f.category, f.policy?.policyNumber].some((t) => t?.toLowerCase().includes(search.trim().toLowerCase())));

  const open = (f: CustomerFile, download: boolean) => openAnyFile(customerId, f, download).catch((err) => toast.error(getErrorMessage(err, 'The document could not be opened.')));
  // The pointer resting on Preview / Download for a moment: start loading, so the click finds it ready.
  const intent = useRef<number | null>(null);
  const stopIntent = () => {
    if (intent.current !== null) window.clearTimeout(intent.current);
    intent.current = null;
  };
  const startIntent = (f: CustomerFile) => {
    stopIntent();
    intent.current = window.setTimeout(() => prefetchAnyFile(customerId, f), 150);
  };
  useEffect(() => stopIntent, []);
  const remove = async (f: CustomerFile) => {
    const ok = await confirm({ title: 'Delete this document?', message: <><strong>{f.name}</strong> is removed from the customer and from any note it is attached to.</>, confirmLabel: 'Delete document', action: () => api.delete(`/v1/app/customers/${customerId}/files/${f._id}`) });
    if (!ok) return;
    toast.success('Document deleted.');
    changed();
  };

  const uploadButton = can('customers.update') && !onlyCategory ? <Button size="sm" onClick={() => setUploading(true)}><Upload className="mr-1.5 h-3.5 w-3.5" />Upload document</Button> : null;
  return (
    <Section title={title} icon={FileText} action={uploadButton}>
      {error ? (
        <ErrorState compact message={error} onRetry={load} />
      ) : rows === null ? (
        <LoadingBlock lines={4} />
      ) : inScope.length === 0 ? (
        <EmptyState icon={FileText} title={onlyCategory ? `No ${onlyCategory.toLowerCase()}s uploaded` : 'No documents yet'} description={onlyCategory ? `Upload a document with the category ${onlyCategory} to see it here.` : 'Upload KYC, schedules, endorsements or any other PDF or image.'} className="py-6" />
      ) : (
        <div className="space-y-3">
          {!onlyCategory && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <SearchInput aria-label="Search documents" value={search} onChange={setSearch} placeholder="Name, category or policy number" />
              <Dropdown aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className={control}>
                <option value="">All categories</option>
                {[...new Set(inScope.map((f) => f.category))].sort().map((c) => <option key={c} value={c}>{c}</option>)}
              </Dropdown>
            </div>
          )}
          {shown.length === 0 ? (
            <EmptyState icon={FileText} title="No document matches" className="py-6" />
          ) : (
            <ul className="divide-y divide-slate-900/[0.06]">
              {shown.map((f) => (
                <li key={`${f.source}-${f._id}`} className="flex items-center gap-3 py-2.5">
                  {f.mimeType.startsWith('image/') ? <ImageIcon className="h-5 w-5 shrink-0 text-sky-600" /> : <FileText className="h-5 w-5 shrink-0 text-rose-600" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-slate-900">{f.name}</p>
                    <p className="flex flex-wrap gap-x-2 text-[12.5px] text-slate-500">
                      <span>{f.category}</span>
                      {f.policy && !policyId && <Link href={`/policies/${f.policy._id}`} className="font-mono text-primary-700 hover:underline">{f.policy.policyNumber}</Link>}
                      {f.documentDate && <span>dated {formatDate(f.documentDate)}</span>}
                      <span>{formatBytes(f.sizeBytes)}{f.pages ? `, ${f.pages} page${f.pages === 1 ? '' : 's'}` : ''}</span>
                      <span>{f.uploadedBy?.name ? `${f.uploadedBy.name}, ` : ''}{formatDate(f.uploadedAt)}</span>
                      {f.storage && STORAGE_BADGE[f.storage] && <span title={STORAGE_BADGE[f.storage]!.hint} className={f.storage === 'copy_failed' || f.storage === 'drive_missing' ? 'text-amber-700' : 'text-sky-700'}>{STORAGE_BADGE[f.storage]!.label}</span>}
                    </p>
                  </div>
                  <div className="flex shrink-0">
                    <button type="button" aria-label={`Preview ${f.name}`} title="Preview" className={iconButton} onPointerEnter={() => startIntent(f)} onPointerLeave={stopIntent} onFocus={() => startIntent(f)} onBlur={stopIntent} onClick={() => open(f, false)}><Eye className="h-4 w-4" /></button>
                    <button type="button" aria-label={`Download ${f.name}`} title="Download" className={iconButton} onClick={() => open(f, true)}><Download className="h-4 w-4" /></button>
                    {f.source === 'file' && can('customers.update') && (f.mine || hasRole(role, 'admin')) && <button type="button" aria-label={`Delete ${f.name}`} title="Delete" className={iconButton} onClick={() => remove(f)}><Trash2 className="h-4 w-4" /></button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {uploading && <UploadFileModal customerId={customerId} policies={policies} policyId={policyId} onClose={() => setUploading(false)} onSaved={changed} />}
    </Section>
  );
};
