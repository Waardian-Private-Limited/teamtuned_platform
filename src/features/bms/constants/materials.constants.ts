import type { EntryKind, MaterialKind, NormBasis, TxnKind } from '../api/materials.api';

/** Who sees the site store: stock and register (org admins always). */
export const STORE_VIEW_PERMS = ['BMS_STORE', 'BMS_STORE_VIEW', 'BMS_ADMIN', 'BMS_COMMERCIAL_VIEW', 'BMS_COMMERCIAL_MANAGE', 'BMS_BILLING'];
/** Who sees reconciliation and recoveries (BMS Commercial). */
export const MATERIAL_MONEY_PERMS = ['BMS_COMMERCIAL_VIEW', 'BMS_COMMERCIAL_MANAGE', 'BMS_BILLING', 'BMS_ADMIN'];
/** Norms: the money people, and BMS setup who may change them. */
export const NORM_PERMS = [...MATERIAL_MONEY_PERMS, 'BMS_SETUP'];

export const KIND_LABEL: Record<MaterialKind, string> = {
  steel: 'Steel', cement: 'Cement', rmc: 'RMC', sand: 'Sand', aggregate: 'Aggregate', bricks: 'Bricks', blocks: 'Blocks', diesel: 'Diesel', other: 'Other',
};
export const KINDS = Object.keys(KIND_LABEL) as MaterialKind[];

/** As BOQ units (teamtuned_backend CommercialRules.UNITS). */
export const MATERIAL_UNITS = ['m³', 'm²', 'm', 'kg', 'MT', 'nos', 'bags', 'litre', 'LS', 'day', 'hour'];

/** The six buttons on the store page, in order. */
export const ENTRY_LABEL: Record<EntryKind, string> = {
  inward: 'Material in', issue: 'Give to contractor', return: 'Taken back', transfer: 'Send to other site', wastage: 'Wasted / damaged', adjust: 'Stock count difference',
};
export const ENTRY_KINDS = Object.keys(ENTRY_LABEL) as EntryKind[];
/** Kinds that take stock out: the drawer shows what is in stock. */
export const OUTGOING: EntryKind[] = ['issue', 'transfer', 'wastage'];

/** Register rows in plain words. */
export const TXN_LABEL: Record<TxnKind, string> = {
  inward: 'Material in', issue: 'Given', return: 'Taken back', transfer_out: 'Sent out', transfer_in: 'Came from site', wastage: 'Wasted', adjust: 'Count difference',
};
/** Register filter choices. */
export const TXN_FILTERS: { value: TxnKind | 'transfer'; label: string }[] = [
  { value: 'inward', label: 'Material in' }, { value: 'issue', label: 'Given' }, { value: 'return', label: 'Taken back' },
  { value: 'transfer', label: 'Site to site' }, { value: 'wastage', label: 'Wasted' }, { value: 'adjust', label: 'Count difference' },
];
/** Stock goes up (+) or down (−) with this row; adjust carries its own sign. */
export const TXN_SIGN: Record<TxnKind, 1 | -1> = { inward: 1, return: 1, transfer_in: 1, issue: -1, transfer_out: -1, wastage: -1, adjust: 1 };

export const BASIS_LABEL: Record<NormBasis, string> = { pour: 'Per m³ of site-mix concrete', boq_item: 'Per unit of a BOQ item' };

/** Store files: a photo or a PDF. */
export const STORE_FILES = 'image/jpeg,image/png,application/pdf';
