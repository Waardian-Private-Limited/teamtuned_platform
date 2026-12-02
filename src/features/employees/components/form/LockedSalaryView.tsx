'use client';

import React from 'react';
import Link from 'next/link';
import { Lock, PencilLine, Wrench } from 'lucide-react';
import { InfoRow, Section } from '@/components/ui/FormControls';
import { usePermission } from '@/lib/hooks/usePermission';
import { useCompensationSettings } from '@/features/compensation/hooks/useCompensationSettings';
import type { CompEmployeeDto } from '@/features/compensation/types/compensation.dto';
import { RevisionFormDialog } from '@/features/salary-revisions/components/components/RevisionFormDialog';
import type { ManageableSubOrg } from '@/features/sub-organizations/hooks/useManageableSubOrgs';
import { month } from '@/features/compensation/utils/format';
import { formatDate } from '@/lib/datetime';
import type { FormOptionsDto } from '../../types/employees.dto';
import type { SalaryLock } from '../../hooks/useEmployeeForm';
import { subOrgKey } from '../../utils/allocations';
import { formatInr } from '../../utils/salary';

interface Props {
  lock: SalaryLock;
  subOrgs: ManageableSubOrg[];
  optionsByKey: Record<string, FormOptionsDto>;
  revisionsHref: string;
  /** Set when editing a saved employee: enables "Correct salary" and "Revise salary" here. */
  employee: CompEmployeeDto | null;
  onRevised: () => void;
}

const TYPE_LABEL: Record<string, string> = { correction: 'Correction', increment: 'Increment', promotion: 'Promotion' };

type Initial = { employee: CompEmployeeDto; type: string; from: 'joining' | 'after_payroll' };

const BTN = 'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors sm:text-sm';

/**
 * Salary changes for a locked employee, both through a revision (needs the revision add permission):
 * "Correct salary" fixes wrong salary data (e.g. a ₹1 placeholder) from the joining date;
 * "Revise salary" is an increment that starts after the last finalized payroll.
 */
function SalaryActions({ employee, onRevised }: { employee: CompEmployeeDto; onRevised: () => void }) {
  const settings = useCompensationSettings(null);
  // Captured on click so the dialog gets a stable `initial` while it is open.
  const [initial, setInitial] = React.useState<Initial | null>(null);
  return (
    <div className="flex shrink-0 flex-wrap gap-2">
      <button
        type="button"
        onClick={() => setInitial({ employee, type: 'correction', from: 'joining' })}
        className={`${BTN} bg-[var(--tt-primary)] text-[var(--tt-on-primary)] hover:opacity-90`}
      >
        <Wrench className="h-3.5 w-3.5" />
        Correct salary
      </button>
      <button
        type="button"
        onClick={() => setInitial({ employee, type: 'increment', from: 'after_payroll' })}
        className={`${BTN} border border-line bg-surface text-fg hover:bg-bg-subtle`}
      >
        <PencilLine className="h-3.5 w-3.5" />
        Revise salary
      </button>
      <RevisionFormDialog
        open={Boolean(initial)}
        initial={initial}
        revisionTypes={settings.data?.catalog.revision_types || []}
        onClose={() => setInitial(null)}
        onSaved={onRevised}
      />
    </div>
  );
}

export function LockedSalaryView({ lock, subOrgs, optionsByKey, revisionsHref, employee, onRevised }: Props) {
  const { can, hasPerm } = usePermission();
  const canRevise = Boolean(employee) && (can('COMP_ADD') || hasPerm('HR_MODE'));
  const multi = lock.allocations.length > 1;
  const totalCtc = lock.allocations.reduce((s, a) => s + Number(a.ctc ?? a.monthly_gross * 12), 0);
  const totalGross = lock.allocations.reduce((s, a) => s + Number(a.monthly_gross), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-fg" />
          <p className="text-xs text-fg sm:text-sm">
            Payroll is finalized from {month(lock.month)}, so salary is changed by a revision. Use Correct salary to fix wrong
            salary data from the joining date, or Revise salary for an increment. History is in{' '}
            <Link href={revisionsHref} className="font-semibold underline underline-offset-2">Increments &amp; Promotions</Link>.
          </p>
        </div>
        {canRevise && employee && <SalaryActions employee={employee} onRevised={onRevised} />}
      </div>

      {lock.openRevisions.length > 0 && (
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-fg-muted">Not applied yet</p>
          <ul className="mt-2 space-y-1.5">
            {lock.openRevisions.map((r) => (
              <li key={r.id} className="text-xs text-fg sm:text-sm">
                <span className="font-semibold">{TYPE_LABEL[r.revision_type] || 'Revision'} from {formatDate(r.effective_from)}</span>
                {' · '}
                {r.status === 'pending'
                  ? 'waiting for approval. The salary below changes once it is approved.'
                  : r.status === 'approved'
                    ? `approved, applies on ${formatDate(r.switch_on || r.effective_from)}.`
                    : 'saved as a draft. Submit it for the salary to change.'}
              </li>
            ))}
          </ul>
          <Link href={revisionsHref} className="mt-2 inline-block text-xs font-semibold underline underline-offset-2 sm:text-sm">
            Open in Increments &amp; Promotions
          </Link>
        </div>
      )}

      {lock.allocations.length === 0 && (
        <Section title="Compensation">
          <p className="text-xs text-fg-muted sm:text-sm">No salary recorded.</p>
        </Section>
      )}

      {lock.allocations.map((a, i) => {
        const name = subOrgs.find((s) => s.id === a.sub_organization_id)?.name || (multi ? `Company ${i + 1}` : 'Compensation');
        const rules = optionsByKey[subOrgKey(a.sub_organization_id)]?.debit_rules || [];
        const ruleName = (id: number) => rules.find((r) => r.id === id)?.name || `Deduction #${id}`;
        return (
          <Section key={`${a.sub_organization_id ?? 0}-${i}`} title={name} description={multi ? (a.is_primary ? 'Primary company' : 'Paying company') : undefined}>
            <div className="rounded-lg border border-line bg-bg-subtle/50 px-4 py-2">
              <InfoRow label="CTC (per year)" value={formatInr(a.ctc)} />
              <InfoRow label="Monthly gross" value={formatInr(a.monthly_gross)} />
            </div>
            {a.salary_breakdown.length > 0 && (
              <div className="mt-4 divide-y divide-line/60">
                {a.salary_breakdown.map((b) => (
                  <InfoRow key={b.component_id} label={b.name || `Component #${b.component_id}`} value={formatInr(b.amount)} />
                ))}
              </div>
            )}
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-fg-muted">Deductions</p>
              {a.debit_ids.length === 0 ? (
                <p className="text-xs text-fg-muted sm:text-sm">None</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {a.debit_ids.map((id) => (
                    <span key={id} className="rounded-md border border-line px-2 py-1 text-[11px] font-semibold text-fg">{ruleName(id)}</span>
                  ))}
                </div>
              )}
            </div>
          </Section>
        );
      })}

      {multi && (
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface p-4">
          <InfoRow label="Total CTC" value={formatInr(totalCtc)} />
          <InfoRow label="Total monthly gross" value={formatInr(totalGross)} />
        </div>
      )}
    </div>
  );
}
