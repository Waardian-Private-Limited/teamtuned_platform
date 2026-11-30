'use client';

import React from 'react';
import Link from 'next/link';
import { Lock, PencilLine } from 'lucide-react';
import { InfoRow, Section } from '@/components/ui/FormControls';
import { usePermission } from '@/lib/hooks/usePermission';
import { useCompensationSettings } from '@/features/compensation/hooks/useCompensationSettings';
import type { CompEmployeeDto } from '@/features/compensation/types/compensation.dto';
import { RevisionFormDialog } from '@/features/salary-revisions/components/components/RevisionFormDialog';
import type { ManageableSubOrg } from '@/features/sub-organizations/hooks/useManageableSubOrgs';
import { month } from '@/features/compensation/utils/format';
import type { FormOptionsDto } from '../../types/employees.dto';
import type { SalaryLock } from '../../hooks/useEmployeeForm';
import { subOrgKey } from '../../utils/allocations';
import { formatInr } from '../../utils/salary';

interface Props {
  lock: SalaryLock;
  subOrgs: ManageableSubOrg[];
  optionsByKey: Record<string, FormOptionsDto>;
  revisionsHref: string;
  /** Set when editing a saved employee: enables "Revise salary" here. */
  employee: CompEmployeeDto | null;
  onRevised: () => void;
}

/** Opens a correction revision for the employee; it needs the revision add permission. */
function ReviseSalary({ employee, onRevised }: { employee: CompEmployeeDto; onRevised: () => void }) {
  const settings = useCompensationSettings(null);
  // Captured on click so the dialog gets a stable `initial` while it is open.
  const [initial, setInitial] = React.useState<{ employee: CompEmployeeDto; type: string } | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => setInitial({ employee, type: 'correction' })}
        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--tt-primary)] px-3.5 text-xs font-semibold text-[var(--tt-on-primary)] transition-opacity hover:opacity-90 sm:text-sm"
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
    </>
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
            Payroll is finalized from {month(lock.month)}, so salary is changed by a revision. Pick the date it applies from, the
            deductions, and whether finalized months get arrears. History is in{' '}
            <Link href={revisionsHref} className="font-semibold underline underline-offset-2">Increments &amp; Promotions</Link>.
          </p>
        </div>
        {canRevise && employee && <ReviseSalary employee={employee} onRevised={onRevised} />}
      </div>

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
