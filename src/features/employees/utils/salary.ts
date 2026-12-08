import type { DebitRuleOptionDto, SalaryComponentOptionDto, TaxThresholdDto } from '../types/employees.dto';
import { ptSlabFor } from '@/features/payroll-setup/utils/professionalTax';

export type SalaryDriver = { source: 'ctc' | 'gross'; value: number };
export type ComponentMode = 'percent' | 'amount';
export interface ComponentInput {
  mode: ComponentMode;
  value: number;
}

export interface SalaryLine {
  componentId: number;
  name: string;
  amount: number;
  balancing: boolean;
  configured: boolean;
  basisLabel: string;
  input: ComponentInput;
}

export interface DebitView {
  rule: DebitRuleOptionDto;
  eligible: boolean;
  selected: boolean;
  reason: string;
  employee: number | null;
  employer: number | null;
  employerInCtc: boolean;
  /** The part of the employer share deducted from pay: all of it in CTC, less any EPF company share. */
  employerFromPay: number;
  monthly: number | null;
}

export interface SalaryPlan {
  gross: number;
  ctcAnnual: number;
  ctcMonthly: number;
  basic: number;
  employerPf: number;
  employerEsi: number;
  employerOnTop: number;
  deductions: number;
  takeHome: number;
  lines: SalaryLine[];
  debits: DebitView[];
  error: string | null;
}

export const PRIMARY_ONLY_CATEGORIES = new Set(['professional_tax', 'tds']);
const STATUTORY_CATEGORIES = new Set(['epf', 'esi', 'professional_tax', 'lwf', 'tds']);

const round = (n: number) => Math.round(n);
const num = (v: unknown, fallback: number) => {
  const n = Number(v);
  return v === undefined || v === null || v === '' || !Number.isFinite(n) ? fallback : n;
};

export function basicComponent(components: SalaryComponentOptionDto[]) {
  return components.find((c) => c.is_basic) || null;
}

export function balancingComponent(components: SalaryComponentOptionDto[]) {
  return components.find((c) => c.calculation_type === 'balance') || null;
}

export function defaultInputs(components: SalaryComponentOptionDto[]): Record<number, ComponentInput> {
  const out: Record<number, ComponentInput> = {};
  for (const c of components) {
    out[c.id] = c.calculation_type === 'percentage' ? { mode: 'percent', value: num(c.percentage_value, 0) } : { mode: 'amount', value: 0 };
  }
  return out;
}

export function inputsFromAmounts(
  components: SalaryComponentOptionDto[],
  amounts: { component_id: number; amount: number }[]
): Record<number, ComponentInput> {
  const base = defaultInputs(components);
  const byId = new Map(amounts.map((a) => [a.component_id, Number(a.amount)]));
  for (const c of components) {
    if (c.calculation_type === 'flat' && byId.has(c.id)) base[c.id] = { mode: 'amount', value: byId.get(c.id) || 0 };
  }
  return base;
}

/** Monthly gross a driver gives: CTC / 12, or the gross itself. */
export function driverGross(driver: SalaryDriver) {
  return Math.max(0, round(driver.source === 'ctc' ? driver.value / 12 : driver.value));
}

/**
 * Fixed component amounts scaled from `fromGross` to `toGross`, so a split that added up to the old gross adds up to
 * the new one (percent components follow the gross on their own). The rounding remainder goes to the largest amount.
 */
export function scaleInputs(inputs: Record<number, ComponentInput>, fromGross: number, toGross: number): Record<number, ComponentInput> {
  if (!(fromGross > 0) || !(toGross > 0) || fromGross === toGross) return inputs;
  const ratio = toGross / fromGross;
  const fixed = Object.entries(inputs).filter(([, i]) => i.mode === 'amount' && i.value > 0).map(([id, i]) => [Number(id), i.value] as const);
  if (!fixed.length) return inputs;
  const out = { ...inputs };
  for (const [id, v] of fixed) out[id] = { mode: 'amount', value: round(v * ratio) };
  const drift = round(fixed.reduce((s, [, v]) => s + v, 0) * ratio) - fixed.reduce((s, [id]) => s + out[id].value, 0);
  if (drift) {
    const [largest] = [...fixed].sort((x, y) => y[1] - x[1])[0];
    out[largest] = { mode: 'amount', value: out[largest].value + drift };
  }
  return out;
}

