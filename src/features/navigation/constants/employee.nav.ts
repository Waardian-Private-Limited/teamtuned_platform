import {
  Banknote,
  Activity,
  NotebookPen,
  ShieldCheck,
  UsersRound,
  MessageSquare,
  Home,
  Building2,
  MapPin,
  Link2,
  DollarSign,
  Building,
  UserCog,
  BarChart3,
  ClipboardList,
  Cog,
  Navigation,
  Route,
  Shield,
  Calendar,
  Settings,
  Clock,
  CheckSquare,
  FileText,
  MinusCircle,
  Users,
  LayoutDashboard,
  ListChecks,
  Target,
  LayoutGrid,
  Wallet,
  Receipt,
  ArrowUpCircle,
  Package,
  Coins,
  Briefcase,
  HardHat,
  Layers,
  Award,
  UserPlus,
  List,
  CalendarRange,
  Repeat,
  Inbox,
  Wrench,
  CalendarDays,
  CalendarCheck,
  MessagesSquare,
  GraduationCap,
  Grid3x3,
  Flag,
  Heart,
  User,
  TreePalm,
  UserRound,
  Tags,
  Smartphone,
  CalendarClock,
  ClipboardCheck,
  FileSignature,
  Share2,
  HeartPulse,
  Gift,
  HandCoins,
  UserSearch,
  ReceiptText,
  Landmark,
  FileCheck,
  ChartPie,
  Timer,
  TrendingUp,
  Gauge,
  Ruler,
  DoorOpen,
  Contact,
  FileWarning,
  Hammer,
  ShieldAlert,
} from 'lucide-react';
import type { NavNode } from '../types/nav.model';
import { ANY_LABOUR_PERM, LABOUR_MEAS_PAGE_PERMS, LABOUR_PAYABLE_PERMS, LABOUR_SETTINGS_PAGE_PERMS, LABOUR_VIEW_PERMS, LP } from '@/features/labour/constants/labour.constants';

/**
 * Employee-area nav tree — transcribed from the legacy
 * src/components/employee/EmployeeSidebar.tsx (~110 items, 13 sections plus
 * the 3-level-deep Inventory tree).
 *
 * The ~55 `canView*`/`hasAnyPerm` checks in the legacy file become per-node
 * `gate`s here. Where a legacy section header was wrapped in an explicit
 * boolean (`showOrgMain`, `canViewMOM`, ...) whose items are NOT all
 * conditional — so an empty-children check alone wouldn't reproduce it — the
 * same gate is set explicitly on the group. Where every item in a section
 * carries its own condition and those conditions union to exactly the
 * legacy section boolean, the group is left ungated and
 * `filterNav`'s "hide an empty group" rule reproduces it, which also fixes
 * the one real gap this creates: a permission that only unlocks a role in
 * one section can no longer leave a dead, empty header for a different
 * section (see e.g. the Main-vs-Attendance overlap in the legacy source).
 */
