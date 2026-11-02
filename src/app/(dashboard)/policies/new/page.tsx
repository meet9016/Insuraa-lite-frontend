/**
 * Add policy (manual entry): the shared policy form (FRD 8.2) without a PDF. Saved through
 * POST /v1/app/policies; the server checks everything again. To start from a policy PDF, use
 * My Policies → Upload Policy (the same form, prefilled).
 */
'use client';

import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, FileText, UploadCloud } from 'lucide-react';
import { PolicyForm } from '../../../../components/policies/PolicyForm';

function NewPolicy() {
  const router = useRouter();
  const params = useSearchParams();
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link href="/policies" className="inline-flex items-center text-xs text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4 mr-1" /> Policies</Link>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center space-x-2"><FileText className="w-6 h-6 text-primary-600" /><span>New policy</span></h1>
        <Link href="/policies/upload" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-700 hover:underline"><UploadCloud className="w-4 h-4" />Fill it from a policy PDF instead</Link>
      </div>
      <PolicyForm initialCustomerId={params.get('customerId') ?? undefined} onSaved={(p) => router.push(`/policies/${p._id}`)} onCancel={() => router.push('/policies')} idPrefix="new" />
    </div>
  );
}

export default function NewPolicyPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading...</div>}>
      <NewPolicy />
    </Suspense>
  );
}
