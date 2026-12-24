import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  FileText,
  Printer,
  RotateCcw,
  Save,
  Search,
  Users,
  Plus,
  AlertCircle,
} from 'lucide-react';
import {
  User,
  WeeklyReport,
  WeeklyReportSummary,
  WeeklyReportStatus,
  isAdminOrSuperAdmin,
} from '../../types';
import { supabase } from '../../config/supabaseClient';
import {
  getWeekStart,
  getWeekEnd,
  normalizeWeekStart,
  shiftWeek,
  getWeekNumber,
  formatWeekRange,
  getRelativeWeekTag,
  formatShortDateTime,
  createDefaultReportTemplate,
  printWeeklyReports,
  PrintableReportEntry,
} from '../../utils/weeklyReportUtils';
import { ReportEditor } from './ReportEditor';
import westMalayanLogo from '../../assets/west-malayan-logo.jpg';
import '../../styles/weekly-reports.css';

interface WeeklyReportsViewProps {
  currentUser: User;
  onBackToHub: () => void;
  onCurrentWeekStatusChange?: (status: WeeklyReportStatus | null) => void;
}

type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

const isMissingTableError = (err: { code?: string; message?: string } | null): boolean => {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    /weekly_reports/i.test(err.message || '') && /does not exist|not find/i.test(err.message || '')
  );
};

