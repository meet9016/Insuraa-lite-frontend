/**
 * A customer's activity (GET /v1/app/customers/:id/timeline), or one policy's with policyId.
 * Search, kind and note-type filters; grouped by day; more is loaded on request. The author of a
 * note can edit or delete it, admins can delete any (the backend decides again).
 * `refresh` (a number) reloads it after something was added elsewhere on the page.
 */
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, FileText, MessageSquareText, Paperclip, RefreshCw, ShieldCheck, UserCog } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { hasRole } from '../../types';
import { CustomerNote, NOTE_TYPES, openCustomerFile, TimelineEvent, TimelineKind } from '../../lib/crm';
import { indiaDateTime } from '../../lib/workflow';
import { formatDate } from '../../lib/utils';
import { control } from '../../lib/ui';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { SearchInput } from '../ui/SearchInput';
import { Dropdown } from '../ui/Dropdown';
import { EmptyState, ErrorState, LoadingBlock } from '../ui/States';
import { useConfirm } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { NoteModal } from './NoteModal';
import { LinkButton } from './parts';

const ICON: Record<TimelineKind, React.ComponentType<{ className?: string }>> = { note: MessageSquareText, followup: CalendarClock, renewal: RefreshCw, policy: ShieldCheck, document: FileText, customer: UserCog };
const KIND: Record<TimelineKind, string> = { note: 'Notes', followup: 'Follow-ups', renewal: 'Renewals', policy: 'Policy changes', document: 'Documents', customer: 'Customer changes' };
const time = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
const dayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(iso));
const fieldName = (f: string) => f.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());

