'use client';

import React from 'react';
import { CheckCheck } from 'lucide-react';
import { Btn } from '@/features/compensation/components/shared/Buttons';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { showError, showSuccess } from '@/lib/toast';
import { messageOf } from '@/lib/api/errors';
import { approveAllWaiting } from '../api/approvals.api';

interface Props {
  /** The approval request type, as the engine names it (leave, compoff, exit_case...). */
  requestType: string;
  /** Narrows a type the server splits (comp-off: comp_off or paid). */
  kind?: string;
  /** What the confirm names, lower case: "leave requests". */
  noun: string;
  onDone: () => void;
}

/**
 * Approves every request of one type waiting for the signed-in person now, as their own decision at their step.
 * Page filters do not apply: it is everything assigned to them and waiting, and never their own requests.
 */
export function ApproveAllButton({ requestType, kind, noun, onDone }: Props) {
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const ask = () => setConfirm({
    title: `Approve all ${noun} waiting for you?`,
    body: <p>Every one assigned to you and waiting for your decision is approved, whatever the filters on this page. Requests waiting on someone else are not touched.</p>,
    cta: 'Approve all',
    run: async () => {
      try {
        const res = await approveAllWaiting(requestType, kind);
        const left = res.more ? ' More are still waiting: approve all again.' : '';
        if (res.succeeded + res.failed === 0) showSuccess('Nothing is waiting for you');
        else if (res.failed) showError(`${res.succeeded} approved, ${res.failed} not: ${res.results.find((r) => !r.ok && r.message)?.message || 'open them one by one'}.${left}`);
        else showSuccess(`${res.succeeded} approved.${left}`);
      } catch (e) {
        showError(messageOf(e));
      }
      onDone();
    },
  });

  return (
    <>
      <Btn variant="primary" icon={<CheckCheck className="h-4 w-4" />} onClick={ask}>Approve all</Btn>
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
