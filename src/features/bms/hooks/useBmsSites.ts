'use client';

import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { sites as qsSites } from '@/features/quality-safety/api/qs.api';
import { meta as inspectionsMeta } from '../api/inspections.api';
import { useBmsParts } from './useBmsParts';

/**
 * The sites a person reaches, for the site filter of the dashboard, scorecards and progress. From the inspections meta
 * when the organization has Inspections; else from Quality & Safety (BMS_FEATURE), since the inspections API is off then.
 */
export function useBmsSites() {
  const { inspections } = useBmsParts();
  return useAsync<{ sites: { id: number; name: string; code: string | null }[] }>(
    async () => (inspections ? inspectionsMeta() : qsSites()),
    [inspections],
  );
}
