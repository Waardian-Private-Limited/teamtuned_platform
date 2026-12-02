import type { FormOptionsDto, SalaryAllocationDto } from '../types/employees.dto';
import { computeSalary, defaultInputs, driverGross, inputsFromAmounts, scaleInputs, type ComponentInput, type SalaryDriver, type SalaryPlan } from './salary';

export interface AllocationSeed {
  breakdown: { component_id: number; amount: number }[];
  debitIds: number[];
  /** Monthly gross the breakdown was split for. */
  gross?: number;
}

export interface AllocationDraft {
  key: number;
  subOrganizationId: number | null;
  isPrimary: boolean;
  driver: SalaryDriver;
  componentInputs: Record<number, ComponentInput>;
  debitOverrides: Record<number, boolean>;
  initFor: string | null;
  seed: AllocationSeed | null;
  /** The split HR last set and the gross it was for: fixed amounts are scaled from it when the CTC or gross changes. */
  scaleBase: { gross: number; inputs: Record<number, ComponentInput> } | null;
}

export interface AllocationPayload {
  sub_organization_id: number | null;
  is_primary: boolean;
  ctc: number | null;
  monthly_gross: number;
  salary_breakdown: { component_id: number; amount: number }[];
  debit_ids: number[];
}

export const subOrgKey = (id: number | null | undefined) => String(id ?? 0);

let sequence = 0;

export function newAllocation(subOrganizationId: number | null, isPrimary: boolean, patch: Partial<AllocationDraft> = {}): AllocationDraft {
  sequence += 1;
  return {
    key: sequence,
    subOrganizationId,
    isPrimary,
    driver: { source: 'ctc', value: 0 },
    componentInputs: {},
    debitOverrides: {},
    initFor: null,
    seed: null,
    scaleBase: null,
    ...patch,
  };
}

export function allocationFromSnapshot(a: {
  sub_organization_id: number | null;
  is_primary: boolean;
  ctc: number | null;
  gross: number;
  breakdown: { component_id: number; amount: number }[];
  debit_ids: number[];
}): AllocationDraft {
  return newAllocation(a.sub_organization_id, Boolean(a.is_primary), {
    driver: a.ctc ? { source: 'ctc', value: Number(a.ctc) } : { source: 'gross', value: Number(a.gross) || 0 },
    seed: { breakdown: a.breakdown || [], debitIds: a.debit_ids || [], gross: Number(a.gross) || undefined },
  });
}

export function allocationFromDto(a: SalaryAllocationDto): AllocationDraft {
  return allocationFromSnapshot({
    sub_organization_id: a.sub_organization_id,
    is_primary: a.is_primary,
    ctc: a.ctc,
    gross: a.monthly_gross,
    breakdown: a.salary_breakdown,
    debit_ids: a.debit_ids,
  });
}

export function initAllocation(a: AllocationDraft, dto: FormOptionsDto): AllocationDraft {
  const seeded = a.seed?.breakdown.length
    ? inputsFromAmounts(dto.salary_components, a.seed.breakdown)
    : defaultInputs(dto.salary_components);
  const debitOverrides: Record<number, boolean> = {};
  if (a.seed) for (const rule of dto.debit_rules) debitOverrides[rule.id] = a.seed.debitIds.includes(rule.id);
  const baseGross = a.seed?.gross || driverGross(a.driver);
  // The CTC may have been changed before the components loaded: the stored split follows it.
  const componentInputs = scaleInputs(seeded, baseGross, driverGross(a.driver));
  return { ...a, componentInputs, debitOverrides, initFor: subOrgKey(a.subOrganizationId), seed: null, scaleBase: { gross: baseGross, inputs: seeded } };
}

/** A new CTC or gross. Fixed component amounts follow it from the split HR last set, so they keep adding up. */
export function withDriver(a: AllocationDraft, driver: SalaryDriver): Partial<AllocationDraft> {
  if (!a.scaleBase || a.initFor === null) return { driver };
  return { driver, componentInputs: scaleInputs(a.scaleBase.inputs, a.scaleBase.gross, driverGross(driver)) };
}

/** HR set a component by hand: that split, at today's gross, is what later CTC changes scale from. */
export function withInputs(a: AllocationDraft, componentInputs: Record<number, ComponentInput>): Partial<AllocationDraft> {
  return { componentInputs, scaleBase: { gross: driverGross(a.driver), inputs: componentInputs } };
}

export function initPending(list: AllocationDraft[], byKey: Record<string, FormOptionsDto>) {
  let changed = false;
  const next = list.map((a) => {
    const key = subOrgKey(a.subOrganizationId);
    const dto = byKey[key];
    if (!dto || a.initFor === key) return a;
    changed = true;
    return initAllocation(a, dto);
  });
  return changed ? next : list;
}

export function allocationPlan(
  a: AllocationDraft,
  dto: FormOptionsDto | undefined,
  ctx: { siteState: string | null; gender: string | null }
): SalaryPlan {
  return computeSalary({
    driver: a.driver,
    components: dto?.salary_components || [],
    inputs: a.componentInputs,
    debitRules: dto?.debit_rules || [],
    debitOverrides: a.debitOverrides,
    siteState: ctx.siteState,
    gender: ctx.gender,
    tax: dto?.tax ?? null,
    primary: a.isPrimary,
  });
}

export function allocationPayload(a: AllocationDraft, plan: SalaryPlan): AllocationPayload {
  return {
    sub_organization_id: a.subOrganizationId,
    is_primary: a.isPrimary,
    ctc: plan.gross > 0 ? plan.ctcAnnual : null,
    monthly_gross: plan.gross,
    salary_breakdown: plan.lines.map((l) => ({ component_id: l.componentId, amount: l.amount })),
    debit_ids: plan.debits.filter((d) => d.selected).map((d) => d.rule.id),
  };
}

export function allocationTotals(plans: SalaryPlan[]) {
  return {
    ctc: plans.reduce((s, p) => s + p.ctcAnnual, 0),
    gross: plans.reduce((s, p) => s + p.gross, 0),
  };
}

export function allocationErrorIndex(field: string | undefined) {
  const m = /^salary_allocations\[(\d+)\]/.exec(field || '');
  return m ? Number(m[1]) : null;
}
