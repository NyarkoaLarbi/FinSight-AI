import { AlertTriangle, ArrowRight } from 'lucide-react';
import type {
  AnomalyRecord,
  BranchRecord,
  CurrencyScale,
  DashboardPayload,
  TrendPoint,
  WorkspacePage,
} from '../types/finance.ts';
import {
  formatGBP,
  formatInteger,
  formatPct,
  formatSignedGBP,
  formatTimestampUK,
  isStaleTimestamp,
} from '../utils/formatters.ts';
import type { DateWindowTotals } from '../utils/periodFilter.ts';
import { BranchCharts } from './BranchCharts.tsx';
import { ProfitBridgeChart } from './ProfitBridgeChart.tsx';
import { TrendChart } from './TrendChart.tsx';

interface OverviewPageProps {
  data: DashboardPayload;
  filteredTrends: TrendPoint[];
  filteredAnomalies: AnomalyRecord[];
  selectedBranch: string;
  onSelectBranch: (branchName: string) => void;
  windowTotals: DateWindowTotals;
  activeWindowLabel: string;
  currencyScale: CurrencyScale;
  onOpenDossier: (branch: BranchRecord) => void;
  onNavigate: (page: WorkspacePage) => void;
}

export function OverviewPage({
  data,
  filteredTrends,
  filteredAnomalies,
  selectedBranch,
  onSelectBranch,
  windowTotals,
  activeWindowLabel,
  currencyScale,
  onOpenDossier,
  onNavigate,
}: OverviewPageProps) {
  const { metadata, summary, branches } = data;
  const stale = isStaleTimestamp(metadata.generatedAt, 24);
  const focusedBranch =
    selectedBranch !== 'ALL' ? branches.find((b) => b.name === selectedBranch) || null : null;

  const branchScopedAnomalies =
    selectedBranch === 'ALL'
      ? filteredAnomalies
      : filteredAnomalies.filter((a) => a.branch.toLowerCase() === selectedBranch.toLowerCase());

  const headlineMetrics = [
    {
      label: 'Group Revenue',
      value: formatGBP(summary.groupRevenue, currencyScale),
      alert: false,
    },
    {
      label: 'Gross Profit',
      value: formatGBP(summary.grossProfit, currencyScale),
      alert: false,
    },
    {
      label: 'Operating Profit',
      value: formatGBP(summary.operatingProfit, currencyScale),
      alert: summary.operatingProfit !== null && summary.operatingProfit < 0,
    },
    {
      label: 'Critical Alerts',
      value: formatInteger(summary.criticalAlerts),
      alert: summary.criticalAlerts !== null && summary.criticalAlerts > 0,
    },
  ];

  const secondaryMetrics = [
    { label: 'COGS', value: formatGBP(summary.cogs, currencyScale) },
    { label: 'OPEX', value: formatGBP(summary.opex, currencyScale) },
    {
      label: 'Gross Margin',
      value: formatPct(summary.grossMarginPct),
      negative: summary.grossMarginPct !== null && summary.grossMarginPct < 0,
    },
    {
      label: 'Operating Margin',
      value: formatPct(summary.operatingMarginPct),
      negative: summary.operatingMarginPct !== null && summary.operatingMarginPct < 0,
    },
    {
      label: 'Revenue Growth',
      value: formatPct(summary.revenueGrowthPct, true),
      negative: summary.revenueGrowthPct !== null && summary.revenueGrowthPct < 0,
    },
    {
      label: 'High Severity Alerts',
      value: formatInteger(summary.highAlerts),
      amber: summary.highAlerts !== null && summary.highAlerts > 0,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Editorial Masthead */}
      <header className="border-b border-[#E5E2EE] pb-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#716D7D]">
              <span>{metadata.reportingMonth}</span>
              <span aria-hidden="true">·</span>
              <span>{metadata.currency} (£)</span>
              <span aria-hidden="true">·</span>
              <span>Generated {formatTimestampUK(metadata.generatedAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#6D28D9]">Window: {activeWindowLabel}</span>
              {metadata.isSamplePreview && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#B45309]">Sample Preview Ledger</span>
                </>
              )}
            </div>
            <h1 className="mt-2 font-display text-3xl lg:text-4xl font-semibold tracking-tight text-[#0A0A0C]">
              {metadata.companyName}
            </h1>
          </div>

          {focusedBranch && (
            <button
              type="button"
              onClick={() => onOpenDossier(focusedBranch)}
              className="px-3.5 py-2 text-xs font-medium bg-[#FAF9FC] border border-[#E5E2EE] hover:border-[#6D28D9] text-[#0A0A0C] rounded cursor-pointer whitespace-nowrap"
            >
              Inspect {focusedBranch.name} Dossier
            </button>
          )}
        </div>

        {stale && (
          <div
            role="status"
            className="mt-4 px-4 py-2.5 bg-[#FFFBEB] border border-[#FDE68A] flex items-center gap-2.5 text-xs text-[#92400E]"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#B45309]" />
            <span>
              Stale data notice: latest financial snapshot was generated more than 24 hours ago (
              {formatTimestampUK(metadata.generatedAt)}). Refresh the feed to pull the latest n8n ledger.
            </span>
          </div>
        )}
      </header>

      {/* 4-Column Headline Ledger */}
      <section aria-label="Headline financial ledger">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#E5E2EE] divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2EE] bg-white">
          {headlineMetrics.map((m) => (
            <div key={m.label} className="px-6 py-5">
              <p className="text-xs font-medium text-[#716D7D]">{m.label}</p>
              <p
                className={`mt-2 text-2xl lg:text-3xl font-mono font-semibold tabular-nums ${
                  m.alert ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                }`}
              >
                {m.value}
              </p>
            </div>
          ))}
        </div>

        {/* 6-Column Secondary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 border-x border-b border-[#E5E2EE] divide-y md:divide-y-0 md:divide-x divide-[#E5E2EE] bg-[#FAF9FC]">
          {secondaryMetrics.map((m) => (
            <div key={m.label} className="px-5 py-3.5">
              <p className="text-[11px] font-medium text-[#716D7D]">{m.label}</p>
              <p
                className={`mt-1 text-sm font-mono font-medium tabular-nums ${
                  m.negative
                    ? 'text-[#BE123C]'
                    : m.amber
                      ? 'text-[#B45309]'
                      : 'text-[#0A0A0C]'
                }`}
              >
                {m.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Dynamic Date Window Totals Summary Strip */}
      <section aria-label="Filtered date window totals">
        <div className="border border-[#E5E2EE] bg-white">
          <div className="px-6 py-2.5 border-b border-[#E5E2EE] bg-[#FAF9FC] flex items-center justify-between text-xs">
            <span className="font-medium text-[#0A0A0C]">
              Date Window Totals · {activeWindowLabel}
            </span>
            <span className="font-mono text-[#716D7D] tabular-nums">
              Computed across {filteredTrends.length} filtered periods
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2EE]">
            <div className="px-5 py-3.5">
              <span className="text-[11px] text-[#716D7D] block">Window Revenue</span>
              <span className="mt-1 text-base font-mono font-semibold text-[#0A0A0C] tabular-nums block">
                {formatGBP(windowTotals.revenue, currencyScale)}
              </span>
            </div>
            <div className="px-5 py-3.5">
              <span className="text-[11px] text-[#716D7D] block">Window Op. Profit</span>
              <span
                className={`mt-1 text-base font-mono font-semibold tabular-nums block ${
                  windowTotals.operatingProfit !== null && windowTotals.operatingProfit < 0
                    ? 'text-[#BE123C]'
                    : 'text-[#0A0A0C]'
                }`}
              >
                {formatGBP(windowTotals.operatingProfit, currencyScale)}
              </span>
            </div>
            <div className="px-5 py-3.5">
              <span className="text-[11px] text-[#716D7D] block">Window Op. Margin</span>
              <span className="mt-1 text-base font-mono font-semibold text-[#0A0A0C] tabular-nums block">
                {formatPct(windowTotals.operatingMarginPct)}
              </span>
            </div>
            <div className="px-5 py-3.5">
              <span className="text-[11px] text-[#716D7D] block">Range Delta</span>
              <span
                className={`mt-1 text-base font-mono font-semibold tabular-nums block ${
                  windowTotals.rangeDeltaPct !== null && windowTotals.rangeDeltaPct < 0
                    ? 'text-[#BE123C]'
                    : 'text-[#6D28D9]'
                }`}
              >
                {formatPct(windowTotals.rangeDeltaPct, true)}
              </span>
            </div>
            <div className="px-5 py-3.5">
              <span className="text-[11px] text-[#716D7D] block">Peak Period</span>
              <span className="mt-1 text-sm font-mono font-semibold text-[#0A0A0C] tabular-nums block truncate">
                {windowTotals.peakPeriod
                  ? `${windowTotals.peakPeriod.period} · ${formatGBP(windowTotals.peakPeriod.revenue, 'compact')}`
                  : 'N/A'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Trajectory Chart */}
      <TrendChart trends={filteredTrends} currencyScale={currencyScale} />

      {/* 2-Column Analytical Pair: Waterfall Bridge + Branch Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ProfitBridgeChart
          windowTotals={windowTotals}
          snapshotSummary={{
            revenue: summary.groupRevenue,
            cogs: summary.cogs,
            grossProfit: summary.grossProfit,
            opex: summary.opex,
            operatingProfit: summary.operatingProfit,
          }}
          focusedBranch={focusedBranch}
          currencyScale={currencyScale}
        />

        <BranchCharts
          branches={branches}
          selectedBranch={selectedBranch}
          currencyScale={currencyScale}
          onSelectBranch={onSelectBranch}
          onOpenDossier={onOpenDossier}
        />
      </div>

      {/* Bottom Preview Lists: Branch Ledger + Anomaly Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Branch Performance Ledger Preview */}
        <section className="border border-[#E5E2EE] bg-white">
          <div className="px-6 py-4 border-b border-[#E5E2EE] flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-[#0A0A0C]">
              Branch Performance Ledger
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('branches')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] hover:text-[#4C1D95] cursor-pointer"
            >
              <span>Full 12-Col Table</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E2EE] bg-[#FAF9FC] text-[11px] font-medium text-[#716D7D]">
                  <th className="py-2.5 px-4">Branch</th>
                  <th className="py-2.5 px-4 text-right">Revenue</th>
                  <th className="py-2.5 px-4 text-right">Budget Util</th>
                  <th className="py-2.5 px-4 text-right">Op. Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2EE] text-sm">
                {(focusedBranch ? [focusedBranch] : branches.slice(0, 6)).map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => onOpenDossier(b)}
                    className="hover:bg-[#FAF9FC] transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-4 font-medium text-[#0A0A0C]">{b.name}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#0A0A0C]">
                      {formatGBP(b.revenue, currencyScale)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                        b.budgetUtilisationPct !== null && b.budgetUtilisationPct > 100
                          ? 'text-[#BE123C]'
                          : 'text-[#4B4856]'
                      }`}
                    >
                      {formatPct(b.budgetUtilisationPct)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#0A0A0C]">
                      {formatPct(b.operatingMarginPct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Anomaly Feed Preview */}
        <section className="border border-[#E5E2EE] bg-white">
          <div className="px-6 py-4 border-b border-[#E5E2EE] flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-[#0A0A0C]">
              Recent Anomaly Feed
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('anomalies')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] hover:text-[#4C1D95] cursor-pointer"
            >
              <span>Anomaly Centre</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {branchScopedAnomalies.length === 0 ? (
            <div className="py-12 px-6 text-center text-sm text-[#716D7D]">
              No anomalies match the active branch and date window.
            </div>
          ) : (
            <div className="divide-y divide-[#E5E2EE]">
              {branchScopedAnomalies.slice(0, 5).map((a) => (
                <div key={a.id} className="px-6 py-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                      <span
                        className={`font-semibold uppercase ${
                          a.severity === 'critical'
                            ? 'text-[#BE123C]'
                            : a.severity === 'high'
                              ? 'text-[#B45309]'
                              : 'text-[#4B4856]'
                        }`}
                      >
                        {a.severity}
                      </span>
                      <span className="text-[#716D7D]">·</span>
                      <span className="text-[#4B4856]">{a.branch}</span>
                      <span className="text-[#716D7D]">·</span>
                      <span className="text-[#716D7D]">{a.date || 'N/A'}</span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-[#0A0A0C] truncate">{a.title}</p>
                  </div>
                  <span
                    className={`text-xs font-mono tabular-nums shrink-0 ${
                      a.financialImpact !== null && a.financialImpact < 0
                        ? 'text-[#BE123C]'
                        : 'text-[#0A0A0C]'
                    }`}
                  >
                    {formatSignedGBP(a.financialImpact, currencyScale)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
