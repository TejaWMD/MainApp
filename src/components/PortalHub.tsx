import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import {
  TrendingUp,
  ShieldCheck,
  ShoppingCart,
  ClipboardCheck,
  ArrowUpRight,
  LogOut,
  Briefcase,
  BadgeCheck,
  Bell,
  BellOff,
  Users,
  LayoutGrid,
  FileText,
} from 'lucide-react';
import {
  User,
  AppItem,
  SubCompanyId,
  SUB_COMPANIES,
  WeeklyReportStatus,
  getAppCompany,
  isSuperAdmin,
} from '../types';
import { getWeekStart, getWeekEnd } from '../utils/weeklyReportUtils';
import { supabase } from '../config/supabaseClient';
import {
  getPushStatus,
  enablePushNotifications,
  disablePushNotifications,
  PushStatus,
} from '../utils/pushNotifications';
import {
  upsertUserAndSync,
  toggleUserStatusAndSync,
  resyncUserToApps,
} from '../utils/userSync';
import { UserManagement } from './UserManagement';
import westMalayanLogo from '../assets/west-malayan-logo.jpg';
import wmgLogo from '../assets/wmg-logo.jpg';
import wmdLogo from '../assets/wmd-logo.jpg';
import '../styles/portal-hub.css';

const WeeklyReportsView = lazy(() => import('./WeeklyReports/WeeklyReportsView'));

const COMPANY_LOGOS: Record<SubCompanyId, string> = {
  WMG: wmgLogo,
  WMD: wmdLogo,
};

interface PortalHubProps {
  currentUser: User;
  onLogout: () => void;
}

const DEFAULT_APPS: AppItem[] = [
  {
    id: 'purchase',
    name: 'Purchase',
    url: 'https://wmgteja.github.io/PredictionSales/',
    badge: 'Purchase',
    color: '#83121c',
    company: 'WMG',
    allowed_roles: ['admin'],
    allowed_departments: ['All', 'Purchase'],
  },
  {
    id: 'qaqc',
    name: 'Factory (QAQC)',
    subtitle: 'Factory QA/QC',
    url: 'https://tejawmd.github.io/QAQCWeb/',
    badge: 'QAQC',
    color: '#0f766e',
    company: 'WMG',
    allowed_roles: ['admin'],
    allowed_departments: ['All'],
  },
  {
    id: 'sales',
    name: 'Sales & Collection',
    url: 'https://tejawmd.github.io/SalesDashboard/',
    badge: 'Sales & Collection',
    color: '#1080a7',
    company: 'WMD',
    allowed_roles: ['admin', 'manager', 'account_manager'],
    allowed_departments: ['Sales', 'All'],
  },
  {
    id: 'manager',
    name: 'Query Portal',
    url: 'https://tejawmd.github.io/ManagerDashboard/',
    badge: 'Query',
    color: '#bf944b',
    company: 'WMD',
    allowed_roles: ['admin', 'manager', 'account_manager'],
    allowed_departments: ['Sales', 'Logistics', 'Fin & Acc', 'QAQC', 'HR', 'All'],
  },
];

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  sales: TrendingUp,
  manager: ShieldCheck,
  purchase: ShoppingCart,
  prediction: ShoppingCart,
  qaqc: ClipboardCheck,
};

const APP_DISPLAY_ORDER = ['purchase', 'qaqc', 'sales', 'manager'];

function sortAppsForDisplay(items: AppItem[]): AppItem[] {
  return [...items].sort((a, b) => {
    const idxA = APP_DISPLAY_ORDER.indexOf(a.id);
    const idxB = APP_DISPLAY_ORDER.indexOf(b.id);
    const rankA = idxA === -1 ? APP_DISPLAY_ORDER.length : idxA;
    const rankB = idxB === -1 ? APP_DISPLAY_ORDER.length : idxB;
    if (rankA !== rankB) return rankA - rankB;
    return a.id.localeCompare(b.id);
  });
}

function normalizeAppRecord(app: AppItem): AppItem {
  const normalizedId = String(app.id || '').trim().toLowerCase();
  if (normalizedId === 'prediction' || normalizedId === 'purchase') {
    return {
      ...app,
      id: 'purchase',
      name: 'Purchase',
      badge: app.badge === 'Forecasting' ? 'Purchase' : app.badge || 'Purchase',
      company: 'WMG',
    };
  }
  if (normalizedId === 'qaqc') {
    return {
      ...app,
      id: 'qaqc',
      name: 'Factory (QAQC)',
      company: 'WMG',
    };
  }
  return {
    ...app,
    id: normalizedId,
    company: app.company || getAppCompany(normalizedId),
  };
}

