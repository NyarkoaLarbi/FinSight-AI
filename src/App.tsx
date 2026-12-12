import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  BarChart3,
  Building2,
  Command,
  LogOut,
  Menu,
  MessageSquareText,
  RefreshCw,
  Settings2,
  X,
} from 'lucide-react';
import { AiAnalystPage } from './components/AiAnalystPage.tsx';
import { AnomalyCentrePage } from './components/AnomalyCentrePage.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { BranchDossierDrawer } from './components/BranchDossierDrawer.tsx';
import { BranchPerformancePage } from './components/BranchPerformancePage.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { ConnectionModal } from './components/ConnectionModal.tsx';
import { OverviewPage } from './components/OverviewPage.tsx';
import { WorkspaceToolbar } from './components/WorkspaceToolbar.tsx';
import { SAMPLE_STERLINGBRIDGE_LEDGER } from './data/sampleLedger.ts';
import type {
  AuthStatusResponse,
  BranchRecord,
  CurrencyScale,
  DashboardPayload,
  DatePreset,
  UserRole,
  WorkspacePage,
} from './types/finance.ts';
import {
  computeDateWindowTotals,
  filterAnomaliesByDate,
  filterTrendsByDate,
  resolveDateBounds,
} from './utils/periodFilter.ts';

const NAV_ITEMS: Array<{
  id: WorkspacePage;
  label: string;
  icon: typeof BarChart3;
}> = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'branches', label: 'Branch Performance', icon: Building2 },
  { id: 'anomalies', label: 'Anomaly Centre', icon: AlertOctagon },
  { id: 'analyst', label: 'AI Analyst', icon: MessageSquareText },
];

