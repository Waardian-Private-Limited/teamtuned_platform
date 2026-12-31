import {
  Banknote,
  NotebookPen,
  ShieldCheck,
  UsersRound,
  MessageSquare,
  LayoutDashboard,
  UserCheck,
  Settings,
  Calendar,
  ListChecks,
  Target,
  ClipboardList,
  Clock,
  Activity,
  FileText,
  MinusCircle,
  Users,
  UserCog,
  Shield,
  Building,
  MapPin,
  Building2,
  Link2,
  Coins,
  Wallet,
  Receipt,
  CheckSquare,
  UserPlus,
  Package,
  LayoutGrid,
  Truck,
  Layers,
  Briefcase,
  HardHat,
  Award,
  Cog,
  ArrowUpCircle,
  BarChart3,
  List,
  CalendarRange,
  Repeat,
  Inbox,
  Wrench,
  Navigation,
  Route,
  CalendarCheck,
  MessagesSquare,
  GraduationCap,
  Grid3x3,
  Flag,
  Heart,
  Tags,
  Smartphone,
  CalendarClock,
  FileSignature,
  IndianRupee,
  ListOrdered,
  Calculator,
  Scale,
  HeartPulse,
  Gift,
  HandCoins,
  UserSearch,
  ReceiptText,
  ClipboardCheck,
  Landmark,
  FileCheck,
  ChartPie,
  Timer,
  TrendingUp,
  Gauge,
  Ruler,
  DoorOpen,
  UserX,
  Contact,
  ScanFace,
  ShieldQuestion,
  FileWarning,
  Hammer,
  ShieldAlert, ShieldX,
  BadgeCheck,
  Warehouse,
  PackageSearch,
  SlidersHorizontal,
  Siren,
  Megaphone,
  KeyRound,
  FolderOpen,
  BookOpenCheck,
  OctagonAlert,
  CalendarDays,
} from 'lucide-react';
import type { NavNode } from '../types/nav.model';
import { BILL_VIEW_PERMS, COMMERCIAL_ANY_PERMS, MEASURE_VIEW_PERMS } from '@/features/bms/constants/billing.constants';
import { COMMERCIAL_VIEW_PERMS } from '@/features/bms/constants/commercial.constants';
import { MATERIAL_MONEY_PERMS, NORM_PERMS, STORE_VIEW_PERMS } from '@/features/bms/constants/materials.constants';
import { DOC_VIEW_PERMS, DOSSIER_PERMS, PERMIT_VIEW_PERMS } from '@/features/bms/constants/safety.constants';
import { ANY_BMS_PERM, QUALITY_PERMS, SAFETY_PERMS } from '@/features/quality-safety/constants/qs.constants';
import { ANY_DC_PERM } from '@/features/data-collection/constants/dc.constants';
import { SCORECARD_PERMS } from '@/features/bms/constants/insights.constants';
import { DPR_VIEW_PERMS } from '@/features/bms/constants/dpr.constants';
import { ANY_LABOUR_PERM, LABOUR_MEAS_PAGE_PERMS, LABOUR_PAYABLE_PERMS, LABOUR_SETTINGS_PAGE_PERMS, LABOUR_VIEW_PERMS, LP } from '@/features/labour/constants/labour.constants';

/**
 * Org admin nav tree — transcribed from the legacy
 * src/components/org/OrgSidebar.tsx (~100 items, 14 sections).
 *
 * Two behavior changes from the legacy version, both deliberate:
 *
 * 1. Inventory used `hasFeature("INVENTORY")` — every other feature check in
 *    the app uses the `_FEATURE`-suffixed code, and `hasFeature` does an exact
 *    match, so the section was almost certainly hidden for every organization.
 *    Fixed to `INVENTORY_FEATURE` here. (The legacy "Wallet" section that had
 *    the same bug was removed; employee expenses and wallets now live in the
 *    "Expenses" group, gated by REIMBURSEMENT_FEATURE / EXPENSE_WALLET_FEATURE.)
 * 2. "Settings" was a `CategoryButton` wired to `isOpen={false}` and
 *    `onClick={() => {}}` — permanently inert decoration — while its one item
 *    rendered unconditionally underneath regardless. It's a real, working
 *    group here.
 */
