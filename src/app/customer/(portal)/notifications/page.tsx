/**
 * Notifications (/customer/notifications): renewals, document requests, request decisions and
 * claim-help updates (GET /notifications). Opening one marks it read and goes to its page.
 */
'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import { capi, unwrapPage } from '../../../../lib/customerApi';
import { fmtDateTime, NotificationItem, notificationText } from '../../../../lib/customerTypes';
import { Async, List, PageTitle, Panel, useCustomerData } from '../../../../components/customer/kit';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/States';
import { useToast } from '../../../../components/ui/Toast';
import { cn } from '../../../../lib/utils';

export default function CustomerNotificationsPage() {
  const router = useRouter();
  const toast = useToast();
  const q = useCustomerData(() => unwrapPage<NotificationItem>(capi.get('/notifications', { params: { limit: 100 } })));
  const unread = q.data?.items.filter((n) => !n.read).length ?? 0;

  const markAll = async () => {
    try {
      await capi.post('/notifications/read-all');
      q.reload();
    } catch (e) {
      toast.apiError(e);
    }
  };

  const open = async (n: NotificationItem) => {
    if (!n.read) capi.post(`/notifications/${n.id}/read`).catch(() => undefined);
    const { href } = notificationText(n);
    if (href) router.push(href);
    else if (q.data) q.set({ ...q.data, items: q.data.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)) });
  };

  return (
    <>
      <PageTitle title="Notifications" subtitle={unread ? `${unread} unread` : 'You’re all caught up.'} action={unread ? <Button variant="outline" onClick={markAll}><CheckCheck className="mr-2 h-4 w-4" />Mark all as read</Button> : undefined} />
      <Async q={q}>
        {(r) => (
          <Panel flush>
            <List empty={<EmptyState icon={Bell} title="No notifications" description="Renewal reminders, document requests and replies from your agency appear here." />}>
              {r.items.map((n) => {
                const t = notificationText(n);
                return (
                  <button key={n.id} type="button" onClick={() => open(n)} className={cn('flex w-full items-start gap-3 px-5 py-3.5 text-left hover:bg-slate-50', !n.read && 'bg-primary-50/40')}>
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-primary-500')} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-[14px] text-slate-900', !n.read && 'font-semibold')}>{t.title}</span>
                      {t.body && <span className="block text-[13px] text-slate-600">{t.body}</span>}
                      <span className="block text-[12px] text-slate-400">{fmtDateTime(n.createdAt)}</span>
                    </span>
                  </button>
                );
              })}
            </List>
          </Panel>
        )}
      </Async>
    </>
  );
}