export default function App() {
  // Auth state strictly held in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authStatusError, setAuthStatusError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  // Navigation & overlay state
  const [page, setPage] = useState<WorkspacePage>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [dossierBranch, setDossierBranch] = useState<BranchRecord | null>(null);
  const [analystPrefill, setAnalystPrefill] = useState<string | null>(null);

  // Dashboard data state
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [dashboardError, setDashboardError] = useState<{
    message: string;
    unconfigured: boolean;
  } | null>(null);

  // Persistent workspace filters
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('ALL');
  const [currencyScale, setCurrencyScale] = useState<CurrencyScale>('exact');

  const checkAuthStatus = useCallback(async () => {
    setAuthChecking(true);
    setAuthStatusError(null);
    try {
      const res = await fetch('/api/auth/status', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Authentication status check failed (HTTP ${res.status}).`);
      }
      const status = (await res.json()) as AuthStatusResponse;
      setNeedsBootstrap(status.needsBootstrap);
    } catch (err) {
      setAuthStatusError(
        err instanceof Error ? err.message : 'Unable to reach authentication server.',
      );
    } finally {
      setAuthChecking(false);
    }
  }, []);

  // Initial auth bootstrap check
  useEffect(() => {
    void checkAuthStatus();
  }, [checkAuthStatus]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (token) setCommandOpen((o) => !o);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [token]);

  const fetchDashboard = useCallback(async (activeToken: string) => {
    setLoadingDashboard(true);
    setDashboardError(null);
    try {
      const res = await fetch('/api/dashboard', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${activeToken}` },
      });

      if (res.status === 401) {
        setToken(null);
        setRole(null);
        setExpiresAt(null);
        setDashboard(null);
        setSessionNotice('Your session expired or was reset on the server. Please sign in again.');
        void checkAuthStatus();
        return;
      }

      const body = (await res.json()) as DashboardPayload & {
        error?: string;
        code?: string;
      };

      if (!res.ok) {
        setDashboardError({
          message: body.error || 'Unable to load financial dashboard.',
          unconfigured: body.code === 'WEBHOOK_NOT_CONFIGURED',
        });
        return;
      }

      setDashboard(body);
    } catch {
      setDashboardError({
        message: 'Network error while fetching dashboard ledger.',
        unconfigured: false,
      });
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      void fetchDashboard(token);
    }
  }, [token, fetchDashboard]);

  async function handleSignOut() {
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Best-effort revocation
      }
    }
    setToken(null);
    setRole(null);
    setExpiresAt(null);
    setDashboard(null);
    setDashboardError(null);
    setDossierBranch(null);
    setCommandOpen(false);
    setConnectionOpen(false);
    // Re-check auth status so needsBootstrap is fresh
    try {
      const res = await fetch('/api/auth/status');
      const status = (await res.json()) as AuthStatusResponse;
      setNeedsBootstrap(status.needsBootstrap);
    } catch {
      // ignore
    }
  }

  // Date & Branch filtering calculations
  const dateBounds = useMemo(() => {
    const trends = dashboard?.trends ?? [];
    return resolveDateBounds(trends, datePreset, customFrom, customTo);
  }, [dashboard?.trends, datePreset, customFrom, customTo]);

  const filteredTrends = useMemo(() => {
    if (!dashboard) return [];
    return filterTrendsByDate(dashboard.trends, dateBounds.fromMs, dateBounds.toMs);
  }, [dashboard, dateBounds]);

  const filteredAnomalies = useMemo(() => {
    if (!dashboard) return [];
    return filterAnomaliesByDate(dashboard.anomalies, dateBounds.fromMs, dateBounds.toMs);
  }, [dashboard, dateBounds]);

  const windowTotals = useMemo(
    () => computeDateWindowTotals(filteredTrends),
    [filteredTrends],
  );

  function handleResetFilters() {
    setDatePreset('all');
    setCustomFrom('');
    setCustomTo('');
    setSelectedBranch('ALL');
  }

  function handleAskAnalystAboutBranch(branchName: string) {
    setAnalystPrefill(
      `Provide an executive P&L, budget utilisation, and anomaly review for ${branchName} in GBP.`,
    );
    setPage('analyst');
  }

  if (authChecking) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center text-sm font-mono text-[#716D7D]">
        Initialising SterlingBridge FinSight workspace...
      </div>
    );
  }

  if (authStatusError && !token) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <div className="max-w-md w-full border border-[#E5E2EE] p-6 space-y-4">
          <p className="text-xs font-mono text-[#BE123C]">Authentication Service Notice</p>
          <h1 className="font-display text-2xl font-semibold text-[#0A0A0C]">
            Unable to Check Sign-In Status
          </h1>
          <p className="text-sm text-[#4B4856]">{authStatusError}</p>
          <button
            type="button"
            onClick={() => void checkAuthStatus()}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0A0A0C] hover:bg-[#4C1D95] rounded cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <AuthScreen
        needsBootstrap={needsBootstrap}
        sessionNotice={sessionNotice}
        onSyncBootstrapState={setNeedsBootstrap}
        onAuthenticated={(newToken, newRole, newExp) => {
          setToken(newToken);
          setRole(newRole);
          setExpiresAt(newExp);
          setNeedsBootstrap(false);
          setSessionNotice(null);
        }}
      />
    );
  }

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === page)?.label || 'Overview';
  const showToolbar = page !== 'analyst';
  const activeContextLabel = `${selectedBranch === 'ALL' ? 'All Group Branches' : selectedBranch} · ${dateBounds.label}`;

  return (
    <div className="min-h-screen bg-white text-[#0A0A0C] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-[#E5E2EE] bg-white shrink-0">
        <div className="px-6 py-5 border-b border-[#E5E2EE]">
          <span className="font-display text-2xl font-semibold tracking-tight text-[#0A0A0C] block">
            FinSight AI
          </span>
          <span className="mt-0.5 text-xs text-[#716D7D] block">
            SterlingBridge UK · GBP (£)
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPage(item.id)}
                className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-sm rounded transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#FAF9FC] text-[#6D28D9] font-semibold border border-[#E5E2EE]'
                    : 'text-[#4B4856] hover:text-[#0A0A0C] hover:bg-[#FAF9FC] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5E2EE] space-y-1.5">
          <div className="px-3 py-1.5 text-[11px] font-mono text-[#716D7D]">
            Role: {role === 'controller' ? 'Financial Controller' : 'FP&A Analyst'}
          </div>
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="w-full px-3 py-2 flex items-center justify-between text-xs text-[#4B4856] hover:text-[#0A0A0C] hover:bg-[#FAF9FC] rounded cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Command className="w-3.5 h-3.5" />
              <span>Command Palette</span>
            </span>
            <span className="font-mono text-[10px] text-[#716D7D]">⌘K</span>
          </button>
          <button
            type="button"
            onClick={() => setConnectionOpen(true)}
            className="w-full px-3 py-2 flex items-center gap-2 text-xs text-[#4B4856] hover:text-[#0A0A0C] hover:bg-[#FAF9FC] rounded cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Connection &amp; Setup</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full px-3 py-2 flex items-center gap-2 text-xs text-[#BE123C] hover:bg-[#FFF1F2] rounded cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-[#0A0A0C]/45 flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-72 bg-white h-full border-r border-[#E5E2EE] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E5E2EE] flex items-center justify-between">
              <span className="font-display text-xl font-semibold text-[#0A0A0C]">FinSight AI</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-[#716D7D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPage(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-sm rounded cursor-pointer ${
                      active
                        ? 'bg-[#FAF9FC] text-[#6D28D9] font-semibold border border-[#E5E2EE]'
                        : 'text-[#4B4856]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E5E2EE] space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setConnectionOpen(true);
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-xs text-[#4B4856]"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Connection &amp; Setup</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full px-3 py-2 flex items-center gap-2 text-xs text-[#BE123C]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (3-zone contract) */}
        <header className="h-16 px-6 border-b border-[#E5E2EE] bg-white flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 text-[#4B4856] hover:text-[#0A0A0C]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs truncate">
              <span className="text-[#716D7D] whitespace-nowrap">SterlingBridge Group</span>
              <span className="text-[#C4BFD4]" aria-hidden="true">/</span>
              <span className="font-medium text-[#0A0A0C] whitespace-nowrap">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 text-xs text-[#4B4856] hover:text-[#0A0A0C] border border-[#E5E2EE] rounded cursor-pointer whitespace-nowrap shrink-0"
            >
              <Command className="w-3.5 h-3.5" />
              <span>Quick Jump</span>
              <span className="font-mono text-[10px] text-[#716D7D]">⌘K</span>
            </button>
            <button
              type="button"
              onClick={() => void fetchDashboard(token)}
              disabled={loadingDashboard}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0A0A0C] hover:bg-[#4C1D95] disabled:opacity-50 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDashboard ? 'animate-spin' : ''}`} />
              <span>{loadingDashboard ? 'Syncing...' : 'Refresh Ledger'}</span>
            </button>
          </div>
        </header>

        {/* Persistent Workspace Toolbar */}
        {showToolbar && dashboard && (
          <WorkspaceToolbar
            datePreset={datePreset}
            onDatePresetChange={(p) => {
              setDatePreset(p);
              if (p !== 'custom') {
                setCustomFrom('');
                setCustomTo('');
              }
            }}
            customFrom={customFrom}
            customTo={customTo}
            onCustomFromChange={(val) => {
              setCustomFrom(val);
              setDatePreset('custom');
            }}
            onCustomToChange={(val) => {
              setCustomTo(val);
              setDatePreset('custom');
            }}
            filteredPeriodCount={filteredTrends.length}
            totalPeriodCount={dashboard.trends.length}
            branches={dashboard.branches}
            selectedBranch={selectedBranch}
            onSelectedBranchChange={setSelectedBranch}
            currencyScale={currencyScale}
            onCurrencyScaleChange={setCurrencyScale}
            onResetFilters={handleResetFilters}
          />
        )}

        {/* Page Content */}
        <main className="flex-1 px-6 py-8">
          <div className="max-w-[1440px] mx-auto">
            {page === 'analyst' ? (
              <AiAnalystPage
                token={token}
                prefilledPrompt={analystPrefill}
                onConsumePrefill={() => setAnalystPrefill(null)}
                activeContextLabel={activeContextLabel}
              />
            ) : loadingDashboard && !dashboard ? (
              <div className="space-y-6 animate-pulse">
                <div className="h-14 bg-[#FAF9FC] border border-[#E5E2EE]" />
                <div className="grid grid-cols-4 gap-px bg-[#E5E2EE] border border-[#E5E2EE]">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-24 bg-white" />
                  ))}
                </div>
                <div className="h-80 bg-[#FAF9FC] border border-[#E5E2EE]" />
              </div>
            ) : dashboardError && !dashboard ? (
              <section className="max-w-2xl mx-auto border border-[#E5E2EE] bg-white p-8 space-y-5">
                <div>
                  <p className="text-xs font-mono text-[#B45309]">
                    {dashboardError.unconfigured
                      ? 'Webhook Setup Required'
                      : 'Upstream Connection Notice'}
                  </p>
                  <h2 className="mt-2 font-display text-2xl font-semibold text-[#0A0A0C]">
                    {dashboardError.unconfigured
                      ? 'Connect Your n8n Financial Webhook'
                      : 'Unable to Retrieve Financial Ledger'}
                  </h2>
                  <p className="mt-2 text-sm text-[#4B4856] leading-relaxed">
                    {dashboardError.message}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setConnectionOpen(true)}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0A0A0C] hover:bg-[#4C1D95] rounded cursor-pointer"
                  >
                    Open Connection &amp; Setup
                  </button>
                  <button
                    type="button"
                    onClick={() => void fetchDashboard(token)}
                    className="px-4 py-2 text-xs font-medium text-[#0A0A0C] bg-[#FAF9FC] hover:bg-[#F2EFFA] border border-[#E5E2EE] rounded cursor-pointer"
                  >
                    Retry Feed
                  </button>
                  {dashboardError.unconfigured && (
                    <button
                      type="button"
                      onClick={() => {
                        setDashboard(SAMPLE_STERLINGBRIDGE_LEDGER);
                        setDashboardError(null);
                      }}
                      className="px-4 py-2 text-xs font-medium text-[#6D28D9] hover:text-[#4C1D95] border border-[#E5E2EE] rounded cursor-pointer"
                    >
                      Load Sample SterlingBridge Ledger
                    </button>
                  )}
                </div>
              </section>
            ) : dashboard ? (
              page === 'overview' ? (
                <OverviewPage
                  data={dashboard}
                  filteredTrends={filteredTrends}
                  filteredAnomalies={filteredAnomalies}
                  selectedBranch={selectedBranch}
                  onSelectBranch={setSelectedBranch}
                  windowTotals={windowTotals}
                  activeWindowLabel={dateBounds.label}
                  currencyScale={currencyScale}
                  onOpenDossier={setDossierBranch}
                  onNavigate={setPage}
                />
              ) : page === 'branches' ? (
                <BranchPerformancePage
                  branches={dashboard.branches}
                  selectedBranch={selectedBranch}
                  onClearBranchFilter={() => setSelectedBranch('ALL')}
                  currencyScale={currencyScale}
                  onOpenDossier={setDossierBranch}
                />
              ) : (
                <AnomalyCentrePage
                  anomalies={filteredAnomalies}
                  selectedBranch={selectedBranch}
                  currencyScale={currencyScale}
                />
              )
            ) : null}
          </div>
        </main>
      </div>

      {/* Overlays */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        branches={dashboard?.branches ?? []}
        onNavigate={setPage}
        onSelectBranchFilter={setSelectedBranch}
        onOpenBranchDossier={setDossierBranch}
        onSelectDatePreset={(preset) => {
          setDatePreset(preset);
          if (preset !== 'custom') {
            setCustomFrom('');
            setCustomTo('');
          }
        }}
        onToggleCurrencyScale={setCurrencyScale}
        onOpenConnectionModal={() => setConnectionOpen(true)}
        onRefresh={() => void fetchDashboard(token)}
      />

      <ConnectionModal
        open={connectionOpen}
        onClose={() => setConnectionOpen(false)}
        token={token}
        expiresAt={expiresAt}
      />

      <BranchDossierDrawer
        branch={dossierBranch}
        anomalies={dashboard?.anomalies ?? []}
        currencyScale={currencyScale}
        onClose={() => setDossierBranch(null)}
        onAskAnalyst={handleAskAnalystAboutBranch}
        onScopeBranch={(branchName) => setSelectedBranch(branchName)}
      />
    </div>
  );
}
