/**
 * Upload to the customer's private vault: a new document (POST /documents) or a new version of one
 * (POST /documents/:id/versions). PDF, JPG or PNG; the size limit comes from GET /vault.
 */
'use client';

import React, { useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { capi, unwrap } from '../../lib/customerApi';
import { CATEGORY_LABEL, fmtBytes, VAULT_CATEGORIES, VaultDocumentDetail } from '../../lib/customerTypes';
import { getErrorMessage } from '../../lib/api';
import { Modal } from '../ui/Modal';
import { Input, Textarea } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { ErrorState } from '../ui/States';

const ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

export const UploadDocumentModal = ({ documentId, maxBytes = 10 * 1024 * 1024, defaultCategory, onClose, onDone }: { documentId?: string; maxBytes?: number; defaultCategory?: string; onClose: () => void; onDone: (d: VaultDocumentDetail) => void }) => {
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState(defaultCategory ?? '');
  const [name, setName] = useState('');
  const [expiry, setExpiry] = useState('');
  const [notes, setNotes] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return setError('Choose a file.');
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return setError('Upload a PDF, JPG or PNG file.');
    if (file.size > maxBytes) return setError(`The file is too large. The limit is ${fmtBytes(maxBytes)}.`);
    if (!documentId && !category) return setError('Choose a category.');
    const form = new FormData();
    if (!documentId) {
      form.append('category', category);
      if (name.trim()) form.append('name', name.trim());
      if (expiry) form.append('expiryDate', expiry);
      if (notes.trim()) form.append('notes', notes.trim());
    }
    form.append('file', file, file.name);
    setError(null);
    setProgress(0);
    try {
      const d = await unwrap<VaultDocumentDetail>(
        capi.post(documentId ? `/documents/${documentId}/versions` : '/documents', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120_000, onUploadProgress: (p) => setProgress(p.total ? p.loaded / p.total : 0) }),
      );
      onDone(d);
    } catch (err) {
      setError(getErrorMessage(err, 'The file could not be uploaded.'));
      setProgress(null);
    }
  };

  const busy = progress !== null;
  return (
    <Modal isOpen onClose={onClose} busy={busy} title={documentId ? 'Upload a new version' : 'Upload a document'} description="Only you can see your documents, unless you share them with your agency.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <ErrorState message={error} compact />}
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 p-6 text-center hover:border-primary-400 hover:bg-primary-50/30">
          <UploadCloud className="h-7 w-7 text-primary-600" />
          <span className="text-[13.5px] font-semibold text-slate-900">{file ? file.name : 'Choose a PDF, JPG or PNG'}</span>
          <span className="text-[12px] text-slate-500">{file ? fmtBytes(file.size) : `Up to ${fmtBytes(maxBytes)}`}</span>
          <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        {!documentId && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Category" required placeholder="Choose" value={category} onChange={(e) => setCategory(e.target.value)} options={VAULT_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} />
            <Input label="Name" optional placeholder={file?.name.replace(/\.[^.]+$/, '') ?? 'e.g. PAN card'} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
            <Input label="Expiry date" optional type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
          </div>
        )}
        {!documentId && <Textarea label="Notes" optional rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />}
        {busy && (
          <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round((progress ?? 0) * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-primary-500 transition-all" style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" isLoading={busy}>Upload</Button>
        </div>
      </form>
    </Modal>
  );
};
