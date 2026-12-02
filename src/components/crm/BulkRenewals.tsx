/**
 * Work on the renewals ticked in the premium calendar: set their stage, assign an agent, or email a
 * reminder. Each renewal gets its own result; the ones refused are listed with the reason. Reminder
 * emails are confirmed first, with how many will be sent and to whom none can be.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { Mail, RefreshCw, UserCheck, X } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { AgentOption } from '../../types';
import { BulkResult, isOpenStage, RENEWAL_STAGES, RenewalRow } from '../../lib/crm';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { Select } from '../ui/Select';
import { SearchSelect } from '../ui/SearchSelect';
import { FieldLabel } from '../ui/FieldLabel';
import { useToast } from '../ui/Toast';

type What = 'stage' | 'agent' | 'email';
const item = (r: RenewalRow) => ({ policyId: r.policyId, cycleEnd: r.date.slice(0, 10) });

export const BulkModal = ({ what, rows, onClose, onDone }: { what: What; rows: RenewalRow[]; onClose: () => void; onDone: () => void }) => {
  const toast = useToast();
  const [v, setV] = useState({ stage: 'Contacted', remark: '', lostReason: '', agentId: '', language: 'en' });
  const [agents, setAgents] = useState<AgentOption[] | null>(null);
  const [result, setResult] = useState<BulkResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (what === 'agent') api.get('/v1/app/agents/options').then((r) => setAgents(r.data.data), (err) => setError(getErrorMessage(err, 'The agents could not be loaded.')));
  }, [what]);
  const reachable = rows.filter((r) => r.customer?.email && isOpenStage(r.stage));
  const run = async () => {
    if (what === 'agent' && !v.agentId) return setError('Choose an agent.');
    setBusy(true);
    setError(null);
    try {
      const items = (what === 'email' ? reachable : rows).map(item);
      const res =
        what === 'stage' ? await api.post('/v1/app/renewals/bulk/stage', { items, stage: v.stage, ...(v.remark.trim() ? { remark: v.remark.trim() } : {}), ...(v.stage === 'Lost' && v.lostReason.trim() ? { lostReason: v.lostReason.trim() } : {}) })
        : what === 'agent' ? await api.post('/v1/app/renewals/bulk/agent', { policyIds: [...new Set(rows.map((r) => r.policyId))], agentId: v.agentId })
        : await api.post('/v1/app/renewals/reminders', { items, channel: 'email', language: v.language });
      const r = res.data.data as BulkResult;
      // The list reloads when the results are closed: reloading now could take the ticked rows away.
      if (r.failed) return setResult(r);
      onDone();
      toast.success(what === 'email' ? `${r.done} reminder${r.done === 1 ? '' : 's'} queued.` : `${r.done} renewal${r.done === 1 ? '' : 's'} updated.`);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'That could not be done.'));
    } finally {
      setBusy(false);
    }
  };
  const close = () => {
    if (result) onDone();
    onClose();
  };
  const n = rows.length;
  const title = what === 'stage' ? `Update ${n} renewal${n === 1 ? '' : 's'}` : what === 'agent' ? `Assign an agent to ${n} polic${n === 1 ? 'y' : 'ies'}` : 'Email renewal reminders';
  const label = what === 'stage' ? 'Update renewals' : what === 'agent' ? 'Assign agent' : `Send ${reachable.length} email${reachable.length === 1 ? '' : 's'}`;
  return (
    <Modal isOpen onClose={close} busy={busy} size="lg" title={title} footer={result ? <Button onClick={close}>Close</Button> : <><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button isLoading={busy} disabled={what === 'email' && !reachable.length} onClick={run}>{label}</Button></>}>
      {result ? (
        <div className="space-y-3 text-[13.5px]">
          <p><strong>{result.done}</strong> done, <strong>{result.failed}</strong> not done:</p>
          <ul className="divide-y divide-slate-900/[0.06]">
            {result.results.filter((r) => !r.ok).map((r) => <li key={r.policyId} className="py-2"><span className="font-mono font-semibold">{rows.find((x) => x.policyId === r.policyId)?.policyNumber ?? 'Policy'}</span> <span className="text-slate-600">{r.message}</span></li>)}
          </ul>
        </div>
      ) : (
        <div className="space-y-4">
          {what === 'stage' && (
            <>
              <Select label="Stage" id="bulk-stage" value={v.stage} onChange={(e) => setV({ ...v, stage: e.target.value })} options={RENEWAL_STAGES.map((s) => ({ value: s, label: s }))} />
              {v.stage === 'Lost' && <Input label="Reason" id="bulk-reason" optional maxLength={300} value={v.lostReason} onChange={(e) => setV({ ...v, lostReason: e.target.value })} />}
              <Textarea label="Remark" id="bulk-remark" optional rows={2} maxLength={1000} value={v.remark} onChange={(e) => setV({ ...v, remark: e.target.value })} />
            </>
          )}
          {what === 'agent' && (
            <div className="space-y-1.5">
              <FieldLabel htmlFor="bulk-agent" required>Agent</FieldLabel>
              <SearchSelect id="bulk-agent" aria-label="Agent" className="w-full" placeholder={agents ? 'Choose an agent' : 'Loading agents'} value={v.agentId} onChange={(agentId) => { setError(null); setV({ ...v, agentId }); }} options={(agents ?? []).map((a) => ({ value: a._id, label: a.agentCode ? `${a.name} (${a.agentCode})` : a.name }))} />
            </div>
          )}
          {what === 'email' && (
            <>
              <p className="text-[13.5px] text-slate-700">A reminder with the insurance type and renewal date is emailed to the customer. It has no policy number or amount, and each renewal gets at most one a day.</p>
              {n > reachable.length && <p className="text-[13px] text-amber-800">{n - reachable.length} of {n} will be skipped: no email address, or already renewed or lost.</p>}
              <Select label="Language" id="bulk-language" value={v.language} onChange={(e) => setV({ ...v, language: e.target.value })} options={[{ value: 'en', label: 'English' }, { value: 'hi', label: 'Hindi' }, { value: 'gu', label: 'Gujarati' }]} />
            </>
          )}
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>}
        </div>
      )}
    </Modal>
  );
};

/** Shown while renewals are ticked. */
export const BulkBar = ({ rows, onClear, onDone }: { rows: RenewalRow[]; onClear: () => void; onDone: () => void }) => {
  const { can, role } = useAuth();
  const [what, setWhat] = useState<What | null>(null);
  return (
    <>
      <div className="sticky bottom-3 z-20 mx-3 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-900/[0.12] bg-white p-2.5 shadow-lift" role="region" aria-label="Selected renewals">
        <span className="px-1 text-[13.5px] font-semibold text-slate-900">{rows.length} selected</span>
        {can('followups.manage') && <Button size="sm" onClick={() => setWhat('stage')}><RefreshCw className="mr-1.5 h-3.5 w-3.5" />Update stage</Button>}
        {can('policies.assign') && role !== 'agent' && <Button size="sm" variant="outline" onClick={() => setWhat('agent')}><UserCheck className="mr-1.5 h-3.5 w-3.5" />Assign agent</Button>}
        {can('followups.manage') && can('customers.update') && <Button size="sm" variant="outline" onClick={() => setWhat('email')}><Mail className="mr-1.5 h-3.5 w-3.5" />Email reminders</Button>}
        <Button size="sm" variant="ghost" onClick={onClear}><X className="mr-1 h-3.5 w-3.5" />Clear</Button>
      </div>
      {what && <BulkModal what={what} rows={rows} onClose={() => { setWhat(null); onClear(); }} onDone={onDone} />}
    </>
  );
};
