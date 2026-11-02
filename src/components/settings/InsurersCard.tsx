/**
 * Settings → Insurance companies & plans: the company's own list, used by the policy form
 * ("Insurance company" → "Company plan") and for matching names read from policy PDFs.
 * Adding needs policies.create; removing (only unused entries) needs policies.delete. Names that
 * only differ in case, punctuation or words like "Ltd" are refused as duplicates by the backend.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { Building2, Plus, Trash2 } from 'lucide-react';
import { getErrorMessage } from '../../lib/api';
import { addInsurer, addPlan, listInsurers, removeInsurer, removePlan } from '../../lib/insurers';
import { useAuth } from '../../context/AuthContext';
import { InsuranceCompany } from '../../types';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';

export const InsurersCard: React.FC = () => {
  const { can } = useAuth();
  const [list, setList] = useState<InsuranceCompany[]>([]);
  const [name, setName] = useState('');
  const [planNames, setPlanNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const load = () => listInsurers().then(setList, (err) => setError(getErrorMessage(err, 'Could not load the insurance companies.')));
  useEffect(() => {
    void load();
  }, []);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'That did not work.'));
    }
  };

  if (!can('policies.read')) return null;
  return (
    <Card className="md:col-span-2">
      <CardHeader>
        <CardTitle className="text-base flex items-center space-x-2">
          <Building2 className="w-4 h-4 text-primary-600" />
          <span>Insurance companies & plans</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        <p className="text-xs text-slate-500">Your list of insurance companies and their plans. The policy form selects from it, and names read from policy PDFs are matched against it. A company or plan read from a PDF that is not here yet is added when you save that policy.</p>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        {can('policies.create') && (
          <div className="flex gap-2">
            <input aria-label="Insurance company name" placeholder="Insurance company name" className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm" value={name} onChange={(e) => setName(e.target.value)} />
            <Button size="sm" disabled={name.trim().length < 2} onClick={() => act(async () => { await addInsurer(name.trim()); setName(''); })}><Plus className="w-4 h-4 mr-1" />Add company</Button>
          </div>
        )}
        {list.length === 0 ? (
          <p className="text-sm text-slate-500">No insurance companies yet.</p>
        ) : (
          <ul className="divide-y divide-slate-900/[0.06]">
            {list.map((c) => (
              <li key={c.id} className="py-3 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-900">{c.name}</span>
                  {can('policies.delete') && <button type="button" aria-label={`Remove ${c.name}`} className="text-slate-400 hover:text-rose-600" onClick={() => confirm(`Remove ${c.name} and its plans?`) && act(() => removeInsurer(c.id))}><Trash2 className="w-4 h-4" /></button>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {c.plans.map((p) => (
                    <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                      {p.name}
                      {can('policies.delete') && <button type="button" aria-label={`Remove plan ${p.name}`} className="text-slate-400 hover:text-rose-600" onClick={() => act(() => removePlan(c.id, p.id))}>×</button>}
                    </span>
                  ))}
                  {c.plans.length === 0 && <span className="text-xs text-slate-400">No plans yet</span>}
                </div>
                {can('policies.create') && (
                  <div className="flex gap-2">
                    <input aria-label={`New plan for ${c.name}`} placeholder={`New plan for ${c.name}`} className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs" value={planNames[c.id] ?? ''} onChange={(e) => setPlanNames({ ...planNames, [c.id]: e.target.value })} />
                    <Button size="sm" variant="outline" disabled={(planNames[c.id] ?? '').trim().length < 2} onClick={() => act(async () => { await addPlan(c.id, planNames[c.id].trim()); setPlanNames({ ...planNames, [c.id]: '' }); })}>Add plan</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
