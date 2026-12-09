'use client';

import { useCallback, useEffect, useState } from 'react';
import { messageOf } from '@/lib/api/errors';
import * as api from '../api/qs.api';
import type { QsSettings } from '../types/qs.types';

// Each kind's form (fields shown, their names, photo and video rules) and lists, for pages that show saved records.
// They change rarely: one fetch for the life of the page, refreshed when the settings page saves.
let cache: Promise<QsSettings> | null = null;
const listeners = new Set<(s: QsSettings) => void>();

function load(): Promise<QsSettings> {
  if (!cache) cache = api.settings().catch((e) => { cache = null; throw e; });
  return cache;
}

/** After a save on the settings page: every open page takes the new forms and lists. */
export function rememberQsSettings(s: QsSettings) {
  cache = Promise.resolve(s);
  listeners.forEach((fn) => fn(s));
}

/** The organization's forms and lists per kind (GET /settings), shared across the page. */
export function useQsSettings() {
  const [data, setData] = useState<QsSettings | null>(null);
  const [error, setError] = useState('');
  const fetch = useCallback(() => {
    let live = true;
    setError('');
    load().then((s) => { if (live) setData(s); }).catch((e) => { if (live) setError(messageOf(e)); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    const stop = fetch();
    listeners.add(setData);
    return () => { stop(); listeners.delete(setData); };
  }, [fetch]);
  return { data, error, loading: !data && !error, retry: fetch };
}
