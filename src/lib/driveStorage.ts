/**
 * Google Drive storage for the agency (Settings > Google Drive): types of
 * GET /v1/app/storage/google-drive and the wording shown to people. No token, Drive file id or folder
 * id ever reaches the browser; documents always open through Insuraa.
 */
import api from './api';

export type DriveBlockedReason = 'DRIVE_DISABLED' | 'DRIVE_COMPLIANCE_PENDING' | 'DRIVE_MISCONFIGURED';

export interface DriveStatus {
  mode: 'off' | 'mock' | 'live';
  available: boolean;
  blockedReason: DriveBlockedReason | null;
  account: {
    email: string;
    status: 'connected' | 'needs_reconnect';
    connectedAt: string;
    quota: { limit: number | null; usage: number; usageInDrive: number; checkedAt: string | null; percentUsed: number | null };
    storageFull: boolean;
    lastError: { code: string; at: string } | null;
    warningLevel: number | null;
  } | null;
  /**
   * onServer: still only on the Insuraa server (moved to Drive in the background when connected).
   * missing: in Drive but trashed, deleted or changed there (noticed in the background; part of inDrive).
   */
  documents: { inDrive: number; waiting: number; failed: number; onServer: number; missing?: number };
}

/** Where a document in a list is kept (backend driveDocuments.ts storageBadge). */
export type StorageBadge = 'server' | 'drive' | 'drive_missing' | 'copying' | 'copy_failed';

export const STORAGE_BADGE: Record<StorageBadge, { label: string; hint: string } | null> = {
  server: null,
  drive: { label: 'Google Drive', hint: "Stored in your agency's Google Drive" },
  drive_missing: { label: 'Missing in Drive', hint: "This file was moved to the trash, deleted or changed in your agency's Google Drive. Restore it there to open it again." },
  copying: { label: 'Copying to Drive', hint: 'Kept safely on the Insuraa server until the copy to Google Drive is confirmed' },
  copy_failed: { label: 'Drive copy failed', hint: 'Kept on the Insuraa server; an admin can try again in Settings' },
};

export const getDriveStatus = async (): Promise<DriveStatus> => (await api.get('/v1/app/storage/google-drive')).data.data;
/** Starts the connection: the browser then goes to Google's consent screen. */
export const startDriveConnect = async (): Promise<string> => (await api.post('/v1/app/storage/google-drive/connect')).data.data.url;
export const disconnectDrive = async (): Promise<DriveStatus> => (await api.post('/v1/app/storage/google-drive/disconnect')).data.data;
export const refreshDrive = async (): Promise<DriveStatus> => (await api.post('/v1/app/storage/google-drive/refresh')).data.data;
export const retryDriveCopies = async (): Promise<DriveStatus> => (await api.post('/v1/app/storage/google-drive/retry')).data.data;

/** 1.5 GB, 820 MB, 12 KB. */
export const formatStorage = (bytes: number | null | undefined): string => {
  if (bytes == null || !Number.isFinite(bytes)) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${i === 0 ? n : n < 10 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n)} ${units[i]}`;
};

/** Why Drive cannot be connected on this server. */
export const blockedMessage = (reason: DriveBlockedReason | null): string | null => {
  switch (reason) {
    case 'DRIVE_DISABLED':
      return 'Google Drive storage is not switched on for Insuraa yet. All documents are stored safely on the Insuraa server.';
    case 'DRIVE_COMPLIANCE_PENDING':
      return "Google Drive storage is waiting for Google's approval. All documents are stored safely on the Insuraa server until then.";
    case 'DRIVE_MISCONFIGURED':
      return 'Google Drive storage is not set up on this server yet. Please contact Insuraa support.';
    default:
      return null;
  }
};

/** The message for ?drive=error&reason=CODE after Google sends the browser back. */
export const connectErrorMessage = (reason: string | null): string => {
  switch (reason) {
    case 'DRIVE_OAUTH_STATE_INVALID':
      return 'The connection expired or was opened in another browser. Click "Connect Google Drive" again and finish within 10 minutes in this browser.';
    case 'DRIVE_ACCOUNT_IN_USE':
      return 'This Google account is already connected to another Insuraa agency. Use a different Google account, or contact Insuraa support.';
    case 'DRIVE_ONE_ACCOUNT_ONLY':
      return 'Your agency already has a Google account connected. Disconnect it first to use a different one.';
    case 'DRIVE_NOT_ALLOWED':
      return 'You no longer have permission to manage Google Drive storage for this agency.';
    case 'DRIVE_TENANT_UNAVAILABLE':
      return "Your agency's workspace is not active, so Google Drive could not be connected.";
    case 'DRIVE_DISABLED':
    case 'DRIVE_COMPLIANCE_PENDING':
      return 'Google Drive storage is not available yet.';
    default:
      return 'Google did not complete the connection. If you clicked Cancel, or unticked the Drive permission, try again and allow access.';
  }
};

/** Severity and text of the account's state, for the status line. */
export const accountState = (a: NonNullable<DriveStatus['account']>): { tone: 'success' | 'warning' | 'danger'; label: string; detail: string | null } => {
  if (a.status === 'needs_reconnect')
    return { tone: 'danger', label: 'Needs reconnecting', detail: 'Google no longer accepts Insuraa\'s access (the password was changed or access was removed). New documents are kept on the Insuraa server, and documents already in Drive cannot be opened until you reconnect the same Google account.' };
  if (a.storageFull)
    return { tone: 'danger', label: 'Storage full', detail: 'Your Google Drive is full. New documents are kept safely on the Insuraa server and will be copied once there is space. Free up space or upgrade your Google storage. Insuraa never uses another Google account.' };
  if (a.warningLevel !== null) return { tone: 'warning', label: 'Connected', detail: `Your Google Drive is ${a.warningLevel}% full or more. Free up space or upgrade your Google storage soon.` };
  return { tone: 'success', label: 'Connected', detail: null };
};