export const Timeline = ({ customerId, customerName, policyId, kinds, limit = 20, compact, refresh = 0, onChanged, empty }: { customerId: string; customerName: string; policyId?: string; kinds?: TimelineKind[]; limit?: number; compact?: boolean; refresh?: number; onChanged?: () => void; empty?: React.ReactNode }) => {
  const { can, role } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [events, setEvents] = useState<TimelineEvent[] | null>(null);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const [noteType, setNoteType] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<CustomerNote | null>(null);
  const latest = useRef(0);
  const asked = kinds?.join(',');
  const filtered = !!(search.trim() || kind || noteType);

  const load = useCallback(
    async (p: number) => {
      const run = ++latest.current;
      setLoading(true);
      setError(null);
      try {
        const shown = kind || asked;
        const res = await api.get(`/v1/app/customers/${customerId}/timeline`, { params: { page: p, limit, ...(shown ? { kinds: shown } : {}), ...(noteType ? { noteType } : {}), ...(policyId ? { policyId } : {}), ...(search.trim() ? { search: search.trim() } : {}) } });
        if (run !== latest.current) return;
        setEvents((old) => (p === 1 ? res.data.data : [...(old ?? []), ...res.data.data]));
        setMeta(res.data.meta);
        setPage(p);
      } catch (err) {
        if (run === latest.current) setError(getErrorMessage(err, 'The activity could not be loaded.'));
      } finally {
        if (run === latest.current) setLoading(false);
      }
    },
    [customerId, policyId, asked, kind, noteType, search, limit]
  );
  useEffect(() => {
    const t = setTimeout(() => load(1), search ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, refresh, search]);

  const changed = () => (onChanged ? onChanged() : load(1));

  const removeNote = async (n: CustomerNote) => {
    const ok = await confirm({ title: 'Delete this note?', message: 'It disappears from the timeline. A copy is kept in the audit record.', confirmLabel: 'Delete note', action: () => api.delete(`/v1/app/customers/${customerId}/notes/${n._id}`) });
    if (!ok) return;
    toast.success('Note deleted.');
    changed();
  };
  const finish = async (n: CustomerNote) => {
    try {
      await api.post(`/v1/app/customers/${customerId}/notes/${n._id}/done`);
      toast.success('Reminder completed.');
      changed();
    } catch (err) {
      toast.error(getErrorMessage(err, 'The reminder could not be completed.'));
    }
  };

  let day = '';
  return (
    <div className="space-y-4">
      {!compact && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <SearchInput aria-label="Search activity" value={search} onChange={setSearch} placeholder="Search notes and activity" />
          <Dropdown aria-label="Kind of activity" value={kind} onChange={(e) => { setKind(e.target.value); setNoteType(''); }} className={control}>
            <option value="">All activity</option>
            {(kinds ?? (Object.keys(KIND) as TimelineKind[])).filter((k) => !(policyId && k === 'customer')).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}
          </Dropdown>
          {kind === 'note' && (
            <Dropdown aria-label="Note type" value={noteType} onChange={(e) => setNoteType(e.target.value)} className={control}>
              <option value="">All note types</option>
              {NOTE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Dropdown>
          )}
        </div>
      )}
      {error ? (
        <ErrorState compact message={error} onRetry={() => load(1)} />
      ) : events === null ? (
        <LoadingBlock lines={5} />
      ) : events.length === 0 ? (
        filtered ? <EmptyState icon={MessageSquareText} title="Nothing matches" description="Try other words or another kind of activity." /> : <>{empty ?? <EmptyState icon={MessageSquareText} title="No activity yet" />}</>
      ) : (
        <ol className={compact ? 'space-y-3' : 'space-y-1'}>
          {events.map((e) => {
            const Icon = ICON[e.kind];
            const n = e.note;
            const newDay = dayKey(e.at) !== day;
            day = dayKey(e.at);
            return (
              <React.Fragment key={e.id}>
                {!compact && newDay && <li className="pb-1 pt-3 text-[12.5px] font-semibold text-slate-500 first:pt-0">{formatDate(day)}</li>}
                <li className={compact ? 'flex gap-3' : 'flex gap-3 rounded-xl px-2 py-2.5 hover:bg-slate-50'}>
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${e.kind === 'note' ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-slate-600'}`}><Icon className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13.5px]">
                      <span className="font-semibold text-slate-900">{e.title}</span>
                      {e.policy && !policyId && <Link href={`/policies/${e.policy._id}`} className="font-mono text-[12.5px] text-primary-700 hover:underline">{e.policy.policyNumber}</Link>}
                      {e.kind === 'followup' && e.status === 'Overdue' && <Badge variant="danger">Overdue</Badge>}
                    </p>
                    {e.text && <p className={`whitespace-pre-line break-words text-[13.5px] text-slate-700 ${compact ? 'line-clamp-2' : ''}`}>{e.text}</p>}
                    {!compact && e.changes && (
                      <ul className="mt-1 space-y-0.5 text-[13px] text-slate-600">
                        {e.changes.map((c) => <li key={c.field} className="break-words"><span className="font-medium text-slate-800">{fieldName(c.field)}</span>: {c.from ?? 'empty'} → {c.to ?? 'empty'}</li>)}
                      </ul>
                    )}
                    {n && n.followUpAt && (
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-slate-600">
                        <CalendarClock className="h-3.5 w-3.5" />
                        {n.reminder ? 'Reminder' : 'Follow-up'} {indiaDateTime(n.followUpAt)}
                        {n.reminder === 'overdue' && <Badge variant="danger">Overdue</Badge>}
                        {n.reminder === 'done' && <Badge variant="success">Done</Badge>}
                        {(n.reminder === 'open' || n.reminder === 'overdue') && can('customers.update') && <LinkButton className="text-[12.5px]" onClick={() => finish(n)}>Mark done</LinkButton>}
                      </p>
                    )}
                    {n && n.attachments.length > 0 && (
                      <p className="mt-1 flex flex-wrap gap-2">
                        {n.attachments.map((a) => (
                          <button key={a._id} type="button" onClick={() => openCustomerFile(customerId, a).catch((err) => toast.error(getErrorMessage(err, 'The file could not be opened.')))} className="inline-flex max-w-full items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[12.5px] text-slate-700 hover:bg-slate-200">
                            <Paperclip className="h-3 w-3 shrink-0" /><span className="truncate">{a.name}</span>
                          </button>
                        ))}
                      </p>
                    )}
                    <p className="mt-0.5 flex flex-wrap gap-x-2 text-[12.5px] text-slate-500">
                      <span>{e.by?.name ?? (e.by === null ? 'Former member' : 'System')} · {compact ? indiaDateTime(e.at) : time(e.at)}{n?.editedAt ? ' · edited' : ''}</span>
                      {!compact && n && can('customers.update') && (
                        <>
                          {n.mine && <LinkButton className="text-[12.5px]" onClick={() => setEditing(n)}>Edit</LinkButton>}
                          {(n.mine || hasRole(role, 'admin')) && <LinkButton className="text-[12.5px] text-rose-700" onClick={() => removeNote(n)}>Delete</LinkButton>}
                        </>
                      )}
                    </p>
                  </div>
                </li>
              </React.Fragment>
            );
          })}
        </ol>
      )}
      {!compact && events && page < meta.totalPages && <div className="text-center"><Button variant="outline" size="sm" isLoading={loading} onClick={() => load(page + 1)}>Show older activity</Button></div>}
      {editing && <NoteModal customerId={customerId} customerName={customerName} policies={[]} note={editing} onClose={() => setEditing(null)} onSaved={changed} />}
    </div>
  );
};
