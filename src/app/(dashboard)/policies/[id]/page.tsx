/**
 * Policy 360 (GET /v1/app/policies/:id and /v1/app/renewals/policies/:id).
 *
 * Header with the policyholder, group, agent, policy and renewal status and the everyday actions as
 * buttons (Edit, Add note, Follow-up, Upload document, Update renewal, Activate); key figures that fit
 * the policy type; then tabs (in the address, ?tab=):
 *   Overview       pending actions (each with the button that deals with it), cover, documents,
 *                  claims, recent activity, renewal, customer, insured persons, agent
 *   Policy details the fields of this insurance type only (Motor: vehicle; Life: term, maturity; ...)
 *   Premium        premium split, payment terms, receipts and what is outstanding, instalments
 *   Renewals       the current cycle, earlier cycles, every stage change
 *   Claims         (claims.read) the claims of this policy; add, update, decide by permission
 *   Documents      the policy's documents: preview, download, upload
 *   Activity       notes, follow-ups, renewal updates, documents and every change (what, by whom)
 * Menu: view customer, assign agent, group, commission, delete (draft). Activate is the only status
 * change a user makes (Expired follows the end date); older Lapsed / Cancelled policies keep theirs.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CalendarClock, Car, CheckCircle2, CircleAlert, Copy, Download, Eye, FileText, Gift, History, Info, Layers, MessageSquarePlus, MessageSquareText, Pencil, RefreshCw, ShieldCheck, Trash2, Upload, User, UserCheck, Users, Wallet } from 'lucide-react';
import { downloadPolicyDocument, openPolicyDocument, prefetchPolicyDocument } from '../../../../lib/insurers';
import api, { getErrorMessage } from '../../../../lib/api';
import { useAuth } from '../../../../context/AuthContext';
import { Policy } from '../../../../types';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { StatusBadge } from '../../../../components/ui/Badge';
import { cn, formatCurrency, formatDate } from '../../../../lib/utils';
import { fromPaise } from '../../../../lib/validation';
import { agentLabel, indiaDateTime } from '../../../../lib/workflow';
import { CustomerFile, isOpenStage, openAnyFile, PolicyRenewal } from '../../../../lib/crm';
import { ActionMenu } from '../../../../components/ui/ActionMenu';
import { TabItem, TabPanel, Tabs, useTab } from '../../../../components/ui/Tabs';
import { EmptyState, ErrorState, LoadingBlock } from '../../../../components/ui/States';
import { CodeChip, Detail, Figures, GroupChip, LinkButton, Muted, Section, StageBadge } from '../../../../components/crm/parts';
import { Timeline } from '../../../../components/crm/Timeline';
import { ClaimPolicy, ClaimRow, ClaimsPanel, isOpenClaim } from '../../../../components/crm/ClaimsPanel';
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

/** Card heading and fields in the same style as Section and Detail (components/crm/parts). */
const CardTitle = ({ icon: Icon, title, right }: { icon: React.ElementType; title: string; right?: React.ReactNode }) => (
  <div className="mb-3 flex items-center justify-between gap-3">
    <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"><Icon className="h-4 w-4 text-primary-600" />{title}</h2>
    {right && <span className="text-[12.5px] text-slate-500">{right}</span>}
  </div>
);
const Item = ({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) => (
  <div className="min-w-0">
    <p className="text-[12.5px] text-slate-500">{label}</p>
    <p className={cn('break-words text-[13.5px] text-slate-900', mono && 'font-mono')}>{value === null || value === undefined || value === '' ? <span className="text-slate-400">—</span> : value}</p>
  </div>
);
const Tile = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
    <p className="text-[12.5px] text-slate-500">{label}</p>
    <p className="text-[13.5px] font-semibold text-slate-900">{value ?? '—'}</p>
  </div>
);
const iconButton = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40';

type TabKey = 'overview' | 'details' | 'premium' | 'renewals' | 'claims' | 'documents' | 'activity';
const FREQUENCY: Record<string, string> = { Monthly: 'Monthly', Quarterly: 'Quarterly', HalfYearly: 'Half-yearly', Yearly: 'Yearly', Single: 'Single' };

