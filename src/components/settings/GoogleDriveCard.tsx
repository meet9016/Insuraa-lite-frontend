/**
 * Settings > Google Drive (members with storage.manage). The agency connects ITS OWN Google account
 * on Google's consent screen (Insuraa never sees the password), sees the connected address, status,
 * storage use and the documents copied / waiting / failed, and can disconnect or reconnect.
 * Google sends the browser back to /settings?drive=connected or ?drive=error&reason=CODE.
 * Nothing secret is ever in this page: the server keeps the tokens.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Cloud, HardDrive, RefreshCw, Unplug } from 'lucide-react';
import { getErrorMessage } from '../../lib/api';
import { accountState, blockedMessage, connectErrorMessage, disconnectDrive, DriveStatus, formatStorage, getDriveStatus, refreshDrive, retryDriveCopies, startDriveConnect } from '../../lib/driveStorage';
import { formatDate } from '../../lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { ErrorState, LoadingBlock } from '../ui/States';
import { DriveSetupGuide } from './DriveSetupGuide';
import { useConfirm } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';

const Notice = ({ tone, children }: { tone: 'success' | 'danger' | 'info'; children: React.ReactNode }) => {
  const styles = { success: 'bg-emerald-50 text-emerald-800', danger: 'bg-rose-50 text-rose-800', info: 'bg-slate-50 text-slate-700' };
  const Icon = tone === 'success' ? CheckCircle2 : AlertCircle;
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg p-3 text-[13px] ${styles[tone]}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
};

export const GoogleDriveCard = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState<DriveStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'connect' | 'refresh' | 'retry' | null>(null);
  const [returned, setReturned] = useState<{ ok: boolean; message: string } | null>(null);
  const [guide, setGuide] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setStatus(await getDriveStatus());
    } catch (err) {
      setError(getErrorMessage(err, 'Google Drive settings could not be loaded.'));
    }
  }, []);

  useEffect(() => {
    // Back from Google: show the outcome once, then clean the address bar.
    const params = new URLSearchParams(window.location.search);
    const drive = params.get('drive');
    if (drive === 'connected') setReturned({ ok: true, message: 'Google Drive is connected. New documents are stored in it, and documents already on the Insuraa server are moved there in the background.' });
    else if (drive === 'error') setReturned({ ok: false, message: connectErrorMessage(params.get('reason')) });
    if (drive) {
      params.delete('drive');
      params.delete('reason');
      const q = params.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}`);
    }
    load();
  }, [load]);

  const connect = async () => {
    setBusy('connect');
    try {
      window.location.assign(await startDriveConnect());
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not start the connection to Google.'));
      setBusy(null);
    }
  };

  const run = async (kind: 'refresh' | 'retry', fn: () => Promise<DriveStatus>, done: string) => {
    setBusy(kind);
    try {
      setStatus(await fn());
      toast.success(done);
    } catch (err) {
      toast.error(getErrorMessage(err, 'That did not work. Try again in a moment.'));
      await load();
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    const n = status?.documents.inDrive ?? 0;
    const ok = await confirm({
      title: 'Disconnect Google Drive?',
      message: (
        <>
          New documents will be stored on the Insuraa server.{' '}
          {n > 0 ? (
            <>
              <strong>{n} document{n === 1 ? ' is' : 's are'} stored in this Google Drive</strong> and stay there; they cannot be opened in Insuraa until you reconnect <strong>the same Google account</strong>.
            </>
          ) : (
            'No documents are stored in this Google Drive yet.'
          )}{' '}
          Nothing is deleted from your Drive.
        </>
      ),
      confirmLabel: 'Disconnect',
      action: async () => setStatus(await disconnectDrive()),
    });
    if (ok) toast.success('Google Drive disconnected.');
  };

  const a = status?.account ?? null;
  const state = a ? accountState(a) : null;
  const blocked = status ? blockedMessage(status.blockedReason) : null;
  const q = a?.quota;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2 text-base">
          <Cloud className="h-4 w-4 text-primary-600" />
          <span>Google Drive storage</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {returned && <Notice tone={returned.ok ? 'success' : 'danger'}>{returned.message}</Notice>}
        {error ? (
          <ErrorState compact message={error} onRetry={load} />
        ) : !status ? (
          <LoadingBlock lines={3} />
        ) : (
          <>
            <p className="text-[13px] text-slate-600">
              Store your agency&apos;s documents (KYC, policy PDFs, claim papers, receipts and commission proofs) in <strong>your own Google Drive</strong>, in an &quot;Insuraa&quot; folder organised by customer. You sign in on Google&apos;s page; Insuraa never sees your password and can only reach the files it creates. Documents customers upload in the Insuraa app always stay private on the Insuraa server.
            </p>

            {blocked && !a && <Notice tone="info">{blocked}</Notice>}

            {a ? (
              <div className="space-y-3 rounded-xl border border-slate-900/[0.08] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-slate-900">{a.email}</p>
                    <p className="text-[12.5px] text-slate-500">Connected {formatDate(a.connectedAt)}</p>
                  </div>
                  <Badge variant={state!.tone}>{state!.label}</Badge>
                </div>
                {state!.detail && <Notice tone={state!.tone === 'danger' ? 'danger' : 'info'}>{state!.detail}</Notice>}
                {blocked && <Notice tone="info">{blocked}</Notice>}

                <div>
                  <div className="mb-1 flex items-center justify-between text-[12.5px] text-slate-600">
                    <span className="flex items-center gap-1.5"><HardDrive className="h-3.5 w-3.5" />Storage</span>
                    <span>
                      {q?.checkedAt ? (q.limit ? `${formatStorage(q.usage)} of ${formatStorage(q.limit)} used` : `${formatStorage(q.usage)} used (no limit)`) : 'Not checked yet'}
                    </span>
                  </div>
                  {q?.limit ? (
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Google Drive storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, q.percentUsed ?? 0)}>
                      <div className={`h-full rounded-full ${(q.percentUsed ?? 0) >= 90 ? 'bg-rose-500' : (q.percentUsed ?? 0) >= 70 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, q.percentUsed ?? 0)}%` }} />
                    </div>
                  ) : null}
                  {q?.limit && q.checkedAt ? <p className="mt-1 text-[12px] text-slate-500">{formatStorage(Math.max(0, q.limit - q.usage))} available · checked {formatDate(q.checkedAt)}</p> : null}
                </div>

                <dl className="grid grid-cols-3 gap-2 text-center">
                  {[
                    ['In Google Drive', status.documents.inDrive],
                    ['Waiting to copy', status.documents.waiting],
                    ['Copy failed', status.documents.failed],
                  ].map(([label, n]) => (
                    <div key={label} className="rounded-lg bg-slate-50 p-2">
                      <dd className="text-[17px] font-semibold text-slate-900">{n}</dd>
                      <dt className="text-[12px] text-slate-500">{label}</dt>
                    </div>
                  ))}
                </dl>
                {status.documents.onServer > 0 && (
                  <p className="text-[12.5px] text-slate-600">
                    {status.documents.onServer} document{status.documents.onServer === 1 ? ' is' : 's are'} still on the Insuraa server; {status.documents.onServer === 1 ? 'it is' : 'they are'} moved to Drive in the background when there is space.
                  </p>
                )}
                {status.documents.failed > 0 && (
                  <p className="text-[12.5px] text-slate-600">Documents whose copy failed are kept safely on the Insuraa server and open normally.</p>
                )}
                {(status.documents.missing ?? 0) > 0 && (
                  <p className="text-[12.5px] text-amber-700">
                    {status.documents.missing} document{status.documents.missing === 1 ? ' was' : 's were'} moved to the trash, deleted or changed in your Google Drive and cannot be opened in Insuraa. Restore {status.documents.missing === 1 ? 'it' : 'them'} from the Drive trash to open {status.documents.missing === 1 ? 'it' : 'them'} again.
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {a.status === 'needs_reconnect' && status.available && (
                    <Button size="sm" onClick={connect} isLoading={busy === 'connect'}>Reconnect Google account</Button>
                  )}
                  {a.status === 'connected' && status.available && (
                    <Button size="sm" variant="outline" onClick={() => run('refresh', refreshDrive, 'Storage checked.')} isLoading={busy === 'refresh'}>
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Check storage
                    </Button>
                  )}
                  {status.documents.failed > 0 && status.available && (
                    <Button size="sm" variant="outline" onClick={() => run('retry', retryDriveCopies, 'Failed copies will be tried again.')} isLoading={busy === 'retry'}>Try failed copies again</Button>
                  )}
                  <Button size="sm" variant="outline" onClick={disconnect}>
                    <Unplug className="mr-1.5 h-3.5 w-3.5" />Disconnect
                  </Button>
                </div>
              </div>
            ) : status.available ? (
              <div className="space-y-2">
                <Button onClick={connect} isLoading={busy === 'connect'}>Connect Google Drive</Button>
                <p className="text-[12.5px] text-slate-500">One Google account per agency, ideally a fresh Gmail address made only for the agency&apos;s documents. Until it is connected, documents are stored on the Insuraa server; after connecting they are moved to Drive in the background.</p>
              </div>
            ) : null}
            {status.available && (!a || a.status === 'needs_reconnect') && (
              <div>
                <button type="button" className="text-[13px] font-semibold text-primary-700 underline" onClick={() => setGuide((g) => !g)} aria-expanded={guide}>
                  {guide ? 'Hide the guide' : 'How to connect, step by step (with pictures)'}
                </button>
                {guide && <div className="mt-3"><DriveSetupGuide /></div>}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};
