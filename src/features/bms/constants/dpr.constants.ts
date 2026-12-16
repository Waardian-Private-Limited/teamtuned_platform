import type { DayState, DprSection, DprSky, DprStatus, DprVisitorWho } from '../api/dpr.api';

// The new daily progress report (BMS phase 9). The old DPR module (features/dpr) is separate and untouched.

/** Fill, save and send reports of sites in reach (BMS_ADMIN also fills; org admins always). */
export const DPR_FILL_PERMS = ['BMS_DPR', 'BMS_ADMIN'];
/** See reports, the summary, hindrances and targets. */
export const DPR_VIEW_PERMS = ['BMS_DPR', 'BMS_DPR_APPROVE', 'BMS_SETUP', 'BMS_ADMIN'];

export const SECTION_LABEL: Record<DprSection, string> = {
  work_done: 'Work done today',
  planned: 'Planned for tomorrow',
  machinery: 'Machinery',
  weather: 'Weather',
  hindrances: 'Hindrances',
  visitors: 'Visitors',
  remarks: 'Remarks',
};

export const STATUS_LABEL: Record<DprStatus, string> = { draft: 'Draft', submitted: 'Sent', approved: 'Approved', archived: 'Old' };

export const DAY_STATE_LABEL: Record<DayState, string> = {
  missing: 'Missing', draft: 'Draft', submitted: 'Sent', approved: 'Approved', archived: 'Old', not_started: '', future: '',
};

export const SKY_OPTIONS: { value: DprSky; label: string }[] = [{ value: 'sunny', label: 'Sunny' }, { value: 'cloudy', label: 'Cloudy' }, { value: 'rain', label: 'Rain' }];
export const SKY_LABEL: Record<DprSky, string> = { sunny: 'Sunny', cloudy: 'Cloudy', rain: 'Rain' };

export const VISITOR_OPTIONS: { value: DprVisitorWho; label: string }[] = [
  { value: 'client', label: 'Client' }, { value: 'pmc', label: 'PMC' }, { value: 'consultant', label: 'Consultant' }, { value: 'government', label: 'Government' }, { value: 'other', label: 'Other' },
];
export const VISITOR_LABEL = Object.fromEntries(VISITOR_OPTIONS.map((o) => [o.value, o.label])) as Record<DprVisitorWho, string>;

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