export const WeeklyReportsView: React.FC<WeeklyReportsViewProps> = ({
  currentUser,
  onBackToHub,
  onCurrentWeekStatusChange,
}) => {
  const canViewTeam = isAdminOrSuperAdmin(currentUser);
  const currentWeekStart = useMemo(() => getWeekStart(new Date()), []);

  const [tab, setTab] = useState<'mine' | 'team'>('mine');
  const [setupMissing, setSetupMissing] = useState(false);

  // ---- MY REPORTS STATE ----
  const [myWeeks, setMyWeeks] = useState<WeeklyReportSummary[]>([]);
  const [isLoadingMyList, setIsLoadingMyList] = useState(true);
  const [selectedWeek, setSelectedWeek] = useState<string>(currentWeekStart);
  const [activeReport, setActiveReport] = useState<WeeklyReport | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState(false);
  const [editorVersion, setEditorVersion] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const draftContentRef = useRef<{
    weekStart: string;
    json: Record<string, unknown>;
    html: string;
    status: WeeklyReportStatus;
    dirty: boolean;
  } | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);

  // ---- TEAM REPORTS STATE (ADMINS & SUPERADMIN) ----
  const [teamWeek, setTeamWeek] = useState<string>(currentWeekStart);
  const [teamUsers, setTeamUsers] = useState<User[]>([]);
  const [teamReportsMap, setTeamReportsMap] = useState<Record<string, WeeklyReport>>({});
  const [isLoadingTeam, setIsLoadingTeam] = useState(false);
  const [selectedTeamUserId, setSelectedTeamUserId] = useState<string | null>(null);
  const [teamSearch, setTeamSearch] = useState('');
  const [teamDeptFilter, setTeamDeptFilter] = useState('All');
  const [teamStatusFilter, setTeamStatusFilter] = useState<'all' | 'submitted' | 'draft' | 'missing'>('all');

  // ---- LOAD MY WEEKS LIST (METADATA ONLY) ----
  const loadMyWeeks = useCallback(async () => {
    setIsLoadingMyList(true);
    try {
      const { data, error } = await supabase
        .from('weekly_reports')
        .select('id, user_id, week_start, week_end, status, submitted_at, created_at, updated_at')
        .eq('user_id', currentUser.id)
        .order('updated_at', { ascending: false });

      if (error) {
        if (isMissingTableError(error)) {
          setSetupMissing(true);
          return;
        }
        throw error;
      }

      const rawRows = (data || []) as WeeklyReportSummary[];
      const existingSundays = new Set(
        rawRows
          .filter((r) => r.week_start === normalizeWeekStart(r.week_start))
          .map((r) => r.week_start)
      );

      // Auto-heal any legacy non-Sunday rows to Sun–Sat in Supabase & deduplicate by Sunday
      const bySunday = new Map<string, WeeklyReportSummary>();
      for (const row of rawRows) {
        const sunday = normalizeWeekStart(row.week_start);
        const saturday = getWeekEnd(sunday);

        if (row.week_start !== sunday && !existingSundays.has(sunday)) {
          existingSundays.add(sunday);
          void supabase
            .from('weekly_reports')
            .update({ week_start: sunday, week_end: saturday })
            .eq('id', row.id);
        }

        const normalizedRow: WeeklyReportSummary = {
          ...row,
          week_start: sunday,
          week_end: saturday,
        };

        if (!bySunday.has(sunday)) {
          bySunday.set(sunday, normalizedRow);
        }
      }

      const rows = Array.from(bySunday.values()).sort((a, b) =>
        b.week_start.localeCompare(a.week_start)
      );
      setMyWeeks(rows);
      const thisWeekRow = rows.find((r) => r.week_start === currentWeekStart);
      onCurrentWeekStatusChange?.(thisWeekRow ? thisWeekRow.status : null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load weekly reports.');
    } finally {
      setIsLoadingMyList(false);
    }
  }, [currentUser.id, currentWeekStart, onCurrentWeekStatusChange]);

  // ---- PERSIST REPORT ----
  const persistReport = useCallback(
    async (
      weekStart: string,
      json: Record<string, unknown>,
      html: string,
      status: WeeklyReportStatus
    ): Promise<WeeklyReport | null> => {
      setSaveState('saving');
      setErrorMsg(null);
      const sunday = normalizeWeekStart(weekStart);
      const saturday = getWeekEnd(sunday);
      const nowIso = new Date().toISOString();
      const payload = {
        user_id: currentUser.id,
        week_start: sunday,
        week_end: saturday,
        content_json: json,
        content_html: html,
        status,
        submitted_at: status === 'submitted' ? nowIso : null,
      };

      const { data, error } = await supabase
        .from('weekly_reports')
        .upsert(payload, { onConflict: 'user_id,week_start' })
        .select('*')
        .single();

      if (error) {
        if (isMissingTableError(error)) {
          setSetupMissing(true);
        }
        setSaveState('error');
        setErrorMsg(error.message || 'Failed to save report.');
        return null;
      }

      const saved = data as WeeklyReport;
      if (draftContentRef.current && draftContentRef.current.weekStart === sunday) {
        draftContentRef.current.dirty = false;
        draftContentRef.current.status = saved.status;
      }
      setActiveReport((prev) => (prev && prev.week_start === sunday ? saved : prev));
      setMyWeeks((prev) => {
        const summary: WeeklyReportSummary = {
          id: saved.id,
          user_id: saved.user_id,
          week_start: sunday,
          week_end: saturday,
          status: saved.status,
          submitted_at: saved.submitted_at,
          created_at: saved.created_at,
          updated_at: saved.updated_at,
        };
        const exists = prev.some((w) => w.week_start === sunday);
        const next = exists
          ? prev.map((w) => (w.week_start === sunday ? summary : w))
          : [summary, ...prev];
        return [...next].sort((a, b) => b.week_start.localeCompare(a.week_start));
      });
      if (sunday === currentWeekStart) {
        onCurrentWeekStatusChange?.(saved.status);
      }
      setSaveState('saved');
      return saved;
    },
    [currentUser.id, currentWeekStart, onCurrentWeekStatusChange]
  );

  const flushPendingSave = useCallback(async () => {
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const pending = draftContentRef.current;
    if (pending && pending.dirty) {
      await persistReport(pending.weekStart, pending.json, pending.html, pending.status);
    }
  }, [persistReport]);

  // ---- LOAD OR INITIALIZE A SPECIFIC WEEK ----
  const openWeek = useCallback(
    async (rawWeekStart: string) => {
      await flushPendingSave();
      const sunday = normalizeWeekStart(rawWeekStart);
      const saturday = getWeekEnd(sunday);
      setSelectedWeek(sunday);
      setIsLoadingReport(true);
      setErrorMsg(null);

      try {
        const { data: matches, error } = await supabase
          .from('weekly_reports')
          .select('*')
          .eq('user_id', currentUser.id)
          .gte('week_start', sunday)
          .lte('week_start', saturday)
          .order('updated_at', { ascending: false })
          .limit(2);

        if (error) {
          if (isMissingTableError(error)) {
            setSetupMissing(true);
            return;
          }
          throw error;
        }

        const rows = (matches || []) as WeeklyReport[];
        const exactSundayRow = rows.find((r) => r.week_start === sunday);
        const existing = exactSundayRow || rows[0] || null;

        if (existing) {
          // If this row was saved earlier with a non-Sunday week_start, migrate it cleanly
          if (existing.week_start !== sunday && !exactSundayRow) {
            await supabase
              .from('weekly_reports')
              .update({ week_start: sunday, week_end: saturday })
              .eq('id', existing.id);
          }

          const templateFallback = createDefaultReportTemplate();
          const hasContent =
            existing.content_json &&
            typeof existing.content_json === 'object' &&
            Object.keys(existing.content_json).length > 0;
          const json = hasContent ? existing.content_json : templateFallback.json;
          const html = hasContent ? existing.content_html : templateFallback.html;

          const hydrated: WeeklyReport = {
            ...existing,
            week_start: sunday,
            week_end: saturday,
            content_json: json,
            content_html: html,
          };
          setActiveReport(hydrated);
          draftContentRef.current = {
            weekStart: sunday,
            json,
            html,
            status: hydrated.status,
            dirty: false,
          };
          setSaveState('saved');
          setEditorVersion((v) => v + 1);
        } else {
          // Prepare fresh starter template (unsaved until edited or saved)
          const starter = createDefaultReportTemplate();
          const fresh: WeeklyReport = {
            id: `new-${sunday}`,
            user_id: currentUser.id,
            week_start: sunday,
            week_end: saturday,
            content_json: starter.json,
            content_html: starter.html,
            status: 'draft',
            submitted_at: null,
            updated_at: undefined,
          };
          setActiveReport(fresh);
          draftContentRef.current = {
            weekStart: sunday,
            json: starter.json,
            html: starter.html,
            status: 'draft',
            dirty: false,
          };
          setSaveState('saved');
          setEditorVersion((v) => v + 1);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'Could not open this week’s report.');
      } finally {
        setIsLoadingReport(false);
      }
    },
    [currentUser.id, flushPendingSave]
  );

  // Initial load for My Reports
  useEffect(() => {
    void loadMyWeeks();
    void openWeek(currentWeekStart);
    return () => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id]);

  // Warn / flush on unmount
  useEffect(() => {
    return () => {
      const pending = draftContentRef.current;
      if (pending && pending.dirty) {
        const sunday = normalizeWeekStart(pending.weekStart);
        void supabase.from('weekly_reports').upsert(
          {
            user_id: currentUser.id,
            week_start: sunday,
            week_end: getWeekEnd(sunday),
            content_json: pending.json,
            content_html: pending.html,
            status: pending.status,
            submitted_at: pending.status === 'submitted' ? new Date().toISOString() : null,
          },
          { onConflict: 'user_id,week_start' }
        );
      }
    };
  }, [currentUser.id]);

  const handleEditorChange = useCallback(
    (json: Record<string, unknown>, html: string) => {
      const currentStatus = draftContentRef.current?.status || activeReport?.status || 'draft';
      draftContentRef.current = {
        weekStart: selectedWeek,
        json,
        html,
        status: currentStatus,
        dirty: true,
      };
      setSaveState('unsaved');

      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = window.setTimeout(() => {
        const latest = draftContentRef.current;
        if (latest && latest.dirty) {
          void persistReport(latest.weekStart, latest.json, latest.html, latest.status);
        }
      }, 1500);
    },
    [selectedWeek, activeReport?.status, persistReport]
  );

  const handleManualSave = async () => {
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const latest = draftContentRef.current;
    if (!latest) return;
    await persistReport(latest.weekStart, latest.json, latest.html, latest.status);
  };

  const handleToggleSubmit = async () => {
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const latest = draftContentRef.current;
    if (!latest) return;
    const nextStatus: WeeklyReportStatus =
      latest.status === 'submitted' ? 'draft' : 'submitted';
    latest.status = nextStatus;
    await persistReport(latest.weekStart, latest.json, latest.html, nextStatus);
  };

  const handleResetTemplate = async () => {
    const ok = window.confirm('Reset this week’s document back to the blank template?');
    if (!ok) return;
    const starter = createDefaultReportTemplate();
    draftContentRef.current = {
      weekStart: selectedWeek,
      json: starter.json,
      html: starter.html,
      status: 'draft',
      dirty: true,
    };
    setActiveReport((prev) =>
      prev
        ? {
            ...prev,
            content_json: starter.json,
            content_html: starter.html,
            status: 'draft',
          }
        : prev
    );
    setEditorVersion((v) => v + 1);
    await persistReport(selectedWeek, starter.json, starter.html, 'draft');
  };

  const handlePrintMine = () => {
    const latest = draftContentRef.current;
    const html = latest?.html ?? activeReport?.content_html ?? '';
    const status = latest?.status ?? activeReport?.status ?? 'draft';
    const weekNum = getWeekNumber(selectedWeek);
    const safeName = currentUser.name.replace(/[^a-zA-Z0-9_-]+/g, '_');

    printWeeklyReports(
      [
        {
          user: currentUser,
          report: {
            week_start: selectedWeek,
            status,
            content_html: html,
            updated_at: activeReport?.updated_at || new Date().toISOString(),
            submitted_at: activeReport?.submitted_at,
          },
        },
      ],
      `Weekly_Report_${safeName}_W${weekNum}`
    );
  };

  const handleDateJump = (isoDate: string) => {
    if (!isoDate) return;
    const [y, m, d] = isoDate.split('-').map(Number);
    if (!y || !m || !d) return;
    const weekStart = getWeekStart(new Date(y, m - 1, d, 12, 0, 0));
    void openWeek(weekStart);
  };

  // ---- LOAD TEAM REPORTS (ADMIN / SUPERADMIN) ----
  const loadTeamData = useCallback(
    async (rawWeekStart: string, silent = false) => {
      if (!canViewTeam) return;
      if (!silent) setIsLoadingTeam(true);

      const sunday = normalizeWeekStart(rawWeekStart);
      const saturday = getWeekEnd(sunday);

      try {
        const [usersRes, reportsRes] = await Promise.all([
          supabase
            .from('users')
            .select('id, name, email, role, role_label, department, avatar_initials, status')
            .eq('status', 'Active')
            .order('name', { ascending: true }),
          supabase
            .from('weekly_reports')
            .select('*')
            .gte('week_start', sunday)
            .lte('week_start', saturday)
            .order('updated_at', { ascending: false }),
        ]);

        if (reportsRes.error) {
          if (isMissingTableError(reportsRes.error)) {
            setSetupMissing(true);
            return;
          }
          throw reportsRes.error;
        }

        const usersList = ((usersRes.data || []) as User[]);
        const map: Record<string, WeeklyReport> = {};
        for (const r of (reportsRes.data || []) as WeeklyReport[]) {
          if (!map[r.user_id] || r.week_start === sunday) {
            map[r.user_id] = {
              ...r,
              week_start: sunday,
              week_end: saturday,
            };
          }
        }

        setTeamUsers(usersList);
        setTeamReportsMap(map);

        setSelectedTeamUserId((prev) => {
          if (prev && usersList.some((u) => u.id === prev)) return prev;
          const firstWithReport = usersList.find((u) => map[u.id]?.status === 'submitted')
            || usersList.find((u) => map[u.id])
            || usersList[0];
          return firstWithReport ? firstWithReport.id : null;
        });
      } catch (err: any) {
        setErrorMsg(err?.message || 'Could not load team reports.');
      } finally {
        if (!silent) setIsLoadingTeam(false);
      }
    },
    [canViewTeam]
  );

  useEffect(() => {
    if (!canViewTeam || tab !== 'team') return;
    void loadTeamData(teamWeek);

    const channel = supabase
      .channel(`public:weekly_reports:${teamWeek}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'weekly_reports' },
        () => {
          void loadTeamData(teamWeek, true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [canViewTeam, tab, teamWeek, loadTeamData]);

  const teamDepartments = useMemo(() => {
    const set = new Set<string>();
    teamUsers.forEach((u) => {
      if (u.department) set.add(u.department);
    });
    return ['All', ...Array.from(set).sort()];
  }, [teamUsers]);

  const teamStats = useMemo(() => {
    let submitted = 0;
    let draft = 0;
    let missing = 0;
    teamUsers.forEach((u) => {
      const r = teamReportsMap[u.id];
      if (!r) missing += 1;
      else if (r.status === 'submitted') submitted += 1;
      else draft += 1;
    });
    return { total: teamUsers.length, submitted, draft, missing };
  }, [teamUsers, teamReportsMap]);

  const filteredTeamRows = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return teamUsers
      .filter((u) => {
        if (teamDeptFilter !== 'All' && u.department !== teamDeptFilter) return false;
        const r = teamReportsMap[u.id];
        if (teamStatusFilter === 'submitted' && r?.status !== 'submitted') return false;
        if (teamStatusFilter === 'draft' && r?.status !== 'draft') return false;
        if (teamStatusFilter === 'missing' && Boolean(r)) return false;
        if (q) {
          const hay = `${u.name} ${u.department} ${u.role_label || u.role}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const rank = (u: User) => {
          const r = teamReportsMap[u.id];
          if (!r) return 2;
          return r.status === 'submitted' ? 0 : 1;
        };
        const diff = rank(a) - rank(b);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name);
      });
  }, [teamUsers, teamReportsMap, teamDeptFilter, teamStatusFilter, teamSearch]);

  const selectedTeamUser = useMemo(
    () => teamUsers.find((u) => u.id === selectedTeamUserId) || null,
    [teamUsers, selectedTeamUserId]
  );

  const selectedTeamReport = selectedTeamUser ? teamReportsMap[selectedTeamUser.id] || null : null;

  const printableTeamEntries = useMemo<PrintableReportEntry[]>(() => {
    return filteredTeamRows
      .filter((u) => Boolean(teamReportsMap[u.id]))
      .map((u) => ({
        user: u,
        report: teamReportsMap[u.id],
      }));
  }, [filteredTeamRows, teamReportsMap]);

  const handlePrintSingleTeamMember = (user: User, report: WeeklyReport) => {
    const weekNum = getWeekNumber(report.week_start);
    const safeName = user.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    printWeeklyReports([{ user, report }], `Weekly_Report_${safeName}_W${weekNum}`);
  };

  const handlePrintAllTeam = () => {
    if (!printableTeamEntries.length) return;
    const weekNum = getWeekNumber(teamWeek);
    printWeeklyReports(printableTeamEntries, `Team_Weekly_Reports_W${weekNum}_${teamWeek}`);
  };

  const handleSwitchTab = async (nextTab: 'mine' | 'team') => {
    if (nextTab === tab) return;
    if (tab === 'mine') {
      await flushPendingSave();
    }
    setTab(nextTab);
  };

  const handleBack = async () => {
    await flushPendingSave();
    onBackToHub();
  };

  const activeWeekNum = getWeekNumber(selectedWeek);
  const activeWeekRange = formatWeekRange(selectedWeek, true);
  const activeStatus: WeeklyReportStatus = activeReport?.status || 'draft';

  return (
    <section className="wr-container" aria-label="Weekly Work Reports">
      {/* Header Bar */}
      <div className="wr-header-bar">
        <div className="wr-header-left">
          <button type="button" onClick={handleBack} className="wr-back-btn">
            <ArrowLeft className="wr-btn-icon" />
            <span>Hub</span>
          </button>
          <div className="wr-header-title-wrap">
            <h2 className="wr-page-title">Weekly Reports</h2>
          </div>
        </div>

        {canViewTeam && (
          <div className="wr-tab-switch" role="tablist" aria-label="Report view">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'mine'}
              onClick={() => void handleSwitchTab('mine')}
              className={`wr-tab-btn ${tab === 'mine' ? 'is-active' : ''}`}
            >
              <FileText className="wr-btn-icon" />
              <span>My Reports</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'team'}
              onClick={() => void handleSwitchTab('team')}
              className={`wr-tab-btn ${tab === 'team' ? 'is-active' : ''}`}
            >
              <Users className="wr-btn-icon" />
              <span>Team Reports</span>
            </button>
          </div>
        )}
      </div>

      {setupMissing && (
        <div className="wr-alert is-warning" role="alert">
          <AlertCircle className="wr-alert-icon" />
          <div>
            <strong>Database setup required:</strong> Run{' '}
            <code>supabase/migrations/20261223_weekly_reports.sql</code> in your MainApp Supabase SQL Editor to enable saving weekly reports.
          </div>
        </div>
      )}

      {errorMsg && !setupMissing && (
        <div className="wr-alert is-error" role="alert">
          <AlertCircle className="wr-alert-icon" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ==================== MY REPORTS ==================== */}
      {tab === 'mine' && (
        <div className="wr-layout">
          {/* Left Rail: Saved Weeks */}
          <aside className="wr-sidebar" aria-label="Weekly records">
            <div className="wr-sidebar-top">
              <button
                type="button"
                onClick={() => void openWeek(currentWeekStart)}
                className="wr-new-week-btn"
              >
                <Plus className="wr-btn-icon" />
                <span>This Week</span>
              </button>

              <div className="wr-week-stepper">
                <button
                  type="button"
                  onClick={() => void openWeek(shiftWeek(selectedWeek, -1))}
                  className="wr-icon-btn"
                  title="Previous Week"
                  aria-label="Previous Week"
                >
                  <ChevronLeft className="wr-btn-icon" />
                </button>
                <label className="wr-date-jump" title="Jump to any week">
                  <Calendar className="wr-date-jump-icon" />
                  <span>W{activeWeekNum}</span>
                  <input
                    type="date"
                    value={selectedWeek}
                    onChange={(e) => handleDateJump(e.target.value)}
                    aria-label="Pick week date"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void openWeek(shiftWeek(selectedWeek, 1))}
                  className="wr-icon-btn"
                  title="Next Week"
                  aria-label="Next Week"
                >
                  <ChevronRight className="wr-btn-icon" />
                </button>
              </div>
            </div>

            <div className="wr-sidebar-section-label">Saved Weeks</div>

            <div className="wr-week-list">
              {isLoadingMyList ? (
                <div className="wr-list-empty">Loading…</div>
              ) : myWeeks.length === 0 ? (
                <div className="wr-list-empty">No saved weeks yet.</div>
              ) : (
                myWeeks.map((item) => {
                  const isSelected = item.week_start === selectedWeek;
                  const tag = getRelativeWeekTag(item.week_start);
                  return (
                    <button
                      key={item.week_start}
                      type="button"
                      onClick={() => void openWeek(item.week_start)}
                      className={`wr-week-item ${isSelected ? 'is-selected' : ''}`}
                    >
                      <div className="wr-week-item-top">
                        <span className="wr-week-item-num">
                          Week {getWeekNumber(item.week_start)}
                        </span>
                        {tag && <span className="wr-week-tag">{tag}</span>}
                        <span
                          className={`wr-status-dot is-${item.status}`}
                          title={item.status === 'submitted' ? 'Submitted' : 'Draft'}
                        />
                      </div>
                      <div className="wr-week-item-range">
                        {formatWeekRange(item.week_start, true)}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Panel: Document Editor */}
          <div className="wr-main">
            <div className="wr-doc-actions">
              <div className="wr-save-indicator">
                {saveState === 'saving' && (
                  <span className="wr-save-text is-saving">Saving…</span>
                )}
                {saveState === 'saved' && (
                  <span className="wr-save-text is-saved">
                    {activeReport?.updated_at
                      ? `Saved · ${formatShortDateTime(activeReport.updated_at)}`
                      : 'Ready'}
                  </span>
                )}
                {saveState === 'unsaved' && (
                  <span className="wr-save-text is-unsaved">Unsaved changes</span>
                )}
                {saveState === 'error' && (
                  <span className="wr-save-text is-error">Save failed</span>
                )}
              </div>

              <div className="wr-action-btns">
                {saveState === 'unsaved' && (
                  <button
                    type="button"
                    onClick={() => void handleManualSave()}
                    className="wr-btn wr-btn-ghost"
                  >
                    <Save className="wr-btn-icon" />
                    <span>Save</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleResetTemplate()}
                  className="wr-btn wr-btn-ghost"
                  title="Reset to blank template"
                >
                  <RotateCcw className="wr-btn-icon" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleSubmit()}
                  className={`wr-btn ${
                    activeStatus === 'submitted' ? 'wr-btn-submitted' : 'wr-btn-gold'
                  }`}
                >
                  {activeStatus === 'submitted' ? (
                    <>
                      <CheckCircle2 className="wr-btn-icon" />
                      <span>Submitted</span>
                    </>
                  ) : (
                    <>
                      <Clock className="wr-btn-icon" />
                      <span>Mark Submitted</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handlePrintMine}
                  className="wr-btn wr-btn-primary"
                >
                  <Printer className="wr-btn-icon" />
                  <span>Print / PDF</span>
                </button>
              </div>
            </div>

            {/* Paper Template */}
            <article className="wr-paper">
              <header className="wr-paper-header">
                <div className="wr-paper-brand">
                  <img
                    src={westMalayanLogo}
                    alt="West Malayan"
                    className="wr-paper-logo"
                  />
                  <div>
                    <div className="wr-paper-company">WEST MALAYAN</div>
                    <h3 className="wr-paper-title">Weekly Work Report</h3>
                  </div>
                </div>
                <div className="wr-paper-week">
                  <span className="wr-paper-week-badge">Week {activeWeekNum}</span>
                  <span className="wr-paper-week-range">{activeWeekRange}</span>
                </div>
              </header>

              <div className="wr-paper-meta">
                <div className="wr-meta-cell">
                  <span className="wr-meta-label">Name</span>
                  <span className="wr-meta-value">{currentUser.name}</span>
                </div>
                <div className="wr-meta-cell">
                  <span className="wr-meta-label">Department</span>
                  <span className="wr-meta-value">{currentUser.department || '-'}</span>
                </div>
                <div className="wr-meta-cell">
                  <span className="wr-meta-label">Role</span>
                  <span className="wr-meta-value">
                    {currentUser.role_label || currentUser.role}
                  </span>
                </div>
                <div className="wr-meta-cell">
                  <span className="wr-meta-label">Status</span>
                  <span className={`wr-status-pill is-${activeStatus}`}>
                    {activeStatus === 'submitted' ? 'Submitted' : 'Draft'}
                  </span>
                </div>
              </div>

              {isLoadingReport || !activeReport ? (
                <div className="wr-editor-loading">Loading report…</div>
              ) : (
                <ReportEditor
                  reportKey={`${selectedWeek}-${editorVersion}`}
                  initialContent={activeReport.content_json}
                  onChange={handleEditorChange}
                />
              )}
            </article>
          </div>
        </div>
      )}

      {/* ==================== TEAM REPORTS (ADMIN / SUPERADMIN) ==================== */}
      {tab === 'team' && canViewTeam && (
        <div className="wr-team-wrap">
          <div className="wr-team-toolbar">
            <div className="wr-team-week-nav">
              <button
                type="button"
                onClick={() => setTeamWeek((w) => shiftWeek(w, -1))}
                className="wr-icon-btn"
                title="Previous Week"
                aria-label="Previous Week"
              >
                <ChevronLeft className="wr-btn-icon" />
              </button>
              <div className="wr-team-week-label">
                <span className="wr-team-week-num">
                  Week {getWeekNumber(teamWeek)}
                </span>
                <span className="wr-team-week-range">{formatWeekRange(teamWeek, true)}</span>
              </div>
              <button
                type="button"
                onClick={() => setTeamWeek((w) => shiftWeek(w, 1))}
                className="wr-icon-btn"
                title="Next Week"
                aria-label="Next Week"
              >
                <ChevronRight className="wr-btn-icon" />
              </button>

              <button
                type="button"
                onClick={() => setTeamWeek(currentWeekStart)}
                className={`wr-quick-week-btn ${teamWeek === currentWeekStart ? 'is-active' : ''}`}
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() => setTeamWeek(shiftWeek(currentWeekStart, -1))}
                className={`wr-quick-week-btn ${
                  teamWeek === shiftWeek(currentWeekStart, -1) ? 'is-active' : ''
                }`}
              >
                Last Week
              </button>
            </div>

            <div className="wr-team-actions">
              <div className="wr-team-stats">
                <span className="wr-stat-chip is-submitted">
                  {teamStats.submitted} Submitted
                </span>
                <span className="wr-stat-chip is-draft">
                  {teamStats.draft} Draft
                </span>
                <span className="wr-stat-chip is-missing">
                  {teamStats.missing} Pending
                </span>
              </div>

              <button
                type="button"
                onClick={handlePrintAllTeam}
                disabled={printableTeamEntries.length === 0}
                className="wr-btn wr-btn-primary"
                title="Print all visible team reports for this week"
              >
                <Printer className="wr-btn-icon" />
                <span>Print All ({printableTeamEntries.length})</span>
              </button>
            </div>
          </div>

          <div className="wr-layout wr-team-layout">
            {/* Team Members List */}
            <aside className="wr-sidebar wr-team-sidebar" aria-label="Team members">
              <div className="wr-team-filters">
                <div className="wr-search-box">
                  <Search className="wr-search-icon" />
                  <input
                    type="text"
                    value={teamSearch}
                    onChange={(e) => setTeamSearch(e.target.value)}
                    placeholder="Search member…"
                    className="wr-search-input"
                  />
                </div>
                <div className="wr-filter-row">
                  <select
                    value={teamDeptFilter}
                    onChange={(e) => setTeamDeptFilter(e.target.value)}
                    className="wr-select"
                    aria-label="Filter by department"
                  >
                    {teamDepartments.map((d) => (
                      <option key={d} value={d}>
                        {d === 'All' ? 'All Depts' : d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={teamStatusFilter}
                    onChange={(e) =>
                      setTeamStatusFilter(
                        e.target.value as 'all' | 'submitted' | 'draft' | 'missing'
                      )
                    }
                    className="wr-select"
                    aria-label="Filter by status"
                  >
                    <option value="all">All Status</option>
                    <option value="submitted">Submitted</option>
                    <option value="draft">Draft</option>
                    <option value="missing">Pending</option>
                  </select>
                </div>
              </div>

              <div className="wr-week-list">
                {isLoadingTeam ? (
                  <div className="wr-list-empty">Loading team…</div>
                ) : filteredTeamRows.length === 0 ? (
                  <div className="wr-list-empty">No matching members.</div>
                ) : (
                  filteredTeamRows.map((member) => {
                    const report = teamReportsMap[member.id];
                    const statusKey = report ? report.status : 'missing';
                    const isSelected = member.id === selectedTeamUserId;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => setSelectedTeamUserId(member.id)}
                        className={`wr-member-item ${isSelected ? 'is-selected' : ''}`}
                      >
                        <div className="wr-member-avatar">
                          {member.avatar_initials || member.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="wr-member-info">
                          <div className="wr-member-name">{member.name}</div>
                          <div className="wr-member-sub">
                            {member.department} · {member.role_label || member.role}
                          </div>
                        </div>
                        <span className={`wr-status-pill is-${statusKey}`}>
                          {statusKey === 'submitted'
                            ? 'Submitted'
                            : statusKey === 'draft'
                              ? 'Draft'
                              : 'Pending'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Selected Member Preview */}
            <div className="wr-main">
              {!selectedTeamUser ? (
                <div className="wr-empty-preview">Select a team member to view their report.</div>
              ) : !selectedTeamReport ? (
                <div className="wr-empty-preview">
                  <div className="wr-empty-preview-title">{selectedTeamUser.name}</div>
                  <div className="wr-empty-preview-sub">
                    No report created for Week {getWeekNumber(teamWeek)} ({formatWeekRange(teamWeek, true)}).
                  </div>
                </div>
              ) : (
                <>
                  <div className="wr-doc-actions">
                    <div className="wr-save-indicator">
                      <span className="wr-save-text is-saved">
                        Updated {formatShortDateTime(selectedTeamReport.updated_at)}
                      </span>
                    </div>
                    <div className="wr-action-btns">
                      <button
                        type="button"
                        onClick={() =>
                          handlePrintSingleTeamMember(selectedTeamUser, selectedTeamReport)
                        }
                        className="wr-btn wr-btn-primary"
                      >
                        <Printer className="wr-btn-icon" />
                        <span>Print / PDF</span>
                      </button>
                    </div>
                  </div>

                  <article className="wr-paper">
                    <header className="wr-paper-header">
                      <div className="wr-paper-brand">
                        <img
                          src={westMalayanLogo}
                          alt="West Malayan"
                          className="wr-paper-logo"
                        />
                        <div>
                          <div className="wr-paper-company">WEST MALAYAN</div>
                          <h3 className="wr-paper-title">Weekly Work Report</h3>
                        </div>
                      </div>
                      <div className="wr-paper-week">
                        <span className="wr-paper-week-badge">
                          Week {getWeekNumber(selectedTeamReport.week_start)}
                        </span>
                        <span className="wr-paper-week-range">
                          {formatWeekRange(selectedTeamReport.week_start, true)}
                        </span>
                      </div>
                    </header>

                    <div className="wr-paper-meta">
                      <div className="wr-meta-cell">
                        <span className="wr-meta-label">Name</span>
                        <span className="wr-meta-value">{selectedTeamUser.name}</span>
                      </div>
                      <div className="wr-meta-cell">
                        <span className="wr-meta-label">Department</span>
                        <span className="wr-meta-value">
                          {selectedTeamUser.department || '-'}
                        </span>
                      </div>
                      <div className="wr-meta-cell">
                        <span className="wr-meta-label">Role</span>
                        <span className="wr-meta-value">
                          {selectedTeamUser.role_label || selectedTeamUser.role}
                        </span>
                      </div>
                      <div className="wr-meta-cell">
                        <span className="wr-meta-label">Status</span>
                        <span className={`wr-status-pill is-${selectedTeamReport.status}`}>
                          {selectedTeamReport.status === 'submitted' ? 'Submitted' : 'Draft'}
                        </span>
                      </div>
                    </div>

                    <div
                      className="wr-readonly-body"
                      dangerouslySetInnerHTML={{
                        __html: selectedTeamReport.content_html || '',
                      }}
                    />
                  </article>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default WeeklyReportsView;
