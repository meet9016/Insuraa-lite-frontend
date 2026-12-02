/**
 * Add or edit a note on a customer (POST / PATCH /v1/app/customers/:id/notes), from Customer 360,
 * Policy 360, the customer list and the premium calendar.
 * A follow-up date creates a real follow-up, about the policy or the customer. Without the permission
 * to schedule follow-ups, a date on a general note is kept as a reminder on the customer.
 * Attachments are uploaded first and stay if the note itself fails, so a retry never uploads twice.
 */
'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Paperclip, X } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { CustomerNote, NOTE_TYPES, NoteType, uploadCustomerFile } from '../../lib/crm';
import { indiaToday } from '../../lib/workflow';
import { field } from '../../lib/ui';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Input';
import { DatePicker } from '../ui/DatePicker';
import { FieldLabel } from '../ui/FieldLabel';
import { useToast } from '../ui/Toast';

export interface NotePolicy {
  _id: string;
  policyNumber: string;
  typeName?: string;
}

type Attached = { _id: string; name: string };

export const NoteModal = ({ customerId, customerName, policies, policyId, note, onClose, onSaved }: { customerId: string; customerName: string; policies?: NotePolicy[]; policyId?: string; note?: CustomerNote; onClose: () => void; onSaved: (n: CustomerNote) => void }) => {
  const { can } = useAuth();
  const toast = useToast();
  const [options, setOptions] = useState<NotePolicy[]>(policies ?? []);
  const [v, setV] = useState({ type: (note?.type ?? 'Conversation') as NoteType, content: note?.content ?? '', policyId: note?.policy?._id ?? policyId ?? '', date: '', time: '10:00' });
  const [attached, setAttached] = useState<Attached[]>(note?.attachments ?? []);
  const [busy, setBusy] = useState<'save' | 'file' | null>(null);
  const [contentError, setContentError] = useState<string>();
  const [dateError, setDateError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (policies) return;
    api.get(`/v1/app/customers/${customerId}/profile`).then((r) => setOptions(r.data.data.policies), () => setOptions([]));
  }, [customerId, policies]);

  // A follow-up on a policy needs its own permission; a reminder does not.
  const mayDate = !v.policyId || can('followups.manage');

  const addFile = async (file?: File) => {
    if (!file) return;
    setBusy('file');
    setError(null);
    try {
      const f = await uploadCustomerFile(customerId, file, { category: 'Other', policyId: v.policyId || undefined });
      setAttached((a) => [...a, { _id: f._id, name: f.name }]);
    } catch (err) {
      setError(getErrorMessage(err, 'The file could not be uploaded.'));
    } finally {
      setBusy(null);
      if (picker.current) picker.current.value = '';
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const noText = !v.content.trim();
    const late = !note && mayDate && !!v.date && new Date(`${v.date}T${v.time || '10:00'}:00+05:30`).getTime() < Date.now();
    setContentError(noText ? 'Write the note.' : undefined);
    setDateError(late ? 'Choose a date and time in the future.' : undefined);
    if (noText || late) return;
    setBusy('save');
    setError(null);
    const attachmentIds = attached.map((a) => a._id);
    try {
      const res = note
        ? await api.patch(`/v1/app/customers/${customerId}/notes/${note._id}`, { type: v.type, content: v.content.trim(), attachmentIds })
        : await api.post(`/v1/app/customers/${customerId}/notes`, { type: v.type, content: v.content.trim(), policyId: v.policyId || null, attachmentIds, ...(v.date && mayDate ? { followUpDate: v.date, followUpTime: v.time || '10:00' } : {}) });
      toast.success(note ? 'Note saved.' : 'Note added.');
      onSaved(res.data.data);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'The note could not be saved.'));
      setBusy(null);
    }
  };

  return (
    <Modal isOpen onClose={onClose} busy={busy !== null} size="lg" title={note ? 'Edit note' : 'Add note'} description={customerName}
      footer={<><Button variant="outline" onClick={onClose} disabled={busy !== null}>Cancel</Button><Button type="submit" form="note-form" isLoading={busy === 'save'} disabled={busy === 'file'}>{note ? 'Save note' : 'Add note'}</Button></>}>
      <form id="note-form" onSubmit={save} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Type" id="note-type" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as NoteType })} options={NOTE_TYPES.map((t) => ({ value: t, label: t }))} />
          {!note && <Select label="Related policy" id="note-policy" value={v.policyId} onChange={(e) => setV({ ...v, policyId: e.target.value })} options={[{ value: '', label: 'Not about one policy' }, ...options.map((p) => ({ value: p._id, label: `${p.policyNumber}${p.typeName ? ` · ${p.typeName}` : ''}` }))]} />}
        </div>
        <Textarea label="Note *" id="note-content" rows={4} maxLength={4000} autoFocus value={v.content} onChange={(e) => { setContentError(undefined); setV({ ...v, content: e.target.value }); }} error={contentError} placeholder="e.g. Asked for a premium comparison before renewing" />
        {!note && mayDate && (
          <div className="grid gap-4 sm:grid-cols-2">
            <DatePicker label="Follow-up date" id="note-date" min={indiaToday()} value={v.date} onChange={(d) => { setDateError(undefined); setV({ ...v, date: d }); }} error={dateError} helperText={!v.date ? 'Optional' : can('followups.manage') ? 'Added to Follow-ups.' : 'Kept as a reminder on this customer.'} />
            {v.date && (
              <div className="space-y-1.5">
                <FieldLabel htmlFor="note-time">Time</FieldLabel>
                <input id="note-time" type="time" value={v.time} onChange={(e) => { setDateError(undefined); setV({ ...v, time: e.target.value }); }} className={field} />
              </div>
            )}
          </div>
        )}
        <div className="space-y-2">
          {attached.map((a) => (
            <p key={a._id} className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 text-[13px] text-slate-800">
              <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="min-w-0 flex-1 truncate">{a.name}</span>
              <button type="button" aria-label={`Remove ${a.name} from the note`} onClick={() => setAttached(attached.filter((x) => x._id !== a._id))} className="rounded p-0.5 text-slate-500 hover:text-slate-800"><X className="h-3.5 w-3.5" /></button>
            </p>
          ))}
          <input ref={picker} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" aria-label="Attach a file" onChange={(e) => addFile(e.target.files?.[0])} />
          {attached.length < 10 && <Button type="button" size="sm" variant="outline" isLoading={busy === 'file'} disabled={busy !== null} onClick={() => picker.current?.click()}><Paperclip className="mr-1.5 h-3.5 w-3.5" />Attach PDF or image</Button>}
        </div>
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>}
      </form>
    </Modal>
  );
};
