import type { QsBlockReason, QsEventType, QsFieldKey, QsGps, QsKind, QsListName, QsPart, QsPriority, QsSource, QsStatus, QsView } from '../types/qs.types';

/** BMS: construction site quality and safety. One feature, two parts with their own permissions. */
export const QS_FEATURE = 'BMS_FEATURE';
/** Every site, every part. */
export const BMS_ADMIN = 'BMS_ADMIN';
/** See BMS and work the quality and safety records they are on, without raising any. */
export const BMS_WORK = 'BMS_WORK';

export const KINDS: QsKind[] = ['ncr', 'snag', 'safety', 'incident', 'safety_ncr'];

/**
 * The BMS parts. `raise` = raise records of the part and work the ones they are on (any right of the part gives it);
 * `view` = every record of the part at the sites in reach, and its dashboard; `manage` = its forms, lists,
 * site approval levels, and reassign / close / cancel any of its records. `path` is under the BMS base.
 */
export const PARTS: Record<QsPart, { title: string; kinds: QsKind[]; path: string; raisePerms: string[]; viewPerms: string[]; managePerms: string[] }> = {
  quality: { title: 'Quality', kinds: ['ncr', 'snag'], path: 'quality', raisePerms: ['QUALITY_RAISE', 'QUALITY_VIEW', 'QUALITY_MANAGE', BMS_ADMIN], viewPerms: ['QUALITY_VIEW', 'QUALITY_MANAGE', BMS_ADMIN], managePerms: ['QUALITY_MANAGE', BMS_ADMIN] },
  safety: { title: 'Safety', kinds: ['safety', 'incident', 'safety_ncr'], path: 'safety', raisePerms: ['SAFETY_RAISE', 'SAFETY_VIEW', 'SAFETY_MANAGE', BMS_ADMIN], viewPerms: ['SAFETY_VIEW', 'SAFETY_MANAGE', BMS_ADMIN], managePerms: ['SAFETY_MANAGE', BMS_ADMIN] },
};
export const PART_LIST: QsPart[] = ['quality', 'safety'];
export const PART_OF: Record<QsKind, QsPart> = { ncr: 'quality', snag: 'quality', safety: 'safety', safety_ncr: 'safety', incident: 'safety' };
/** Quality pages (NCR, snag list): any Quality right, or working assigned records. */
export const QUALITY_PERMS = [...PARTS.quality.raisePerms, BMS_WORK];
/** Safety observations and incidents: any Safety right, or working assigned records. Permits and toolbox talks have their own (PERMIT_VIEW_PERMS). */
export const SAFETY_PERMS = [...PARTS.safety.raisePerms, BMS_WORK];
/** BMS settings: a part's forms and approvals, or the site setup (layout). */
export const BMS_SETTINGS_PERMS = ['QUALITY_MANAGE', 'SAFETY_MANAGE', BMS_ADMIN, 'BMS_SETUP', 'SITE_EDIT'];
/**
 * Every BMS permission (category BMS). The BMS menu and pages need the feature and at least one of these
 * (org admins always pass); each part then checks its own.
 */
export const ANY_BMS_PERM = [
  BMS_WORK, 'QUALITY_RAISE', 'SAFETY_RAISE', 'QUALITY_VIEW', 'QUALITY_MANAGE', 'SAFETY_VIEW', 'SAFETY_MANAGE', BMS_ADMIN, 'BMS_SETUP',
  'BMS_STORE', 'BMS_STORE_VIEW', 'BMS_DOCUMENTS', 'BMS_DPR', 'BMS_DPR_APPROVE', 'BMS_SITE_SAFETY', 'BMS_COMMERCIAL_VIEW',
  'BMS_COMMERCIAL_MANAGE', 'BMS_MEASURE', 'BMS_CERTIFY', 'BMS_BILLING', 'BMS_BILL_APPROVE',
];

export const KIND: Record<QsKind, { title: string; one: string; short: string; path: string; category: string; raise: string }> = {
  ncr: { title: 'NCR', one: 'NCR', short: 'NCR', path: 'quality/ncr', category: 'Category', raise: 'Raise NCR' },
  snag: { title: 'Snag list', one: 'Snag', short: 'Snag', path: 'quality/snags', category: 'Snag type', raise: 'Add snag' },
  safety: { title: 'Safety observations', one: 'Safety observation', short: 'Safety', path: 'safety/observations', category: 'Category', raise: 'Report observation' },
  safety_ncr: { title: 'Safety NCR', one: 'NCR', short: 'Safety NCR', path: 'safety/ncr', category: 'Category', raise: 'Raise NCR' },
  incident: { title: 'Incidents and near misses', one: 'Incident / near miss', short: 'Incident', path: 'safety/incidents', category: 'Incident type', raise: 'Report incident / near miss' },
};
/** Full names for the NCR form header and similar. */
export const KIND_LONG: Record<QsKind, string> = { ncr: 'NCR', snag: 'Snag', safety: 'Safety observation', safety_ncr: 'Safety NCR', incident: 'Incident / near miss' };
export const SYSTEM_KIND_LABEL: Record<string, string> = { qs_ncr: 'NCR', qs_snag: 'Snag', qs_safety: 'Safety observation', qs_safety_ncr: 'Safety NCR', qs_incident: 'Incident' };

