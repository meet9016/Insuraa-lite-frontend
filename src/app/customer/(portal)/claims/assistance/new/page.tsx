/**
 * Ask the agency for claim help (/customer/claims/assistance/new[?policyId=]): policy, what happened,
 * when, an estimate and optional vault documents -> POST /claim-assistance.
 */
'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { capi, unwrap, unwrapPage } from '../../../../../../lib/customerApi';
import { ASSIST_TYPE_LABEL, CLAIM_ASSIST_TYPES, ClaimAssistance, humanize, PolicyBrief } from '../../../../../../lib/customerTypes';
import { Async, PageTitle, Panel, useCustomerData } from '../../../../../../components/customer/kit';
import { VaultPicker } from '../../../../../../components/customer/VaultPicker';
import { Input, Textarea } from '../../../../../../components/ui/Input';
import { Select } from '../../../../../../components/ui/Select';
import { Button } from '../../../../../../components/ui/Button';
import { ErrorState } from '../../../../../../components/ui/States';
import { getErrorMessage } from '../../../../../../lib/api';

const today = () => new Date().toISOString().slice(0, 10);

function NewAssistance() {
  const router = useRouter();
  const params = useSearchParams();
  const policies = useCustomerData(() => unwrapPage<PolicyBrief>(capi.get('/policies', { params: { limit: 100 } })));
  const [policyId, setPolicyId] = useState(params.get('policyId') ?? '');
  const [claimType, setClaimType] = useState('');
  const [incidentDate, setIncidentDate] = useState('');
  const [description, setDescription] = useState('');
  const [estimate, setEstimate] = useState('');
  const [docs, setDocs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyId || !claimType || !incidentDate) return setError('Choose the policy, what happened and the date.');
    if (incidentDate > today()) return setError('The date can’t be in the future.');
    if (description.trim().length < 10) return setError('Describe what happened (at least 10 characters).');
    const amount = estimate.trim() ? Math.round(Number(estimate.replace(/,/g, '')) * 100) : undefined;
    if (amount !== undefined && (!Number.isFinite(amount) || amount < 0)) return setError('Enter the estimated amount in rupees, or leave it empty.');
    setBusy(true);
    setError(null);
    try {
      const r = await unwrap<ClaimAssistance>(capi.post('/claim-assistance', { policyId, claimType, incidentDate, description: description.trim(), ...(amount !== undefined ? { estimatedAmountPaise: amount } : {}), ...(docs.length ? { documentIds: docs } : {}) }));
      router.replace(`/customer/claims/assistance/${r.id}`);
    } catch (err) {
      setError(getErrorMessage(err, 'Your request could not be sent.'));
      setBusy(false);
    }
  };

  return (
    <>
      <PageTitle back="/customer/claims" title="Ask for claim help" subtitle="Tell your agency what happened. They will reply here and guide you through the claim with the insurer." />
      <Async q={policies}>
        {(r) => (
          <Panel>
            <form onSubmit={submit} className="space-y-4" noValidate>
              {error && <ErrorState message={error} compact />}
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Policy" required value={policyId} onChange={(e) => setPolicyId(e.target.value)} placeholder="Choose a policy" options={r.items.map((p) => ({ value: p.id, label: `${humanize(p.type)} · ${p.insurer} · ${p.policyNumber}` }))} />
                <Select label="What happened" required value={claimType} onChange={(e) => setClaimType(e.target.value)} placeholder="Choose one" options={CLAIM_ASSIST_TYPES.map((t) => ({ value: t, label: ASSIST_TYPE_LABEL[t] }))} />
                <Input label="Date it happened *" type="date" max={today()} value={incidentDate} onChange={(e) => setIncidentDate(e.target.value)} />
                <Input label="Estimated amount (₹)" optional inputMode="decimal" placeholder="e.g. 50000" value={estimate} onChange={(e) => setEstimate(e.target.value)} />
              </div>
              <Textarea label="Describe what happened *" rows={5} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} />
              <div className="space-y-2">
                <p className="text-[13px] font-semibold text-slate-600">Attach documents from your vault <span className="font-medium text-slate-400">(optional, up to 10)</span></p>
                <VaultPicker value={docs} onChange={setDocs} />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
                <Button type="submit" isLoading={busy}>Send to my agency</Button>
              </div>
            </form>
          </Panel>
        )}
      </Async>
    </>
  );
}

export default function NewAssistancePage() {
  return (
    <Suspense>
      <NewAssistance />
    </Suspense>
  );
}