function buildLines(gross: number, components: SalaryComponentOptionDto[], inputs: Record<number, ComponentInput>) {
  const balancing = balancingComponent(components);
  const amounts = new Map<number, number>();
  const basic = basicComponent(components);

  for (const c of components) {
    const grossShare = c.calculation_type === 'percentage' && c.percentage_basis === 'gross';
    if ((c.calculation_type !== 'flat' && !grossShare) || c.id === balancing?.id) continue;
    const input = inputs[c.id] || { mode: 'amount', value: 0 };
    amounts.set(c.id, round(input.mode === 'percent' ? (gross * input.value) / 100 : input.value));
  }

  for (let pass = 0; pass < 4; pass += 1) {
    for (const c of components) {
      if (c.calculation_type !== 'percentage' || c.percentage_basis === 'gross') continue;
      const pct = (inputs[c.id]?.value ?? num(c.percentage_value, 0)) / 100;
      const base = c.percentage_basis === 'component' && c.basis_component_id
        ? amounts.get(c.basis_component_id) ?? 0
        : basic ? amounts.get(basic.id) ?? 0 : 0;
      amounts.set(c.id, round(base * pct));
    }
  }

  let others = [...amounts.entries()].reduce((sum, [, v]) => sum + v, 0);
  const rounded = components.filter((c) => c.id !== balancing?.id && (c.calculation_type === 'percentage' || inputs[c.id]?.mode === 'percent'));
  const drift = gross - others;
  if (!balancing && drift !== 0 && Math.abs(drift) <= rounded.length) {
    const target = [...rounded].reverse().find((c) => c.id !== basic?.id) || rounded[rounded.length - 1];
    amounts.set(target.id, (amounts.get(target.id) ?? 0) + drift);
    others += drift;
  }
  if (balancing) amounts.set(balancing.id, round(gross - others));

  const nameById = new Map(components.map((c) => [c.id, c.name]));
  const lines: SalaryLine[] = components.map((c) => {
    const input = inputs[c.id] || { mode: 'amount', value: 0 };
    let basisLabel = input.mode === 'percent' ? 'of gross' : 'fixed';
    if (c.calculation_type === 'percentage') {
      basisLabel = c.percentage_basis === 'gross'
        ? 'of gross'
        : c.percentage_basis === 'component'
          ? `of ${nameById.get(c.basis_component_id || 0) || 'component'}`
          : `of ${basic?.name || 'Basic'}`;
    }
    if (c.id === balancing?.id) basisLabel = 'balance';
    return {
      componentId: c.id,
      name: c.name,
      amount: amounts.get(c.id) ?? 0,
      balancing: c.id === balancing?.id,
      configured: c.calculation_type === 'percentage',
      basisLabel,
      input,
    };
  });

  const remainder = balancing ? amounts.get(balancing.id) ?? 0 : gross - others;
  const needsBasic = !basic && components.some((c) => c.calculation_type === 'percentage' && c.percentage_basis === 'basic');
  const error = needsBasic
    ? 'A component is set as "% of Basic" but no component is marked as Basic in Payroll Setup.'
    : remainder < 0
    ? 'Components add up to more than monthly gross. Lower a percentage or amount.'
    : !balancing && Math.abs(remainder) > 1
      ? 'Components must add up to monthly gross.'
      : null;
  return { lines, basic: basic ? amounts.get(basic.id) ?? 0 : 0, error };
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function limit(rule: DebitRuleOptionDto | null, key: string) {
  return num(rule?.config?.[key], Infinity);
}

function pfWage(rule: DebitRuleOptionDto, lines: SalaryLine[], basic: number) {
  const named = String(rule.config?.componentName || '').trim().toLowerCase();
  return named ? lines.find((l) => l.name.trim().toLowerCase() === named)?.amount ?? basic : basic;
}

function pfCapped(rule: DebitRuleOptionDto, wage: number) {
  return rule.config?.applyCeiling === false ? wage : Math.min(wage, limit(rule, 'wageCeiling'));
}

export function employerInCtc(rule: DebitRuleOptionDto | null) {
  return Boolean(rule?.config?.employerInCtc);
}

function employerPf(rule: DebitRuleOptionDto | null, on: boolean, lines: SalaryLine[], basic: number) {
  if (!rule || !on) return 0;
  return round((pfCapped(rule, pfWage(rule, lines, basic)) * num(rule.config?.employerRate, 0)) / 100);
}

/** What the company pays itself of an in-CTC employer PF share, for a full month (as payroll does at full attendance). */
function pfCompanyPart(rule: DebitRuleOptionDto, share: number, lines: SalaryLine[], basic: number) {
  const cfg = rule.config || {};
  const value = num(cfg.companyShareValue, 0);
  switch (cfg.companyShareType) {
    case 'fixed':
      return Math.min(value, share);
    case 'share_percent':
      return Math.min(round((share * value) / 100), share);
    case 'component_percent': {
      const named = String(cfg.companyShareComponent || cfg.componentName || '').trim().toLowerCase();
      const base = lines.find((l) => l.name.trim().toLowerCase() === named)?.amount ?? (named === 'basic' ? basic : 0);
      return Math.min(round((base * value) / 100), share);
    }
    default:
      return 0;
  }
}

/** What the company pays itself of a non-statutory deduction, for a full month (as payroll does at full attendance). */
function customCompanyPart(rule: DebitRuleOptionDto, total: number, lines: SalaryLine[]) {
  const cfg = rule.config || {};
  const value = num(cfg.companyShareValue, 0);
  let part = 0;
  if (cfg.companyShareType === 'fixed') part = value;
  if (cfg.companyShareType === 'share_percent') part = (total * value) / 100;
  if (cfg.companyShareType === 'component_percent') {
    part = ((lines.find((l) => l.componentId === Number(cfg.companyShareComponentId))?.amount ?? 0) * value) / 100;
  }
  return Math.min(Math.max(part, 0), total);
}

function employerEsi(rule: DebitRuleOptionDto | null, on: boolean, gross: number) {
  if (!rule || !on || gross > limit(rule, 'eligibilityCeiling')) return 0;
  return round((gross * num(rule.config?.employerRate, 0)) / 100);
}

/** `siteState` is the work state when one is picked, else the primary site's state. */
function stateMatches(rule: DebitRuleOptionDto, siteState: string | null) {
  const ruleState = String(rule.config?.state || '').trim();
  if (!ruleState) return { ok: true, reason: 'Applies to all states' };
  if (!siteState) return { ok: true, reason: `For ${ruleState}` };
  const ok = ruleState.toLowerCase() === siteState.trim().toLowerCase();
  return { ok, reason: ok ? `Work state is ${siteState}` : `Rule is for ${ruleState}, work state is ${siteState}` };
}

interface AutoContext {
  gross: number;
  basic: number;
  lines: SalaryLine[];
  siteState: string | null;
  gender: string | null;
  tax: TaxThresholdDto | null;
}

function autoDebit(rule: DebitRuleOptionDto, c: AutoContext) {
  switch (rule.category) {
    case 'epf': {
      const ceiling = limit(rule, 'wageCeiling');
      const wage = pfWage(rule, c.lines, c.basic);
      if (!Number.isFinite(ceiling)) return { eligible: true, auto: true, reason: 'Applies to all employees' };
      return wage <= ceiling
        ? { eligible: true, auto: true, reason: `Mandatory: PF wage ${inr(wage)} is within ${inr(ceiling)}` }
        : { eligible: true, auto: false, reason: `Optional: PF wage ${inr(wage)} is above ${inr(ceiling)}` };
    }
    case 'esi': {
      const ceiling = limit(rule, 'eligibilityCeiling');
      if (!Number.isFinite(ceiling)) return { eligible: true, auto: true, reason: 'Applies to all employees' };
      return c.gross <= ceiling
        ? { eligible: true, auto: true, reason: `Gross ${inr(c.gross)} is within ${inr(ceiling)}` }
        : { eligible: false, auto: false, reason: `Not applicable: gross above ${inr(ceiling)}` };
    }
    case 'professional_tax': {
      const m = stateMatches(rule, c.siteState);
      const slab = ptSlabFor(rule.config, c.gross, c.gender);
      const nil = !slab || (slab.amount === 0 && !slab.specialAmount);
      const who = slab && slab.gender !== 'all' ? ` (${slab.gender})` : '';
      if (m.ok && nil) return { eligible: true, auto: false, reason: `Nil slab${who} for gross ${inr(c.gross)}` };
      return { eligible: true, auto: m.ok, reason: m.reason };
    }
    case 'lwf': {
      const m = stateMatches(rule, c.siteState);
      return { eligible: true, auto: m.ok, reason: m.reason };
    }
    case 'tds': {
      if (!c.tax) return { eligible: true, auto: false, reason: 'Tax slabs for this year are not set up' };
      const annual = c.gross * 12;
      const free = c.tax.tax_free_up_to;
      const regime = `${c.tax.regime} regime, FY ${c.tax.financial_year}`;
      if (free === null) return { eligible: true, auto: false, reason: `No tax at any income (${regime})` };
      return annual > free
        ? { eligible: true, auto: true, reason: `Taxable: ${inr(annual)}/yr is above ${inr(free)} (${regime})` }
        : { eligible: true, auto: false, reason: `Not taxable up to ${inr(free)}/yr (${regime})` };
    }
    default:
      return { eligible: true, auto: false, reason: 'Optional: tick to apply' };
  }
}

function employeeDeduction(rule: DebitRuleOptionDto, gross: number, basic: number, lines: SalaryLine[], gender: string | null): number | null {
  const cfg = rule.config || {};
  switch (rule.category) {
    case 'epf':
      return round((pfCapped(rule, pfWage(rule, lines, basic)) * num(cfg.rate, 0)) / 100);
    case 'esi':
      return gross <= limit(rule, 'eligibilityCeiling') ? round((gross * num(cfg.rate, 0)) / 100) : 0;
    case 'professional_tax':
      return ptSlabFor(cfg, gross, gender)?.amount ?? 0;
    case 'lwf':
      return (cfg.frequency ?? rule.frequency) === 'monthly' ? num(cfg.amount, 0) : null;
    case 'tds':
      return null;
    default: {
      if (rule.frequency && rule.frequency !== 'monthly') return null;
      let amount: number | null = null;
      if (rule.debit_type === 'fixed') amount = num(rule.fixed_amount, 0);
      if (rule.debit_type === 'percentage') {
        const base = rule.reference_amount === 'breakdown_item'
          ? lines.find((l) => l.componentId === rule.breakdown_item_id)?.amount ?? 0
          : gross;
        amount = (base * num(rule.percentage_value, 0)) / 100;
      }
      if (rule.debit_type === 'slab') {
        // Same as payroll: the band is picked on the monthly basis, the last band at or below it applies.
        const slab = (cfg as { slab?: { basis?: string; component_id?: number; bands?: { from: number; type: string; value: number }[] } }).slab;
        const base = slab?.basis === 'basic' ? basic
          : slab?.basis === 'component' ? lines.find((l) => l.componentId === slab.component_id)?.amount ?? 0
            : gross;
        const band = [...(slab?.bands ?? [])].sort((a, b) => a.from - b.from).filter((b) => base >= b.from).pop();
        amount = band ? (band.type === 'percentage' ? (base * num(band.value, 0)) / 100 : num(band.value, 0)) : 0;
      }
      if (amount === null) return null;
      const total = rule.max_cap !== null && rule.max_cap !== undefined ? Math.min(amount, rule.max_cap) : amount;
      return round(total - customCompanyPart(rule, total, lines));
    }
  }
}

export function computeSalary(args: {
  driver: SalaryDriver;
  components: SalaryComponentOptionDto[];
  inputs: Record<number, ComponentInput>;
  debitRules: DebitRuleOptionDto[];
  debitOverrides: Record<number, boolean>;
  siteState: string | null;
  gender: string | null;
  tax: TaxThresholdDto | null;
  primary?: boolean;
}): SalaryPlan {
  const { driver, components, inputs, debitRules, debitOverrides, siteState, gender, tax, primary = true } = args;
  const gross = driverGross(driver);
  const ctcAnnual = driver.source === 'ctc' ? Math.max(0, round(driver.value)) : gross * 12;
  const { lines, basic, error } = buildLines(gross, components, inputs);

  const autoContext: AutoContext = { gross, basic, lines, siteState, gender, tax };
  const autos = debitRules.map((rule) => (!primary && PRIMARY_ONLY_CATEGORIES.has(rule.category)
    ? { eligible: false, auto: false, reason: 'Deducted by primary company' }
    : autoDebit(rule, autoContext)));
  const wanted = debitRules.map((rule, i) => autos[i].eligible && (debitOverrides[rule.id] ?? autos[i].auto));
  // Only one rule of a statutory category applies to an employee (payroll refuses two):
  // a rule ticked by hand wins, else the first one.
  const statutoryPick = new Map<string, number>();
  debitRules.forEach((rule, i) => {
    if (!rule.is_statutory || !wanted[i]) return;
    const current = statutoryPick.get(rule.category);
    if (current === undefined || (debitOverrides[rule.id] === true && debitOverrides[current] !== true)) statutoryPick.set(rule.category, rule.id);
  });
  const debits: DebitView[] = debitRules.map((rule, i) => {
    const picked = statutoryPick.get(rule.category);
    const other = Boolean(rule.is_statutory) && wanted[i] && picked !== rule.id;
    const auto = other ? { ...autos[i], reason: 'Another rule of this kind applies' } : autos[i];
    const selected = wanted[i] && !other;
    const employee = selected ? employeeDeduction(rule, gross, basic, lines, gender) : null;
    let employer: number | null = null;
    if (selected && rule.category === 'epf') employer = employerPf(rule, true, lines, basic);
    if (selected && rule.category === 'esi') employer = employerEsi(rule, true, gross);
    const inCtc = employer !== null && employerInCtc(rule);
    const company = inCtc && rule.category === 'epf' ? pfCompanyPart(rule, employer ?? 0, lines, basic) : 0;
    const employerFromPay = inCtc ? (employer ?? 0) - company : 0;
    return {
      rule,
      eligible: auto.eligible,
      selected,
      reason: auto.reason,
      employee,
      employer,
      employerInCtc: inCtc,
      employerFromPay,
      monthly: employee === null ? null : employee + employerFromPay,
    };
  });

  const pfView = debits.find((d) => d.selected && d.rule.category === 'epf');
  const esiView = debits.find((d) => d.selected && d.rule.category === 'esi');
  const employerOnTop = debits.reduce((sum, d) => sum + (d.employer ? d.employer - d.employerFromPay : 0), 0);
  const deductions = debits.reduce((sum, d) => sum + (d.monthly ?? 0), 0);

  return {
    gross,
    ctcAnnual,
    ctcMonthly: round(ctcAnnual / 12),
    basic,
    employerPf: pfView?.employer ?? 0,
    employerEsi: esiView?.employer ?? 0,
    employerOnTop,
    deductions,
    takeHome: Math.max(gross - deductions, 0),
    lines,
    debits,
    error: gross > 0 ? error : null,
  };
}

export function statutoryClash(plan: SalaryPlan) {
  const seen = new Map<string, string>();
  for (const d of plan.debits) {
    if (!d.selected || !STATUTORY_CATEGORIES.has(d.rule.category)) continue;
    const prev = seen.get(d.rule.category);
    if (prev) return `${d.rule.name} and ${prev} are the same statutory deduction. Keep one.`;
    seen.set(d.rule.category, d.rule.name);
  }
  return null;
}

export function formatInr(n: number | null | undefined) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}
