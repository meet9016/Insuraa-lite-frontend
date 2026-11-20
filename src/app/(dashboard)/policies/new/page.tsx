/**
 * Add policy (manual entry): the shared policy form (FRD 8.2) without a PDF. Saved through
 * POST /v1/app/policies; the server checks everything again. To start from a policy PDF, use
 * My Policies → Upload Policy (the same form, prefilled). Agents add policies only by uploading
 * the PDF (the server refuses a hand-entered policy from an agent), so they are sent there.
 */
'use client';

import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, FileText, UploadCloud } from 'lucide-react';
import { PolicyForm } from '../../../../components/policies/PolicyForm';
import { useAuth } from '../../../../context/AuthContext';
import { LoadingBlock } from '../../../../components/ui/States';

function NewPolicy() {
  const router = useRouter();
  const params = useSearchParams();
  const { role } = useAuth();
  if (role === 'agent') {
    return (
      <div className="max-w-xl mx-auto ins-card p-6 text-center space-y-3">
        <UploadCloud className="w-8 h-8 text-primary-600 mx-auto" />
        <h1 className="text-lg font-semibold text-slate-900">Add policies by uploading the PDF</h1>
        <p className="text-sm text-slate-500">As an agent you add a policy by uploading its PDF; the details are read for you to check.</p>
        <Link href="/policies/upload" className="inline-flex items-center gap-2 h-10 rounded-full bg-primary-600 px-5 text-[13px] font-semibold text-white hover:bg-primary-700"><UploadCloud className="w-4 h-4" />Upload policy</Link>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <Link href="/policies" className="inline-flex items-center text-xs text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4 mr-1" /> Policies</Link>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><FileText className="w-6 h-6 text-primary-600" />New policy</h1>
        <Link href="/policies/upload" className="inline-flex items-center gap-2 h-10 rounded-full border border-primary-200 bg-primary-50 px-4 text-[13px] font-semibold text-primary-700 hover:bg-primary-100"><UploadCloud className="w-4 h-4" />Have the PDF? Upload it and AI fills this form</Link>
      </div>
      <PolicyForm wide initialCustomerId={params.get('customerId') ?? undefined} onSaved={(p) => router.push(`/policies/${p._id}`)} onCancel={() => router.push('/policies')} idPrefix="new" />
    </div>
  );
}

export default function NewPolicyPage() {
  return (
    <Suspense fallback={<LoadingBlock lines={6} />}>
      <NewPolicy />
    </Suspense>
  );
}
