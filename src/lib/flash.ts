/**
 * A toast that survives a redirect or reload, e.g. "Your session has expired" shown on the sign-in
 * page after the app sends the browser there. Kept in sessionStorage (this tab only) and shown
 * once by ToastProvider when the next page mounts.
 */
export type FlashKind = 'success' | 'error' | 'warning' | 'info';

const KEY = 'insuraa_flash';

export const flash = (kind: FlashKind, message: string) => {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ kind, message }));
  } catch {
    /* storage unavailable: the message is simply not shown */
  }
};

/** Reads and removes the pending flash message. */
export const takeFlash = (): { kind: FlashKind; message: string } | null => {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(KEY);
    const v = JSON.parse(raw) as { kind?: FlashKind; message?: string };
    return v.message ? { kind: v.kind ?? 'info', message: v.message } : null;
  } catch {
    return null;
  }
};
