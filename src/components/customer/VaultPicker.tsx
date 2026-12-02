/**
 * Pick up to `max` documents from the customer's own vault to attach (claim help). Attaching
 * grants the agency access to that version; the backend checks ownership again.
 */
'use client';

import React from 'react';
import Link from 'next/link';
import { FileText } from 'lucide-react';
import { capi, unwrapPage } from '../../lib/customerApi';
import { categoryLabel, VaultDocumentBrief } from '../../lib/customerTypes';
import { useCustomerData } from './kit';
import { LoadingBlock } from '../ui/States';
import { cn } from '../../lib/utils';

export const VaultPicker = ({ value, onChange, max = 10 }: { value: string[]; onChange: (ids: string[]) => void; max?: number }) => {
  const q = useCustomerData(() => unwrapPage<VaultDocumentBrief>(capi.get('/documents', { params: { limit: 100 } })));
  if (q.data === null) return q.error ? <p className="text-[13px] text-rose-600">{q.error}</p> : <LoadingBlock lines={2} />;
  const docs = q.data.items.filter((d) => d.available);
  if (!docs.length) return <p className="text-[13px] text-slate-500">No documents in your vault yet. <Link href="/customer/documents" className="font-semibold text-primary-600">Upload one</Link> first if you want to attach it.</p>;
  return (
    <div className="grid max-h-56 gap-1.5 overflow-y-auto sm:grid-cols-2">
      {docs.map((d) => {
        const on = value.includes(d.id);
        return (
          <label key={d.id} className={cn('flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-[13px]', on ? 'border-primary-500 bg-primary-50/60' : 'border-slate-200 hover:border-slate-300')}>
            <input type="checkbox" checked={on} disabled={!on && value.length >= max} onChange={() => onChange(on ? value.filter((x) => x !== d.id) : [...value, d.id])} className="h-4 w-4 accent-[rgb(var(--c-primary-600))]" />
            <FileText className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-900">{d.name}</span>
              <span className="block text-[12px] text-slate-500">{categoryLabel(d.category)}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
};
