/**
 * Billing page for the current workspace (GET /v1/app/billing).
 *
 * For companies with access (an expired or suspended company is blocked everywhere and sees
 * /account-paused instead). Shows the status, trial days left or current subscription,
 * usage against limits, and the plans on offer. Online payment isn't built yet, so choosing a
 * plan tells the user to contact Insuraa; the super admin then activates it.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { CreditCard, Check, RefreshCw } from 'lucide-react';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { BillingOverview, hasRole } from '../../../types';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { formatDate } from '../../../lib/utils';

const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(paise / 100);

const STATUS_TEXT: Record<string, { label: string; variant: 'success' | 'info' | 'warning' | 'danger' | 'neutral' }> = {
  ACTIVE_TRIAL: { label: 'Free trial', variant: 'info' },
  TRIAL_EXPIRING: { label: 'Trial ends soon', variant: 'warning' },
  ACTIVE_PAID: { label: 'Active plan', variant: 'success' },
};

export default function BillingPage() {
  const { role, refreshSession } = useAuth();
  const [data, setData] = useState<BillingOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/v1/app/billing');
        setData(res.data.data);
        refreshSession();
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading || !data) {
    return <div className="py-20 text-center text-xs text-slate-400"><RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary-600" />Loading billing...</div>;
  }

  const { tenant, currentSubscription, plans } = data;
  const status = STATUS_TEXT[tenant.lifecycleState] ?? { label: tenant.lifecycleState.replace(/_/g, ' ').toLowerCase(), variant: 'neutral' as const };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5">
          <CreditCard className="w-6 h-6 text-primary-600" />
          <span>Billing</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">Your plan for {tenant.name}.</p>
      </div>

      <Card className="p-5 grid grid-cols-1 sm:grid-cols-4 gap-4 text-sm">
        <div>
          <p className="text-xs text-slate-400">Status</p>
          <div className="mt-1" data-testid="billing-status"><Badge variant={status.variant}>{status.label}</Badge></div>
        </div>
        <div>
          <p className="text-xs text-slate-400">{currentSubscription ? 'Current plan' : 'Trial ends'}</p>
          <p className="font-semibold text-slate-900 mt-1">
            {currentSubscription
              ? `${currentSubscription.planSnapshot.name} · renews ${formatDate(currentSubscription.currentPeriodEnd)}`
              : `${formatDate(tenant.trialEndsAt ?? undefined)}${tenant.trialDaysLeft !== null ? ` (${tenant.trialDaysLeft} days left)` : ''}`}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Users</p>
          <p className="font-semibold text-slate-900 mt-1">{tenant.usage.users} / {tenant.limits.maxUsers ?? '∞'}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Policy credits</p>
          <p className="font-semibold text-slate-900 mt-1">
            {tenant.entitlements?.aiCredits.assigned === null
              ? 'Unlimited'
              : `${(tenant.entitlements?.aiCredits.remaining ?? 0).toLocaleString('en-IN')} left of ${(tenant.entitlements?.aiCredits.assigned ?? 0).toLocaleString('en-IN')}`}
          </p>
        </div>
      </Card>

      {tenant.entitlements?.policies.assigned !== null && tenant.entitlements?.policies && (
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-xs">
          Policies used: <strong>{tenant.entitlements.policies.used} of {tenant.entitlements.policies.assigned}</strong> · Policy credits left:{' '}
          <strong>{tenant.entitlements.aiCredits.remaining ?? 'unlimited'}</strong>. Deleting a policy does not give a slot back.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((p) => (
          <Card key={p._id} className="p-5 flex flex-col">
            <h3 className="text-base font-semibold text-slate-900">{p.name}</h3>
            <p className="text-2xl font-bold text-slate-900 mt-2">
              {rupees(p.priceInPaise)}<span className="text-xs font-medium text-slate-500"> / {p.interval}</span>
            </p>
            <ul className="mt-4 space-y-1.5 text-xs text-slate-600 flex-1">
              <li className="flex items-center gap-1.5 font-semibold text-slate-800"><Check className="w-3.5 h-3.5 text-emerald-600" />{p.limits.policyCredits ? `${p.limits.policyCredits.toLocaleString('en-IN')} policy uploads / ${p.interval}` : 'Unlimited policy uploads'}</li>
              <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-600" />Unlimited customers</li>
              <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-600" />{p.limits.maxUsers ?? 'Unlimited'} users</li>
              <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-600" />Share credits with your agents</li>
              {p.features.map((f) => <li key={f} className="flex items-center gap-1.5 capitalize"><Check className="w-3.5 h-3.5 text-emerald-600" />{f}</li>)}
            </ul>
            {hasRole(role, 'admin') && (
              <button
                type="button"
                onClick={() => setChosen(p.name)}
                className="mt-4 w-full rounded-lg bg-primary-600 px-3 py-2 text-xs font-semibold text-white hover:bg-primary-700"
              >
                Choose {p.name}
              </button>
            )}
          </Card>
        ))}
      </div>

      {chosen && (
        <div className="p-4 rounded-lg bg-primary-50 border border-primary-200 text-primary-900 text-xs" role="status">
          Online payment is coming soon. To switch to <strong>{chosen}</strong>, contact Insuraa support and we&apos;ll activate it for you.
        </div>
      )}
      {!hasRole(role, 'admin') && <p className="text-xs text-slate-500">Only the owner or an admin can change the plan.</p>}
    </div>
  );
}
