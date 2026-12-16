'use client';

import React from 'react';
import { Sparkles } from 'lucide-react';
import { messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { Btn } from '@/features/performance/components/ui';
import * as api from '../../api/setup.api';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "Use the usual checklists": copies the starter checklists and workflows the account does not have yet. */
export function useInstallLibrary(onDone: () => void) {
  const [busy, setBusy] = React.useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const r = await api.installLibrary();
      showSuccess(r.checklists || r.workflows
        ? `Added ${[r.checklists ? plural(r.checklists, 'checklist') : '', r.workflows ? plural(r.workflows, 'workflow') : ''].filter(Boolean).join(' and ')}`
        : 'You already have all the usual checklists');
      onDone();
    } catch (e) { showError(messageOf(e)); } finally { setBusy(false); }
  };
  return { busy, run };
}

/** The big start: shown when there is nothing yet. */
export function LibraryStart({ title, text, busy, onClick, canSetup }: { title: string; text: string; busy: boolean; onClick: () => void; canSetup: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-10 text-center">
      <p className="text-base font-bold text-fg">{title}</p>
      <p className="max-w-md text-sm text-fg-muted">{canSetup ? text : 'Someone who manages BMS settings adds them here.'}</p>
      {canSetup && (
        <Btn icon={Sparkles} loading={busy} onClick={onClick} className="h-12 px-6 text-sm">Use the usual checklists</Btn>
      )}
      {canSetup && <p className="text-[11px] text-fg-muted">Slab cycle (shuttering, reinforcement, MEP, pour card, post-pour, de-shuttering), brickwork, plaster and waterproofing. Change them any time.</p>}
    </div>
  );
}
