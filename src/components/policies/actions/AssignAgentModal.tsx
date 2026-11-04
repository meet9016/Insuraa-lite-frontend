/**
 * Assign Agent (policy action): lists this company's ACTIVE agents and sub-agents (GET
 * /v1/app/agents/options; search by name, mobile or code; who a sub-agent reports to), shows the current one, and saves the choice with POST /v1/app/policies/:id/agent. "Remove agent"
 * unassigns. The backend re-checks everything (active agent of this company, permission), so an
 * agent of another company or an inactive one can never be saved even if sent directly.
 */
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, UserCheck, UserX } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { agentLabel } from '../../../lib/workflow';
import { AgentOption, Policy } from '../../../types';
import { Modal } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useToast } from '../../ui/Toast';
import { cn } from '../../../lib/utils';

export const AssignAgentModal = ({ policy, onClose, onSaved }: { policy: Policy; onClose: () => void; onSaved: (p: Policy) => void }) => {
  const toast = useToast();
  const [options, setOptions] = useState<AgentOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(policy.agentId ?? null);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/v1/app/agents/options').then(
      (r) => setOptions(r.data.data),
      (err) => setError(getErrorMessage(err, 'Could not load agents.'))
    );
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    return (options ?? []).filter((o) => !q || o.name.toLowerCase().includes(q) || (o.agentCode ?? '').toLowerCase().includes(q) || (digits.length >= 3 && (o.mobile ?? '').replace(/\D/g, '').includes(digits)));
  }, [options, query]);

  const save = async (agentId: string | null) => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.post(`/v1/app/policies/${policy._id}/agent`, { agentId });
      toast.success(agentId ? `Policy ${policy.policyNumber} assigned to ${options?.find((o) => o._id === agentId)?.name ?? 'the agent'}.` : `Agent removed from policy ${policy.policyNumber}.`);
      onSaved(res.data.data);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not assign the agent.'));
    } finally {
      setSaving(false);
    }
  };

  const unchanged = (chosen ?? null) === (policy.agentId ?? null);
  return (
    <Modal
      isOpen
      onClose={onClose}
      busy={saving}
      title="Assign agent"
      description={<>Policy <strong className="font-mono">{policy.policyNumber}</strong> · {policy.customer?.name ?? '—'}</>}
      footer={
        <>
          {policy.agentId && <Button variant="outline" className="mr-auto text-rose-700" disabled={saving} onClick={() => save(null)}><UserX className="w-4 h-4 mr-1.5" />Remove agent</Button>}
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button isLoading={saving} disabled={!chosen || unchanged} onClick={() => save(chosen)}><UserCheck className="w-4 h-4 mr-1.5" />{policy.agentId ? 'Reassign' : 'Assign'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-100/70 px-4 py-3 text-[13.5px]">
          <span className="text-slate-500">Current agent: </span>
          <span className="font-semibold text-slate-900">{policy.agent ? agentLabel(policy.agent) : 'Not assigned'}</span>
        </div>
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
        {options === null && !error ? (
          <p className="text-[13px] text-slate-500 py-6 text-center">Loading agents...</p>
        ) : options && options.length === 0 ? (
          <div className="text-center py-6 space-y-2">
            <p className="text-[13.5px] font-semibold text-slate-800">No active agents yet</p>
            <p className="text-[13px] text-slate-500">Create a sub-agent in the Agent Master first; policies can be assigned to them straight away.</p>
            <Link href="/agents" className="inline-block text-[13px] font-semibold text-primary-700 hover:underline">Open Agents</Link>
          </div>
        ) : (
          <>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input aria-label="Search agents" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, mobile or agent code" className="w-full h-10 rounded-xl border border-slate-900/[0.12] pl-9 pr-3 text-[13.5px]" />
            </div>
            <div role="radiogroup" aria-label="Agents" className="max-h-72 overflow-y-auto space-y-1.5">
              {shown.map((o) => (
                <button
                  key={o._id}
                  type="button"
                  role="radio"
                  aria-checked={chosen === o._id}
                  onClick={() => setChosen(o._id)}
                  className={cn('w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-[13.5px]', chosen === o._id ? 'border-primary-500 bg-primary-50/60 ring-2 ring-primary-500/20' : 'border-slate-900/[0.1] hover:bg-slate-100/70')}
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-900 truncate">{o.name}{o.mobile ? <span className="font-normal text-slate-500"> · {o.mobile}</span> : null}</span>
                    {o.parentName && <span className="block text-[12px] text-slate-500">Sub-agent of {o.parentName}</span>}
                  </span>
                  <span className="shrink-0 text-slate-500 font-mono text-[12.5px]">{o.agentCode ?? 'no code'}{o._id === policy.agentId ? ' · current' : ''}</span>
                </button>
              ))}
              {shown.length === 0 && <p className="text-[13px] text-slate-500 text-center py-4">No agent matches “{query}”.</p>}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
