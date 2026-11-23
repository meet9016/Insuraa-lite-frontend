/**
 * First step of "Add follow-up" and "Add commission": find the policy it is about, by policy number,
 * customer or insurer (GET /v1/app/policies, scoped by the backend: an agent sees only the policies
 * assigned to them). Choosing one opens the usual dialog for that policy.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { Policy } from '../../../types';
import { Modal } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { SearchInput } from '../../ui/SearchInput';
import { LoadingBlock, EmptyState, ErrorState } from '../../ui/States';
import { StatusBadge } from '../../ui/Badge';
import { formatDate, cn } from '../../../lib/utils';

export function ChoosePolicyModal({ isOpen, onClose, onChoose, title = 'Add follow-up', description = 'Which policy is the follow-up about?' }: { isOpen: boolean; onClose: () => void; onChoose: (policy: Policy) => void; title?: string; description?: string }) {
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Policy[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Policy | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setChosen(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const t = setTimeout(() => {
      api.get('/v1/app/policies', { params: { limit: 20, ...(query.trim() ? { search: query.trim() } : {}) } }).then(
        (r) => setRows(r.data.data as Policy[]),
        (err) => {
          setRows([]);
          setError(getErrorMessage(err, 'Could not load policies.'));
        }
      );
    }, 250);
    return () => clearTimeout(t);
  }, [isOpen, query, attempt]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg" title={title} description={description}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!chosen} onClick={() => chosen && onChoose(chosen)}>Continue</Button></>}>
      <div className="space-y-3">
        <SearchInput aria-label="Search policies" autoFocus value={query} onChange={setQuery} placeholder="Policy number, customer or insurance company" />
        {error ? (
          <ErrorState compact message={error} onRetry={() => setAttempt((n) => n + 1)} />
        ) : rows === null ? (
          <LoadingBlock lines={4} />
        ) : rows.length === 0 ? (
          <EmptyState icon={FileText} title={query.trim() ? 'No policy matches' : 'No policies yet'} description={query.trim() ? 'Try the policy number or the customer’s name.' : undefined} className="py-6" />
        ) : (
          <ul role="listbox" aria-label="Policies" className="max-h-[50vh] divide-y divide-slate-900/[0.06] overflow-y-auto rounded-xl border border-slate-900/[0.08]">
            {rows.map((p) => (
              <li key={p._id} role="option" aria-selected={chosen?._id === p._id}>
                <button type="button" onClick={() => setChosen(p)} onDoubleClick={() => onChoose(p)} className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-left text-[13px] hover:bg-slate-50', chosen?._id === p._id && 'bg-primary-50 hover:bg-primary-50')}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900 font-mono">{p.policyNumber}</span>
                    <span className="block truncate text-slate-500">{p.customer?.name ?? '—'} · {p.type} · {p.insurer} · ends {formatDate(p.endDate)}</span>
                  </span>
                  <StatusBadge status={p.status} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
