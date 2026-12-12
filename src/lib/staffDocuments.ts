/**
 * Documents fetched with this tab's staff session (agency files, policy PDFs, commission proofs),
 * through the tab's in-memory document cache (lib/documentCache.ts). Entries are scoped to the tab's
 * organization and cleared at sign-out or when the tab switches organization (lib/api.ts).
 */
import api, { getTabTenant } from './api';
import { fetchDocument, prefetchDocument } from './documentCache';

const scope = () => `staff:${getTabTenant() ?? ''}`;

export const fetchStaffDocument = (url: string, params: Record<string, unknown> = {}) => fetchDocument(api, url, { params, scope: scope() });

export const prefetchStaffDocument = (url: string, sizeBytes?: number, params: Record<string, unknown> = {}) => prefetchDocument(api, url, { params, scope: scope(), sizeBytes });
