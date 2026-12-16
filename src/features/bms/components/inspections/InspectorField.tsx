'use client';

import React from 'react';
import { useAuth } from '@/context/AuthContext';
import { Field, PersonPicker } from '@/features/quality-safety/components/parts';
import type { Ref } from '@/features/quality-safety/types/qs.types';
import { PickOne } from '../ui';

/** Who inspects: always one named person, me or someone picked who works at the site. */
export interface Inspector { mode: 'me' | 'pick'; person: Ref | null }

/** The signed-in person's employee id; null when the login has no employee (then only "Pick a person"). */
export function useMyEmployeeId(): number | null {
  const { employee_id: employeeId, employee } = useAuth();
  return employeeId ?? employee?.id ?? null;
}

/** Start on "Me"; on a person already set (not me), start on "Pick a person" with them. */
export function startInspector(meId: number | null, current?: Ref | null): Inspector {
  if (current && current.id !== meId) return { mode: 'pick', person: current };
  return meId ? { mode: 'me', person: null } : { mode: 'pick', person: null };
}

/** The employee id to send as `assigned_to`, or null when nobody is chosen yet. */
export const inspectorId = (v: Inspector, meId: number | null) => (v.mode === 'me' ? meId : v.person?.id ?? null);

/** "Who inspects": Me or Pick a person; the person picker lists only people working at the site. */
export function InspectorField({ siteId, value, onChange, error, meId }: {
  siteId: number; value: Inspector; onChange: (v: Inspector) => void; error?: string; meId: number | null;
}) {
  const options: { value: Inspector['mode']; label: string }[] = [...(meId ? [{ value: 'me' as const, label: 'Me' }] : []), { value: 'pick', label: 'Pick a person' }];
  return (
    <Field label="Who inspects" required error={error} hint={value.mode === 'me' ? 'You inspect it.' : 'Only people working at this site.'}>
      <div className="space-y-2">
        <PickOne<Inspector['mode']> label="Who inspects" value={value.mode} error={error} options={options} onChange={(mode) => onChange({ mode, person: mode === 'pick' ? value.person : null })} />
        {value.mode === 'pick' && (
          <PersonPicker ariaLabel="Person who inspects" siteId={siteId} value={value.person} error={error} exclude={meId} placeholder="Search someone at this site"
            onChange={(person) => onChange({ mode: 'pick', person })} />
        )}
      </div>
    </Field>
  );
}
