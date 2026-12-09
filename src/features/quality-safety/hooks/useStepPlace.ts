'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { QsGeo, QsStepPlace } from '../types/qs.types';

// Where and when a step is done, sent with every step (`geo`, `captured_at`). Best effort: the device is asked once when
// the form opens, so the place is usually ready by Submit. With the kind's `gps: 'required'` (raise, respond), Submit
// waits for a place and says why when there is none; otherwise a step never waits long and goes without one.

const OPTIONS: PositionOptions = { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 };
/** A place older than this is asked for again at Submit (the cached one is still used if the device does not answer). */
const STALE_MS = 2 * 60000;
/** How long Submit waits for a place when location is only recorded. */
const RECORD_WAIT_MS = 3000;

export type PlaceState = 'off' | 'locating' | 'ready' | 'failed';

const sleep = (ms: number) => new Promise<null>((r) => { setTimeout(() => r(null), ms); });

function why(err: GeolocationPositionError | null): string {
  if (err?.code === 1) return 'Location is blocked. Allow location for this site in the browser settings, then retry';
  if (err?.code === 3) return 'Location took too long. Move to open sky and retry';
  return 'Could not get your location. Turn on location and retry';
}

export interface StepPlace {
  state: PlaceState;
  geo: QsGeo | null;
  /** Why there is no place (device refused or timed out). */
  error: string;
  required: boolean;
  /** Ask the device again. */
  retry: () => void;
  /**
   * The place and time to send with a step, taken at Submit. `missing`: location is required and there is none: do not
   * send; show `error` on the location row.
   */
  take: () => Promise<{ place: QsStepPlace; missing: boolean }>;
}

/** `active`: ask the device now (when the form or page with a step opens). `required`: the kind's form needs location. */
export function useStepPlace({ active = true, required = false }: { active?: boolean; required?: boolean } = {}): StepPlace {
  const [geo, setGeo] = useState<QsGeo | null>(null);
  const [state, setState] = useState<PlaceState>('off');
  const [error, setError] = useState('');
  const at = useRef(0);
  const last = useRef<QsGeo | null>(null);
  const pending = useRef<Promise<QsGeo | null> | null>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const locate = useCallback((): Promise<QsGeo | null> => {
    if (pending.current) return pending.current;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setState('failed');
      setError('This device or browser cannot share its location');
      return Promise.resolve(null);
    }
    setState('locating');
    setError('');
    const p = new Promise<QsGeo | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const g: QsGeo = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null };
          last.current = g;
          at.current = Date.now();
          if (live.current) { setGeo(g); setState('ready'); }
          resolve(g);
        },
        (err) => {
          if (live.current) { setState(last.current ? 'ready' : 'failed'); setError(last.current ? '' : why(err)); }
          resolve(null);
        },
        OPTIONS,
      );
    });
    pending.current = p.finally(() => { pending.current = null; });
    return pending.current;
  }, []);

  useEffect(() => { if (active) void locate(); }, [active, locate]);

  const take = useCallback(async () => {
    const captured_at = new Date().toISOString();
    let g = last.current;
    if (!g || Date.now() - at.current > STALE_MS) {
      const fresh = await Promise.race([locate(), sleep(required ? OPTIONS.timeout! + 500 : RECORD_WAIT_MS)]);
      g = fresh || last.current;
    }
    return { place: g ? { geo: g, captured_at } : { captured_at }, missing: required && !g };
  }, [locate, required]);

  return { state, geo, error, required, retry: () => { void locate(); }, take };
}
