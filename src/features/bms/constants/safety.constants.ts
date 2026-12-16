import type { DocGroup, DocResult, DocState, PermitState, PermitStateFilter } from '../api/safety.api';
import { COMMERCIAL_ANY_PERMS } from './billing.constants';
import { STORE_VIEW_PERMS } from './materials.constants';

/** Who sees permits and toolbox talks (org admins always; approvers asked open a permit from the inbox). */
export const PERMIT_VIEW_PERMS = ['BMS_SITE_SAFETY', 'SAFETY_VIEW', 'SAFETY_MANAGE', 'BMS_ADMIN'];
/** Who asks for permits and records toolbox talks. */
export const PERMIT_FIELD_PERMS = ['BMS_SITE_SAFETY', 'SAFETY_MANAGE'];
/** Who sees the document register: BMS_DOCUMENTS, and anyone with a BMS view right (the server shows what the site allows). */
export const DOC_VIEW_PERMS = Array.from(new Set([
  'BMS_DOCUMENTS', 'BMS_ADMIN', 'BMS_SETUP', 'BMS_SITE_SAFETY', 'QUALITY_VIEW', 'QUALITY_MANAGE', 'SAFETY_VIEW', 'SAFETY_MANAGE',
  ...STORE_VIEW_PERMS, ...COMMERCIAL_ANY_PERMS,
]));
/** Who opens the slab record. */
export const DOSSIER_PERMS = ['QUALITY_VIEW', 'QUALITY_MANAGE', 'SAFETY_VIEW', 'SAFETY_MANAGE', 'BMS_SITE_SAFETY', 'BMS_ADMIN'];

export const PERMIT_STATE_LABEL: Record<PermitState, string> = {
  requested: 'Waiting', approved: 'Approved', active: 'Active', expired: 'Time over', closed: 'Closed', rejected: 'Rejected', cancelled: 'Cancelled',
};
export const PERMIT_STATE_FILTERS: { value: PermitStateFilter | 'all'; label: string }[] = [
  { value: 'live', label: 'Live' }, { value: 'requested', label: 'Waiting' }, { value: 'approved', label: 'Approved, not started' }, { value: 'active', label: 'Active' }, { value: 'expired', label: 'Time over' },
  { value: 'closed', label: 'Closed' }, { value: 'rejected', label: 'Rejected' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'all', label: 'All' },
];

export const DOC_GROUP_LABEL: Record<DocGroup, string> = {
  test: 'Test', calibration: 'Calibration', drawing: 'Drawing', licence: 'Licence', insurance: 'Insurance', other: 'Other',
};
export const DOC_GROUPS = Object.keys(DOC_GROUP_LABEL) as DocGroup[];
export const DOC_STATE_LABEL: Record<DocState, string> = {
  valid: 'Valid', expiring: 'Ending soon', expired: 'Ended', failed: 'Failed', superseded: 'Old revision', removed: 'Removed',
};
export const DOC_STATES = Object.keys(DOC_STATE_LABEL) as DocState[];
export const DOC_RESULT_LABEL: Record<DocResult, string> = { pass: 'Pass', fail: 'Fail', na: '—' };
/** A register document: a PDF or a photo. */
export const DOC_FILES = 'image/jpeg,image/png,application/pdf';
