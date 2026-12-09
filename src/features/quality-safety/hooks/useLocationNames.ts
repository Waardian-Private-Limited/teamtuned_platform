'use client';

import { useEffect, useMemo, useState } from 'react';
import { getLayout } from '@/features/site-layout/api/siteLayout.api';

// A record carries its tower / area id; the name comes from the site's layout. Layouts change rarely: one fetch per site
// for the life of the page.
const cache = new Map<number, Promise<Record<string, string>>>();

function namesOf(siteId: number) {
  let p = cache.get(siteId);
  if (!p) {
    p = getLayout(siteId)
      .then((r) => Object.fromEntries((r.layout.locations || []).map((l) => [l.id, l.name])))
      .catch(() => { cache.delete(siteId); return {}; });
    cache.set(siteId, p);
  }
  return p;
}

/** Tower / area names by site id, then location id. */
export function useLocationNames(siteIds: number[]): Record<number, Record<string, string>> {
  const key = useMemo(() => Array.from(new Set(siteIds.filter(Boolean))).sort((a, b) => a - b).join(','), [siteIds]);
  const [names, setNames] = useState<Record<number, Record<string, string>>>({});
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const ids = key.split(',').map(Number);
    Promise.all(ids.map(async (id) => [id, await namesOf(id)] as const)).then((pairs) => {
      if (live) setNames((cur) => ({ ...cur, ...Object.fromEntries(pairs) }));
    });
    return () => { live = false; };
  }, [key]);
  return names;
}

/** After a layout is saved, the next read fetches it again. */
export const forgetLocationNames = (siteId: number) => cache.delete(siteId);
