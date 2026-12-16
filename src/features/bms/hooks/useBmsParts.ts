'use client';

import React from 'react';
import { useAuth } from '@/context/AuthContext';

/**
 * BMS parts sold one by one. BMS_FEATURE alone = Quality, Safety (observations, incidents), site setup and parties; every
 * other part needs its own feature too. With a part off nobody sees it, org admins included (the server answers 403).
 * Contract: QUALITY_SAFETY_DESIGN.md › Rollout by part.
 */
export const BMS_PART_FEATURE = {
  inspections: 'BMS_INSPECTIONS_FEATURE',
  concrete: 'BMS_CONCRETE_FEATURE',
  progress: 'BMS_PROGRESS_FEATURE',
  store: 'BMS_STORE_FEATURE',
  permits: 'BMS_PERMITS_FEATURE',
  documents: 'BMS_DOCUMENTS_FEATURE',
  dpr: 'BMS_DPR_FEATURE',
  commercial: 'BMS_COMMERCIAL_FEATURE',
} as const;
export type BmsPart = keyof typeof BMS_PART_FEATURE;
export type BmsParts = Record<BmsPart, boolean>;

/** Which BMS parts the organization has, from its features (the same list the sidebar and route guards read). */
export function useBmsParts(): BmsParts {
  const { organization } = useAuth();
  return React.useMemo(() => {
    const on = new Set((organization?.organization_features || []).map((f) => f.code.toUpperCase()));
    return Object.fromEntries(Object.entries(BMS_PART_FEATURE).map(([part, code]) => [part, on.has(code)])) as BmsParts;
  }, [organization]);
}
