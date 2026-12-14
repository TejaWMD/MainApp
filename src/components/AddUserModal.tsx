import React, { useState, useEffect } from 'react';
import { X, UserPlus, UserCheck, User as UserIcon, Lock, Mail, Phone, Hash, Globe } from 'lucide-react';
import { User, Role, WEBSITE_CATALOG, SUB_COMPANIES, SubCompanyId, isSuperAdmin } from '../types';
import wmgLogo from '../assets/wmg-logo.jpg';
import wmdLogo from '../assets/wmd-logo.jpg';

const COMPANY_LOGOS: Record<SubCompanyId, string> = {
  WMG: wmgLogo,
  WMD: wmdLogo,
};

interface AddUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveUser: (user: User) => Promise<{ ok: boolean; error?: string }>;
  initialUser?: User | null;
}

type RoleChoiceKey = 'staff' | 'se' | 'account_manager' | 'manager' | 'admin' | 'superadmin';

const ROLES_LIST: { key: RoleChoiceKey; role: Role; label: string }[] = [
  { key: 'staff', role: 'staff', label: 'Staff' },
  { key: 'se', role: 'account_manager', label: 'SE' },
  { key: 'account_manager', role: 'account_manager', label: 'Account Manager' },
  { key: 'manager', role: 'manager', label: 'Manager' },
  { key: 'admin', role: 'admin', label: 'Admin' },
  { key: 'superadmin', role: 'admin', label: 'Superadmin' },
];

function resolveRoleChoiceKey(user?: Pick<User, 'role' | 'role_label' | 'email'> | null): RoleChoiceKey {
  if (!user) return 'staff';
  if (isSuperAdmin(user) || String(user.role_label || '').trim().toLowerCase() === 'superadmin') {
    return 'superadmin';
  }
  if (user.role === 'account_manager' && String(user.role_label || '').trim().toUpperCase() === 'SE') {
    return 'se';
  }
  if (user.role === 'admin' || user.role === 'manager' || user.role === 'account_manager' || user.role === 'staff') {
    return user.role;
  }
  return 'staff';
}

const DEPARTMENTS_LIST = ['Sales', 'Logistics', 'Fin & Acc', 'QAQC', 'Purchase', 'HR', 'All'];

function generateDefaultId(role: Role): string {
  const prefix =
    role === 'admin' ? 'adm' : role === 'manager' ? 'mgr' : role === 'account_manager' ? 'am' : 'stf';
  return `${prefix}-${Date.now().toString().slice(-4)}`;
}

function normalizeAppsList(apps?: string[]): string[] {
  if (!Array.isArray(apps)) return [];
  return Array.from(
    new Set(apps.map((a) => (a === 'prediction' ? 'purchase' : a)))
  );
}

