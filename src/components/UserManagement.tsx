import React, { useState } from 'react';
import {
  UserPlus,
  Search,
  Eye,
  EyeOff,
  Pencil,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { User, Role, WEBSITE_CATALOG, SUB_COMPANIES, UserSyncResults, isSuperAdmin } from '../types';
import { AddUserModal } from './AddUserModal';
import '../styles/user-management.css';

interface UserManagementProps {
  users: User[];
  isLoading?: boolean;
  onSaveUser: (user: User) => Promise<{ ok: boolean; error?: string; results?: UserSyncResults }>;
  onToggleStatus: (userId: string) => Promise<{ ok: boolean; error?: string; results?: UserSyncResults }>;
  onResyncUser: (userId: string) => Promise<{ ok: boolean; error?: string; results?: UserSyncResults }>;
}

const SYNC_LABELS: Array<{ key: keyof UserSyncResults; label: string }> = [
  { key: 'mainapp', label: 'MainApp' },
  { key: 'manager', label: 'Query Portal' },
  { key: 'purchase', label: 'Purchase' },
  { key: 'sales', label: 'Sales & Collection' },
  { key: 'qaqc', label: 'Factory (QAQC)' },
];

export const UserManagement: React.FC<UserManagementProps> = ({
  users,
  isLoading = false,
  onSaveUser,
  onToggleStatus,
  onResyncUser,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [syncReport, setSyncReport] = useState<{
    title: string;
    results?: UserSyncResults;
    error?: string;
  } | null>(null);

  const togglePasswordReveal = (userId: string) => {
    setRevealedPasswords((prev) => ({
      ...prev,
      [userId]: !prev[userId],
    }));
  };

  const filteredUsers = users.filter((user) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      user.id.toLowerCase().includes(q) ||
      user.name.toLowerCase().includes(q) ||
      user.email.toLowerCase().includes(q) ||
      user.department.toLowerCase().includes(q) ||
      (user.role_label || user.role).toLowerCase().includes(q)
    );
  });

  const getRoleBadgeStyle = (role: Role) => {
    switch (role) {
      case 'superadmin':
      case 'admin':
        return 'bg-[#83121c]/12 text-[#83121c] border-[#83121c]/25';
      case 'manager':
        return 'bg-[#bf944b]/18 text-[#8f6824] border-[#bf944b]/35';
      case 'account_manager':
        return 'bg-[#1080a7]/12 text-[#0d6a8a] border-[#1080a7]/25';
      default:
        return 'bg-[#193116]/8 text-[#193116] border-[#193116]/20';
    }
  };

  const handleOpenAdd = () => {
    setEditingUser(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (user: User) => {
    setEditingUser(user);
    setIsModalOpen(true);
  };

  const handleModalSave = async (user: User) => {
    const res = await onSaveUser(user);
    if (res.ok) {
      setSyncReport({
        title: `${user.name} saved & synced`,
        results: res.results,
      });
    } else {
      setSyncReport({
        title: `Failed to save ${user.name}`,
        error: res.error,
      });
    }
    return res;
  };

  const handleStatusClick = async (user: User) => {
    if (busyUserId) return;
    setBusyUserId(user.id);
    try {
      const res = await onToggleStatus(user.id);
      if (res.ok) {
        setSyncReport({
          title: `${user.name} status updated`,
          results: res.results,
        });
      } else {
        setSyncReport({
          title: `Status update failed for ${user.name}`,
          error: res.error,
        });
      }
    } finally {
      setBusyUserId(null);
    }
  };

  const handleResyncClick = async (user: User) => {
    if (busyUserId) return;
    setBusyUserId(user.id);
    try {
      const res = await onResyncUser(user.id);
      if (res.ok) {
        setSyncReport({
          title: `Re-synced ${user.name}`,
          results: res.results,
        });
      } else {
        setSyncReport({
          title: `Re-sync failed for ${user.name}`,
          error: res.error,
        });
      }
    } finally {
      setBusyUserId(null);
    }
  };

  const getUserApps = (user: User): string[] => {
    if (isSuperAdmin(user)) return WEBSITE_CATALOG.map((w) => w.id);
    return Array.from(
      new Set(
        (user.accessible_apps || []).map((a) => (a === 'prediction' ? 'purchase' : a))
      )
    );
  };

  const countLabel = searchTerm.trim()
    ? `${filteredUsers.length} of ${users.length}`
    : `${users.length} ${users.length === 1 ? 'member' : 'members'}`;

  return (
    <div className="users-container">
      {/* Header & Toolbar */}
      <div className="users-header">
        <div className="users-title-group">
          <h2 className="users-title">Team</h2>
          <span className="users-count-pill">{countLabel}</span>
        </div>

        <div className="users-toolbar">
          <div className="users-search-box">
            <Search className="users-search-icon" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search members…"
              className="users-search-input"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="users-search-clear"
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="users-add-btn"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Member</span>
          </button>
        </div>
      </div>

      {/* Sync Result Banner */}
      {syncReport && (
        <div
          className={`flex-shrink-0 rounded-xl px-4 py-3 border text-xs ${
            syncReport.error
              ? 'bg-[#83121c]/8 border-[#83121c]/25 text-[#83121c]'
              : 'bg-white/95 border-[#193116]/15 text-[#193116] shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              {syncReport.error ? (
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#0f766e] flex-shrink-0" />
              )}
              <span>{syncReport.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncReport(null)}
              className="text-sm font-bold opacity-60 hover:opacity-100 cursor-pointer px-1"
              aria-label="Dismiss sync report"
            >
              ×
            </button>
          </div>

          {syncReport.error && <p className="font-semibold mt-1">{syncReport.error}</p>}

          {syncReport.results && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 mt-2">
              {SYNC_LABELS.map(({ key, label }) => {
                const item = syncReport.results?.[key];
                if (!item) return null;
                return (
                  <div
                    key={key}
                    className={`px-2.5 py-1.5 rounded-lg border ${
                      item.ok
                        ? 'bg-[#0f766e]/5 border-[#0f766e]/20'
                        : 'bg-[#83121c]/8 border-[#83121c]/25 text-[#83121c]'
                    }`}
                  >
                    <p className="font-bold text-[11px]">
                      {item.ok ? '✓' : '✕'} {label}
                    </p>
                    <p className="text-[10px] opacity-80 mt-0.5 leading-snug">{item.message}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mobile Card List (< md) */}
      <div className="users-mobile-list">
        {isLoading ? (
          <div className="users-mobile-empty">Loading…</div>
        ) : filteredUsers.length === 0 ? (
          <div className="users-mobile-empty">No members found.</div>
        ) : (
          filteredUsers.map((user) => {
            const userApps = getUserApps(user);
            const isBusy = busyUserId === user.id;
            const isActive = user.status === 'Active';

            return (
              <article key={user.id} className="users-mobile-card">
                <div className="users-mobile-card-top">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#193116]/10 text-[#193116] flex items-center justify-center flex-shrink-0 font-bold text-sm">
                      {user.avatar_initials || user.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-extrabold text-base text-[#14260f] leading-snug">{user.name}</p>
                        <span className="text-xs font-mono font-semibold px-1.5 py-0.5 rounded bg-[#193116]/8 text-[#4d5a44]">
                          {user.id}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#5f6b55] font-mono break-all mt-0.5">
                        {user.email}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="users-mobile-meta">
                  <span
                    className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold border ${getRoleBadgeStyle(
                      user.role
                    )}`}
                  >
                    {isSuperAdmin(user) ? 'Superadmin' : user.role_label || user.role}
                  </span>
                  <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-[#193116]/6 text-[#4d5a44]">
                    {user.department}
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleStatusClick(user)}
                    className={`users-status-btn ${isActive ? 'is-active' : 'is-inactive'}`}
                    title="Toggle status"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isActive ? 'bg-emerald-500' : 'bg-stone-400'
                      }`}
                    />
                    {user.status}
                  </button>
                </div>

                <div className="users-mobile-section">
                  <span className="users-mobile-label">Access</span>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {userApps.length === 0 ? (
                      <span className="text-xs text-[#5f6b55]/70">None</span>
                    ) : (
                      WEBSITE_CATALOG.filter((w) => userApps.includes(w.id)).map((site) => (
                        <span
                          key={site.id}
                          className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold"
                          style={{
                            backgroundColor: `${site.color}14`,
                            color: site.color,
                            border: `1px solid ${site.color}36`,
                          }}
                        >
                          {site.name}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="users-mobile-footer">
                  <div className="inline-flex items-center gap-2 font-mono text-sm">
                    <span className="text-[#2c3a24]">
                      {revealedPasswords[user.id] ? user.password || '••••••' : '••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePasswordReveal(user.id)}
                      className="p-2 rounded-lg text-[#4d5a44] hover:bg-[#193116]/8 cursor-pointer"
                      aria-label={revealedPasswords[user.id] ? 'Hide password' : 'Show password'}
                    >
                      {revealedPasswords[user.id] ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleOpenEdit(user)}
                      className="users-mobile-action-btn users-action-edit"
                    >
                      <Pencil className="w-4 h-4" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleResyncClick(user)}
                      className="users-mobile-action-btn users-action-sync"
                    >
                      <RefreshCw className={`w-4 h-4 ${isBusy ? 'animate-spin' : ''}`} />
                      <span>Sync</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Desktop Scrollable Table Card (>= md) */}
      <div className="users-table-card">
        <div className="users-table-scroll">
          <table className="users-table">
            <thead className="users-thead">
              <tr>
                <th className="users-th">Member</th>
                <th className="users-th">Role</th>
                <th className="users-th">Access</th>
                <th className="users-th">Password</th>
                <th className="users-th">Status</th>
                <th className="users-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-sm font-semibold text-[#4d5a44]">
                    Loading…
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-sm font-semibold text-[#5f6b55]">
                    No members found.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const userApps = getUserApps(user);
                  const isBusy = busyUserId === user.id;
                  const isActive = user.status === 'Active';

                  return (
                    <tr key={user.id} className="users-tr">
                      {/* Member Name, ID & Email */}
                      <td className="users-td">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-[#193116]/10 text-[#193116] flex items-center justify-center flex-shrink-0 font-bold text-xs">
                            {user.avatar_initials || user.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-sm text-[#14260f] truncate">{user.name}</p>
                              <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#193116]/8 text-[#4d5a44]">
                                {user.id}
                              </span>
                            </div>
                            <p className="text-xs font-medium text-[#5f6b55] font-mono truncate">
                              {user.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Role & Dept */}
                      <td className="users-td">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getRoleBadgeStyle(
                              user.role
                            )}`}
                          >
                            {isSuperAdmin(user) ? 'Superadmin' : user.role_label || user.role}
                          </span>
                          <span className="text-xs font-semibold text-[#4d5a44]">
                            {user.department}
                          </span>
                        </div>
                      </td>

                      {/* Website Access */}
                      <td className="users-td">
                        <div className="flex flex-col gap-1.5 max-w-[300px]">
                          {userApps.length === 0 ? (
                            <span className="text-xs text-[#5f6b55]/70">None</span>
                          ) : (
                            SUB_COMPANIES.map((company) => {
                              const companySites = WEBSITE_CATALOG.filter(
                                (w) => w.company === company.id && userApps.includes(w.id)
                              );
                              if (companySites.length === 0) return null;
                              return (
                                <div key={company.id} className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-[#09234e]/10 text-[#09234e] border border-[#09234e]/20">
                                    {company.name}
                                  </span>
                                  {companySites.map((site) => (
                                    <span
                                      key={site.id}
                                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                                      style={{
                                        backgroundColor: `${site.color}14`,
                                        color: site.color,
                                        border: `1px solid ${site.color}36`,
                                      }}
                                    >
                                      {site.name}
                                    </span>
                                  ))}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </td>

                      {/* Password */}
                      <td className="users-td font-mono text-sm">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="text-[#2c3a24]">
                            {revealedPasswords[user.id]
                              ? user.password || '••••••'
                              : '••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => togglePasswordReveal(user.id)}
                            className="p-1 rounded-md text-[#4d5a44]/70 hover:text-[#193116] hover:bg-[#193116]/8 transition-colors cursor-pointer"
                            title={revealedPasswords[user.id] ? 'Hide password' : 'Show password'}
                          >
                            {revealedPasswords[user.id] ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Status Toggle */}
                      <td className="users-td">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusClick(user)}
                          className={`users-status-btn ${isActive ? 'is-active' : 'is-inactive'}`}
                          title="Toggle status"
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isActive ? 'bg-emerald-500' : 'bg-stone-400'
                            }`}
                          />
                          {user.status}
                        </button>
                      </td>

                      {/* Actions: Edit & Re-sync */}
                      <td className="users-td text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleOpenEdit(user)}
                            className="users-action-btn users-action-edit"
                            title="Edit member"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleResyncClick(user)}
                            className="users-action-btn users-action-sync"
                            title="Re-sync access"
                          >
                            <RefreshCw className={`w-4 h-4 ${isBusy ? 'animate-spin' : ''}`} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit User Modal */}
      <AddUserModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSaveUser={handleModalSave}
        initialUser={editingUser}
      />
    </div>
  );
};
