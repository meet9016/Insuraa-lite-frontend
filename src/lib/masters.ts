/**
 * Master data from the backend (read once per page load and shared):
 * - useInsuranceTypes(): the Insurance Type Master (GET /v1/app/insurance-types) — names, the form
 *   each type uses (policy.type) and its sub-types. Used instead of hard-coded type lists.
 * - typeLabel(): a policy's type name from its master code (falls back to the form type).
 */
'use client';

import { useEffect, useState } from 'react';
import api from './api';
import { InsuranceTypeMaster } from '../types';

let cache: Promise<InsuranceTypeMaster[]> | null = null;

export const loadInsuranceTypes = (): Promise<InsuranceTypeMaster[]> => {
  cache ??= api.get('/v1/app/insurance-types').then(
    (r) => r.data.data as InsuranceTypeMaster[],
    (error) => {
      cache = null;
      throw error;
    }
  );
  return cache;
};

export const useInsuranceTypes = () => {
  const [types, setTypes] = useState<InsuranceTypeMaster[]>([]);
  useEffect(() => {
    let live = true;
    loadInsuranceTypes().then((t) => live && setTypes(t), () => live && setTypes([]));
    return () => {
      live = false;
    };
  }, []);
  return types;
};

export const typeLabel = (types: InsuranceTypeMaster[], code?: string | null, fallback?: string | null) => types.find((t) => t.code === code)?.name ?? code ?? fallback ?? '—';

/** The master type a policy form value belongs to (type code, else the form type). */
export const masterTypeFor = (types: InsuranceTypeMaster[], code?: string | null, formType?: string | null) =>
  types.find((t) => t.code === code) ?? types.find((t) => t.code === formType) ?? types.find((t) => t.formType === formType) ?? null;