export default function PolicyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const justSaved = useSearchParams().get('saved') === '1';
  const { can } = useAuth();
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dialog, setDialog] = useState<'agent' | 'family' | 'followup' | 'commission' | 'note' | 'stage' | 'upload' | null>(null);
  const [renewal, setRenewal] = useState<PolicyRenewal | null>(null);
  const [renewalError, setRenewalError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  /** The policy's documents and claims, for Pending actions and the Overview (null: not loaded or not allowed). */
  const [files, setFiles] = useState<CustomerFile[] | null>(null);
  const [claims, setClaims] = useState<ClaimRow[] | null>(null);

  const load = useCallback(async () => {
    try {
      setPolicy((await api.get(`/v1/app/policies/${id}`)).data.data);
      setLoadError(null);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Policy not found.'));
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
  const canClaims = can('claims.read');
  const tabs = useMemo<TabItem<TabKey>[]>(
    () => [
      { key: 'overview', label: 'Overview' },
      { key: 'details', label: 'Policy details' },
      { key: 'premium', label: 'Premium' },
      { key: 'renewals', label: 'Renewals' },
      ...(canClaims ? [{ key: 'claims' as const, label: 'Claims', count: claims?.length || undefined }] : []),
      { key: 'documents', label: 'Documents' },
      { key: 'activity', label: 'Activity' },
    ],
    [canClaims, claims]
  );
  const [tab, setTab] = useTab<TabKey>(tabs, 'overview');

  useEffect(() => {
    load();
  }, [load]);

  // Documents and claims for the Overview. A failure only hides the preview; the tabs show the error.
  const customerId = policy?.customerId;
  useEffect(() => {
    if (!customerId) return;
    if (canActivity) api.get(`/v1/app/customers/${customerId}/files`, { params: { policyId: id } }).then((r) => setFiles(r.data.data)).catch(() => setFiles(null));
    if (canClaims) api.get('/v1/app/claims', { params: { policyId: id, limit: 100 } }).then((r) => setClaims(r.data.data)).catch(() => setClaims(null));
  }, [id, customerId, canActivity, canClaims, refresh]);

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

  const back = <Link href="/policies" className="inline-flex items-center text-[13px] text-slate-600 hover:text-slate-900"><ArrowLeft className="mr-1 h-4 w-4" />Policies</Link>;
  if (!policy) {
    if (loadError) return <div className="space-y-3">{back}<ErrorState message={loadError} onRetry={load} /></div>;
    return <div className="space-y-3">{back}<Card className="p-5"><LoadingBlock lines={5} /></Card></div>;
  }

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
  const canEdit = can('policies.update') && !cancelled;
  const maturity = policy.type === 'Life' && end - start > 367 * DAY;
  const months = Math.round((end - start + DAY) / (30.4375 * DAY));
  const duration = months >= 12 && months % 12 === 0 ? `${months / 12} year${months === 12 ? '' : 's'}` : months >= 1 ? `${months} month${months === 1 ? '' : 's'}` : `${Math.round((end - start) / DAY) + 1} days`;
  const dues = renewal?.premiumDates ?? [];
  const claimPolicy: ClaimPolicy = { _id: policy._id, policyNumber: policy.policyNumber, typeName: policy.type, status: policy.effectiveStatus, startDate: policy.startDate, endDate: policy.endDate, sumInsuredPaise: policy.sumInsuredPaise };

  // Documents: the customer files of this policy (with customers.read), else the policy's own PDFs.
  const docs: { key: string; name: string; note: string; open: (download: boolean) => Promise<unknown> }[] = canActivity
    ? (files ?? []).map((f) => ({ key: f._id, name: f.name, note: [f.category, f.documentDate ? formatDate(f.documentDate) : formatDate(f.uploadedAt)].join(' · '), open: (dl: boolean) => openAnyFile(policy.customerId, f, dl) }))
    : (policy.documents ?? []).map((doc) => ({ key: doc.documentId, name: doc.fileName, note: `${doc.pages ? `${doc.pages} pages · ` : ''}${Math.max(1, Math.round(doc.sizeBytes / 1024))} KB`, open: (dl: boolean) => (dl ? downloadPolicyDocument(policy._id, doc.documentId, doc.fileName) : openPolicyDocument(policy._id, doc.documentId)) }));
  const docsKnown = !canActivity || files !== null;
  // The policy's own PDF (the first attached): View and Download in the header, for everyone who can read the policy.
  const policyPdf = policy.documents?.[0] ?? null;
  const policyFile = (download: boolean) => {
    if (!policyPdf) return;
    (download ? downloadPolicyDocument(policy._id, policyPdf.documentId, policyPdf.fileName) : openPolicyDocument(policy._id, policyPdf.documentId))
      .catch((err) => toast.error(getErrorMessage(err, 'The policy PDF could not be opened.')));
  };
  const warmPdf = () => { if (policyPdf) prefetchPolicyDocument(policy._id, policyPdf.documentId, policyPdf.sizeBytes); };
  const openDoc = (x: (typeof docs)[number], download: boolean) => x.open(download).catch((err) => toast.error(getErrorMessage(err, 'The document could not be opened.')));

  // Pending actions: what is wrong with this policy now, each with the button that deals with it.
  const pending: { tone: 'danger' | 'warning'; text: React.ReactNode; action?: { label: string; onClick: () => void } }[] = [];
  const cur = renewal?.current;
  const renewalAction = cur && can('followups.manage') ? { label: 'Update renewal', onClick: () => setDialog('stage') } : { label: 'Open renewals', onClick: () => setTab('renewals') };
  if (policy.effectiveStatus === 'Draft') pending.push({ tone: 'warning', text: 'Draft: not active yet. Check the details, then activate.', action: can('policies.update') ? { label: 'Activate', onClick: () => activate() } : undefined });
  if (!cancelled && policy.effectiveStatus !== 'Draft' && cur && isOpenStage(cur.stage) && !maturity) {
    if (daysLeft < 0) pending.push({ tone: 'danger', text: <>Renewal overdue: the policy ended {-daysLeft} day{daysLeft === -1 ? '' : 's'} ago. A call now can still win it back.</>, action: renewalAction });
    else if (daysLeft <= 30) pending.push({ tone: 'warning', text: <>Renewal due in {daysLeft} day{daysLeft === 1 ? '' : 's'}, on {formatDate(policy.endDate)}.</>, action: renewalAction });
  }
  if (cur?.nextFollowUp && new Date(cur.nextFollowUp.dueAt).getTime() < Date.now()) pending.push({ tone: 'danger', text: <>Follow-up overdue since {indiaDateTime(cur.nextFollowUp.dueAt)}.</>, action: { label: 'Open renewals', onClick: () => setTab('renewals') } });
  const overdueDues = dues.filter((x) => x.payment === 'Overdue');
  const dueSoon = dues.filter((x) => (x.payment === 'Due' || x.payment === 'Part paid') && x.daysLeft >= 0 && x.daysLeft <= 30);
  if (overdueDues.length) pending.push({ tone: 'danger', text: <>{overdueDues.length} premium instalment{overdueDues.length === 1 ? '' : 's'} overdue.</>, action: { label: 'Open premium', onClick: () => setTab('premium') } });
  else if (dueSoon.length) pending.push({ tone: 'warning', text: <>Premium due on {formatDate(dueSoon[0].date)}.</>, action: { label: 'Open premium', onClick: () => setTab('premium') } });
  if (docsKnown && docs.length === 0) pending.push({ tone: 'warning', text: 'No policy document uploaded.', action: canNote ? { label: 'Upload document', onClick: () => setDialog('upload') } : undefined });
  if (!policy.agent && !cancelled) pending.push({ tone: 'warning', text: 'No agent assigned.', action: can('policies.assign') ? { label: 'Assign agent', onClick: () => setDialog('agent') } : undefined });
  if (maskedPhone) pending.push({ tone: 'warning', text: <>The customer’s mobile is masked ({phone}).</>, action: canEdit ? { label: 'Edit policy', onClick: () => router.push(`/policies/${policy._id}/edit`) } : undefined });
  const openClaims = (claims ?? []).filter((c) => isOpenClaim(c.status)).length;
  if (openClaims) pending.push({ tone: 'warning', text: <>{openClaims} open claim{openClaims === 1 ? '' : 's'}.</>, action: { label: 'Open claims', onClick: () => setTab('claims') } });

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
      {back}
      {error && <div className="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{error}</div>}
      {loadError && <ErrorState compact message={loadError} onRetry={load} />}
      {justSaved && <div className="p-3 text-sm rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2" role="status"><CheckCircle2 className="w-4 h-4" />Policy saved from the PDF. The PDF is on the Documents tab.</div>}

      {/* Header */}
      <Card className="space-y-3 p-4 sm:p-5">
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
        <div className="flex flex-wrap gap-2 border-t border-slate-900/[0.06] pt-3">
          {can('policies.update') && policy.effectiveStatus === 'Draft' && <Button size="sm" disabled={busy} onClick={activate}><CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />Activate</Button>}
          {renewal?.current && can('followups.manage') && <Button size="sm" onClick={() => setDialog('stage')}><RefreshCw className="mr-1.5 h-3.5 w-3.5" />Update renewal</Button>}
          {policyPdf && <Button size="sm" variant="outline" onMouseEnter={warmPdf} onFocus={warmPdf} onClick={() => policyFile(false)}><Eye className="mr-1.5 h-3.5 w-3.5" />View policy</Button>}
          {policyPdf && <Button size="sm" variant="outline" onMouseEnter={warmPdf} onFocus={warmPdf} onClick={() => policyFile(true)}><Download className="mr-1.5 h-3.5 w-3.5" />Download policy</Button>}
          {canNote && <Button size="sm" variant="outline" onClick={() => setDialog('note')}><MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" />Add note</Button>}
          {can('followups.read') && <Button size="sm" variant="outline" onClick={() => setDialog('followup')}><CalendarClock className="mr-1.5 h-3.5 w-3.5" />Follow-up</Button>}
          {canNote && <Button size="sm" variant="outline" onClick={() => setDialog('upload')}><Upload className="mr-1.5 h-3.5 w-3.5" />Upload document</Button>}
          {canEdit && <Link href={`/policies/${policy._id}/edit`}><Button size="sm" variant="outline"><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit</Button></Link>}
          <ActionMenu
            label="More actions"
            items={[
              canActivity && { label: 'View customer', icon: User, href: `/customers/${policy.customerId}` },
              can('policies.assign') && !cancelled && { label: 'Assign agent', icon: UserCheck, onClick: () => setDialog('agent') },
              can('familyGroups.manage') && { label: 'Assign group', icon: Users, onClick: () => setDialog('family') },
              can('commissions.read') && { label: 'Commission', icon: Wallet, onClick: () => setDialog('commission') },
              can('policies.delete') && policy.status === 'Draft' && { label: 'Delete draft', icon: Trash2, onClick: remove, danger: true },
            ]}
          >
            More
          </ActionMenu>
        </div>
      </Card>

      <Figures
        items={[
          { label: policy.premiumFrequency === 'Single' ? 'Single premium' : 'Premium', value: formatCurrency(fromPaise(gross)), note: policy.premiumFrequency === 'Single' ? 'Including taxes' : FREQUENCY[policy.premiumFrequency] },
          { label: isMotor ? 'Insured value (IDV)' : policy.type === 'Life' ? 'Sum assured' : 'Sum insured', value: policy.sumInsuredPaise ? compactInr(fromPaise(policy.sumInsuredPaise)) : '—' },
          { label: maturity ? 'Maturity' : 'Expiry', value: formatDate(policy.endDate), note: cancelled ? `Started ${formatDate(policy.startDate)}` : `${coverText} · ${duration}`, tone: cancelled ? undefined : daysLeft < 0 ? ('danger' as const) : daysLeft <= 30 ? ('warning' as const) : undefined },
          ...(renewal?.current ? [{ label: renewal.current.stage === 'Renewed' ? 'Renewed at' : 'Renewal premium', value: formatCurrency(fromPaise(renewal.current.estimatedPremiumPaise)), note: renewal.current.workStage ? undefined : 'Same as current' }] : []),
          ...(dues[0] ? [{ label: 'Next premium date', value: formatDate(dues[0].date) }] : []),
        ]}
      />

      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Policy" />
      <TabPanel value={tab}>
      {tab === 'overview' && (
        <>
      {pending.length > 0 && (
        <Section title={<>Pending actions <span className="font-normal text-slate-500">{pending.length}</span></>} icon={AlertTriangle} flush>
          <ul className="divide-y divide-slate-900/[0.06]" aria-label="Pending actions">
            {pending.map((x, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[13px]">
                <span className={cn('flex items-center gap-2 font-medium', x.tone === 'danger' ? 'text-rose-800' : 'text-amber-900')}><CircleAlert className={cn('h-4 w-4 shrink-0', x.tone === 'danger' ? 'text-rose-600' : 'text-amber-600')} />{x.text}</span>
                {x.action && <Button size="sm" variant="outline" disabled={busy} onClick={x.action.onClick}>{x.action.label}</Button>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="min-w-0 space-y-5 xl:col-span-2">
        {/* Cover */}
        <Card className="p-5">
          <CardTitle icon={ShieldCheck} title="Cover" right={policy.effectiveStatus} />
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
            {addons.length > 0 && <div className="col-span-2"><Item label="Add-ons" value={addons.map((a) => a.name).join(', ')} /></div>}
          </div>
        </Card>

        {/* Documents preview */}
        <Section title={<>Documents {docs.length > 0 && <span className="font-normal text-slate-500">{docs.length}</span>}</>} icon={FileText} action={<LinkButton onClick={() => setTab('documents')}>{docs.length > 3 ? 'All documents' : 'Open'}</LinkButton>} flush>
          {!docsKnown ? <div className="px-5 pb-4"><LoadingBlock lines={2} /></div> : docs.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-4"><Muted>No documents for this policy yet.</Muted>{canNote && <Button size="sm" variant="outline" onClick={() => setDialog('upload')}><Upload className="mr-1.5 h-3.5 w-3.5" />Upload document</Button>}</div>
          ) : (
            <ul className="divide-y divide-slate-900/[0.06]">
              {docs.slice(0, 3).map((x) => (
                <li key={x.key} className="flex items-center justify-between gap-3 px-5 py-2 text-[13px]">
                  <span className="flex min-w-0 items-center gap-2"><FileText className="h-4 w-4 shrink-0 text-rose-600" /><span className="min-w-0"><span className="block truncate font-medium text-slate-900">{x.name}</span><span className="block text-[12px] text-slate-500">{x.note}</span></span></span>
                  <span className="flex shrink-0 gap-1">
                    <button type="button" aria-label={`Preview ${x.name}`} title="Preview" className={iconButton} onClick={() => openDoc(x, false)}><Eye className="h-4 w-4" /></button>
                    <button type="button" aria-label={`Download ${x.name}`} title="Download" className={iconButton} onClick={() => openDoc(x, true)}><Download className="h-4 w-4" /></button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {canClaims && <ClaimsPanel policyId={policy._id} policies={[claimPolicy]} refresh={refresh} onChanged={changed} limit={3} onShowAll={() => setTab('claims')} />}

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

      {tab === 'claims' && <ClaimsPanel policyId={policy._id} policies={[claimPolicy]} refresh={refresh} onChanged={changed} />}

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
                  <span className="flex shrink-0 gap-2">
                    <Button size="sm" variant="outline" onClick={() => openPolicyDocument(policy._id, doc.documentId).catch((err) => setError(getErrorMessage(err, 'Could not open the PDF.')))}><Eye className="mr-1.5 h-3.5 w-3.5" />View</Button>
                    <Button size="sm" variant="outline" onClick={() => downloadPolicyDocument(policy._id, doc.documentId, doc.fileName).catch((err) => setError(getErrorMessage(err, 'Could not download the PDF.')))}><Download className="mr-1.5 h-3.5 w-3.5" />Download</Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}

      {tab === 'activity' && (canActivity ? (
        <Section title="Activity" icon={MessageSquareText} action={canNote ? <Button size="sm" onClick={() => setDialog('note')}><MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" />Add note</Button> : undefined}>
          <p className="-mt-1 mb-3 text-[12.5px] text-slate-500">Notes, calls, follow-ups, renewal updates, documents and every change to this policy (what changed and by whom). Use the filter to see one kind.</p>
          <Timeline customerId={policy.customerId} customerName={customerName} policyId={policy._id} refresh={refresh} onChanged={changed} empty={<EmptyState icon={MessageSquareText} title="No activity yet" description="Notes, calls, follow-ups, renewal updates, documents and changes of this policy appear here." />} />
        </Section>
      ) : (
        <Card className="p-5">
          <CardTitle icon={History} title="History" />
          {(policy.history ?? []).length === 0 ? <Muted>No changes recorded.</Muted> : (
            <ul className="space-y-2 text-[13px] text-slate-600">
              {(policy.history ?? []).slice().reverse().map((h, i) => (
                <li key={i}>{formatDate(h.at)} — {h.action === 'agent_assigned' ? 'agent changed' : h.action === 'family_group' ? (h.to ? 'added to a family group' : 'removed from its family group') : `${h.action.replace(/_/g, ' ')}${h.to ? `: ${h.from ? `${h.from} → ` : ''}${h.to}` : ''}`}</li>
              ))}
            </ul>
          )}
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
