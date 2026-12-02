/**
 * Policy 360 (GET /v1/app/policies/:id and /v1/app/renewals/policies/:id).
 *
 * Header with the policyholder, group, agent, policy and renewal status and the actions; key figures
 * that fit the policy type; then tabs (in the address, ?tab=):
 *   Overview       highlights, cover, renewal, customer, agent, recent activity
 *   Policy details the fields of this insurance type only (Motor: vehicle; Life: term, maturity; ...)
 *   Premium        premium split, payment terms, receipts and what is outstanding, instalments
 *   Renewals       the current cycle, earlier cycles, every stage change
 *   Documents, Notes & activity, History (what each edit changed, by whom)
 * Actions by permission: edit, activate (a draft; the only status change a user makes, Expired follows
 * the end date), update renewal, note, follow-up, upload, assign agent, group, commission, delete
 * (draft). Older Lapsed / Cancelled policies keep that status.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CalendarClock, Car, CheckCircle2, Copy, FileText, Gift, History, Info, Layers, MessageSquarePlus, MessageSquareText, Pencil, RefreshCw, ShieldCheck, Trash2, Upload, User, UserCheck, Users, Wallet } from 'lucide-react';
import { openPolicyDocument } from '../../../../lib/insurers';
import api, { getErrorMessage } from '../../../../lib/api';
import { useAuth } from '../../../../context/AuthContext';
import { Policy } from '../../../../types';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { StatusBadge } from '../../../../components/ui/Badge';
import { cn, formatCurrency, formatDate } from '../../../../lib/utils';
import { fromPaise } from '../../../../lib/validation';
import { agentLabel, indiaDateTime } from '../../../../lib/workflow';
import { PolicyRenewal } from '../../../../lib/crm';
import { ActionMenu } from '../../../../components/ui/ActionMenu';
import { TabItem, TabPanel, Tabs, useTab } from '../../../../components/ui/Tabs';
import { EmptyState } from '../../../../components/ui/States';
import { CodeChip, Detail, Figures, GroupChip, LinkButton, Muted, Section, StageBadge } from '../../../../components/crm/parts';
import { Timeline } from '../../../../components/crm/Timeline';
import { FilesPanel, UploadFileModal } from '../../../../components/crm/FilesPanel';
import { NoteModal } from '../../../../components/crm/NoteModal';
import { StageModal } from '../../../../components/crm/StageModal';
import { PremiumPanel } from '../../../../components/crm/PremiumPanel';
import { RenewalTab } from '../../../../components/crm/RenewalTab';
import { AssignAgentModal } from '../../../../components/policies/actions/AssignAgentModal';
import { AssignFamilyGroupModal } from '../../../../components/policies/actions/AssignFamilyGroupModal';
import { FollowUpModal } from '../../../../components/policies/actions/FollowUpModal';
import { CommissionModal } from '../../../../components/policies/actions/CommissionModal';
import { useConfirm } from '../../../../components/ui/ConfirmDialog';
import { useToast } from '../../../../components/ui/Toast';


const DAY = 86_400_000;
const utcDay = (d: string | Date) => {
  const x = new Date(d);
  return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());
};
const todayUtc = () => {
  const n = new Date();
  return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
};
/** ₹10L, ₹1.5Cr, ₹35,116 (rupees). */
const compactInr = (rupees: number) => {
  if (rupees >= 1e7) return `₹${+(rupees / 1e7).toFixed(2)}Cr`;
  if (rupees >= 1e5) return `₹${+(rupees / 1e5).toFixed(2)}L`;
  return `₹${Math.round(rupees).toLocaleString('en-IN')}`;
};
const inr = (paise?: number | null) => (paise === null || paise === undefined ? null : formatCurrency(fromPaise(paise)));
const ageOn = (dob?: string | null) => {
  if (!dob) return null;
  const d = new Date(dob);
  const n = new Date();
  return n.getFullYear() - d.getUTCFullYear() - (n.getMonth() < d.getUTCMonth() || (n.getMonth() === d.getUTCMonth() && n.getDate() < d.getUTCDate()) ? 1 : 0);
};
const initials = (name: string) =>
  name
    .replace(/^(mr|mrs|ms|miss|dr|shri|smt)\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
const humanize = (k: string) => k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const SUB_PRODUCT: Record<string, string> = { Single: 'Individual', Floater: 'Family Floater', Group: 'Group' };
/** Details shown in their own cards (the rest go to "Other details"). */
const SHOWN_DETAILS = new Set([
  'health_cover_type', 'motor_cover_type', 'policy_type', 'previous_insurer', 'previous_policy_number', 'insured_person_name', 'maturity_date',
  'registration_number', 'make_model_variant', 'mfy_year_of_manufacture', 'fuel_type', 'cubic_capacity', 'gross_vehicle_weight', 'seating_capacity',
  'engine_number', 'chasis_no', 'vehicle_value_idv', 'ncb_percent', 'class_of_vehicle', 'vehicle_type',
]);

const CardTitle = ({ icon: Icon, title, right }: { icon: React.ElementType; title: string; right?: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-3 mb-4">
    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-2"><Icon className="w-4 h-4 text-primary-600" />{title}</p>
    {right && <span className="text-xs text-slate-500">{right}</span>}
  </div>
);
const Item = ({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) => (
  <div className="min-w-0">
    <p className="text-[12px] uppercase tracking-wider text-slate-400">{label}</p>
    <p className={cn('text-sm text-slate-900 break-words', mono && 'font-mono')}>{value === null || value === undefined || value === '' ? <span className="text-slate-400">—</span> : value}</p>
  </div>
);
const Tile = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2">
    <p className="text-[12px] uppercase tracking-wider text-slate-400">{label}</p>
    <p className="text-sm font-semibold text-slate-900">{value ?? '—'}</p>
  </div>
);

type TabKey = 'overview' | 'details' | 'premium' | 'renewals' | 'documents' | 'activity' | 'history';
const FREQUENCY: Record<string, string> = { Monthly: 'Monthly', Quarterly: 'Quarterly', HalfYearly: 'Half-yearly', Yearly: 'Yearly', Single: 'Single' };

export default function PolicyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const justSaved = useSearchParams().get('saved') === '1';
  const { can } = useAuth();
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dialog, setDialog] = useState<'agent' | 'family' | 'followup' | 'commission' | 'note' | 'stage' | 'upload' | null>(null);
  const [renewal, setRenewal] = useState<PolicyRenewal | null>(null);
  const [renewalError, setRenewalError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  const load = useCallback(async () => {
    try {
      setPolicy((await api.get(`/v1/app/policies/${id}`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Policy not found.'));
      return;
    }
    try {
      setRenewal((await api.get(`/v1/app/renewals/policies/${id}`)).data.data);
      setRenewalError(null);
    } catch (err) {
      setRenewalError(getErrorMessage(err, 'The renewal could not be loaded.'));
    }
  }, [id]);
  /** Something changed: the figures and every open list reload. */
  const changed = useCallback(() => {
    load();
    setRefresh((n) => n + 1);
  }, [load]);
  const canActivity = can('customers.read');
  const tabs = useMemo<TabItem<TabKey>[]>(
    () => [
      { key: 'overview', label: 'Overview' },
      { key: 'details', label: 'Policy details' },
      { key: 'premium', label: 'Premium' },
      { key: 'renewals', label: 'Renewals' },
      { key: 'documents', label: 'Documents' },
      ...(canActivity ? [{ key: 'activity' as const, label: 'Notes & activity' }] : []),
      { key: 'history', label: 'History' },
    ],
    [canActivity]
  );
  const [tab, setTab] = useTab<TabKey>(tabs, 'overview');

  useEffect(() => {
    load();
  }, [load]);

  const activate = async () => {
    if (!(await confirm({ title: 'Activate this policy?', message: 'It becomes an active policy in reports and renewals. Insuraa first checks that its details are complete.', confirmLabel: 'Activate', tone: 'primary' }))) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`/v1/app/policies/${id}/status`, { status: 'Active' });
      changed();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not change the status.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this draft policy?',
      message: 'The draft and its uploaded details are removed. This cannot be undone.',
      confirmLabel: 'Delete draft',
      action: () => api.delete(`/v1/app/policies/${id}`),
    });
    if (ok) {
      toast.success('Draft policy deleted.');
      router.push('/policies');
    }
  };

  if (!policy) return <div className="text-sm text-slate-500">{error ?? 'Loading policy...'}</div>;

  const d = policy.details ?? {};
  const persons = policy.insuredPersons ?? [];
  const addons = policy.addons ?? [];
  const isMotor = policy.type === 'Motor';
  const subProduct = policy.type === 'Health' ? SUB_PRODUCT[String(d.health_cover_type ?? '')] : isMotor ? (d.motor_cover_type as string | undefined) : undefined;
  const customerName = policy.customer?.name ?? '—';
  const phone = policy.customer?.phone ?? '';
  const maskedPhone = /[x*]/i.test(phone);

  // Cover: days left / ended, share of the term used.
  const start = utcDay(policy.startDate);
  const end = utcDay(policy.endDate);
  const today = todayUtc();
  const daysLeft = Math.round((end - today) / DAY);
  const used = Math.min(100, Math.max(0, Math.round(((today - start) / Math.max(DAY, end - start + DAY)) * 100)));
  const cancelled = policy.status === 'Cancelled';
  const coverText = cancelled ? 'Cancelled' : daysLeft < 0 ? `Ended ${-daysLeft} day${daysLeft === -1 ? '' : 's'} ago` : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`;
  const coverTone = cancelled ? 'slate' : daysLeft < 0 ? 'rose' : daysLeft <= 30 ? 'amber' : 'emerald';

  // Premium split: gross = net (plan premium + add-ons) + GST + stamp duty.
  const gross = policy.premiumPaise;
  const net = policy.netPremiumPaise ?? (isMotor && policy.odPremiumPaise !== null && policy.odPremiumPaise !== undefined && policy.tpPremiumPaise !== null && policy.tpPremiumPaise !== undefined ? policy.odPremiumPaise + policy.tpPremiumPaise : null);
  const addonPaise = policy.addonPremiumPaise ?? null;
  const basePaise = policy.basePremiumPaise ?? (net !== null && addonPaise !== null ? net - addonPaise : null);
  const stamp = policy.stampDutyPaise ?? 0;
  const taxes = policy.gstPaise ?? (net !== null ? Math.max(0, gross - net - stamp) : null);
  const bar = [
    { label: 'Plan premium', value: basePaise ?? (addonPaise === null ? net : null), cls: 'bg-primary-600' },
    { label: 'Add-ons', value: addonPaise, cls: 'bg-sky-400' },
    { label: 'GST', value: taxes, cls: 'bg-amber-400' },
    { label: 'Stamp duty', value: stamp || null, cls: 'bg-slate-400' },
  ].filter((b) => b.value !== null && b.value > 0) as { label: string; value: number; cls: string }[];
  const paidBy = policy.customerPaymentMode ? `${policy.customerPaymentMode}${policy.customerPaymentPrinted && policy.customerPaymentPrinted.toLowerCase() !== policy.customerPaymentMode.toLowerCase() ? ` (${policy.customerPaymentPrinted})` : ''}` : policy.customerPaymentPrinted ?? null;

  const highlights: { icon: React.ElementType; text: React.ReactNode; tone?: string }[] = [];
  if (!cancelled) {
    if (daysLeft < 0) highlights.push({ icon: AlertTriangle, tone: 'rose', text: <>Ended {-daysLeft} days ago — a renewal call now can still win it back.</> });
    else if (daysLeft <= 30) highlights.push({ icon: AlertTriangle, tone: 'amber', text: <>Due for renewal: {daysLeft} days left, until {formatDate(policy.endDate)}.</> });
    else highlights.push({ icon: ShieldCheck, text: <>Covered for another <strong>{daysLeft} days</strong>, until {formatDate(policy.endDate)}.</> });
  }
  if (persons.length) highlights.push({ icon: Users, text: <><strong>{persons.length} {persons.length === 1 ? 'person' : 'people'}</strong> on this policy, with {compactInr(fromPaise(policy.sumInsuredPaise))} sum insured.</> });
  if (addons.length) highlights.push({ icon: Gift, text: <><strong>{addons.length} add-on{addons.length === 1 ? '' : 's'}</strong>, including {addons[0].name}.</> });
  if (maskedPhone) highlights.push({ icon: Info, tone: 'amber', text: <>Mobile is masked ({phone}) — complete it with Edit.</> });

  const notCaptured = [
    ['Issue date', policy.issueDate],
    ['Nominee', policy.nominee?.name],
    ['Agent', policy.intermediary?.name],
    ['TPA', policy.tpaName],
    ['Reference by', policy.referenceBy],
    ['Commission %', policy.commissionPercent],
    ['Customer payment', policy.customerPaymentMode],
  ].filter(([, v]) => v === null || v === undefined || v === '').map(([k]) => k as string);
  const otherDetails = Object.entries(d).filter(([k]) => !SHOWN_DETAILS.has(k));

  const group = policy.familyGroup ?? policy.customerGroup ?? null;
  const canNote = canActivity && can('customers.update');
  const maturity = policy.type === 'Life' && end - start > 367 * DAY;
  const months = Math.round((end - start + DAY) / (30.4375 * DAY));
  const duration = months >= 12 && months % 12 === 0 ? `${months / 12} year${months === 12 ? '' : 's'}` : months >= 1 ? `${months} month${months === 1 ? '' : 's'}` : `${Math.round((end - start) / DAY) + 1} days`;
  const dues = renewal?.premiumDates ?? [];

  const copyNumber = async () => {
    try {
      await navigator.clipboard.writeText(policy.policyNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard not available */
    }
  };

  return (
    <div className="space-y-5">
      <Link href="/policies" className="inline-flex items-center text-xs text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4 mr-1" /> Policies</Link>
      {error && <div className="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{error}</div>}
      {justSaved && <div className="p-3 text-sm rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2" role="status"><CheckCircle2 className="w-4 h-4" />Policy saved from the PDF. The PDF is on the Documents tab.</div>}

      {/* Header */}
      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="hidden h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary-50 text-[15px] font-bold text-primary-700 sm:grid">{initials(policy.insurer) || 'P'}</div>
            <div className="min-w-0 space-y-1.5">
              <h1 className="flex flex-wrap items-center gap-2 text-[22px] font-semibold tracking-tight text-slate-900 sm:text-[24px]">
                <span className="font-mono break-all">{policy.policyNumber}</span>
                <button type="button" aria-label="Copy policy number" onClick={copyNumber} className="text-slate-400 hover:text-primary-700"><Copy className="w-4 h-4" /></button>
                {copied && <span className="text-xs font-normal text-emerald-700">Copied</span>}
                <StatusBadge status={policy.effectiveStatus} />
                {renewal?.current && renewal.current.stage !== policy.effectiveStatus && <StageBadge stage={renewal.current.stage} />}
              </h1>
              <p className="flex flex-wrap items-center gap-2 text-[13.5px] text-slate-700">
                {canActivity ? <Link href={`/customers/${policy.customerId}`} className="font-semibold text-slate-900 hover:underline">{customerName}</Link> : <strong>{customerName}</strong>}
                <CodeChip code={policy.customer?.code} title="Customer ID" />
                <GroupChip group={group} link={can('familyGroups.read')} />
              </p>
              <p className="text-[12.5px] text-slate-500">{[policy.insurer, policy.type, subProduct, policy.planName, policy.planType].filter(Boolean).join(' · ')} · {policy.agent ? `Agent ${agentLabel(policy.agent)}` : 'No agent'}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {canNote && <Button size="sm" variant="outline" onClick={() => setDialog('note')}><MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" />Add note</Button>}
            {can('followups.read') && <Button size="sm" variant="outline" onClick={() => setDialog('followup')}><CalendarClock className="mr-1.5 h-3.5 w-3.5" />Follow-up</Button>}
            {renewal?.current && can('followups.manage') && <Button size="sm" onClick={() => setDialog('stage')}><RefreshCw className="mr-1.5 h-3.5 w-3.5" />Update renewal</Button>}
            {can('policies.update') && policy.effectiveStatus === 'Draft' && <Button size="sm" disabled={busy} onClick={activate}>Activate</Button>}
            <ActionMenu
              label="More actions"
              items={[
                can('policies.update') && !cancelled && { label: 'Edit policy', icon: Pencil, href: `/policies/${policy._id}/edit` },
                canActivity && { label: 'View customer', icon: User, href: `/customers/${policy.customerId}` },
                canNote && { label: 'Upload document', icon: Upload, onClick: () => setDialog('upload') },
                can('policies.assign') && !cancelled && { label: 'Assign agent', icon: UserCheck, onClick: () => setDialog('agent') },
                can('familyGroups.manage') && { label: 'Assign group', icon: Users, onClick: () => setDialog('family') },
                can('commissions.read') && { label: 'Commission', icon: Wallet, onClick: () => setDialog('commission') },
                can('policies.delete') && policy.status === 'Draft' && { label: 'Delete draft', icon: Trash2, onClick: remove, danger: true },
              ]}
            >
              More
            </ActionMenu>
          </div>
        </div>
      </Card>

      <Figures
        items={[
          { label: policy.premiumFrequency === 'Single' ? 'Single premium' : 'Premium', value: formatCurrency(fromPaise(gross)), note: policy.premiumFrequency === 'Single' ? 'Including taxes' : FREQUENCY[policy.premiumFrequency] },
          { label: isMotor ? 'Insured value (IDV)' : policy.type === 'Life' ? 'Sum assured' : 'Sum insured', value: policy.sumInsuredPaise ? compactInr(fromPaise(policy.sumInsuredPaise)) : '—' },
          { label: 'Start', value: formatDate(policy.startDate) },
          { label: maturity ? 'Maturity' : 'Expiry', value: formatDate(policy.endDate), note: cancelled ? undefined : coverText, tone: cancelled ? undefined : daysLeft < 0 ? ('danger' as const) : daysLeft <= 30 ? ('warning' as const) : undefined },
          { label: 'Duration', value: duration },
          ...(renewal?.current ? [{ label: renewal.current.stage === 'Renewed' ? 'Renewed at' : 'Renewal premium', value: formatCurrency(fromPaise(renewal.current.estimatedPremiumPaise)), note: renewal.current.workStage ? undefined : 'Same as current' }] : []),
          ...(dues[0] ? [{ label: 'Next premium date', value: formatDate(dues[0].date) }] : []),
        ]}
      />

      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Policy" />
      <TabPanel value={tab}>
      {tab === 'overview' && (
        <>
      {/* Smart highlights */}
      {highlights.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {highlights.map((h, i) => (
            <span key={i} className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs', h.tone === 'rose' ? 'bg-rose-50 border-rose-200 text-rose-800' : h.tone === 'amber' ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-white border-slate-200 text-slate-700')}>
              <h.icon className="w-3.5 h-3.5 shrink-0" />
              <span>{h.text}</span>
            </span>
          ))}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="min-w-0 space-y-5 xl:col-span-2">
        {/* Cover */}
        <Card className="p-5">
          <CardTitle icon={ShieldCheck} title="Cover" right={`${policy.effectiveStatus}${cancelled ? '' : ` · ${coverText}`}`} />
          <p className={cn('text-2xl font-bold', coverTone === 'rose' ? 'text-rose-700' : coverTone === 'amber' ? 'text-amber-700' : 'text-slate-900')}>{coverText}</p>
          <p className="text-xs text-slate-500 mb-3">{used}% of the term gone</p>
          <div className="relative h-2 rounded-full bg-slate-100">
            <div className={cn('h-2 rounded-full', coverTone === 'rose' ? 'bg-rose-400' : coverTone === 'amber' ? 'bg-amber-400' : 'bg-emerald-500')} style={{ width: `${used}%` }} />
            {used > 0 && used < 100 && <div className="absolute -top-1 w-4 h-4 rounded-full bg-white border-2 border-emerald-500" style={{ left: `calc(${used}% - 8px)` }} title="Today" />}
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4">
            <Item label="Policy start date" value={formatDate(policy.startDate)} />
            <Item label="Policy end date" value={formatDate(policy.endDate)} />
            <Item label="Issue date" value={policy.issueDate ? formatDate(policy.issueDate) : null} />
            <Item label="Login date" value={policy.loginDate ? formatDate(policy.loginDate) : null} />
            <Item label="Policy term" value={policy.policyTermYears ? `${policy.policyTermYears} year${policy.policyTermYears === 1 ? '' : 's'}` : null} />
            {policy.type === 'Life' && <Item label="Premium term" value={policy.premiumTermYears ? `${policy.premiumTermYears} years (until ${policy.premiumEndDate ? formatDate(policy.premiumEndDate) : '—'})` : null} />}
            {policy.type === 'Life' && <Item label="Maturity" value={[inr(policy.maturityAmountPaise), d.maturity_date ? formatDate(String(d.maturity_date)) : null].filter(Boolean).join(' on ') || null} />}
          </div>
        </Card>

        {/* Policy */}
        <Card className="p-5">
          <CardTitle icon={FileText} title="Policy" />
          <div className="space-y-3">
            <Item label="Product" value={policy.type.toUpperCase()} />
            <Item label="Sub-product" value={subProduct} />
            <Item label="Product type (plan)" value={policy.planName} />
            {d.policy_type !== undefined && <Item label="Variant" value={String(d.policy_type)} />}
            <Item label="Insurance company" value={policy.insurer} />
            <Item label="TPA" value={policy.tpaName} />
            {(d.previous_insurer !== undefined || d.previous_policy_number !== undefined) && <Item label="Previous policy" value={[d.previous_insurer, d.previous_policy_number].filter(Boolean).join(' · ')} />}
          </div>
        </Card>

          {canActivity && (
            <Section title="Recent activity" icon={History} action={<LinkButton onClick={() => setTab('activity')}>All activity</LinkButton>}>
              <Timeline compact customerId={policy.customerId} customerName={customerName} policyId={policy._id} limit={5} refresh={refresh} empty={<Muted>No activity yet.</Muted>} />
            </Section>
          )}
        </div>
        <div className="min-w-0 space-y-5">
          {renewal?.current && (
            <Section title="Renewal" icon={RefreshCw} action={<LinkButton onClick={() => setTab('renewals')}>Details</LinkButton>}>
              <dl className="grid grid-cols-2 gap-3">
                <Detail label="Status"><StageBadge stage={renewal.current.stage} /></Detail>
                <Detail label="Due">{formatDate(renewal.current.date)}</Detail>
                <Detail label="Next follow-up">{renewal.current.nextFollowUp ? indiaDateTime(renewal.current.nextFollowUp.dueAt) : null}</Detail>
                <Detail label="Premium">{formatCurrency(fromPaise(renewal.current.estimatedPremiumPaise))}</Detail>
                {renewal.current.remark && <Detail label="Remark" className="col-span-2">{renewal.current.remark}</Detail>}
              </dl>
            </Section>
          )}
        {/* Customer */}
        <Card className="p-5">
          <CardTitle icon={User} title="Customer" />
          <div className="space-y-3">
            <Item label="Insured name" value={customerName} />
            <Item label="Customer mobile" value={phone ? <>{phone}{maskedPhone && <span className="ml-1 text-[12px] font-semibold text-amber-700">MASKED</span>}</> : null} />
            <Item label="Customer email" value={policy.customer?.email} />
            <Item label="Nominee" value={policy.nominee?.name ? `${policy.nominee.name}${policy.nominee.relationship ? ` (${policy.nominee.relationship})` : ''}` : null} />
            <Link href={canActivity ? `/customers/${policy.customerId}?tab=policies` : `/policies?customerId=${policy.customerId}`} className="text-xs text-primary-700 hover:underline">All policies of this customer</Link>
          </div>
        </Card>

        {/* Agent */}
        <Card className="p-5">
          <CardTitle icon={UserCheck} title="Agent" />
          <div className="space-y-3">
            <Item label="Assigned agent (your company)" value={policy.agent ? `${agentLabel(policy.agent)}${policy.agent.active ? '' : ' · inactive'}` : 'Not assigned'} />
            <Item label="Group" value={group ? `${group.name}${group.code ? ` (${group.code})` : ''}` : null} />
            <Item label="Broker / intermediary (as printed)" value={policy.intermediary?.name} />
            <Item label="IMD name" value={policy.imdName} />
            <Item label="Agent code (as printed)" value={policy.intermediary?.code} mono />
            <Item label="Agent number (as printed)" value={policy.intermediary?.phone} />
            <Item label="Reference by" value={policy.referenceBy} />
          </div>
          {(policy.agentHistory ?? []).length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-900/[0.06]">
              <p className="text-[12.5px] font-semibold text-slate-600 mb-1.5">Assignment history</p>
              <ul className="space-y-1 text-[12.5px] text-slate-600">
                {policy.agentHistory!.map((h, i) => (
                  <li key={i}>{formatDate(h.at)}: {h.fromName ?? 'Not assigned'} → <strong className="text-slate-800">{h.toName ?? 'Not assigned'}</strong>{h.by ? ` · by ${h.by.name}` : ''}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        </div>
      </div>
        </>
      )}

      {tab === 'details' && (
        <>
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Policy */}
        <Card className="p-5">
          <CardTitle icon={FileText} title="Policy" />
          <div className="space-y-3">
            <Item label="Product" value={policy.type.toUpperCase()} />
            <Item label="Sub-product" value={subProduct} />
            <Item label="Product type (plan)" value={policy.planName} />
            {d.policy_type !== undefined && <Item label="Variant" value={String(d.policy_type)} />}
            <Item label="Insurance company" value={policy.insurer} />
            <Item label="TPA" value={policy.tpaName} />
            {(d.previous_insurer !== undefined || d.previous_policy_number !== undefined) && <Item label="Previous policy" value={[d.previous_insurer, d.previous_policy_number].filter(Boolean).join(' · ')} />}
          </div>
        </Card>

        {/* Vehicle (Motor) */}
        {isMotor && (
          <Card className="p-5">
            <CardTitle icon={Car} title="Vehicle" />
            <div className="grid grid-cols-2 gap-4">
              <Item label="Registration no." value={d.registration_number as string} mono />
              <Item label="Make / model" value={d.make_model_variant as string} />
              <Item label="Manufacturing year" value={d.mfy_year_of_manufacture as string} />
              <Item label="Fuel type" value={d.fuel_type as string} />
              <Item label="CC / GVW" value={[d.cubic_capacity, d.gross_vehicle_weight ? `${d.gross_vehicle_weight} kg` : null].filter(Boolean).join(' / ') || null} />
              <Item label="Seating capacity" value={d.seating_capacity as number} />
              <Item label="Class" value={d.class_of_vehicle as string} />
              <Item label="New / old" value={d.vehicle_type as string} />
              <Item label="Engine no." value={d.engine_number as string} mono />
              <Item label="Chassis no." value={d.chasis_no as string} mono />
              <Item label="IDV" value={d.vehicle_value_idv !== undefined ? formatCurrency(Number(d.vehicle_value_idv)) : null} />
            </div>
          </Card>
        )}

        {/* Insured persons */}
        {persons.length > 0 && (
          <Card className="p-5">
            <CardTitle icon={Users} title="Insured persons" right={`${persons.length} ${persons.length === 1 ? 'person' : 'people'}`} />
            <ul className="space-y-2">
              {persons.map((p, i) => {
                const age = ageOn(p.dateOfBirth) ?? p.age;
                return (
                  <li key={i} className="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
                    <span className="w-9 h-9 shrink-0 rounded-full bg-primary-100 text-primary-700 text-xs font-bold flex items-center justify-center">{initials(p.name)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900 truncate">{p.name}</span>
                      <span className="block text-xs text-slate-500">{[p.gender, p.dateOfBirth ? formatDate(p.dateOfBirth) : null, age !== null && age !== undefined ? `${age} yrs` : null].filter(Boolean).join(' · ') || '—'}</span>
                    </span>
                    {p.relationship && <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">{p.relationship}</span>}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {/* Add-ons */}
        {addons.length > 0 && (
          <Card className="p-5">
            <CardTitle icon={Gift} title="Add-ons" right={addonPaise !== null ? `${formatCurrency(fromPaise(addonPaise))} in total` : undefined} />
            <div className="flex flex-wrap gap-2">
              {addons.map((a, i) => (
                <span key={i} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1 text-xs font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />{a.name}{a.premiumPaise !== null && a.premiumPaise !== undefined ? <span className="font-normal text-emerald-700">· {formatCurrency(fromPaise(a.premiumPaise))}</span> : null}
                </span>
              ))}
            </div>
          </Card>
        )}
        {/* Not captured */}
        <Card className="p-5">
          <CardTitle icon={Info} title="Not captured" right={`${notCaptured.length} field${notCaptured.length === 1 ? '' : 's'}`} />
          {notCaptured.length === 0 ? (
            <p className="text-xs text-emerald-700">Everything is filled in.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {notCaptured.map((k) => <span key={k} className="rounded-md bg-slate-100 text-slate-600 px-2 py-1 text-xs">{k}</span>)}
            </div>
          )}
          {can('policies.update') && !cancelled && notCaptured.length > 0 && <Link href={`/policies/${policy._id}/edit`} className="block mt-3 text-xs text-primary-700 hover:underline">Complete with Edit</Link>}
        </Card>
      </div>
      {(otherDetails.length > 0 || policy.notes) && (
        <Card className="p-5">
          <CardTitle icon={Layers} title="Other details" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {otherDetails.map(([k, v]) => <Item key={k} label={humanize(k)} value={String(v)} />)}
            {policy.notes && <div className="col-span-full"><Item label="Notes" value={policy.notes} /></div>}
          </div>
        </Card>
      )}
        </>
      )}

      {tab === 'premium' && (
        <>
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Premium split */}
        <Card className="p-5">
          <CardTitle icon={Wallet} title="Premium split" right={paidBy ? `Paid by ${paidBy}` : undefined} />
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-2xl font-bold text-slate-900">{formatCurrency(fromPaise(gross))}</p>
            {net !== null && <p className="text-xs text-slate-500">gross, of which net {formatCurrency(fromPaise(net))}</p>}
          </div>
          {bar.length > 0 && (
            <>
              <div className="flex h-2.5 rounded-full overflow-hidden bg-slate-100 mt-3">
                {bar.map((b) => <div key={b.label} className={b.cls} style={{ width: `${(b.value / Math.max(1, gross)) * 100}%` }} title={`${b.label}: ${formatCurrency(fromPaise(b.value))}`} />)}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-slate-600">
                {bar.map((b) => <span key={b.label} className="inline-flex items-center gap-1.5"><span className={cn('w-2 h-2 rounded-full', b.cls)} />{b.label} {formatCurrency(fromPaise(b.value))}</span>)}
              </div>
            </>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-4">
            <Tile label="Net premium" value={inr(net)} />
            {basePaise !== null && <Tile label="Plan premium" value={inr(basePaise)} />}
            {addonPaise !== null && <Tile label="Add-on premium" value={inr(addonPaise)} />}
            {isMotor && <Tile label="OD premium" value={inr(policy.odPremiumPaise)} />}
            {isMotor && <Tile label="TP premium" value={inr(policy.tpPremiumPaise)} />}
            <Tile label={`GST${policy.gstPercent !== null && policy.gstPercent !== undefined ? ` (${policy.gstPercent}%)` : ''}`} value={inr(taxes)} />
            {stamp > 0 && <Tile label="Stamp duty" value={inr(stamp)} />}
            <Tile label={isMotor ? 'Sum insured (IDV)' : 'Sum insured'} value={compactInr(fromPaise(policy.sumInsuredPaise))} />
            <Tile label="Commission rate" value={policy.commissionPercent !== null && policy.commissionPercent !== undefined ? `${policy.commissionPercent}%` : null} />
            {isMotor && <Tile label="NCB" value={d.ncb_percent !== undefined ? `${d.ncb_percent}%` : null} />}
          </div>
        </Card>

        <Section title="Payment terms" icon={Wallet}>
          <dl className="grid grid-cols-2 gap-3">
            <Detail label="Frequency">{FREQUENCY[policy.premiumFrequency]}{policy.payInInstalments ? ', in instalments' : ''}</Detail>
            <Detail label="Paid by">{paidBy}</Detail>
            {policy.type === 'Life' && <Detail label="Premium term">{policy.premiumTermYears ? `${policy.premiumTermYears} years` : null}</Detail>}
            {policy.type === 'Life' && <Detail label="Last premium">{policy.premiumEndDate ? formatDate(policy.premiumEndDate) : null}</Detail>}
          </dl>
        </Section>
      </div>
      <PremiumPanel policy={policy} refresh={refresh} onChanged={changed} />
      {canActivity && <FilesPanel customerId={policy.customerId} policyId={policy._id} policies={[]} onlyCategory="Receipt" title="Receipt documents" refresh={refresh} onChanged={changed} />}
        </>
      )}

      {tab === 'renewals' && (
        <RenewalTab renewal={renewal} error={renewalError} onRetry={load} maturity={maturity} onUpdate={can('followups.manage') ? () => setDialog('stage') : undefined} onFollowUp={can('followups.read') ? () => setDialog('followup') : undefined}>
          {canActivity && (
            <Section title="Renewal notes and follow-ups" icon={MessageSquareText} action={canNote ? <LinkButton onClick={() => setDialog('note')}>Add note</LinkButton> : undefined}>
              <Timeline compact kinds={['note', 'followup']} customerId={policy.customerId} customerName={customerName} policyId={policy._id} limit={15} refresh={refresh} empty={<Muted>No notes or follow-ups for this policy yet.</Muted>} />
            </Section>
          )}
        </RenewalTab>
      )}

      {tab === 'documents' && (canActivity ? <FilesPanel customerId={policy.customerId} policyId={policy._id} policies={[]} refresh={refresh} onChanged={changed} /> : (
        <Card className="p-5">
          <CardTitle icon={FileText} title="Documents" />
          {(policy.documents ?? []).length === 0 ? (
            <p className="text-xs text-slate-500">No policy PDF attached.</p>
          ) : (
            <ul className="space-y-2">
              {policy.documents!.map((doc) => (
                <li key={doc.documentId} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 text-slate-800 min-w-0"><FileText className="w-4 h-4 text-rose-600 shrink-0" /><span className="truncate">{doc.fileName}</span><span className="text-xs text-slate-500 shrink-0">{doc.pages ? `${doc.pages} pages · ` : ''}{Math.max(1, Math.round(doc.sizeBytes / 1024))} KB</span></span>
                  <Button size="sm" variant="outline" onClick={() => openPolicyDocument(policy._id, doc.documentId).catch((err) => setError(getErrorMessage(err, 'Could not open the PDF.')))}>Open PDF</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}

      {tab === 'activity' && (
        <Section title="Notes & activity" icon={MessageSquareText} action={canNote ? <Button size="sm" onClick={() => setDialog('note')}><MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" />Add note</Button> : undefined}>
          <Timeline customerId={policy.customerId} customerName={customerName} policyId={policy._id} refresh={refresh} onChanged={changed} empty={<EmptyState icon={MessageSquareText} title="No activity yet" description="Notes, calls, follow-ups, renewal updates and documents of this policy appear here." />} />
        </Section>
      )}

      {tab === 'history' && (canActivity ? (
        <Section title="History" icon={History}>
          <Timeline kinds={['policy', 'renewal']} customerId={policy.customerId} customerName={customerName} policyId={policy._id} refresh={refresh} empty={<Muted>No changes recorded.</Muted>} />
        </Section>
      ) : (
        <Card className="p-5">
          <CardTitle icon={History} title="History" />
          <ul className="space-y-2 text-xs text-slate-600">
            {(policy.history ?? []).slice().reverse().map((h, i) => (
              <li key={i}>{formatDate(h.at)} — {h.action === 'agent_assigned' ? 'agent changed' : h.action === 'family_group' ? (h.to ? 'added to a family group' : 'removed from its family group') : `${h.action.replace(/_/g, ' ')}${h.to ? `: ${h.from ? `${h.from} → ` : ''}${h.to}` : ''}`}</li>
            ))}
          </ul>
        </Card>
      ))}
      </TabPanel>
      {dialog === 'agent' && <AssignAgentModal policy={policy} onClose={() => setDialog(null)} onSaved={changed} />}
      {dialog === 'family' && <AssignFamilyGroupModal policy={policy} onClose={() => setDialog(null)} onSaved={changed} />}
      {dialog === 'followup' && <FollowUpModal policy={policy} onClose={() => setDialog(null)} onChanged={changed} />}
      {dialog === 'stage' && renewal?.current && <StageModal row={renewal.current} onClose={() => setDialog(null)} onSaved={changed} />}
      {dialog === 'note' && <NoteModal customerId={policy.customerId} customerName={customerName} policies={[{ _id: policy._id, policyNumber: policy.policyNumber, typeName: policy.type }]} policyId={policy._id} onClose={() => setDialog(null)} onSaved={changed} />}
      {dialog === 'upload' && <UploadFileModal customerId={policy.customerId} policies={[]} policyId={policy._id} onClose={() => setDialog(null)} onSaved={changed} />}
      {dialog === 'commission' && <CommissionModal policy={policy} onClose={() => setDialog(null)} />}
    </div>
  );
}