export const STATUS_LABEL: Record<QsStatus, string> = { open: 'Open', responded: 'To approve', closed: 'Closed', cancelled: 'Cancelled' };
export const STATUS_FILTERS: { value: QsStatus | 'active' | 'blocked'; label: string }[] = [
  { value: 'active', label: 'Open or to approve' }, { value: 'open', label: 'Open' }, { value: 'responded', label: 'To approve' },
  { value: 'closed', label: 'Closed' }, { value: 'cancelled', label: 'Cancelled' },
  { value: 'blocked', label: 'Blocked, new date asked' },
];

export const BLOCK_REASONS: QsBlockReason[] = ['labour', 'material', 'drawing', 'other_work', 'access', 'weather', 'other'];
export const BLOCK_LABEL: Record<QsBlockReason, string> = {
  labour: 'Labour shortage', material: 'Material not available', drawing: 'Drawing or approval pending', other_work: "Another agency's work comes first", access: 'Area not free', weather: 'Weather', other: 'Other reason',
};
export const VIEW_LABEL: Record<QsView, string> = { todo: 'To do', approve: 'To approve', raised: 'Raised by me', all: 'All', due: 'Due for me' };
export const VIEWS: QsView[] = ['todo', 'approve', 'raised', 'all'];

/** Fields of a kind's form, in the order the settings show them. */
export const FORM_FIELDS: QsFieldKey[] = ['source', 'location', 'category', 'subcategory', 'priority', 'work', 'face', 'action', 'severity', 'agency', 'costs', 'debit', 'response_text'];
/** Kinds that can debit (fine) a labour contractor and its labourers: Safety only. The server keeps the field off for the rest. */
export const DEBIT_KINDS: QsKind[] = ['safety', 'safety_ncr', 'incident'];
/** The form fields one kind's settings show: the debit row only for Safety kinds. */
export const formFieldsOf = (kind: QsKind): QsFieldKey[] => FORM_FIELDS.filter((k) => k !== 'debit' || DEBIT_KINDS.includes(kind));
/** Always on (only required or not). */
export const ALWAYS_ON: QsFieldKey[] = ['location', 'response_text'];
/** Never required: costs are entered while fixing or approving; raised by and priority always hold a value; a debit is added only when someone is fined. */
export const NEVER_REQUIRED: QsFieldKey[] = ['costs', 'source', 'priority', 'debit'];
/** Every kind keeps these lists; the list of a field the form hides is unused. Which field each list feeds: */
export const LIST_NAMES: QsListName[] = ['category', 'work', 'action', 'face', 'severity'];
export const LIST_FIELD: Record<QsListName, QsFieldKey> = { category: 'category', work: 'work', action: 'action', face: 'face', severity: 'severity' };
export const SOURCE_LABEL: Record<QsSource, string> = { internal: 'Our team', client: 'Client' };
export const SOURCES: QsSource[] = ['internal', 'client'];
export const PRIORITY_LABEL: Record<QsPriority, string> = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };
export const PRIORITIES: QsPriority[] = ['low', 'medium', 'high', 'critical'];
/** Most people one record can be assigned to. */
export const MAX_ASSIGNEES = 10;

/** Most files one issue, response or comment takes (a form may set fewer). */
export const MEDIA_MAX_FILES = 10;

/** A record with no assignee is open: anyone working at its site can answer it. */
export const OPEN_ASSIGNEE = 'Open (anyone at the site)';
/** Placeholder of an empty assignee picker. */
export const OPEN_PICK = 'Open: anyone at the site';

export const EVENT_LABEL: Record<QsEventType, string> = {
  raised: 'Raised', edited: 'Edited', responded: 'Work submitted', approved: 'Approved', sent_back: 'Sent back', closed: 'Closed',
  reassigned: 'Reassigned', due_changed: 'Due date changed', comment: 'Comment', cancelled: 'Cancelled', withdrawn: 'Work taken back',
};

/** The location rule of a kind's form. */
export const GPS_OPTIONS: { value: QsGps; label: string; hint: string }[] = [
  { value: 'record', label: 'Record location when available', hint: 'Saved with each step when the phone gives it. Never stops anyone.' },
  { value: 'required', label: 'Location required on site', hint: 'Raising and submitting work need location on, inside the site’s geofence when it has one.' },
];
