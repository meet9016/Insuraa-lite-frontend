/**
 * Billing page for the current workspace (GET /v1/app/billing).
 *
 * For companies with access (an expired or suspended company is blocked everywhere and sees
 * /account-paused instead). Shows the status, trial days left or current subscription,
 * usage against limits, and the plans on offer. Clicking a plan redirects directly to the
 * Razorpay order endpoint (minipay.insuraa.in/api/razorpay/create-order?amount=...) and returns here.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CreditCard, Check, RefreshCw, CheckCircle2, AlertCircle, X, ExternalLink, History, Sparkles, Plus, Minus, FilePlus2 } from 'lucide-react';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import {
  BillingHistory,
  BillingOverview,
  Plan,
  RazorpayPlanPayment,
  hasRole,
} from '../../../types';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { formatDate } from '../../../lib/utils';

const PAYMENT_PORTAL_URL =
  process.env.NEXT_PUBLIC_PAYMENT_URL || 'https://minipay.insuraa.in/api/razorpay/create-order';

const getPaymentApiOrigin = () => {
  try {
    return new URL(PAYMENT_PORTAL_URL).origin;
  } catch {
    return 'https://minipay.insuraa.in';
  }
};

const EXTRA_CREDIT_PRICE_PAISE = 150; // ₹1.50 per additional policy credit / AI credit limit
const CREDIT_PRESETS = [50, 100, 250, 500, 1000] as const;
const MAX_CREDIT_PURCHASE = 50000;

const parseAddonQty = (raw: string) => {
  const trimmed = raw.trim();
  if (trimmed === '') return 0;
  if (!/^\d+$/.test(trimmed)) return -1;
  const n = Number(trimmed);
  return Number.isInteger(n) && n >= 0 && n <= MAX_CREDIT_PURCHASE ? n : -1;
};

const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);

const formatInterval = (interval?: string) => {
  if (!interval) return '';
  if (interval === 'year') return 'Yearly';
  if (interval === 'month') return 'Monthly';
  if (interval === 'addon') return 'One-time add-on';
  return interval;
};

const STATUS_TEXT: Record<string, { label: string; variant: 'success' | 'info' | 'warning' | 'danger' | 'neutral' }> = {
  ACTIVE_TRIAL: { label: 'Free trial', variant: 'info' },
  TRIAL_EXPIRING: { label: 'Trial ends soon', variant: 'warning' },
  ACTIVE_PAID: { label: 'Active plan', variant: 'success' },
};

const PURCHASE_STATUS_BADGE: Record<
  string,
  { label: string; variant: 'success' | 'info' | 'warning' | 'danger' | 'neutral' }
> = {
  active: { label: 'Active', variant: 'success' },
  paid: { label: 'Paid', variant: 'success' },
  captured: { label: 'Paid', variant: 'success' },
  authorized: { label: 'Authorized', variant: 'info' },
  pending: { label: 'Pending', variant: 'warning' },
  past_due: { label: 'Past due', variant: 'warning' },
  refunded: { label: 'Refunded', variant: 'warning' },
  failed: { label: 'Failed', variant: 'danger' },
  cancelled: { label: 'Cancelled', variant: 'neutral' },
  expired: { label: 'Expired', variant: 'neutral' },
};

interface PaymentReturnNotice {
  status: 'success' | 'failed' | 'cancelled';
  paymentId?: string;
  orderId?: string;
  amountPaise?: number;
  planName?: string;
  reason?: string;
}

interface PurchasedPlanRow {
  key: string;
  planName: string;
  interval?: string;
  amountInPaise: number;
  status: string;
  methodLabel: string;
  referenceId?: string;
  orderId?: string;
  dateIso: string;
  periodEndIso?: string;
  sourceLabel: string;
}

export default function BillingPage() {
  const { user, role, refreshSession } = useAuth();
  const [data, setData] = useState<BillingOverview | null>(null);
  const [history, setHistory] = useState<BillingHistory>({ subscriptions: [], payments: [] });
  const [razorpayPayments, setRazorpayPayments] = useState<RazorpayPlanPayment[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [redirectingPlanId, setRedirectingPlanId] = useState<string | null>(null);
  const [policyAddonQty, setPolicyAddonQty] = useState<string>('100');
  const [aiLimitAddonQty, setAiLimitAddonQty] = useState<string>('100');
  const [notice, setNotice] = useState<PaymentReturnNotice | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const loadHistory = useCallback(async (tenantId: string) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const paymentOrigin = getPaymentApiOrigin();
      const [dbHistoryRes, rzpRes] = await Promise.allSettled([
        api.get('/v1/app/billing/history'),
        fetch(
          `${paymentOrigin}/api/razorpay/public/tenant-payments?tenantId=${encodeURIComponent(tenantId)}`
        ).then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        }),
      ]);

      if (dbHistoryRes.status === 'fulfilled') {
        const payload = dbHistoryRes.value.data?.data;
        setHistory({
          subscriptions: Array.isArray(payload?.subscriptions) ? payload.subscriptions : [],
          payments: Array.isArray(payload?.payments) ? payload.payments : [],
        });
      }

      if (rzpRes.status === 'fulfilled' && Array.isArray(rzpRes.value?.items)) {
        setRazorpayPayments(rzpRes.value.items);
      }

      if (dbHistoryRes.status === 'rejected' && rzpRes.status === 'rejected') {
        setHistoryError('Unable to load purchased plans right now.');
      }
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const rawStatus = params.get('paymentStatus');
      if (rawStatus === 'success' || rawStatus === 'failed' || rawStatus === 'cancelled') {
        const rawAmountPaise = params.get('amountPaise');
        const parsedAmount = rawAmountPaise ? Number(rawAmountPaise) : NaN;
        setNotice({
          status: rawStatus,
          paymentId: params.get('paymentId') || undefined,
          orderId: params.get('orderId') || undefined,
          amountPaise: Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined,
          planName: params.get('planName') || undefined,
          reason: params.get('reason') || undefined,
        });
        window.history.replaceState({}, '', window.location.pathname);
      }
    }

    (async () => {
      try {
        const res = await api.get('/v1/app/billing');
        const overview: BillingOverview = res.data.data;
        setData(overview);
        refreshSession();
        if (overview?.tenant?.id) {
          await loadHistory(overview.tenant.id);
        }
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const purchasedPlans = useMemo<PurchasedPlanRow[]>(() => {
    const rows: PurchasedPlanRow[] = [];
    const seenPaymentIds = new Set<string>();
    const paymentBySubscriptionId = new Map<string, { gatewayPaymentId?: string; gatewayOrderId?: string }>();

    for (const pay of history.payments) {
      if (pay.gatewayPaymentId) seenPaymentIds.add(pay.gatewayPaymentId);
      if (pay.subscriptionId && !paymentBySubscriptionId.has(pay.subscriptionId)) {
        paymentBySubscriptionId.set(pay.subscriptionId, {
          gatewayPaymentId: pay.gatewayPaymentId,
          gatewayOrderId: pay.gatewayOrderId,
        });
      }
    }

    // 1. Subscriptions activated in the platform DB (manual / webhook / super admin)
    for (const sub of history.subscriptions) {
      const linkedPayment = paymentBySubscriptionId.get(sub._id);
      rows.push({
        key: `sub-${sub._id}`,
        planName: sub.planSnapshot?.name || 'Plan',
        interval: sub.planSnapshot?.interval,
        amountInPaise: sub.planSnapshot?.priceInPaise ?? 0,
        status: sub.status,
        methodLabel: sub.gateway === 'razorpay' ? 'Razorpay' : sub.gateway === 'stripe' ? 'Stripe' : 'Manual',
        referenceId: linkedPayment?.gatewayPaymentId || sub.gatewaySubscriptionId,
        orderId: linkedPayment?.gatewayOrderId,
        dateIso: sub.currentPeriodStart || sub.createdAt,
        periodEndIso: sub.currentPeriodEnd,
        sourceLabel: 'Subscription',
      });
    }

    // 2. Payments recorded in the platform DB without a linked subscription row
    const subscriptionIds = new Set(history.subscriptions.map((s) => s._id));
    for (const pay of history.payments) {
      if (pay.subscriptionId && subscriptionIds.has(pay.subscriptionId)) continue;
      rows.push({
        key: `pay-${pay._id}`,
        planName: pay.note || 'Plan payment',
        amountInPaise: pay.amountInPaise ?? 0,
        status: pay.status,
        methodLabel: pay.gateway === 'razorpay' ? 'Razorpay' : pay.gateway === 'stripe' ? 'Stripe' : 'Manual',
        referenceId: pay.gatewayPaymentId,
        orderId: pay.gatewayOrderId,
        dateIso: pay.paidAt || pay.createdAt,
        sourceLabel: 'Payment',
      });
    }

    // 3. Razorpay payments fetched from minipay backend for this workspace (not already in DB)
    for (const rp of razorpayPayments) {
      if (seenPaymentIds.has(rp.id)) continue;
      rows.push({
        key: `rzp-${rp.id}`,
        planName: rp.planName || rp.description || 'Insuraa Plan',
        interval: rp.interval || undefined,
        amountInPaise: rp.amount ?? 0,
        status: rp.status,
        methodLabel: rp.method && rp.method !== 'N/A' ? `Razorpay · ${rp.method}` : 'Razorpay',
        referenceId: rp.id,
        orderId: rp.orderId,
        dateIso: new Date((rp.createdAt || 0) * 1000).toISOString(),
        sourceLabel: 'Razorpay',
      });
    }

    return rows.sort((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());
  }, [history, razorpayPayments]);

  useEffect(() => {
    const resetRedirect = () => setRedirectingPlanId(null);
    window.addEventListener('pageshow', resetRedirect);
    return () => window.removeEventListener('pageshow', resetRedirect);
  }, []);

  const getPlanKey = (plan: Plan, index: number) =>
    String(plan._id || (plan as Plan & { id?: string }).id || plan.code || `${plan.name}-${plan.interval}-${index}`);

  const handleChoosePlan = (plan: Plan, planKey: string) => {
    if (!data || redirectingPlanId !== null) return;
    setInfoMessage(null);

    if (plan.priceInPaise <= 0) {
      setInfoMessage(`To switch to ${plan.name}, please contact Insuraa support.`);
      return;
    }

    setRedirectingPlanId(planKey);

    const checkoutUrl = new URL(PAYMENT_PORTAL_URL);
    checkoutUrl.searchParams.set('amount', String(plan.priceInPaise / 100));
    checkoutUrl.searchParams.set('currency', 'INR');
    checkoutUrl.searchParams.set('planId', plan._id || plan.code || planKey);
    checkoutUrl.searchParams.set('planName', plan.name);
    checkoutUrl.searchParams.set('interval', plan.interval);
    checkoutUrl.searchParams.set('tenantId', data.tenant.id);
    checkoutUrl.searchParams.set('tenantName', data.tenant.name);
    checkoutUrl.searchParams.set('description', `${plan.name} plan (${plan.interval}) - ${data.tenant.name}`);
    if (user?.name) checkoutUrl.searchParams.set('name', user.name);
    if (user?.email) checkoutUrl.searchParams.set('email', user.email);
    if (user?.phone) checkoutUrl.searchParams.set('phone', user.phone);
    checkoutUrl.searchParams.set('returnUrl', `${window.location.origin}/billing`);

    window.location.assign(checkoutUrl.toString());
  };

  const parsedPolicyQty = parseAddonQty(policyAddonQty);
  const parsedAiLimitQty = parseAddonQty(aiLimitAddonQty);
  const hasInvalidAddonQty = parsedPolicyQty < 0 || parsedAiLimitQty < 0;
  const policyQty = parsedPolicyQty > 0 ? parsedPolicyQty : 0;
  const aiLimitQty = parsedAiLimitQty > 0 ? parsedAiLimitQty : 0;
  const policySubtotalPaise = policyQty * EXTRA_CREDIT_PRICE_PAISE;
  const aiLimitSubtotalPaise = aiLimitQty * EXTRA_CREDIT_PRICE_PAISE;
  const addonTotalPaise = policySubtotalPaise + aiLimitSubtotalPaise;
  const isBuyingBoth = policyQty > 0 && aiLimitQty > 0;
  const canBuyAddons = !hasInvalidAddonQty && (policyQty > 0 || aiLimitQty > 0);

  const handleBuyAddons = () => {
    if (!data || !canBuyAddons || redirectingPlanId !== null) return;
    setInfoMessage(null);
    setRedirectingPlanId('addon_checkout');

    const policyLabel = policyQty.toLocaleString('en-IN');
    const aiLabel = aiLimitQty.toLocaleString('en-IN');

    let planId = 'addon_bundle';
    let planName = `Policy Credits (${policyLabel}) + AI Limit (${aiLabel})`;
    let description = `${policyLabel} extra policy ${policyQty === 1 ? 'credit' : 'credits'} + ${aiLabel} AI credit limit @ ₹1.50 each - ${data.tenant.name}`;

    if (policyQty > 0 && aiLimitQty === 0) {
      planId = 'addon_policy_credits';
      planName = `Extra Policy Credits (${policyLabel})`;
      description = `${policyLabel} extra policy ${policyQty === 1 ? 'credit' : 'credits'} @ ₹1.50/policy - ${data.tenant.name}`;
    } else if (aiLimitQty > 0 && policyQty === 0) {
      planId = 'addon_ai_credit_limit';
      planName = `AI Credit Limit (${aiLabel})`;
      description = `${aiLabel} extra AI credit limit @ ₹1.50/credit - ${data.tenant.name}`;
    }

    const checkoutUrl = new URL(PAYMENT_PORTAL_URL);
    checkoutUrl.searchParams.set('amount', (addonTotalPaise / 100).toFixed(2));
    checkoutUrl.searchParams.set('currency', 'INR');
    checkoutUrl.searchParams.set('planId', planId);
    checkoutUrl.searchParams.set('planName', planName);
    checkoutUrl.searchParams.set('interval', 'addon');
    checkoutUrl.searchParams.set('tenantId', data.tenant.id);
    checkoutUrl.searchParams.set('tenantName', data.tenant.name);
    checkoutUrl.searchParams.set('description', description);
    if (user?.name) checkoutUrl.searchParams.set('name', user.name);
    if (user?.email) checkoutUrl.searchParams.set('email', user.email);
    if (user?.phone) checkoutUrl.searchParams.set('phone', user.phone);
    checkoutUrl.searchParams.set('returnUrl', `${window.location.origin}/billing`);

    window.location.assign(checkoutUrl.toString());
  };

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

      {notice && (
        <div
          role={notice.status === 'failed' ? 'alert' : 'status'}
          className={`p-4 rounded-lg border text-xs flex items-start justify-between gap-3 ${
            notice.status === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : notice.status === 'failed'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {notice.status === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
            ) : (
              <AlertCircle className={`w-4 h-4 mt-0.5 shrink-0 ${notice.status === 'failed' ? 'text-rose-600' : 'text-amber-600'}`} />
            )}
            <div className="space-y-1">
              {notice.status === 'success' && (
                <>
                  <p className="font-semibold">
                    Payment verified{notice.planName ? ` for ${notice.planName}` : ''}{notice.amountPaise ? ` (${rupees(notice.amountPaise)})` : ''}.
                  </p>
                  <p className="text-[11px] opacity-90">
                    {notice.paymentId ? <>Payment ID: <span className="font-mono">{notice.paymentId}</span></> : null}
                    {notice.paymentId && notice.orderId ? ' · ' : null}
                    {notice.orderId ? <>Order ID: <span className="font-mono">{notice.orderId}</span></> : null}
                  </p>
                </>
              )}
              {notice.status === 'failed' && (
                <>
                  <p className="font-semibold">Payment failed{notice.planName ? ` for ${notice.planName}` : ''}.</p>
                  <p className="text-[11px] opacity-90">
                    {notice.reason || 'Please try again.'}
                    {notice.paymentId ? <> · Payment ID: <span className="font-mono">{notice.paymentId}</span></> : null}
                  </p>
                </>
              )}
              {notice.status === 'cancelled' && (
                <p className="font-semibold">
                  Payment was cancelled{notice.planName ? ` for ${notice.planName}` : ''}. You can retry anytime below.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 rounded hover:bg-black/5 shrink-0"
            aria-label="Dismiss payment notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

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
        {plans.map((p, index) => {
          const planKey = getPlanKey(p, index);
          const isRedirecting = redirectingPlanId === planKey;
          return (
            <Card key={planKey} className="p-5 flex flex-col">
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
                  disabled={isRedirecting}
                  onClick={() => handleChoosePlan(p, planKey)}
                  className="mt-4 w-full rounded-lg bg-primary-600 px-3 py-2 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
                >
                  <span>{isRedirecting ? 'Redirecting to payment...' : `Pay & Choose ${p.name}`}</span>
                  {!isRedirecting && <ExternalLink className="w-3.5 h-3.5" />}
                </button>
              )}
            </Card>
          );
        })}
      </div>

      {infoMessage && (
        <div className="p-4 rounded-lg bg-primary-50 border border-primary-200 text-primary-900 text-xs" role="status">
          {infoMessage}
        </div>
      )}
      {!hasRole(role, 'admin') && <p className="text-xs text-slate-500">Only the owner or an admin can change the plan.</p>}

      {/* Combined Add-ons Section (₹1.50 each): Buy Policy Credits, AI Credit Limit, or both together */}
      <Card className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Buy Add-ons (Policy &amp; AI Credit Limit)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Purchase <strong className="text-slate-700">Extra Policy Credits</strong>,{' '}
              <strong className="text-slate-700">AI Credit Limit</strong>, or <strong className="text-slate-700">both together</strong> in a single Razorpay payment at ₹1.50 per unit. Set either one to 0 to skip it.
            </p>
          </div>
          <Badge variant="info">₹1.50 / unit</Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {([
            {
              id: 'policy_addon',
              title: 'Extra Policy Credits',
              badgeLabel: '₹1.50 / policy',
              description: 'Add extra policy limit / upload slots to your current plan.',
              unitPlural: 'policies',
              icon: 'policy' as const,
              value: policyAddonQty,
              parsed: parsedPolicyQty,
              qty: policyQty,
              subtotalPaise: policySubtotalPaise,
              setValue: setPolicyAddonQty,
              alreadyUnlimited: tenant.entitlements?.policies?.assigned === null,
              unlimitedNote: 'Your current plan already includes unlimited policies.',
            },
            {
              id: 'ai_limit_addon',
              title: 'AI Credit Limit',
              badgeLabel: '₹1.50 / credit',
              description: 'Increase your AI policy reading credit limit anytime.',
              unitPlural: 'credits',
              icon: 'ai' as const,
              value: aiLimitAddonQty,
              parsed: parsedAiLimitQty,
              qty: aiLimitQty,
              subtotalPaise: aiLimitSubtotalPaise,
              setValue: setAiLimitAddonQty,
              alreadyUnlimited: tenant.entitlements?.aiCredits?.assigned === null,
              unlimitedNote: 'Your current plan already includes unlimited AI credits.',
            },
          ]).map((item) => {
            const adjust = (delta: number) => {
              const base = item.parsed >= 0 ? item.parsed : 0;
              const next = Math.min(MAX_CREDIT_PURCHASE, Math.max(0, base + delta));
              item.setValue(String(next));
            };

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 space-y-3 transition-colors ${
                  item.qty > 0
                    ? 'bg-primary-50/30 border-primary-200'
                    : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {item.icon === 'policy' ? (
                      <FilePlus2 className="w-4 h-4 text-primary-600 shrink-0" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-primary-600 shrink-0" />
                    )}
                    <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                  </div>
                  <Badge variant={item.qty > 0 ? 'success' : 'neutral'}>
                    {item.qty > 0 ? item.badgeLabel : 'Skipped'}
                  </Badge>
                </div>

                <p className="text-xs text-slate-500">{item.description}</p>

                {item.alreadyUnlimited && (
                  <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1 inline-block">
                    {item.unlimitedNote}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  {[0, ...CREDIT_PRESETS].map((preset) => {
                    const active = item.parsed === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => item.setValue(String(preset))}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-primary-600 border-primary-600 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-primary-300 hover:bg-primary-50/60'
                        }`}
                      >
                        {preset === 0 ? '0' : `+${preset.toLocaleString('en-IN')}`}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-3">
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => adjust(-10)}
                      aria-label={`Decrease ${item.title} by 10`}
                      className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 active:bg-slate-100"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      id={`${item.id}-qty`}
                      aria-label={`${item.title} quantity (${item.unitPlural})`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={MAX_CREDIT_PURCHASE}
                      step={1}
                      value={item.value}
                      onChange={(e) => item.setValue(e.target.value)}
                      className="w-20 h-8 text-center text-xs font-semibold text-slate-900 border-x border-slate-200 focus:outline-none tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => adjust(10)}
                      aria-label={`Increase ${item.title} by 10`}
                      className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 active:bg-slate-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">
                      {item.parsed < 0
                        ? 'Invalid'
                        : item.qty > 0
                          ? `${item.qty.toLocaleString('en-IN')} × ₹1.50`
                          : 'Not included'}
                    </p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      {item.parsed < 0 ? '—' : rupees(item.subtotalPaise)}
                    </p>
                  </div>
                </div>

                {item.parsed < 0 && (
                  <p className="text-[11px] text-rose-600">
                    Enter a whole number between 0 and {MAX_CREDIT_PURCHASE.toLocaleString('en-IN')}.
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Combined Summary & Single Checkout CTA */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 text-xs text-slate-600">
            {policyQty > 0 && (
              <p>
                Extra Policy Credits:{' '}
                <strong className="text-slate-900 tabular-nums">
                  {policyQty.toLocaleString('en-IN')} × ₹1.50 = {rupees(policySubtotalPaise)}
                </strong>
              </p>
            )}
            {aiLimitQty > 0 && (
              <p>
                AI Credit Limit:{' '}
                <strong className="text-slate-900 tabular-nums">
                  {aiLimitQty.toLocaleString('en-IN')} × ₹1.50 = {rupees(aiLimitSubtotalPaise)}
                </strong>
              </p>
            )}
            {!canBuyAddons && (
              <p className="text-slate-500">
                {hasInvalidAddonQty
                  ? `Enter valid whole numbers between 0 and ${MAX_CREDIT_PURCHASE.toLocaleString('en-IN')}.`
                  : 'Select at least 1 policy credit or AI credit limit to continue.'}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 shrink-0">
            <div className="text-left sm:text-right">
              <p className="text-[11px] font-medium text-slate-500">Combined Total</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums leading-tight">
                {canBuyAddons ? rupees(addonTotalPaise) : '₹0'}
              </p>
            </div>

            {hasRole(role, 'admin') ? (
              <button
                type="button"
                disabled={!canBuyAddons || redirectingPlanId === 'addon_checkout'}
                onClick={handleBuyAddons}
                className="rounded-lg bg-primary-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <span>
                  {redirectingPlanId === 'addon_checkout'
                    ? 'Redirecting to payment...'
                    : !canBuyAddons
                      ? 'Buy Add-ons'
                      : isBuyingBoth
                        ? `Buy Both Add-ons — ${rupees(addonTotalPaise)}`
                        : policyQty > 0
                          ? `Buy ${policyQty.toLocaleString('en-IN')} ${policyQty === 1 ? 'Policy' : 'Policies'} — ${rupees(addonTotalPaise)}`
                          : `Buy ${aiLimitQty.toLocaleString('en-IN')} AI ${aiLimitQty === 1 ? 'Credit' : 'Credits'} — ${rupees(addonTotalPaise)}`}
                </span>
                {redirectingPlanId !== 'addon_checkout' && <ExternalLink className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <p className="text-[11px] text-slate-500">
                Only the owner or an admin can buy add-ons.
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-primary-600" />
            <h2 className="text-base font-semibold text-slate-900">Purchased Plans</h2>
            <Badge variant="neutral">{purchasedPlans.length}</Badge>
          </div>
          <button
            type="button"
            onClick={() => loadHistory(tenant.id)}
            disabled={historyLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {historyError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            {historyError}
          </div>
        )}

        {historyLoading && purchasedPlans.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2 text-primary-600" />
            Loading purchased plans...
          </div>
        ) : purchasedPlans.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 rounded-lg border border-dashed border-slate-200 bg-slate-50">
            No plans purchased yet. Choose a plan above to get started.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment / Method</th>
                  <th className="px-4 py-3">Date / Period</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchasedPlans.map((row) => {
                  const statusMeta = PURCHASE_STATUS_BADGE[row.status.toLowerCase()] ?? {
                    label: row.status.replace(/_/g, ' '),
                    variant: 'neutral' as const,
                  };
                  return (
                    <tr key={row.key} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{row.planName}</div>
                        {row.interval && (
                          <div className="text-[11px] text-slate-500">
                            {formatInterval(row.interval)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                        {rupees(row.amountInPaise)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-700 capitalize">{row.methodLabel}</div>
                        {row.referenceId && (
                          <div className="font-mono text-[11px] text-slate-500">{row.referenceId}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        <div>{formatDate(row.dateIso)}</div>
                        {row.periodEndIso && (
                          <div className="text-[11px] text-slate-400">
                            to {formatDate(row.periodEndIso)}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