export const PortalHub: React.FC<PortalHubProps> = ({ currentUser, onLogout }) => {
  const canManageTeam = isSuperAdmin(currentUser);
  const [activeView, setActiveView] = useState<'hub' | 'users' | 'reports'>('hub');
  const [currentWeekReportStatus, setCurrentWeekReportStatus] =
    useState<WeeklyReportStatus | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [apps, setApps] = useState<AppItem[]>(() =>
    sortAppsForDisplay(DEFAULT_APPS.map(normalizeAppRecord))
  );
  const [activeApp, setActiveApp] = useState<{
    app: AppItem;
    baseUrl: string;
    url: string;
  } | null>(null);
  const [isAppLoading, setIsAppLoading] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const [isPushBusy, setIsPushBusy] = useState(false);
  const [pushBanner, setPushBanner] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const pendingLaunchAppIdRef = useRef<string | null>(
    new URLSearchParams(window.location.search).get('app')
  );
  const pendingLaunchPathRef = useRef<string | null>(
    new URLSearchParams(window.location.search).get('path')
  );

  const buildAuthenticatedAppUrl = useCallback(
    (targetUrl: string, hashPath?: string | null): string => {
      const superAdmin = isSuperAdmin(currentUser);
      const effectiveApps = superAdmin
        ? ['manager', 'purchase', 'sales', 'qaqc']
        : Array.isArray(currentUser.accessible_apps)
          ? currentUser.accessible_apps.map((a) => (a === 'prediction' ? 'purchase' : a))
          : [];
      const ssoPayload = {
        id: currentUser.id,
        email: currentUser.email,
        name: currentUser.name,
        role: currentUser.role,
        role_label: currentUser.role_label,
        department: currentUser.department,
        avatar_initials: currentUser.avatar_initials,
        phone: currentUser.phone || '',
        is_superadmin: superAdmin,
        accessible_apps: effectiveApps,
        portal_url: window.location.href.split('?')[0].split('#')[0],
        issued_at: Date.now(),
      };
      const ssoToken = btoa(encodeURIComponent(JSON.stringify(ssoPayload)));
      const [baseWithoutHash, existingHash] = targetUrl.split('#');
      const separator = baseWithoutHash.includes('?') ? '&' : '?';
      const normalizedHash = hashPath
        ? `#${hashPath.startsWith('/') ? hashPath : `/${hashPath}`}`
        : existingHash
          ? `#${existingHash}`
          : '';
      return `${baseWithoutHash}${separator}sso_token=${encodeURIComponent(ssoToken)}&_v=${Date.now()}${normalizedHash}`;
    },
    [currentUser]
  );

  const closeActiveApp = useCallback((fromPopState = false) => {
    setActiveApp(null);
    setIsAppLoading(false);
    if (!fromPopState && window.history.state?.wmdActiveApp) {
      window.history.back();
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      if (activeApp) {
        closeActiveApp(true);
      }
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'WMD_RETURN_TO_HUB') {
        if (event.data.restricted) {
          window.location.search = '?restricted=true';
          return;
        }
        closeActiveApp(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('message', handleMessage);
    };
  }, [activeApp, closeActiveApp]);

  const loadApps = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('apps')
        .select('*')
        .eq('is_active', true);
      if (!error && data && data.length > 0) {
        const normalized = (data as AppItem[]).map(normalizeAppRecord);
        const deduped = Array.from(
          new Map(normalized.map((item) => [item.id, item])).values()
        );
        setApps(sortAppsForDisplay(deduped));
      }
    } catch (err) {
      console.warn('Could not load apps from Supabase, using defaults', err);
    }
  }, []);

  // Fetch tiny 1-row status for current user's this-week report (for green banner indicator)
  useEffect(() => {
    let cancelled = false;
    const sunday = getWeekStart(new Date());
    const saturday = getWeekEnd(sunday);
    supabase
      .from('weekly_reports')
      .select('status')
      .eq('user_id', currentUser.id)
      .gte('week_start', sunday)
      .lte('week_start', saturday)
      .order('updated_at', { ascending: false })
      .limit(1)
      .then(({ data, error }) => {
        if (cancelled || error) return;
        const first = Array.isArray(data) ? data[0] : null;
        setCurrentWeekReportStatus(first ? (first.status as WeeklyReportStatus) : null);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser.id]);

  // Load workspace apps and keep them synced live via Supabase Realtime (no page reloads)
  useEffect(() => {
    void loadApps();

    const channel = supabase
      .channel('public:apps')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'apps' },
        () => {
          void loadApps();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadApps]);

  const loadAllUsers = useCallback(async (silent = false) => {
    if (!canManageTeam) return;
    if (!silent) setIsLoadingUsers(true);
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: true });
      if (!error && data) {
        setAllUsers(data as User[]);
      }
    } catch (err) {
      console.warn('Could not load users from Supabase', err);
    } finally {
      if (!silent) setIsLoadingUsers(false);
    }
  }, [canManageTeam]);

  useEffect(() => {
    if (!canManageTeam || activeView !== 'users') return;

    void loadAllUsers();

    const channel = supabase
      .channel('public:users:admin')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'users' },
        () => {
          void loadAllUsers(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [canManageTeam, activeView, loadAllUsers]);

  const handleSaveUser = async (user: User) => {
    const res = await upsertUserAndSync(currentUser, user);
    if (res.ok) {
      await loadAllUsers();
    }
    return res;
  };

  const handleToggleUserStatus = async (userId: string) => {
    const res = await toggleUserStatusAndSync(currentUser, userId);
    if (res.ok) {
      await loadAllUsers();
    }
    return res;
  };

  const handleResyncUser = async (userId: string) => {
    const res = await resyncUserToApps(currentUser, userId);
    if (res.ok) {
      await loadAllUsers();
    }
    return res;
  };

  const checkAppAccess = (app: AppItem): boolean => {
    if (isSuperAdmin(currentUser)) return true;
    // ManagerDashboard (Query Portal) is strictly not for staff
    if (app.id === 'manager' && currentUser.role === 'staff') return false;
    const userApps = Array.isArray(currentUser.accessible_apps)
      ? currentUser.accessible_apps
      : [];
    if (userApps.includes(app.id)) return true;
    // Backward-compatibility during transition if DB still has 'prediction'
    if (app.id === 'purchase' && userApps.includes('prediction')) return true;
    return false;
  };

  const resolveLaunchUrl = async (defaultUrl: string): Promise<string> => {
    const isLocalhost =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';

    if (!isLocalhost) return defaultUrl;

    const localUrl = 'http://localhost:5174/';
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 400);

    try {
      await fetch(localUrl, { mode: 'no-cors', signal: controller.signal });
      return localUrl;
    } catch {
      return defaultUrl;
    } finally {
      window.clearTimeout(timer);
    }
  };

  const handleLaunch = useCallback(async (app: AppItem, hashPath?: string | null) => {
    if (!checkAppAccess(app)) return;
    const targetUrl = await resolveLaunchUrl(app.url);
    const destinationUrl = buildAuthenticatedAppUrl(targetUrl, hashPath);

    // Open inside the PWA's own full-screen shell so mobile OS browsers
    // do not show an external URL bar / close-banner sheet.
    window.history.pushState({ wmdActiveApp: app.id }, '');
    setIsAppLoading(true);
    setActiveApp({ app, baseUrl: targetUrl, url: destinationUrl });
  }, [buildAuthenticatedAppUrl, currentUser]);

  const getPushContext = useCallback(() => {
    const managerApp = apps.find((a) => a.id === 'manager');
    const qaqcApp = apps.find((a) => a.id === 'qaqc');
    return {
      userId: currentUser.id,
      userEmail: currentUser.email,
      hasManagerAccess: managerApp ? checkAppAccess(managerApp) : false,
      hasQaqcAccess: qaqcApp ? checkAppAccess(qaqcApp) : false,
    };
  }, [apps, currentUser]);

  // Sync push notification status on login / mount / apps loaded
  useEffect(() => {
    let cancelled = false;
    getPushStatus(getPushContext()).then((status) => {
      if (!cancelled) setPushStatus(status);
    });
    return () => {
      cancelled = true;
    };
  }, [getPushContext]);

  // Open target app when launched from a notification tap (?app=manager or ?app=qaqc&path=/downtime)
  useEffect(() => {
    const appId = pendingLaunchAppIdRef.current;
    if (!appId) return;
    const target = apps.find((a) => a.id === appId);
    if (!target) return;

    const hashPath = pendingLaunchPathRef.current;
    pendingLaunchAppIdRef.current = null;
    pendingLaunchPathRef.current = null;
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('app');
    cleanUrl.searchParams.delete('path');
    window.history.replaceState({}, '', cleanUrl.toString());
    void handleLaunch(target, hashPath);
  }, [apps, handleLaunch]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'WMD_OPEN_APP_FROM_NOTIFICATION') {
        const appId = event.data.appId || 'manager';
        const hashPath = typeof event.data.path === 'string' ? event.data.path : null;
        const target = apps.find((a) => a.id === appId);
        if (target) {
          void handleLaunch(target, hashPath);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [apps, handleLaunch]);

  const handleTogglePush = async () => {
    if (isPushBusy) return;
    setIsPushBusy(true);
    setPushBanner(null);

    try {
      const pushCtx = getPushContext();
      if (pushStatus?.isSubscribed) {
        const res = await disablePushNotifications(pushCtx);
        setPushStatus(res.status);
        setPushBanner({ type: 'info', text: 'Alerts turned off.' });
      } else {
        const res = await enablePushNotifications(pushCtx);
        setPushStatus(res.status);
        if (res.ok) {
          setPushBanner({
            type: 'info',
            text: 'Alerts enabled on this device.',
          });
        } else if (res.message) {
          setPushBanner({ type: 'error', text: res.message });
        }
      }
    } finally {
      setIsPushBusy(false);
    }
  };

  const handleIframeLoad = () => {
    setIsAppLoading(false);
    try {
      const frameLocation = iframeRef.current?.contentWindow?.location;
      if (!frameLocation) return;
      const mainPath = window.location.pathname.replace(/\/+$/, '') || '/';
      const framePath = frameLocation.pathname.replace(/\/+$/, '') || '/';
      if (frameLocation.origin === window.location.origin && framePath === mainPath) {
        closeActiveApp(false);
      }
    } catch {
      // Cross-origin frame is expected for apps hosted on another origin.
    }
  };

  const accessibleApps = sortAppsForDisplay(apps.filter(checkAppAccess));

  const visibleCompanySections = SUB_COMPANIES.map((company) => ({
    ...company,
    logo: COMPANY_LOGOS[company.id],
    apps: accessibleApps.filter((app) => (app.company || getAppCompany(app.id)) === company.id),
  })).filter((section) => section.apps.length > 0);

  return (
    <div className="hub-wrapper">
      <div className="hub-container">
        {/* Top Bar */}
        <header className="hub-topbar">
          <div className="hub-brand">
            <h1 className="hub-brand-title">
              West Malayan <span className="hub-brand-accent">Hub</span>
            </h1>
          </div>

          <div className="hub-topbar-actions">
            {canManageTeam && (
              <button
                type="button"
                onClick={() => setActiveView((prev) => (prev === 'users' ? 'hub' : 'users'))}
                className={`hub-notify-btn ${activeView === 'users' ? 'is-enabled' : ''}`}
                title={
                  activeView === 'users'
                    ? 'Back to Workspaces Hub'
                    : 'Manage Team Members & Website Access'
                }
              >
                {activeView === 'users' ? (
                  <LayoutGrid className="hub-notify-icon" />
                ) : (
                  <Users className="hub-notify-icon" />
                )}
                <span className="hub-notify-label">
                  {activeView === 'users' ? 'Hub' : 'Team'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleTogglePush}
              disabled={isPushBusy}
              className={`hub-notify-btn ${pushStatus?.isSubscribed ? 'is-enabled' : ''}`}
              title={
                pushStatus?.isSubscribed
                  ? 'Notifications enabled on this device (click to disable)'
                  : 'Enable push notifications on this device'
              }
            >
              {pushStatus?.isSubscribed ? (
                <Bell className="hub-notify-icon" />
              ) : (
                <BellOff className="hub-notify-icon" />
              )}
              <span className="hub-notify-label">
                {isPushBusy
                  ? 'Saving…'
                  : pushStatus?.isSubscribed
                    ? 'Alerts On'
                    : 'Alerts'}
              </span>
            </button>
            <button type="button" onClick={onLogout} className="hub-signout-btn" title="Sign Out">
              <LogOut className="hub-signout-icon" />
              <span className="hub-signout-label">Sign Out</span>
            </button>
            <div className="hub-brand-logo">
              <img src={westMalayanLogo} alt="West Malayan Hub" />
            </div>
          </div>
        </header>

        {pushBanner && (
          <div className={`hub-push-banner ${pushBanner.type === 'error' ? 'is-error' : 'is-info'}`}>
            <span>{pushBanner.text}</span>
            <button
              type="button"
              className="hub-push-banner-close"
              onClick={() => setPushBanner(null)}
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}

        {canManageTeam && activeView === 'users' ? (
          <UserManagement
            users={allUsers}
            isLoading={isLoadingUsers}
            onSaveUser={handleSaveUser}
            onToggleStatus={handleToggleUserStatus}
            onResyncUser={handleResyncUser}
          />
        ) : activeView === 'reports' ? (
          <Suspense
            fallback={
              <div className="hub-empty-state">
                <p className="hub-empty-desc">Loading Weekly Reports…</p>
              </div>
            }
          >
            <WeeklyReportsView
              currentUser={currentUser}
              onBackToHub={() => setActiveView('hub')}
              onCurrentWeekStatusChange={setCurrentWeekReportStatus}
            />
          </Suspense>
        ) : (
          <>
            {/* Greeting Banner */}
            <section className="hub-greeting-card">
              <div className="hub-greeting-inner">
                <h2 className="hub-title">
                  Hi, <span className="hub-title-accent">{currentUser.name}</span>
                </h2>
                <div className="hub-greeting-badges">
                  <span className="hub-badge hub-badge-role">
                    <BadgeCheck className="hub-badge-icon" />
                    <span>{currentUser.role_label || currentUser.role}</span>
                  </span>
                  <span className="hub-badge hub-badge-dept">
                    <Briefcase className="hub-badge-icon" />
                    <span>{currentUser.department}</span>
                  </span>
                </div>
              </div>

              <div className="hub-greeting-actions">
                <button
                  type="button"
                  onClick={() => setActiveView('reports')}
                  className="hub-report-btn"
                  title="Open your Weekly Work Report"
                >
                  <FileText className="hub-report-btn-icon" />
                  <span>Weekly Report</span>
                  {currentWeekReportStatus && (
                    <span
                      className={`hub-report-dot is-${currentWeekReportStatus}`}
                      title={
                        currentWeekReportStatus === 'submitted'
                          ? 'This week submitted'
                          : 'This week draft saved'
                      }
                    />
                  )}
                  <ArrowUpRight className="hub-report-btn-arrow" />
                </button>
              </div>
            </section>

            {/* Sub-Company Workspace Sections (WMG & WMD) */}
            {visibleCompanySections.length === 0 ? (
              <section className="hub-empty-state" aria-label="No workspaces available">
                <p className="hub-empty-title">No workspaces assigned</p>
                <p className="hub-empty-desc">
                  Contact admin for access.
                </p>
              </section>
            ) : (
              <div className="hub-company-list">
                {visibleCompanySections.map((section) => (
                  <section
                    key={section.id}
                    className="hub-company-section"
                    aria-label={`${section.name} Workspaces`}
                  >
                    <div className="hub-company-header">
                      <div className="hub-company-identity">
                        <div className="hub-company-logo-frame">
                          <img
                            src={section.logo}
                            alt={`${section.name} Logo`}
                            className="hub-company-logo-img"
                          />
                        </div>
                        <h4 className="hub-company-name">{section.name}</h4>
                      </div>
                      <span className="hub-company-count">
                        {section.apps.length}
                      </span>
                    </div>

                    <div className="hub-card-grid">
                      {section.apps.map((app) => {
                        const Icon = ICON_MAP[app.id] || ShoppingCart;

                        return (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => handleLaunch(app)}
                            className="hub-workspace-card group"
                          >
                            <div className="hub-card-top">
                              <div className="hub-card-icon-box" style={{ backgroundColor: app.color }}>
                                <Icon className="hub-card-icon" />
                              </div>
                              <div className="hub-circle-arrow" style={{ backgroundColor: app.color }}>
                                <ArrowUpRight className="hub-circle-arrow-icon" />
                              </div>
                            </div>

                            <div className="hub-card-body">
                              <h3 className="hub-card-name">{app.name}</h3>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {activeApp && (
        <div className="app-shell-overlay" role="dialog" aria-label={activeApp.app.name}>
          {isAppLoading && (
            <div className="app-shell-loader">
              <img src={westMalayanLogo} alt="West Malayan Hub" className="app-shell-loader-logo" />
              <div className="app-shell-spinner" aria-hidden="true" />
              <p className="app-shell-loader-text">Opening {activeApp.app.name}…</p>
            </div>
          )}

          <iframe
            ref={iframeRef}
            src={activeApp.url}
            title={activeApp.app.name}
            className="app-shell-iframe"
            allow="clipboard-read; clipboard-write; fullscreen; geolocation; camera; microphone"
            onLoad={handleIframeLoad}
          />
        </div>
      )}
    </div>
  );
};