export const AddUserModal: React.FC<AddUserModalProps> = ({
  isOpen,
  onClose,
  onSaveUser,
  initialUser = null,
}) => {
  const isEditing = Boolean(initialUser);

  const [userId, setUserId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleChoice, setRoleChoice] = useState<RoleChoiceKey>('staff');
  const role: Role = ROLES_LIST.find((r) => r.key === roleChoice)?.role || 'staff';
  const [department, setDepartment] = useState('QAQC');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [accessibleApps, setAccessibleApps] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setIsSaving(false);

    if (initialUser) {
      setUserId(initialUser.id);
      setName(initialUser.name || '');
      setEmail(initialUser.email || '');
      setPassword(initialUser.password || '');
      setRoleChoice(resolveRoleChoiceKey(initialUser));
      setDepartment(initialUser.department || 'All');
      setPhone(initialUser.phone || '');
      setStatus(initialUser.status === 'Inactive' ? 'Inactive' : 'Active');
      const normalized = normalizeAppsList(initialUser.accessible_apps);
      const superAdmin = isSuperAdmin(initialUser);
      setAccessibleApps(
        superAdmin
          ? WEBSITE_CATALOG.map((w) => w.id)
          : initialUser.role === 'staff'
            ? normalized.filter((a) => a !== 'manager')
            : normalized
      );
    } else {
      setRoleChoice('staff');
      setUserId(generateDefaultId('staff'));
      setName('');
      setEmail('');
      setPassword('');
      setDepartment('QAQC');
      setPhone('');
      setStatus('Active');
      setAccessibleApps([]);
    }
  }, [isOpen, initialUser]);

  if (!isOpen) return null;

  const isTargetSuperAdmin = isSuperAdmin({ role, email });

  const handleRoleChange = (nextKey: RoleChoiceKey) => {
    setRoleChoice(nextKey);
    const nextRole = ROLES_LIST.find((r) => r.key === nextKey)?.role || 'staff';
    if (!isEditing) {
      setUserId(generateDefaultId(nextRole));
    }
    if (nextKey === 'superadmin' || isSuperAdmin({ role: nextRole, email })) {
      setAccessibleApps(WEBSITE_CATALOG.map((w) => w.id));
    } else if (nextRole === 'staff') {
      setAccessibleApps((prev) => prev.filter((id) => id !== 'manager'));
    }
  };

  const toggleAppAccess = (appId: string) => {
    if (isTargetSuperAdmin) return;
    if (role === 'staff' && appId === 'manager') return;

    setAccessibleApps((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanId = userId.trim();
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanId || !cleanName || !cleanEmail) {
      setFormError('ID, full name, and email are required.');
      return;
    }

    if (!isEditing && !cleanPassword) {
      setFormError('Password is required for a new user.');
      return;
    }

    const roleObj = ROLES_LIST.find((r) => r.key === roleChoice);
    const initials =
      cleanName
        .split(/\s+/)
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'WM';

    const finalApps =
      isSuperAdmin({ role, email: cleanEmail })
        ? WEBSITE_CATALOG.map((w) => w.id)
        : role === 'staff'
          ? accessibleApps.filter((a) => a !== 'manager')
          : accessibleApps;

    const payload: User = {
      id: cleanId,
      name: cleanName,
      email: cleanEmail,
      password: cleanPassword || initialUser?.password || '',
      role,
      role_label: roleObj?.label || 'Staff',
      department,
      avatar_initials: initials,
      phone: phone.trim() || null,
      status,
      accessible_apps: finalApps,
    };

    setIsSaving(true);
    try {
      const res = await onSaveUser(payload);
      if (res.ok) {
        onClose();
      } else {
        setFormError(res.error || 'Could not save user. Please try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#193116]/50 backdrop-blur-sm animate-in fade-in overflow-y-auto">
      <div className="bg-white/95 backdrop-blur-md rounded-t-3xl sm:rounded-[28px] max-w-lg w-full p-5 sm:p-7 shadow-2xl border border-[#bcbeab]/40 sm:my-auto max-h-[92dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#bf944b]/20 text-[#bf944b] flex items-center justify-center flex-shrink-0">
              {isEditing ? <UserCheck className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
            </div>
            <h3 className="text-lg font-extrabold text-[#193116] truncate">
              {isEditing ? 'Edit Member' : 'Add Member'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#193116]/50 hover:text-[#193116] hover:bg-[#bcbeab]/20 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {formError && (
          <div className="mb-4 px-4 py-3 rounded-2xl bg-[#83121c]/10 border border-[#83121c]/25 text-[#83121c] text-sm font-bold">
            {formError}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-sm sm:text-xs font-bold text-[#193116] mb-1.5">
                User ID {isEditing && <span className="text-xs font-semibold text-[#193116]/50">(locked)</span>}
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  disabled={isEditing}
                  placeholder="e.g. mgr-9"
                  className="w-full min-h-[44px] px-4 py-2.5 pl-10 rounded-xl sm:rounded-2xl border border-[#bcbeab]/60 bg-white/70 text-base sm:text-sm font-mono font-bold text-[#193116] focus:outline-none focus:border-[#bf944b] disabled:opacity-60 disabled:bg-[#bcbeab]/15"
                  required
                />
                <Hash className="w-4 h-4 text-[#bcbeab] absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-sm sm:text-xs font-bold text-[#193116] mb-1.5">Name</label>
              <div className="relative">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full min-h-[44px] px-4 py-2.5 pl-10 rounded-xl sm:rounded-2xl border border-[#bcbeab]/60 bg-white/70 text-base sm:text-sm font-bold text-[#193116] focus:outline-none focus:border-[#bf944b]"
                  required
                />
                <UserIcon className="w-4 h-4 text-[#bcbeab] absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-sm sm:text-xs font-bold text-[#193116] mb-1.5">Email</label>
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full min-h-[44px] px-4 py-2.5 pl-10 rounded-xl sm:rounded-2xl border border-[#bcbeab]/60 bg-white/70 text-base sm:text-sm font-bold text-[#193116] focus:outline-none focus:border-[#bf944b]"
                  required
                />
                <Mail className="w-4 h-4 text-[#bcbeab] absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-sm sm:text-xs font-bold text-[#193116] mb-1.5">
                Password / PIN
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isEditing ? 'Keep current' : 'Enter password'}
                  className="w-full min-h-[44px] px-4 py-2.5 pl-10 rounded-xl sm:rounded-2xl border border-[#bcbeab]/60 bg-white/70 text-base sm:text-sm font-bold text-[#193116] focus:outline-none focus:border-[#bf944b]"
                  required={!isEditing}
                />
                <Lock className="w-4 h-4 text-[#bcbeab] absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-sm sm:text-xs font-bold text-[#193116] mb-1.5">Role</label>
              <select
                value={roleChoice}
                onChange={(e) => handleRoleChange(e.target.value as RoleChoiceKey)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl sm:rounded-2xl border border-[#bcbeab]/60 bg-white text-base sm:text-sm font-bold text-[#193116] focus:outline-none focus:border-[#bf944b] cursor-pointer"
              >
                {ROLES_LIST.filter((r) => r.key !== 'superadmin' || isTargetSuperAdmin).map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm sm:text-xs font-bold text-[#193116] mb-1.5">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl sm:rounded-2xl border border-[#bcbeab]/60 bg-white text-base sm:text-sm font-bold text-[#193116] focus:outline-none focus:border-[#bf944b] cursor-pointer"
              >
                {DEPARTMENTS_LIST.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm sm:text-xs font-bold text-[#193116] mb-1.5">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl sm:rounded-2xl border border-[#bcbeab]/60 bg-white text-base sm:text-sm font-bold text-[#193116] focus:outline-none focus:border-[#bf944b] cursor-pointer"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm sm:text-xs font-bold text-[#193116] mb-1.5">Phone</label>
            <div className="relative">
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+6019..."
                className="w-full min-h-[44px] px-4 py-2.5 pl-10 rounded-xl sm:rounded-2xl border border-[#bcbeab]/60 bg-white/70 text-base sm:text-sm font-bold text-[#193116] focus:outline-none focus:border-[#bf944b]"
              />
              <Phone className="w-4 h-4 text-[#bcbeab] absolute left-3.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* Per-User Website Access Checkboxes */}
          <div className="pt-1">
            <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
              <label className="flex items-center gap-1.5 text-sm sm:text-xs font-extrabold text-[#193116]">
                <Globe className="w-4 h-4 text-[#bf944b]" />
                <span>App Access</span>
              </label>
              {isTargetSuperAdmin && (
                <span className="text-xs font-bold text-[#83121c]">Full access</span>
              )}
              {role === 'staff' && (
                <span className="text-xs font-semibold text-[#193116]/60">
                  Query Portal restricted
                </span>
              )}
            </div>

            <div className="space-y-3">
              {SUB_COMPANIES.map((company) => {
                const companySites = WEBSITE_CATALOG.filter((w) => w.company === company.id);
                return (
                  <div
                    key={company.id}
                    className="rounded-2xl border border-[#bcbeab]/45 bg-[#fbfaf6] p-3.5"
                  >
                    <div className="flex items-center gap-2 mb-2.5">
                      <img
                        src={COMPANY_LOGOS[company.id]}
                        alt={company.name}
                        className="w-5 h-5 rounded object-contain bg-white border border-[#09234e]/15 p-0.5"
                      />
                      <span className="text-xs font-extrabold tracking-wide text-[#09234e]">
                        {company.name}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {companySites.map((site) => {
                        const isDisabled = isTargetSuperAdmin || (role === 'staff' && !site.allowStaff);
                        const isChecked =
                          isTargetSuperAdmin ? true : accessibleApps.includes(site.id);

                        return (
                          <label
                            key={site.id}
                            className={`flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm font-bold transition-all ${
                              isDisabled
                                ? 'opacity-60 cursor-not-allowed bg-[#bcbeab]/10 border-[#bcbeab]/30'
                                : isChecked
                                  ? 'cursor-pointer bg-[#193116]/5 border-[#193116]/35'
                                  : 'cursor-pointer bg-white border-[#bcbeab]/50 hover:border-[#bf944b]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isDisabled}
                              onChange={() => toggleAppAccess(site.id)}
                              className="w-4 h-4 rounded accent-[#193116] cursor-pointer disabled:cursor-not-allowed flex-shrink-0"
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                              style={{ backgroundColor: site.color }}
                            />
                            <span className="text-[#193116] truncate">{site.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-4 border-t border-[#bcbeab]/30">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl sm:rounded-2xl text-sm font-bold text-[#193116]/75 bg-[#bcbeab]/15 sm:bg-transparent hover:bg-[#bcbeab]/25 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl sm:rounded-2xl text-sm font-extrabold text-white bg-[#193116] hover:bg-[#193116]/90 shadow-md transition-all cursor-pointer disabled:opacity-60"
            >
              {isSaving ? 'Saving…' : isEditing ? 'Save' : 'Add Member'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