export const employeeNav: NavNode[] = [
  {
    kind: 'group', id: 'self', label: 'Self', icon: User,
    children: [
      // Daily first: what needs me today, then my own records, then pay and benefits, then the rest.
      { kind: 'link', label: 'Dashboard', href: '/employee', icon: Home },
      { kind: 'link', label: 'My tasks', href: '/employee/tasks', icon: ListChecks, gate: { feature: 'TASK_MANAGEMENT_FEATURE' } },
      { kind: 'link', label: 'Approvals', href: '/employee/approvals', icon: Inbox, match: 'prefix' },
      { kind: 'link', label: 'My forms', href: '/employee/data-collection/my', icon: ClipboardList, match: 'prefix', gate: { feature: 'DATA_COLLECTION_FEATURE' } },
      { kind: 'link', label: 'My Attendance', href: '/employee/my-attendance', icon: CalendarCheck },
      { kind: 'link', label: 'My Leave', href: '/employee/leave', icon: TreePalm, match: 'prefix' },
      { kind: 'link', label: 'My Holidays', href: '/employee/my-holidays', icon: Calendar },
      { kind: 'link', label: 'Birthdays', href: '/employee/birthdays', icon: Gift },
      { kind: 'link', label: 'Teams', href: '/employee/teams', icon: UsersRound, match: 'prefix' },
      // Own card for everyone; managers also see their reporting line, SCORECARD_VIEW / HR mode everyone.
      { kind: 'link', label: 'Scorecard', href: '/employee/scorecard', icon: Gauge },
      // Managers HR asked to rate their people for an appraisal (no compensation permission needed).
      { kind: 'link', label: 'Team appraisals', href: '/employee/team-appraisals', icon: ClipboardCheck, gate: { appraisalReviewer: true } },
      { kind: 'link', label: 'My interviews', href: '/employee/my-interviews', icon: CalendarClock, match: 'prefix', gate: { recruitmentRole: 'interviewer' } },
      { kind: 'link', label: 'My reviews', href: '/employee/my-reviews', icon: ClipboardCheck, match: 'prefix', gate: { recruitmentRole: 'reviewer' } },
      // Hiring managers without recruitment permissions: their own positions (the page defaults to "Mine").
      { kind: 'link', label: 'My hiring', href: '/employee/recruitment/positions', icon: Briefcase, match: 'prefix', gate: { recruitmentRole: 'hiring_manager', noneOfPerms: ['RECRUIT_VIEW', 'RECRUIT_MANAGE', 'RECRUIT_OFFER', 'RECRUIT_HIRE', 'RECRUIT_SETTINGS'] } },
      { kind: 'link', label: 'My payslips', href: '/employee/my-payslips', icon: Receipt, gate: { feature: 'PAYROLL_FEATURE' } },
      { kind: 'link', label: 'My exit', href: '/employee/my-exit', icon: DoorOpen, gate: { anyFeature: ['EXIT_FEATURE', 'exit'] } },
      { kind: 'link', label: 'My advances', href: '/employee/my-advances', icon: Wallet, gate: { feature: 'PAYROLL_FEATURE' } },
      { kind: 'link', label: 'Tax declaration', href: '/employee/my-tax', icon: Landmark, gate: { taxEligible: true } },
      { kind: 'link', label: 'My insurance', href: '/employee/my-insurance', icon: HeartPulse, gate: { feature: 'INSURANCE_FEATURE' } },
      { kind: 'link', label: 'Refer a candidate', href: '/employee/refer', icon: Share2, match: 'prefix' },
      { kind: 'link', label: 'Learning', href: '/employee/learning', icon: GraduationCap, match: 'prefix', gate: { feature: 'LEARNING_FEATURE' } },
      { kind: 'link', label: 'Surveys', href: '/employee/surveys', icon: MessagesSquare, match: 'prefix', gate: { feature: 'ENGAGEMENT_FEATURE' } },
      { kind: 'link', label: 'My profile', href: '/employee/my-profile', icon: UserRound },
    ],
  },

  {
    kind: 'group', id: 'attendance', label: 'Attendance', gate: { feature: 'PAYROLL_FEATURE' },
    children: [
      { kind: 'link', label: 'Dashboard', href: '/employee/attendance-dashboard', icon: BarChart3, match: 'prefix', gate: { anyPerm: ['ATTEND_VIEW', 'ATTEND_ADD', 'ATTEND_EDIT'] } },
      {
        kind: 'link', label: 'Detailed Attendance', href: '/employee/attendance', icon: ClipboardList,
        activeTest: (p) => p === '/employee/attendance' || (p.startsWith('/employee/attendance/') && !p.startsWith('/employee/attendance-') && !p.startsWith('/employee/attendance/approvals')),
        gate: { anyPerm: ['ATTEND_VIEW', 'ATTEND_ADD', 'ATTEND_EDIT'] },
      },
      { kind: 'link', label: 'Approvals', href: '/employee/attendance/approvals', icon: CheckSquare },
      { kind: 'link', label: 'Leave Management', href: '/employee/leave-requests', icon: Calendar, match: 'prefix', gate: { anyPerm: ['LEAVE_VIEW', 'LEAVE_ADD', 'LEAVE_EDIT', 'LEAVE_APPROVE'] } },
      { kind: 'link', label: 'Workforce Insights', href: '/employee/attendance-insights', icon: TrendingUp, match: 'prefix', gate: { anyPerm: ['ATTEND_VIEW', 'ATTEND_ADD', 'ATTEND_EDIT'] } },
      { kind: 'link', label: 'Approval Audit', href: '/employee/attendance-approval-audit', icon: Timer, gate: { anyPerm: ['ATTEND_VIEW', 'ATTEND_ADD', 'ATTEND_EDIT'] } },
      { kind: 'link', label: 'Holidays', href: '/employee/holidays', icon: Calendar, match: 'prefix' },
    ],
  },

  {
    kind: 'group', id: 'payroll', label: 'Payroll', icon: Banknote, gate: { feature: 'PAYROLL_FEATURE' },
    children: [
      { kind: 'link', label: 'Payroll', href: '/employee/payroll', icon: DollarSign, match: 'prefix', gate: { anyPerm: ['PAYROLL_VIEW', 'HR_MODE'] } },
      { kind: 'link', label: 'Salary Slips', href: '/employee/salary-slips', icon: FileText, match: 'prefix', gate: { anyPerm: ['PAYROLL_VIEW', 'HR_MODE'] } },
      { kind: 'link', label: 'Payouts', href: '/employee/payouts', icon: Wallet, gate: { anyPerm: ['PAYOUTS_VIEW', 'PAYOUTS_PAY'] } },
      { kind: 'link', label: 'Other Deductions', href: '/employee/other-deductions', icon: MinusCircle, match: 'prefix', gate: { anyPerm: ['HR_MODE', 'COMP_VIEW', 'COMP_ADD', 'COMP_DELETE'] } },
      { kind: 'link', label: 'Payroll Setup', href: '/employee/payroll-setup', icon: Coins, match: 'prefix', gate: { anyPerm: ['SALARY_CONFIG_VIEW', 'SALARY_CONFIG_ADD', 'DEBIT_RULE_VIEW', 'DEBIT_RULE_ADD', 'HR_MODE', 'PAYROLL_ADMIN'] } },
      {
        kind: 'group', id: 'payroll-tds', label: 'Income Tax (TDS)', icon: Landmark, gate: { anyPerm: ['DEBIT_RULE_VIEW', 'HR_MODE', 'PAYROLL_ADMIN'] },
        children: [
          { kind: 'link', label: 'Overview', href: '/employee/tds', icon: LayoutDashboard },
          { kind: 'link', label: 'Settings', href: '/employee/tds/settings', icon: Settings },
          { kind: 'link', label: 'Employee declarations', href: '/employee/tds/declarations', icon: ClipboardList },
          { kind: 'link', label: 'Proof review', href: '/employee/tds/proofs', icon: FileCheck },
          { kind: 'link', label: 'Deposits & returns', href: '/employee/tds/returns', icon: Receipt },
          { kind: 'link', label: 'Form 16', href: '/employee/tds/form16', icon: FileText },
        ],
      },
      { kind: 'link', label: 'Increments & Promotions', href: '/employee/salary-revisions', icon: ArrowUpCircle, match: 'prefix', gate: { anyPerm: ['COMP_VIEW', 'COMP_ADD', 'COMP_EDIT', 'COMP_APPROVE', 'HR_MODE'] } },
      { kind: 'link', label: 'Compensation', href: '/employee/compensation', icon: Award, match: 'prefix', gate: { anyPerm: ['COMP_VIEW', 'COMP_ADD', 'COMP_EDIT', 'COMP_APPROVE', 'HR_MODE'] } },
  { kind: 'link', label: 'Insurance', href: '/employee/insurance', icon: HeartPulse, match: 'prefix', gate: { feature: 'INSURANCE_FEATURE', anyPerm: ['INS_VIEW', 'INS_MANAGE_PLANS', 'INS_MANAGE_ENROLLMENTS'] } },
    ],
  },

  {
    kind: 'group', id: 'roster', label: 'Roster', gate: { feature: 'ROSTER_FEATURE' },
    children: [
      { kind: 'link', label: 'My Roster', href: '/employee/roster/my', icon: CalendarDays, match: 'prefix' },
      { kind: 'link', label: 'Shift Requests', href: '/employee/roster/requests', icon: Inbox, match: 'prefix' },
      { kind: 'link', label: 'Insights', href: '/employee/roster/insights', icon: BarChart3, match: 'prefix', gate: { anyPerm: ['ROSTER_VIEW', 'ROSTER_ADD', 'ROSTER_EDIT', 'ROSTER_PUBLISH', 'ROSTER_APPROVE', 'ROSTER_DELETE'] } },
      { kind: 'link', label: 'Planner', href: '/employee/roster', icon: CalendarRange, activeTest: (p) => p === '/employee/roster' || /^\/employee\/roster\/\d+/.test(p), gate: { anyPerm: ['ROSTER_VIEW', 'ROSTER_ADD', 'ROSTER_EDIT', 'ROSTER_PUBLISH', 'ROSTER_APPROVE', 'ROSTER_DELETE'] } },
      { kind: 'link', label: 'Teams', href: '/employee/roster/teams', icon: Users, match: 'prefix', gate: { anyPerm: ['ROSTER_VIEW', 'ROSTER_ADD', 'ROSTER_EDIT', 'ROSTER_PUBLISH', 'ROSTER_APPROVE', 'ROSTER_DELETE'] } },
      { kind: 'link', label: 'Patterns', href: '/employee/roster/patterns', icon: Repeat, match: 'prefix', gate: { anyPerm: ['ROSTER_VIEW', 'ROSTER_ADD', 'ROSTER_EDIT', 'ROSTER_PUBLISH', 'ROSTER_APPROVE', 'ROSTER_DELETE'] } },
      { kind: 'link', label: 'Skills', href: '/employee/roster/skills', icon: Wrench, match: 'prefix', gate: { anyPerm: ['ROSTER_VIEW', 'ROSTER_ADD', 'ROSTER_EDIT', 'ROSTER_PUBLISH', 'ROSTER_APPROVE', 'ROSTER_DELETE'] } },
      { kind: 'link', label: 'Shifts', href: '/employee/shift-templates', icon: Clock, match: 'prefix', gate: { anyPerm: ['ATTENDCONFIG_VIEW', 'ATTENDCONFIG_ADD', 'ATTENDCONFIG_EDIT', 'ATTENDCONFIG_DELETE'] } },
    ],
  },

  {
    kind: 'group', id: 'live-tracking', label: 'Live Tracking', gate: { feature: 'LIVE_TRACKING_FEATURE' },
    children: [
      { kind: 'link', label: 'Live Map', href: '/employee/tracking/live', icon: Navigation, match: 'prefix', gate: { perm: 'TRACKING_VIEW' } },
      { kind: 'link', label: 'Timeline', href: '/employee/tracking/timeline', icon: Route, match: 'prefix', gate: { perm: 'TRACKING_VIEW' } },
      { kind: 'link', label: 'Day Summary', href: '/employee/tracking/days', icon: BarChart3, match: 'prefix', gate: { perm: 'TRACKING_VIEW' } },
      { kind: 'link', label: 'Field Visits', href: '/employee/tracking/visits', icon: Route, match: 'prefix', gate: { anyPerm: ['TRACKING_TRIP_REVIEW', 'TRACKING_VIEW'] } },
      { kind: 'link', label: 'Employees', href: '/employee/tracking/employees', icon: Users, match: 'prefix', gate: { anyPerm: ['TRACKING_ASSIGN', 'TRACKING_VIEW'] } },
      { kind: 'link', label: 'Policies', href: '/employee/tracking/policies', icon: Shield, match: 'prefix', gate: { anyPerm: ['TRACKING_POLICY_MANAGE', 'TRACKING_ASSIGN'] } },
    ],
  },
  {
    kind: 'group', id: 'management', label: 'Management', gate: { feature: 'PAYROLL_FEATURE' },
    children: [
      { kind: 'link', label: 'Exits', href: '/employee/exits', icon: DoorOpen, activeTest: (p) => (p === '/employee/exits' || p.startsWith('/employee/exits/')) && !p.startsWith('/employee/exits/insights'), gate: { anyPerm: ['EXIT_VIEW', 'EXIT_MANAGE', 'HR_MODE'] } },
      { kind: 'link', label: 'Attrition Insights', href: '/employee/exits/insights', icon: BarChart3, match: 'prefix', gate: { anyPerm: ['EXIT_VIEW', 'EXIT_MANAGE', 'HR_MODE'] } },
      { kind: 'link', label: 'Employees', href: '/employee/employee-management', icon: Users, match: 'prefix', gate: { anyPerm: ['EMP_VIEW', 'EMP_ADD', 'EMP_EDIT', 'EMP_DELETE'] } },
      { kind: 'link', label: 'Employee Onboarding', href: '/employee/employee-onboarding', icon: UserPlus, match: 'prefix', gate: { perm: 'ONBOARDING_REVIEW' } },
      { kind: 'link', label: 'Onboarding Settings', href: '/employee/onboarding-settings', icon: Cog, match: 'prefix', gate: { perm: 'ONBOARDING_SETTINGS' } },
      { kind: 'link', label: 'Policies', href: '/employee/policies', icon: Shield, match: 'prefix', gate: { anyPerm: ['POLICY_VIEW', 'POLICY_ADD', 'POLICY_EDIT', 'POLICY_DELETE'] } },
      { kind: 'link', label: 'Shifts', href: '/employee/shift-templates', icon: Clock, match: 'prefix', gate: { anyPerm: ['ATTENDCONFIG_VIEW', 'ATTENDCONFIG_ADD', 'ATTENDCONFIG_EDIT', 'ATTENDCONFIG_DELETE'] } },
      { kind: 'link', label: 'Sites', href: '/employee/sites', icon: MapPin, gate: { anyPerm: ['SITE_VIEW', 'SITE_ADD', 'SITE_EDIT', 'SITE_DELETE'] } },
      { kind: 'link', label: 'Other Locations', href: '/employee/other-locations', icon: MapPin, match: 'prefix', gate: { anyPerm: ['EMPSITE_VIEW', 'EMPLOYEE_ASSIGN_SITE'] } },
      { kind: 'link', label: 'Sub Organizations', href: '/employee/sub-organizations', icon: Building2, gate: { anyPerm: ['SITE_VIEW', 'SITE_ADD', 'SITE_EDIT', 'SITE_DELETE'] } },
      { kind: 'link', label: 'Departments', href: '/employee/departments', icon: Building, match: 'prefix', gate: { anyPerm: ['DEPT_VIEW', 'DEPT_ADD', 'DEPT_EDIT', 'DEPT_DELETE'] } },
      { kind: 'link', label: 'Roles', href: '/employee/roles', icon: UserCog, match: 'prefix', gate: { anyPerm: ['ROLE_VIEW', 'ROLE_ADD', 'ROLE_EDIT', 'ROLE_DELETE'] } },
      { kind: 'link', label: 'Grades / Bands', href: '/employee/grades', icon: Layers, gate: { anyPerm: ['EMP_EDIT'] } },
      { kind: 'link', label: 'Cost Centres', href: '/employee/cost-centres', icon: ChartPie, gate: { anyPerm: ['EMP_EDIT'] } },
      { kind: 'link', label: 'Approval Flows', href: '/employee/approval-flows', icon: ListChecks, match: 'prefix', gate: { anyPerm: ['APPROVAL_FLOW_VIEW', 'APPROVAL_FLOW_MANAGE', 'HR_MODE'] } },
    ],
  },

  {
    kind: 'group', id: 'tools', label: 'Tools', gate: { feature: 'PAYROLL_FEATURE' },
    children: [
      { kind: 'link', label: 'Organization Profile', href: '/employee/orgProfile', icon: Building2, match: 'prefix', gate: { anyPerm: ['ORGPROFILE_VIEW', 'ORGPROFILE_ADD', 'ORGPROFILE_EDIT', 'ORGPROFILE_DELETE'] } },
      { kind: 'link', label: 'Site-Sub-Org Mapper', href: '/employee/site-sub-org-mapper', icon: Link2, gate: { anyPerm: ['SITE_VIEW', 'SITE_ADD', 'SITE_EDIT', 'SITE_DELETE'] } },
      { kind: 'link', label: 'Site Assignment', href: '/employee/employee-sites', icon: MapPin, match: 'prefix', gate: { anyPerm: ['EMPSITE_VIEW', 'EMPLOYEE_ASSIGN_SITE'] } },
      { kind: 'link', label: 'Site Logins', href: '/employee/site-logins', icon: Shield, match: 'prefix', gate: { anyPerm: ['SITE_EDIT', 'SITE_ADD'] } },
      { kind: 'link', label: 'Employee Devices', href: '/employee/device-management', icon: Smartphone, match: 'prefix', gate: { perm: 'EMP_DEVICE_MANAGEMENT' } },
    ],
  },

  {
    kind: 'group', id: 'salary-advance', label: 'Salary Advance', icon: HandCoins, gate: {
      feature: 'PAYROLL_FEATURE',
      anyPerm: ['SALADV_VIEW', 'SALADV_PAY', 'SALADV_CREATE', 'SALADV_POLICY'],
    },
    children: [
      { kind: 'link', label: 'Overview', href: '/employee/salary-advance', icon: LayoutDashboard, gate: { anyPerm: ['SALADV_VIEW'] } },
      { kind: 'link', label: 'Advances', href: '/employee/salary-advance/advances', icon: ClipboardList, match: 'prefix', gate: { anyPerm: ['SALADV_VIEW', 'SALADV_PAY', 'SALADV_CREATE'] } },
      { kind: 'link', label: 'Advance types', href: '/employee/salary-advance/types', icon: Layers, match: 'prefix', gate: { anyPerm: ['SALADV_POLICY'] } },
    ],
  },

  {
    kind: 'group', id: 'recruitment', label: 'Recruitment', icon: UserSearch,
    gate: { anyPerm: ['RECRUIT_VIEW', 'RECRUIT_MANAGE', 'RECRUIT_OFFER', 'RECRUIT_HIRE', 'RECRUIT_SETTINGS'] },
    children: [
      { kind: 'link', label: 'Overview', href: '/employee/recruitment', icon: LayoutDashboard },
      { kind: 'link', label: 'Positions', href: '/employee/recruitment/positions', icon: Briefcase, match: 'prefix' },
      { kind: 'link', label: 'Candidates', href: '/employee/recruitment/candidates', icon: Users, match: 'prefix' },
      { kind: 'link', label: 'Talent pool', href: '/employee/recruitment/talent-pool', icon: Contact, match: 'prefix', gate: { feature: 'TALENT_POOL_FEATURE', anyPerm: ['RECRUIT_VIEW', 'RECRUIT_MANAGE'] } },
      { kind: 'link', label: 'Interviews', href: '/employee/recruitment/interviews', icon: CalendarClock, match: 'prefix' },
      { kind: 'link', label: 'Offers', href: '/employee/recruitment/offers', icon: FileSignature, match: 'prefix' },
      { kind: 'link', label: 'Referral rewards', href: '/employee/recruitment/referral-rewards', icon: Gift, match: 'prefix', gate: { anyPerm: ['RECRUIT_MANAGE', 'RECRUIT_SETTINGS'] } },
      { kind: 'link', label: 'Document Centre', href: '/employee/recruitment/documents', icon: FileText, match: 'prefix', gate: { anyPerm: ['DOC_GENERATE', 'DOC_TEMPLATES_MANAGE', 'HR_MODE'] } },
      { kind: 'link', label: 'Settings', href: '/employee/recruitment/settings', icon: Settings, match: 'prefix', gate: { perm: 'RECRUIT_SETTINGS' } },
    ],
  },

  {
    kind: 'group', id: 'expenses', label: 'Expenses', icon: ReceiptText, gate: { anyFeature: ['REIMBURSEMENT_FEATURE', 'EXPENSE_WALLET_FEATURE'] },
    children: [
      { kind: 'link', label: 'My expenses', href: '/employee/my-expenses', icon: Receipt, match: 'prefix' },
      { kind: 'link', label: 'Overview', href: '/employee/expenses', icon: LayoutDashboard, gate: { anyPerm: ['REIMB_VIEW', 'EMP_WALLET_VIEW'] } },
      { kind: 'link', label: 'Claims', href: '/employee/expenses/claims', icon: ClipboardList, match: 'prefix', gate: { anyPerm: ['REIMB_VIEW', 'REIMB_APPROVE', 'REIMB_DISBURSE', 'REIMB_PHYSICAL_COLLECT'] } },
      {
        kind: 'link', label: 'Wallets', href: '/employee/expenses/wallets', icon: Wallet, match: 'prefix',
        gate: { feature: 'EXPENSE_WALLET_FEATURE', anyPerm: ['EMP_WALLET_VIEW', 'EMP_WALLET_CREATE', 'EMP_WALLET_TOPUP', 'EMP_WALLET_LOCK'] },
      },
      { kind: 'link', label: 'Categories', href: '/employee/expenses/categories', icon: Tags, match: 'prefix', gate: { perm: 'REIMB_ADMIN' } },
    ],
  },

  {
    kind: 'group', id: 'petty-cash', label: 'Petty Cash', icon: Coins, gate: { feature: 'PETTY_CASH_FEATURE' },
    children: [
      { kind: 'link', label: 'My petty cash', href: '/employee/my-petty-cash', icon: Wallet, match: 'prefix', gate: { anyPerm: ['PC_SPEND'] } },
      { kind: 'link', label: 'Overview', href: '/employee/petty-cash', icon: LayoutDashboard, gate: { anyPerm: ['PC_VIEW', 'PC_ADMIN'] } },
      { kind: 'link', label: 'Wallets', href: '/employee/petty-cash/wallets', icon: DollarSign, match: 'prefix', gate: { anyPerm: ['PC_VIEW', 'PC_ADMIN', 'PC_FUND'] } },
      { kind: 'link', label: 'Expenses', href: '/employee/petty-cash/expenses', icon: ClipboardList, match: 'prefix', gate: { anyPerm: ['PC_VIEW', 'PC_ADMIN', 'PC_APPROVE', 'PC_FUND', 'PC_INWARD'] } },
      { kind: 'link', label: 'Fund requests', href: '/employee/petty-cash/fund-requests', icon: HandCoins, match: 'prefix', gate: { anyPerm: ['PC_VIEW', 'PC_ADMIN', 'PC_FUND'] } },
      { kind: 'link', label: 'Inward register', href: '/employee/petty-cash/inward', icon: Inbox, match: 'prefix', gate: { anyPerm: ['PC_INWARD', 'PC_VIEW', 'PC_ADMIN'] } },
      { kind: 'link', label: 'Categories', href: '/employee/petty-cash/categories', icon: Tags, match: 'prefix', gate: { anyPerm: ['PC_ADMIN'] } },
      { kind: 'link', label: 'Settings', href: '/employee/petty-cash/settings', icon: Cog, match: 'prefix', gate: { anyPerm: ['PC_VIEW', 'PC_ADMIN'] } },
    ],
  },

  {
    kind: 'group', id: 'inventory', label: 'Inventory', gate: { feature: 'INVENTORY_FEATURE' },
    children: [
      {
        kind: 'group', id: 'inventory-master-data', label: 'Master Data',
        children: [
          { kind: 'link', label: 'Onboarding', href: '/employee/inventory/onboarding', icon: Package, match: 'prefix' },
          { kind: 'link', label: 'Site Config', href: '/employee/inventory/sites', icon: Building2, match: 'prefix' },
          { kind: 'link', label: 'Categories', href: '/employee/inventory/categories', icon: Package, match: 'prefix' },
          { kind: 'link', label: 'Subcategories', href: '/employee/inventory/subcategories', icon: Package, match: 'prefix' },
          { kind: 'link', label: 'Vendors', href: '/employee/inventory/vendors', icon: Building2, match: 'prefix' },
          { kind: 'link', label: 'Items', href: '/employee/inventory/items', icon: Package, match: 'prefix' },
        ],
      },
      {
        kind: 'group', id: 'inventory-core', label: 'CORE',
        children: [
          { kind: 'link', label: 'Store Selection', href: '/employee/inventory/stores', icon: Package, match: 'prefix' },
          { kind: 'link', label: 'Store Stock', href: '/employee/inventory/stock', icon: Package, match: 'prefix' },
          { kind: 'link', label: 'Store Batch', href: '/employee/inventory/batches', icon: Package, match: 'prefix' },
          { kind: 'link', label: 'Store Serials', href: '/employee/inventory/serials', icon: Package, match: 'prefix' },
          { kind: 'link', label: 'Stock Ledger', href: '/employee/inventory/ledger', icon: Package, match: 'prefix' },
        ],
      },
      {
        kind: 'group', id: 'inventory-transactions', label: 'Transactions',
        children: [
          { kind: 'link', label: 'GRN', href: '/employee/inventory/grn', icon: Package, match: 'prefix' },
          { kind: 'link', label: 'RFQ', href: '/employee/rfq', icon: FileText, match: 'prefix' },
          { kind: 'link', label: 'Purchase Request', href: '/employee/pr', icon: FileText, match: 'prefix' },
        ],
      },
    ],
  },

  {
    kind: 'group', id: 'data-collection', label: 'Data Collection', icon: ClipboardCheck, gate: { feature: 'DATA_COLLECTION_FEATURE' },
    children: [
      { kind: 'link', label: 'Overview', href: '/employee/data-collection', icon: LayoutDashboard, gate: { anyPerm: ['DC_REPORTS'] } },
      { kind: 'link', label: 'Forms', href: '/employee/data-collection/forms', icon: FileText, match: 'prefix', gate: { anyPerm: ['DC_FORMS_MANAGE', 'DC_ASSIGN', 'DC_REPORTS'] } },
      { kind: 'link', label: 'Assignments', href: '/employee/data-collection/assignments', icon: UserPlus, match: 'prefix', gate: { anyPerm: ['DC_ASSIGN', 'DC_REPORTS'] } },
      { kind: 'link', label: 'Submissions', href: '/employee/data-collection/submissions', icon: ClipboardList, match: 'prefix', gate: { anyPerm: ['DC_REPORTS'] } },
    ],
  },

  {
    kind: 'group', id: 'tasks', label: 'Tasks', icon: ListChecks, gate: { feature: 'TASK_MANAGEMENT_FEATURE', anyPerm: ['TM_VIEW_ALL', 'TM_MANAGE_ALL'] },
    children: [
      { kind: 'link', label: 'Dashboard', href: '/employee/tasks/dashboard', icon: LayoutDashboard },
      { kind: 'link', label: 'All tasks', href: '/employee/tasks/list', icon: List },
    ],
  },

  {
    kind: 'group', id: 'performance', label: 'Performance', icon: Target, gate: { feature: 'PERFORMANCE_FEATURE' },
    children: [
      { kind: 'link', label: 'Dashboard', href: '/employee/performance/dashboard', icon: Gauge, gate: { anyPerm: ['PERF_VIEW_ALL', 'PERF_CYCLE_MANAGE', 'PERF_CONFIGURE', 'PERF_CALIBRATE'] } },
      { kind: 'link', label: 'My goals', href: '/employee/performance/my-goals', icon: Target, match: 'prefix' },
      { kind: 'link', label: 'OKRs', href: '/employee/performance/okrs', icon: Flag, match: 'prefix' },
      { kind: 'link', label: 'Team goals', href: '/employee/performance/team-goals', icon: Users, match: 'prefix' },
      { kind: 'link', label: 'Feedback to give', href: '/employee/performance/feedback', icon: MessageSquare, match: 'prefix' },
      { kind: 'link', label: 'One-on-ones', href: '/employee/performance/one-on-ones', icon: CalendarCheck, match: 'prefix' },
      { kind: 'link', label: 'People', href: '/employee/performance/people', icon: UserSearch, match: 'prefix' },
      { kind: 'link', label: 'Kudos', href: '/employee/performance/kudos', icon: Heart, match: 'prefix' },
      { kind: 'link', label: 'Improvement plans', href: '/employee/performance/improvement-plans', icon: ClipboardList, match: 'prefix' },
      { kind: 'link', label: 'Talent', href: '/employee/performance/talent', icon: Grid3x3, match: 'prefix', gate: { anyPerm: ['PERF_TALENT_MANAGE'] } },
      { kind: 'link', label: 'Cycles', href: '/employee/performance/cycles', icon: CalendarRange, match: 'prefix', gate: { anyPerm: ['PERF_CYCLE_MANAGE', 'PERF_VIEW_ALL', 'PERF_CONFIGURE', 'PERF_CALIBRATE'] } },
      { kind: 'link', label: 'Setup', href: '/employee/performance', icon: Settings, gate: { anyPerm: ['PERF_CONFIGURE', 'PERF_VIEW_ALL', 'PERF_CYCLE_MANAGE'] } },
    ],
  },

  {
    kind: 'group', id: 'dpr', label: 'DPR', icon: HardHat, gate: { feature: 'DPR_FEATURE' },
    children: [
      { kind: 'link', label: 'Planning', href: '/employee/dpr/planning', icon: Calendar, match: 'prefix', altHrefs: ['/employee/dpr/lists'], gate: { anyPerm: ['DPR_PLAN', 'DPR_ADMIN'] } },
      // Reporters and reviewers are named per site, not by a permission: the pages show the sites they are named on.
      { kind: 'link', label: 'Daily Forms', href: '/employee/dpr/daily', icon: ClipboardList, match: 'prefix' },
      { kind: 'link', label: 'Dashboard', href: '/employee/dpr/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    // Everyone at a site may raise and work their own records; the dashboard and settings need a permission.
    kind: 'group', id: 'quality-safety', label: 'Quality & Safety', icon: ShieldCheck, gate: { feature: 'QUALITY_SAFETY_FEATURE' },
    children: [
      { kind: 'link', label: 'Dashboard', href: '/employee/quality-safety', icon: LayoutDashboard, gate: { anyPerm: ['QS_VIEW', 'QS_MANAGE', 'QS_ADMIN'] } },
      { kind: 'link', label: 'NCR', href: '/employee/quality-safety/ncr', icon: FileWarning },
      { kind: 'link', label: 'Snag list', href: '/employee/quality-safety/snags', icon: Hammer },
      { kind: 'link', label: 'Safety observations', href: '/employee/quality-safety/safety', icon: ShieldAlert },
      { kind: 'link', label: 'Settings', href: '/employee/quality-safety/settings', icon: Settings, gate: { anyPerm: ['QS_MANAGE', 'QS_ADMIN'] } },
    ],
  },

  {
    kind: 'group', id: 'labour', label: 'Labour', icon: HardHat, gate: { feature: 'LABOUR_FEATURE', anyPerm: ANY_LABOUR_PERM },
    children: [
      { kind: 'link', label: 'Dashboard', href: '/employee/labour', icon: LayoutDashboard, gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Attendance', href: '/employee/labour/days', icon: ClipboardList, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Regularization', href: '/employee/labour/regularization', icon: Clock, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Labourers', href: '/employee/labour/labourers', icon: HardHat, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Contractors', href: '/employee/labour/contractors', icon: Briefcase, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Measurement book', href: '/employee/labour/measurements', icon: Ruler, match: 'prefix', gate: { anyPerm: LABOUR_MEAS_PAGE_PERMS } },
      { kind: 'link', label: 'Payable', href: '/employee/labour/payable', icon: HandCoins, match: 'prefix', gate: { anyPerm: LABOUR_PAYABLE_PERMS } },
      { kind: 'link', label: 'Categories', href: '/employee/labour/categories', icon: LayoutGrid, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Devices', href: '/employee/labour/devices', icon: Activity, match: 'prefix', gate: { anyPerm: LABOUR_VIEW_PERMS } },
      { kind: 'link', label: 'Billing', href: '/employee/labour/billing', icon: Receipt, match: 'prefix', gate: { anyPerm: [LP.BILLING] } },
      { kind: 'link', label: 'Compliance forms', href: '/employee/labour/compliance', icon: FileText, match: 'prefix', gate: { anyPerm: [LP.COMPLIANCE] } },
      { kind: 'link', label: 'Settings', href: '/employee/labour/settings', icon: Settings, match: 'prefix', gate: { anyPerm: LABOUR_SETTINGS_PAGE_PERMS } },
    ],
  },

  {
    kind: 'group', id: 'mom', label: 'Minutes of Meeting', icon: NotebookPen, gate: { feature: 'MOM_FEATURE' },
    children: [
      { kind: 'link', label: 'Dashboard', href: '/employee/mom', icon: LayoutDashboard },
      { kind: 'link', label: 'Meetings', href: '/employee/mom/meetings', icon: List, match: 'prefix' },
      { kind: 'link', label: 'Audit', href: '/employee/mom/audit', icon: ShieldCheck, match: 'prefix', gate: { perm: 'MOM_MANAGE' } },
    ],
  },
];
