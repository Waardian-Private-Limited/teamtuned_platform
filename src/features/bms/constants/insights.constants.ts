import { COMMERCIAL_VIEW_PERMS } from './commercial.constants';

/** Who opens party scorecards (org admins always): Quality or Safety view / manage, BMS admin, or commercial view. */
export const SCORECARD_PERMS = Array.from(new Set(['QUALITY_VIEW', 'QUALITY_MANAGE', 'SAFETY_VIEW', 'SAFETY_MANAGE', 'BMS_ADMIN', ...COMMERCIAL_VIEW_PERMS]));

/** A weak first time right: under this %. */
export const WEAK_FTR_PCT = 80;

/** The longest period the server takes. */
export const MAX_PERIOD_DAYS = 366;

export type PeriodChoice = '7' | '30' | '90' | 'dates';
export const PERIOD_CHOICES: { value: PeriodChoice; label: string }[] = [
  { value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }, { value: 'dates', label: 'Pick dates' },
];
