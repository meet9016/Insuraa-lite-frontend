/**
 * Small shared pieces of Customer 360, Policy 360 and the premium calendar: section card, figure
 * strip, label / value pairs, group code chip, stage badge and contact buttons.
 */
'use client';

import React from 'react';
import Link from 'next/link';
import { Mail, MessageCircle, Phone, Users } from 'lucide-react';
import { cn } from '../../lib/utils';
import { callLink, GroupRef, STAGE_VARIANT, ShownStage, whatsAppLink } from '../../lib/crm';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';

export const Section = ({ title, icon: Icon, action, children, className, flush }: { title: React.ReactNode; icon?: React.ComponentType<{ className?: string }>; action?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean }) => (
  <Card className={cn('min-w-0', className)}>
    <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-2 px-5 pt-3 pb-1">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">{Icon && <Icon className="h-4 w-4 text-primary-600" />}{title}</h2>
      {action}
    </div>
    <div className={flush ? 'pb-1' : 'px-5 pb-5'}>{children}</div>
  </Card>
);

/** Text button used in section headers. */
export const LinkButton = ({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={cn('rounded-md text-[13px] font-semibold text-primary-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40', className)} {...props} />
);

export interface Figure {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  tone?: 'danger' | 'warning' | 'success';
}
/** The key numbers of a record on one compact strip. */
export const Figures = ({ items }: { items: Figure[] }) => (
  <Card className="grid grid-cols-2 gap-px overflow-hidden sm:grid-cols-3 xl:grid-flow-col xl:auto-cols-fr xl:grid-cols-none">
    {items.map((f) => (
      <div key={f.label} className="min-w-0 px-4 py-3.5 sm:px-5">
        <p className="text-[12.5px] text-slate-500">{f.label}</p>
        <p className={cn('mt-1 truncate text-[19px] font-semibold tabular-nums tracking-tight', f.tone === 'danger' ? 'text-rose-700' : f.tone === 'warning' ? 'text-amber-700' : f.tone === 'success' ? 'text-emerald-700' : 'text-slate-900')}>{f.value}</p>
        {f.note && <p className="mt-0.5 truncate text-[12px] text-slate-500">{f.note}</p>}
      </div>
    ))}
  </Card>
);

export const Detail = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => (
  <div className={cn('min-w-0', className)}>
    <dt className="text-[12.5px] text-slate-500">{label}</dt>
    <dd className="break-words text-[13.5px] text-slate-900">{children === null || children === undefined || children === '' ? <span className="text-slate-400">—</span> : children}</dd>
  </div>
);

export const CodeChip = ({ code, title }: { code?: string | null; title?: string }) =>
  code ? <span title={title} className="whitespace-nowrap rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-slate-700">{code}</span> : null;

/** The customer's group code, a link to the group for members who may open it. */
export const GroupChip = ({ group, link = true }: { group: GroupRef | null | undefined; link?: boolean }) => {
  if (!group) return <span className="whitespace-nowrap text-[12.5px] text-slate-400">No group</span>;
  const body = (
    <>
      <Users className="h-3.5 w-3.5" />
      {group.code ?? group.name}
    </>
  );
  const cls = 'inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-primary-50 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-primary-700';
  return link ? (
    <Link href={`/family-groups/${group._id}`} title={group.name} onClick={(e) => e.stopPropagation()} className={cn(cls, 'hover:underline')}>{body}</Link>
  ) : (
    <span title={group.name} className={cls}>{body}</span>
  );
};

export const StageBadge = ({ stage }: { stage: ShownStage | null }) => (stage ? <Badge variant={STAGE_VARIANT[stage]}>{stage}</Badge> : <span className="text-slate-400">—</span>);

const iconLink = 'inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-900/[0.12] bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40';
/** Call, WhatsApp and email; only what the record's details allow. */
export const ContactButtons = ({ phone, email }: { phone?: string | null; email?: string | null }) => {
  const [call, wa] = [callLink(phone), whatsAppLink(phone)];
  return (
    <>
      {call && <a href={call} className={iconLink}><Phone className="h-3.5 w-3.5" />Call</a>}
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={iconLink}><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a>}
      {email && <a href={`mailto:${email}`} className={iconLink}><Mail className="h-3.5 w-3.5" />Email</a>}
    </>
  );
};

export const Muted = ({ children }: { children: React.ReactNode }) => <p className="py-2 text-[13px] text-slate-500">{children}</p>;
