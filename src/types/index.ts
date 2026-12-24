export type Role = 'superadmin' | 'admin' | 'manager' | 'account_manager' | 'staff';

export const SUPERADMIN_EMAIL = 'wmgteja@gmail.com';

export function isSuperAdmin(user?: { role?: string; email?: string } | null): boolean {
  if (!user) return false;
  const role = String(user.role || '').trim().toLowerCase();
  const email = String(user.email || '').trim().toLowerCase();
  return role === 'superadmin' || (role === 'admin' && email === SUPERADMIN_EMAIL);
}

export function isAdminOrSuperAdmin(user?: { role?: string; email?: string } | null): boolean {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  const role = String(user.role || '').trim().toLowerCase();
  return role === 'admin';
}

export type WeeklyReportStatus = 'draft' | 'submitted';

export interface WeeklyReportSummary {
  id: string;
  user_id: string;
  week_start: string;
  week_end: string;
  status: WeeklyReportStatus;
  submitted_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface WeeklyReport extends WeeklyReportSummary {
  content_json: Record<string, unknown>;
  content_html: string;
}

export type AppId = 'manager' | 'purchase' | 'sales' | 'qaqc';

export type SubCompanyId = 'WMG' | 'WMD';

export const SUB_COMPANIES: Array<{
  id: SubCompanyId;
  name: string;
  accent: string;
}> = [
  { id: 'WMG', name: 'WMG', accent: '#09234e' },
  { id: 'WMD', name: 'WMD', accent: '#193116' },
];

export function getAppCompany(appId: string): SubCompanyId {
  const normalized = appId === 'prediction' ? 'purchase' : appId;
  if (normalized === 'purchase' || normalized === 'qaqc') return 'WMG';
  return 'WMD';
}

export type Department =
  | 'Sales'
  | 'Logistics'
  | 'Fin & Acc'
  | 'QAQC'
  | 'Purchase'
  | 'HR'
  | 'All';

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: Role;
  role_label: string;
  department: string;
  avatar_initials: string;
  phone?: string | null;
  status: 'Active' | 'Inactive';
  accessible_apps: string[];
  last_login?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AppItem {
  id: string;
  name: string;
  subtitle?: string;
  url: string;
  badge: string;
  color: string;
  company?: SubCompanyId;
  allowed_roles: string[];
  allowed_departments: string[];
  is_active?: boolean;
}

export interface SyncStepResult {
  ok: boolean;
  action: 'synced' | 'deactivated' | 'skipped' | 'sso_only' | 'error';
  message: string;
}

export interface UserSyncResults {
  mainapp: SyncStepResult;
  manager: SyncStepResult;
  qaqc: SyncStepResult;
  purchase: SyncStepResult;
  sales: SyncStepResult;
}

export interface UserSyncResponse {
  ok: boolean;
  user?: User;
  results?: UserSyncResults;
  error?: string;
}

export const WEBSITE_CATALOG: Array<{
  id: AppId;
  name: string;
  color: string;
  company: SubCompanyId;
  allowStaff: boolean;
}> = [
  { id: 'purchase', name: 'Purchase', color: '#83121c', company: 'WMG', allowStaff: true },
  { id: 'qaqc', name: 'Factory (QAQC)', color: '#0f766e', company: 'WMG', allowStaff: true },
  { id: 'sales', name: 'Sales & Collection', color: '#1080a7', company: 'WMD', allowStaff: true },
  { id: 'manager', name: 'Query Portal', color: '#bf944b', company: 'WMD', allowStaff: false },
];
