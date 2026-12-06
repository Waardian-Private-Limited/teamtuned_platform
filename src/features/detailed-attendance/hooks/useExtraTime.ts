'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { messageOf } from '@/lib/api/errors';
import * as api from '../api/detailedAttendance.api';
import { toImpact } from '../types/detailed.mapper';
import type { ExtraTimeBody } from '../types/detailed.dto';
import type { ExtraTime, Impact } from '../types/detailed.model';

const PREVIEW_DELAY_MS = 400;
export const MAX_EXTRA_MINUTES = 24 * 60;

/** One figure on the form: the minutes shown, and whether it goes back to the policy instead. */
export interface ExtraField {
  tracked: boolean;
  minutes: number;
  toPolicy: boolean;
  /** HR set it before: "back to the policy" is offered. */
  setByHr: boolean;
  changed: boolean;
  set: (minutes: number) => void;
  usePolicy: (on: boolean) => void;
}

const clamp = (m: number) => Math.max(0, Math.min(MAX_EXTRA_MINUTES, Math.round(m)));

function useField(x: ExtraTime | null): ExtraField {
  const start = x ? x.minutes : 0;
  const [minutes, setMinutes] = useState(start);
  const [toPolicy, setToPolicy] = useState(false);
  useEffect(() => { setMinutes(start); setToPolicy(false); }, [start]);
  return {
    tracked: !!x?.tracked,
    minutes,
    toPolicy,
    setByHr: x?.setByHr !== null && x?.setByHr !== undefined,
    changed: toPolicy || minutes !== start,
    set: (m) => { setToPolicy(false); setMinutes(clamp(m)); },
    usePolicy: (on) => { setToPolicy(on); if (on) setMinutes(start); },
  };
}

const bodyOf = (f: ExtraField): number | null | undefined => (!f.tracked || !f.changed ? undefined : f.toPolicy ? null : f.minutes);

/**
 * The extra-time form: the day's overtime and night overtime as HR sets them (or hands back to the policy), the
 * reason, and what the engine says saving would do. The preview follows the figures as they change; an older answer
 * never replaces a newer one.
 */
export function useExtraTime(employeeId: number, date: string, extra: { overtime: ExtraTime; nightOt: ExtraTime } | null) {
  const overtime = useField(extra?.overtime ?? null);
  const nightOt = useField(extra?.nightOt ?? null);
  const [reason, setReason] = useState('');
  const [impact, setImpact] = useState<Impact | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useRef(0);

  const body: ExtraTimeBody = {};
  const ot = bodyOf(overtime);
  const night = bodyOf(nightOt);
  if (ot !== undefined) body.overtime_minutes = ot;
  if (night !== undefined) body.night_ot_minutes = night;
  const ready = ot !== undefined || night !== undefined;
  const key = JSON.stringify(body);

  useEffect(() => {
    if (!ready) { setImpact(null); setPreviewing(false); return undefined; }
    const id = ++run.current;
    const controller = new AbortController();
    setPreviewing(true);
    setError(null);
    const timer = setTimeout(() => {
      api.previewExtraTime(employeeId, date, JSON.parse(key) as ExtraTimeBody, controller.signal)
        .then((res) => { if (id === run.current) setImpact(toImpact(res.impact)); })
        .catch((e) => { if (id === run.current && !controller.signal.aborted) { setImpact(null); setError(messageOf(e)); } })
        .finally(() => { if (id === run.current) setPreviewing(false); });
    }, PREVIEW_DELAY_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [employeeId, date, key, ready]);

  const canSave = ready && reason.trim().length > 0 && !saving && !previewing && !!impact;

  const save = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      await api.setExtraTime(employeeId, date, { ...(JSON.parse(key) as ExtraTimeBody), reason: reason.trim() });
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setSaving(false);
    }
  }, [employeeId, date, key, reason]);

  return { overtime, nightOt, reason, setReason, impact, previewing, saving, error, ready, canSave, save };
}