export const orgNav: NavNode[] = [
  { kind: 'link', label: 'Dashboard', href: '/org-admin/dashboard', icon: LayoutDashboard },
  { kind: 'link', label: 'Birthdays', href: '/org-admin/birthdays', icon: Gift },
  { kind: 'link', label: 'Approvals', href: '/org-admin/approvals', icon: Inbox, match: 'prefix' },
  {
    kind: 'group', id: 'attendance', label: 'Attendance',
    children: [
      { kind: 'link', label: 'Dashboard', href: '/org-admin/attendance/dashboard', icon: LayoutDashboard },
      { kind: 'link', label: 'Detailed Attendance', href: '/org-admin/attendance/employee', icon: UserCheck },
      { kind: 'link', label: 'Approvals', href: '/org-admin/attendance/approvals', icon: CheckSquare },
      { kind: 'link', label: 'Leave Management', href: '/org-admin/leave', icon: ClipboardList },
      { kind: 'link', label: 'Workforce Insights', href: '/org-admin/attendance/insights', icon: TrendingUp, match: 'prefix' },
      { kind: 'link', label: 'Approval Audit', href: '/org-admin/attendance/approval-audit', icon: Timer },
      { kind: 'link', label: 'Holidays', href: '/org-admin/holidays', icon: Calendar },
    ],
  },
  {
    kind: 'group', id: 'payroll', label: 'Payroll', icon: Banknote,
    children: [
      { kind: 'link', label: 'Payroll', href: '/org-admin/payroll', icon: ListChecks, match: 'prefix' },
      { kind: 'link', label: 'Salary Slips', href: '/org-admin/salary-slips', icon: FileText },
      { kind: 'link', label: 'Payouts', href: '/org-admin/payouts', icon: Wallet },
      { kind: 'link', label: 'Other Deductions', href: '/org-admin/other-deductions', icon: MinusCircle, match: 'prefix' },
      { kind: 'link', label: 'Payroll Setup', href: '/org-admin/payroll-setup', icon: Coins },
      {
        kind: 'group', id: 'payroll-tds', label: 'Income Tax (TDS)', icon: Landmark, gate: { anyPerm: ['DEBIT_RULE_VIEW'] },
        children: [
          { kind: 'link', label: 'Overview', href: '/org-admin/tds', icon: LayoutDashboard },
          { kind: 'link', label: 'Settings', href: '/org-admin/tds/settings', icon: Settings },
          { kind: 'link', label: 'Employee declarations', href: '/org-admin/tds/declarations', icon: ClipboardList },
          { kind: 'link', label: 'Proof review', href: '/org-admin/tds/proofs', icon: FileCheck },
          { kind: 'link', label: 'Deposits & returns', href: '/org-admin/tds/returns', icon: Receipt },
          { kind: 'link', label: 'Form 16', href: '/org-admin/tds/form16', icon: FileText },
        ],
      },
      { kind: 'link', label: 'Increments & Promotions', href: '/org-admin/salary-revisions', icon: ArrowUpCircle },
      { kind: 'link', label: 'Compensation', href: '/org-admin/compensation', icon: Award, match: 'prefix' },
  { kind: 'link', label: 'Insurance', href: '/org-admin/insurance', icon: HeartPulse, match: 'prefix', gate: { feature: 'INSURANCE_FEATURE' } },
    ],
  },
  {
    kind: 'group', id: 'roster', label: 'Roster', gate: { feature: 'ROSTER_FEATURE' },
    children: [
      { kind: 'link', label: 'Insights', href: '/org-admin/roster/insights', icon: BarChart3, match: 'prefix' },
      { kind: 'link', label: 'Requests', href: '/org-admin/roster/requests', icon: Inbox, match: 'prefix' },
      { kind: 'link', label: 'Planner', href: '/org-admin/roster', icon: CalendarRange, activeTest: (p) => p === '/org-admin/roster' || /^\/org-admin\/roster\/\d+/.test(p) },
      { kind: 'link', label: 'Teams', href: '/org-admin/roster/teams', icon: Users, match: 'prefix' },
      { kind: 'link', label: 'Patterns', href: '/org-admin/roster/patterns', icon: Repeat, match: 'prefix' },
      { kind: 'link', label: 'Skills', href: '/org-admin/roster/skills', icon: Wrench, match: 'prefix' },
      { kind: 'link', label: 'Shifts', href: '/org-admin/shift-templates', icon: Clock },
    ],
  },
  {
    kind: 'group', id: 'live-tracking', label: 'Live Tracking', gate: { feature: 'LIVE_TRACKING_FEATURE' },
    children: [
      { kind: 'link', label: 'Live Map', href: '/org-admin/tracking/live', icon: Navigation, match: 'prefix', gate: { perm: 'TRACKING_VIEW' } },
      { kind: 'link', label: 'Timeline', href: '/org-admin/tracking/timeline', icon: Route, match: 'prefix', gate: { perm: 'TRACKING_VIEW' } },
      { kind: 'link', label: 'Day Summary', href: '/org-admin/tracking/days', icon: BarChart3, match: 'prefix', gate: { perm: 'TRACKING_VIEW' } },
      { kind: 'link', label: 'Field Visits', href: '/org-admin/tracking/visits', icon: Route, match: 'prefix', gate: { anyPerm: ['TRACKING_TRIP_REVIEW', 'TRACKING_VIEW'] } },
      { kind: 'link', label: 'Employees', href: '/org-admin/tracking/employees', icon: Users, match: 'prefix', gate: { anyPerm: ['TRACKING_ASSIGN', 'TRACKING_VIEW'] } },
      { kind: 'link', label: 'Policies', href: '/org-admin/tracking/policies', icon: Shield, match: 'prefix', gate: { anyPerm: ['TRACKING_POLICY_MANAGE', 'TRACKING_ASSIGN'] } },
    ],
  },
  {
    kind: 'group', id: 'management', label: 'Management',
    children: [
      { kind: 'link', label: 'Employees', href: '/org-admin/employees', icon: Users },
      { kind: 'link', label: 'Policies', href: '/org-admin/policies', icon: Shield, match: 'prefix' },
      { kind: 'link', label: 'Shifts', href: '/org-admin/shift-templates', icon: Clock },
      { kind: 'link', label: 'Sites', href: '/org-admin/sites', icon: MapPin },
      { kind: 'link', label: 'Other Locations', href: '/org-admin/other-locations', icon: MapPin },
      { kind: 'link', label: 'Sub Organizations', href: '/org-admin/sub-organizations', icon: Building2 },
      { kind: 'link', label: 'Employee Onboarding', href: '/org-admin/employee-onboarding', icon: UserPlus },
      { kind: 'link', label: 'Onboarding Settings', href: '/org-admin/onboarding-settings', icon: Cog },
      { kind: 'link', label: 'Departments', href: '/org-admin/departments', icon: Building },
      { kind: 'link', label: 'Teams', href: '/org-admin/teams', icon: UsersRound, match: 'prefix' },
      { kind: 'link', label: 'Employee Scorecard', href: '/org-admin/scorecard', icon: Gauge },
      { kind: 'link', label: 'Roles', href: '/org-admin/roles', icon: UserCog },
      { kind: 'link', label: 'Grades / Bands', href: '/org-admin/grades', icon: Layers },
      { kind: 'link', label: 'Cost Centres', href: '/org-admin/cost-centres', icon: ChartPie },
      { kind: 'link', label: 'Exits', href: '/org-admin/exits', icon: DoorOpen, activeTest: (p) => (p === '/org-admin/exits' || p.startsWith('/org-admin/exits/')) && !p.startsWith('/org-admin/exits/insights') },
      { kind: 'link', label: 'Attrition Insights', href: '/org-admin/exits/insights', icon: BarChart3, match: 'prefix' },
      { kind: 'link', label: 'Approval Flows', href: '/org-admin/approval-flows', icon: ListChecks, match: 'prefix' },
    ],
  },
  {
    kind: 'group', id: 'tools', label: 'Tools',
    children: [
      { kind: 'link', label: 'Site-Sub-Org Mapper', href: '/org-admin/site-sub-org-mapper', icon: Link2 },
      { kind: 'link', label: 'Site Assignment', href: '/org-admin/employee-sites', icon: MapPin },
      { kind: 'link', label: 'Employee Devices', href: '/org-admin/device-management', icon: Smartphone },
    ],
  },
  {
    kind: 'group', id: 'salary-advance', label: 'Salary Advance', icon: HandCoins,
    children: [
      { kind: 'link', label: 'Overview', href: '/org-admin/salary-advance', icon: LayoutDashboard },
      { kind: 'link', label: 'Advances', href: '/org-admin/salary-advance/advances', icon: ClipboardList, match: 'prefix' },
      { kind: 'link', label: 'Advance types', href: '/org-admin/salary-advance/types', icon: Layers, match: 'prefix' },
    ],
  },
  {
    kind: 'group', id: 'recruitment', label: 'Recruitment', icon: UserSearch,
    children: [
      { kind: 'link', label: 'Overview', href: '/org-admin/recruitment', icon: LayoutDashboard },
      { kind: 'link', label: 'Positions', href: '/org-admin/recruitment/positions', icon: Briefcase, match: 'prefix' },
      { kind: 'link', label: 'Candidates', href: '/org-admin/recruitment/candidates', icon: Users, match: 'prefix' },
      { kind: 'link', label: 'Talent pool', href: '/org-admin/recruitment/talent-pool', icon: Contact, match: 'prefix', gate: { feature: 'TALENT_POOL_FEATURE' } },
      { kind: 'link', label: 'Interviews', href: '/org-admin/recruitment/interviews', icon: CalendarClock, match: 'prefix' },
      { kind: 'link', label: 'Offers', href: '/org-admin/recruitment/offers', icon: FileSignature, match: 'prefix' },
      { kind: 'link', label: 'Referral rewards', href: '/org-admin/recruitment/referral-rewards', icon: Gift, match: 'prefix' },
      { kind: 'link', label: 'Document Centre', href: '/org-admin/recruitment/documents', icon: FileText, match: 'prefix' },
      { kind: 'link', label: 'Settings', href: '/org-admin/recruitment/settings', icon: Settings, match: 'prefix' },
    ],
  },
  {
    kind: 'group', id: 'expenses', label: 'Expenses', icon: ReceiptText, gate: { anyFeature: ['REIMBURSEMENT_FEATURE', 'EXPENSE_WALLET_FEATURE'] },
    children: [
      { kind: 'link', label: 'Overview', href: '/org-admin/expenses', icon: LayoutDashboard },
      { kind: 'link', label: 'Claims', href: '/org-admin/expenses/claims', icon: ClipboardList, match: 'prefix' },
      { kind: 'link', label: 'Wallets', href: '/org-admin/expenses/wallets', icon: Wallet, match: 'prefix', gate: { feature: 'EXPENSE_WALLET_FEATURE' } },
      { kind: 'link', label: 'Categories', href: '/org-admin/expenses/categories', icon: Tags, match: 'prefix' },
    ],
  },
  {
    kind: 'group', id: 'inventory', label: 'Inventory', gate: { feature: 'INVENTORY_FEATURE' },
    children: [
      { kind: 'link', label: 'Items', href: '/org-admin/inventory/items', icon: Package },
      { kind: 'link', label: 'Requests', href: '/org-admin/inventory/requests', icon: FileText },
    ],
  },
  {
    kind: 'group', id: 'data-collection', label: 'Data Collection', icon: ClipboardCheck, gate: { feature: 'DATA_COLLECTION_FEATURE', anyPerm: ANY_DC_PERM },
    children: [
      { kind: 'link', label: 'Overview', href: '/org-admin/data-collection', icon: LayoutDashboard },
      { kind: 'link', label: 'Forms', href: '/org-admin/data-collection/forms', icon: FileText, match: 'prefix' },
      { kind: 'link', label: 'Assignments', href: '/org-admin/data-collection/assignments', icon: UserPlus, match: 'prefix' },
      { kind: 'link', label: 'Submissions', href: '/org-admin/data-collection/submissions', icon: ClipboardList, match: 'prefix' },
    ],
  },
  {
    kind: 'group', id: 'tasks', label: 'Tasks', icon: ListChecks, gate: { feature: 'TASK_MANAGEMENT_FEATURE' },
    children: [
      { kind: 'link', label: 'Dashboard', href: '/org-admin/tasks/dashboard', icon: LayoutDashboard },
      { kind: 'link', label: 'All tasks', href: '/org-admin/tasks/list', icon: List },
    ],
  },
  {
    kind: 'group', id: 'performance', label: 'Performance', icon: Target, gate: { feature: 'PERFORMANCE_FEATURE' },
    children: [
      { kind: 'link', label: 'Dashboard', href: '/org-admin/performance/dashboard', icon: Gauge },
      { kind: 'link', label: 'OKRs', href: '/org-admin/performance/okrs', icon: Flag, match: 'prefix' },
      { kind: 'link', label: 'Team goals', href: '/org-admin/performance/team-goals', icon: Users, match: 'prefix' },
      { kind: 'link', label: 'Feedback to give', href: '/org-admin/performance/feedback', icon: MessageSquare, match: 'prefix' },
      { kind: 'link', label: 'One-on-ones', href: '/org-admin/performance/one-on-ones', icon: CalendarCheck, match: 'prefix' },
      { kind: 'link', label: 'People', href: '/org-admin/performance/people', icon: UserSearch, match: 'prefix' },
      { kind: 'link', label: 'Kudos', href: '/org-admin/performance/kudos', icon: Heart, match: 'prefix' },
      { kind: 'link', label: 'Improvement plans', href: '/org-admin/performance/improvement-plans', icon: ClipboardList, match: 'prefix' },
      { kind: 'link', label: 'Talent', href: '/org-admin/performance/talent', icon: Grid3x3, match: 'prefix' },
      { kind: 'link', label: 'Cycles', href: '/org-admin/performance/cycles', icon: CalendarRange, match: 'prefix' },
      { kind: 'link', label: 'Setup', href: '/org-admin/performance', icon: Settings },
    ],
  },
  { kind: 'link', label: 'Learning', href: '/org-admin/learning', icon: GraduationCap, match: 'prefix', gate: { feature: 'LEARNING_FEATURE' } },
  { kind: 'link', label: 'Surveys', href: '/org-admin/surveys', icon: MessagesSquare, match: 'prefix', gate: { feature: 'ENGAGEMENT_FEATURE' } },
  {
    kind: 'group', id: 'dpr', label: 'DPR', icon: HardHat, gate: { feature: 'DPR_FEATURE' },
    children: [
      { kind: 'link', label: 'Planning', href: '/org-admin/dpr/planning', icon: Calendar, match: 'prefix', altHrefs: ['/org-admin/dpr/lists'] },
      { kind: 'link', label: 'Daily Forms', href: '/org-admin/dpr/daily', icon: ClipboardList, match: 'prefix' },
      { kind: 'link', label: 'Dashboard', href: '/org-admin/dpr/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    // BMS: one-time site setup, inspections, then Quality (NCR, snags) and Safety (safety observations), each with its own permissions.
    // The menu needs the feature and at least one BMS permission (org admins always see it). Raising and working records
    // needs a right of that part (QUALITY_RAISE / SAFETY_RAISE or higher); a dashboard needs the part's view permission.
    kind: 'group', id: 'bms', label: 'BMS', icon: Building2, gate: { feature: 'BMS_FEATURE', anyPerm: ANY_BMS_PERM },
    children: [
      // BMS_FEATURE alone = Quality, Safety (observations, incidents), site setup and settings. Every other part needs its own
      // feature too (BMS_PROGRESS / INSPECTIONS / CONCRETE / STORE / DOCUMENTS / DPR / PERMITS), org admins included.
      // Dashboard: every BMS user sees some of it (the server leaves out sections without the right). Scorecards: one row per party.
      { kind: 'link', label: 'Dashboard', href: '/org-admin/bms/dashboard', icon: LayoutDashboard, gate: { feature: 'BMS_PROGRESS_FEATURE' } },
      { kind: 'link', label: 'Scorecards', href: '/org-admin/bms/scorecards', icon: Award, gate: { feature: 'BMS_PROGRESS_FEATURE', anyPerm: SCORECARD_PERMS } },
      // Inspections: raise a stage of work at a place, inspect it, approve it. The board is its own link.
      { kind: 'link', label: 'Inspections', href: '/org-admin/bms/inspections', icon: ClipboardCheck, gate: { feature: 'BMS_INSPECTIONS_FEATURE' },
        activeTest: (p) => p.startsWith('/org-admin/bms/inspections') && !p.startsWith('/org-admin/bms/inspections/board') },
      { kind: 'link', label: 'Site board', href: '/org-admin/bms/inspections/board', icon: LayoutGrid, gate: { feature: 'BMS_INSPECTIONS_FEATURE' } },
      { kind: 'link', label: 'Pours', href: '/org-admin/bms/pours', icon: Truck, gate: { feature: 'BMS_CONCRETE_FEATURE' } },
      { kind: 'link', label: 'Progress', href: '/org-admin/bms/progress', icon: Gauge, gate: { feature: 'BMS_PROGRESS_FEATURE' } },
      // Site store: stock and the register of material in and out (BMS_STORE records; view rights and commercial people see).
      { kind: 'link', label: 'Site store', href: '/org-admin/bms/store', icon: Warehouse, match: 'prefix', gate: { feature: 'BMS_STORE_FEATURE', anyPerm: STORE_VIEW_PERMS } },
      // Document register (tests, calibration, drawings, licences, insurance) and the slab record of one place.
      { kind: 'link', label: 'Documents', href: '/org-admin/bms/documents', icon: FolderOpen, match: 'prefix', gate: { feature: 'BMS_DOCUMENTS_FEATURE', anyPerm: DOC_VIEW_PERMS } },
      { kind: 'link', label: 'Slab record', href: '/org-admin/bms/dossier', icon: BookOpenCheck, gate: { feature: 'BMS_DOCUMENTS_FEATURE', anyPerm: DOSSIER_PERMS } },
      {
        // The new daily progress report (BMS phase 9, contract BMS_DPR_API.md): one report per site per day, sent for approval.
        // Separate from the old DPR group. Calendar holds the report and fill pages too.
        kind: 'group', id: 'bms-dpr', label: 'Daily report', icon: CalendarCheck, gate: { feature: 'BMS_DPR_FEATURE', anyPerm: DPR_VIEW_PERMS },
        children: [
          { kind: 'link', label: 'Calendar', href: '/org-admin/bms/dpr', icon: CalendarDays,
            activeTest: (p) => p.startsWith('/org-admin/bms/dpr') && !/^\/org-admin\/bms\/dpr\/(summary|hindrances|targets)/.test(p) },
          { kind: 'link', label: 'Summary', href: '/org-admin/bms/dpr/summary', icon: BarChart3 },
          { kind: 'link', label: 'Hindrances', href: '/org-admin/bms/dpr/hindrances', icon: OctagonAlert },
          { kind: 'link', label: 'Targets', href: '/org-admin/bms/dpr/targets', icon: Target },
        ],
      },
      {
        // BMS Commercial (sold separately): BOQ, planned quantities, contracts and what the work done is worth;
        // measurements (BMS_MEASURE / BMS_CERTIFY) and RA bills (BMS_BILLING / BMS_BILL_APPROVE) have their own rights.
        kind: 'group', id: 'bms-commercial', label: 'Commercial', icon: IndianRupee,
        gate: { feature: 'BMS_COMMERCIAL_FEATURE', anyPerm: [...COMMERCIAL_ANY_PERMS, ...NORM_PERMS] },
        children: [
          { kind: 'link', label: 'BOQ', href: '/org-admin/bms/boq', icon: ListOrdered, gate: { anyPerm: COMMERCIAL_VIEW_PERMS } },
          { kind: 'link', label: 'Estimates', href: '/org-admin/bms/estimates', icon: Calculator, gate: { anyPerm: COMMERCIAL_VIEW_PERMS } },
          { kind: 'link', label: 'Estimate vs actual', href: '/org-admin/bms/estimate-vs-actual', icon: Scale, gate: { anyPerm: COMMERCIAL_VIEW_PERMS } },
          { kind: 'link', label: 'Contracts', href: '/org-admin/bms/contracts', icon: FileSignature, match: 'prefix', gate: { anyPerm: COMMERCIAL_VIEW_PERMS } },
          { kind: 'link', label: 'Measurements', href: '/org-admin/bms/measurements', icon: Ruler, match: 'prefix', gate: { anyPerm: MEASURE_VIEW_PERMS } },
          { kind: 'link', label: 'Bills', href: '/org-admin/bms/bills', icon: ReceiptText, match: 'prefix', gate: { anyPerm: BILL_VIEW_PERMS } },
          { kind: 'link', label: 'Material norms', href: '/org-admin/bms/materials/norms', icon: SlidersHorizontal, gate: { anyPerm: NORM_PERMS } },
          { kind: 'link', label: 'Material reconciliation', href: '/org-admin/bms/materials/reconciliation', icon: PackageSearch, gate: { anyPerm: MATERIAL_MONEY_PERMS } },
        ],
      },
      {
        kind: 'group', id: 'bms-quality', label: 'Quality', icon: BadgeCheck, gate: { anyPerm: QUALITY_PERMS },
        children: [
          { kind: 'link', label: 'Dashboard', href: '/org-admin/bms/quality', icon: LayoutDashboard, gate: { anyPerm: ['QUALITY_VIEW', 'QUALITY_MANAGE', 'BMS_ADMIN'] } },
          { kind: 'link', label: 'NCR', href: '/org-admin/bms/quality/ncr', icon: FileWarning, gate: { anyPerm: QUALITY_PERMS } },
          { kind: 'link', label: 'Snag list', href: '/org-admin/bms/quality/snags', icon: Hammer, gate: { anyPerm: QUALITY_PERMS } },
        ],
      },
      {
        // Safety rights, or the permit rights alone (Permits and Toolbox talks).
        kind: 'group', id: 'bms-safety', label: 'Safety', icon: ShieldCheck, gate: { anyPerm: [...SAFETY_PERMS, ...PERMIT_VIEW_PERMS] },
        children: [
          { kind: 'link', label: 'Dashboard', href: '/org-admin/bms/safety', icon: LayoutDashboard, gate: { anyPerm: ['SAFETY_VIEW', 'SAFETY_MANAGE', 'BMS_ADMIN'] } },
          { kind: 'link', label: 'Safety observations', href: '/org-admin/bms/safety/observations', icon: ShieldAlert, gate: { anyPerm: SAFETY_PERMS } },
          { kind: 'link', label: 'Incidents / near misses', href: '/org-admin/bms/safety/incidents', icon: Siren, gate: { anyPerm: SAFETY_PERMS } },
          { kind: 'link', label: 'NCR', href: '/org-admin/bms/safety/ncr', icon: ShieldX, gate: { anyPerm: SAFETY_PERMS } },
          { kind: 'link', label: 'Permits', href: '/org-admin/bms/safety/permits', icon: KeyRound, match: 'prefix', gate: { feature: 'BMS_PERMITS_FEATURE', anyPerm: PERMIT_VIEW_PERMS } },
          { kind: 'link', label: 'Toolbox talks', href: '/org-admin/bms/safety/toolbox-talks', icon: Megaphone, match: 'prefix', gate: { feature: 'BMS_PERMITS_FEATURE', anyPerm: PERMIT_VIEW_PERMS } },
        ],
      },
      { kind: 'link', label: 'Settings', href: '/org-admin/bms/settings', icon: Settings, gate: { anyPerm: ['QUALITY_MANAGE', 'SAFETY_MANAGE', 'BMS_ADMIN', 'BMS_SETUP', 'SITE_EDIT'] } },
    ],
  },
  {
    kind: 'group', id: 'petty-cash', label: 'Petty Cash', icon: Coins, gate: { feature: 'PETTY_CASH_FEATURE' },
    children: [
      { kind: 'link', label: 'Overview', href: '/org-admin/petty-cash', icon: LayoutDashboard, gate: { anyPerm: ['PC_VIEW', 'PC_ADMIN'] } },
      { kind: 'link', label: 'Wallets', href: '/org-admin/petty-cash/wallets', icon: Wallet, match: 'prefix', gate: { anyPerm: ['PC_VIEW', 'PC_ADMIN', 'PC_FUND'] } },
      { kind: 'link', label: 'Expenses', href: '/org-admin/petty-cash/expenses', icon: Receipt, match: 'prefix', gate: { anyPerm: ['PC_VIEW', 'PC_ADMIN', 'PC_APPROVE', 'PC_FUND', 'PC_INWARD'] } },
      { kind: 'link', label: 'Fund requests', href: '/org-admin/petty-cash/fund-requests', icon: ArrowUpCircle, match: 'prefix', gate: { anyPerm: ['PC_VIEW', 'PC_ADMIN', 'PC_FUND'] } },
      { kind: 'link', label: 'Inward register', href: '/org-admin/petty-cash/inward', icon: Inbox, match: 'prefix', gate: { anyPerm: ['PC_INWARD', 'PC_VIEW', 'PC_ADMIN'] } },
      { kind: 'link', label: 'Categories', href: '/org-admin/petty-cash/categories', icon: Tags, match: 'prefix', gate: { anyPerm: ['PC_ADMIN'] } },
      { kind: 'link', label: 'Settings', href: '/org-admin/petty-cash/settings', icon: Cog, match: 'prefix', gate: { anyPerm: ['PC_VIEW', 'PC_ADMIN'] } },
    ],
  },
  {
    kind: 'group', id: 'labour', label: 'Labour', icon: HardHat, gate: { feature: 'LABOUR_FEATURE', anyPerm: ANY_LABOUR_PERM },
    children: [
      { kind: 'link', label: 'Dashboard', href: '/org-admin/labour', icon: LayoutDashboard, gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Attendance', href: '/org-admin/labour/days', icon: ClipboardList, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Regularization', href: '/org-admin/labour/regularization', icon: Clock, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Labourers', href: '/org-admin/labour/labourers', icon: HardHat, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Contractors', href: '/org-admin/labour/contractors', icon: Briefcase, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Measurement book', href: '/org-admin/labour/measurements', icon: Ruler, match: 'prefix', gate: { anyPerm: LABOUR_MEAS_PAGE_PERMS } },
      { kind: 'link', label: 'Payable', href: '/org-admin/labour/payable', icon: HandCoins, match: 'prefix', gate: { anyPerm: LABOUR_PAYABLE_PERMS } },
      { kind: 'link', label: 'Categories', href: '/org-admin/labour/categories', icon: LayoutGrid, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Devices', href: '/org-admin/labour/devices', icon: Activity, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Rejected punches', href: '/org-admin/labour/rejected-punches', icon: UserX, match: 'prefix' },
      { kind: 'link', label: 'Held punches', href: '/org-admin/labour/held-punches', icon: ShieldQuestion, match: 'prefix' },
      { kind: 'link', label: 'Face comparison', href: '/org-admin/labour/face-comparison', icon: ScanFace, match: 'prefix' },
      { kind: 'link', label: 'Billing', href: '/org-admin/labour/billing', icon: Receipt, match: 'prefix', gate: { anyPerm: [LP.BILLING] } },
      { kind: 'link', label: 'Compliance forms', href: '/org-admin/labour/compliance', icon: FileText, match: 'prefix', gate: { anyPerm: [LP.COMPLIANCE] } },
      { kind: 'link', label: 'Settings', href: '/org-admin/labour/settings', icon: Settings, match: 'prefix', gate: { anyPerm: LABOUR_SETTINGS_PAGE_PERMS } },
      { kind: 'link', label: 'Site Logins', href: '/org-admin/site-logins', icon: Shield, match: 'prefix', gate: { anyPerm: ['SITE_EDIT', 'SITE_ADD'] } },
    ],
  },
  {
    kind: 'group', id: 'mom', label: 'Minutes of Meeting', icon: NotebookPen, gate: { feature: 'MOM_FEATURE' },
    children: [
      { kind: 'link', label: 'Team actions', href: '/org-admin/mom', icon: LayoutDashboard },
      { kind: 'link', label: 'Meetings', href: '/org-admin/mom/meetings', icon: List, match: 'prefix' },
      { kind: 'link', label: 'Audit', href: '/org-admin/mom/audit', icon: ShieldCheck, match: 'prefix' },
    ],
  },
  {
    kind: 'group', id: 'settings', label: 'Settings',
    children: [
      { kind: 'link', label: 'Organization', href: '/org-admin/settings', icon: Cog },
    ],
  },
];
