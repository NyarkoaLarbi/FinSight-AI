import { ArrowUpRight, X } from 'lucide-react';
import type { AnomalyRecord, BranchRecord, CurrencyScale } from '../types/finance.ts';
import { formatGBP, formatPct, formatSignedGBP } from '../utils/formatters.ts';

interface BranchDossierDrawerProps {
  branch: BranchRecord | null;
  anomalies: AnomalyRecord[];
  currencyScale: CurrencyScale;
  onClose: () => void;
  onAskAnalyst: (branchName: string) => void;
  onScopeBranch: (branchName: string) => void;
}

export function BranchDossierDrawer({
  branch,
  anomalies,
  currencyScale,
  onClose,
  onAskAnalyst,
  onScopeBranch,
}: BranchDossierDrawerProps) {
  if (!branch) return null;

  const branchAnomalies = anomalies.filter(
    (a) => a.branch.toLowerCase() === branch.name.toLowerCase(),
  );

  const utilPct = branch.budgetUtilisationPct;
  const barFillPct = utilPct !== null ? Math.min(Math.max(utilPct, 0), 120) : 0;
  // Scale bar width so 100% cap sits at 83.3% of track width (allowing 120% overflow visualization)
  const capPositionPct = (100 / 120) * 100;
  const filledTrackPct = (barFillPct / 120) * 100;
  const overCap = utilPct !== null && utilPct > 100;

  const ledgerRows: Array<{ label: string; value: string; negative?: boolean }> = [
    { label: 'Branch Revenue', value: formatGBP(branch.revenue, currencyScale) },
    { label: 'Approved Budget', value: formatGBP(branch.budget, currencyScale) },
    {
      label: 'Variance to Budget',
      value: formatSignedGBP(branch.varianceToBudget, currencyScale),
      negative:
        utilPct !== null
          ? overCap && branch.varianceToBudget !== null && branch.varianceToBudget > 0
          : branch.varianceToBudget !== null && branch.varianceToBudget < 0,
    },
    { label: 'Cost of Goods Sold (COGS)', value: formatGBP(branch.cogs, currencyScale) },
    { label: 'Gross Profit', value: formatGBP(branch.grossProfit, currencyScale) },
    { label: 'Gross Margin', value: formatPct(branch.grossMarginPct) },
    { label: 'Operating Expenses (OPEX)', value: formatGBP(branch.opex, currencyScale) },
    {
      label: 'Operating Profit',
      value: formatGBP(branch.operatingProfit, currencyScale),
      negative: branch.operatingProfit !== null && branch.operatingProfit < 0,
    },
    { label: 'Operating Margin', value: formatPct(branch.operatingMarginPct) },
    {
      label: 'Revenue Growth',
      value: formatPct(branch.revenueGrowthPct, true),
      negative: branch.revenueGrowthPct !== null && branch.revenueGrowthPct < 0,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A0A0C]/40 flex justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${branch.name} branch dossier`}
    >
      <aside
        className="w-full max-w-xl bg-white h-full border-l border-[#E5E2EE] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-[#E5E2EE] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-[#6D28D9]">
              Branch Dossier · {branch.region}
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-[#0A0A0C]">
              {branch.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close branch dossier"
            className="p-1.5 text-[#716D7D] hover:text-[#0A0A0C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">
          {/* Action Strip */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                onAskAnalyst(branch.name);
                onClose();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0A0A0C] hover:bg-[#4C1D95] rounded transition-colors cursor-pointer"
            >
              <span>Ask AI Analyst about {branch.name}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onScopeBranch(branch.name);
                onClose();
              }}
              className="px-4 py-2 text-xs font-medium text-[#0A0A0C] bg-[#FAF9FC] hover:bg-[#F2EFFA] border border-[#E5E2EE] rounded transition-colors cursor-pointer"
            >
              Scope Workspace to Branch
            </button>
          </div>

          {/* Budget Utilisation Bar with 100% Cap Marker */}
          <section>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-xs font-medium text-[#4B4856]">Budget Utilisation</h3>
              <span
                className={`text-sm font-mono font-medium tabular-nums ${
                  overCap ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                }`}
              >
                {formatPct(utilPct)} {overCap ? '· Over 100% Cap' : '· Within Cap'}
              </span>
            </div>
            <div className="relative h-3 bg-[#FAF9FC] border border-[#E5E2EE] rounded-sm overflow-visible">
              <div
                className={`h-full transition-all ${
                  overCap ? 'bg-[#BE123C]' : 'bg-[#6D28D9]'
                }`}
                style={{ width: `${filledTrackPct}%` }}
              />
              {/* 100% Cap Marker */}
              <div
                className="absolute -top-1.5 -bottom-1.5 w-px bg-[#0A0A0C]"
                style={{ left: `${capPositionPct}%` }}
                title="100% Budget Cap"
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-[#716D7D]">
              <span>0%</span>
              <span>100% Cap</span>
            </div>
          </section>

          {/* P&L Ledger */}
          <section>
            <h3 className="text-xs font-medium text-[#4B4856] mb-3">Branch P&amp;L Ledger</h3>
            <div className="divide-y divide-[#E5E2EE] border-y border-[#E5E2EE]">
              {ledgerRows.map((row) => (
                <div key={row.label} className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-sm text-[#4B4856]">{row.label}</span>
                  <span
                    className={`text-sm font-mono tabular-nums font-medium ${
                      row.negative ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                    }`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Attributed Anomalies */}
          <section>
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="text-xs font-medium text-[#4B4856]">Attributed Anomalies</h3>
              <span className="text-xs font-mono text-[#716D7D] tabular-nums">
                {branchAnomalies.length} {branchAnomalies.length === 1 ? 'record' : 'records'}
              </span>
            </div>
            {branchAnomalies.length === 0 ? (
              <p className="py-6 text-sm text-[#716D7D] border-y border-[#E5E2EE]">
                No anomalies attributed to {branch.name} in the current dataset.
              </p>
            ) : (
              <div className="divide-y divide-[#E5E2EE] border-y border-[#E5E2EE]">
                {branchAnomalies.map((anm) => (
                  <div key={anm.id} className="py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`text-xs font-mono font-medium uppercase ${
                          anm.severity === 'critical'
                            ? 'text-[#BE123C]'
                            : anm.severity === 'high'
                              ? 'text-[#B45309]'
                              : 'text-[#4B4856]'
                        }`}
                      >
                        {anm.severity} · {anm.category}
                      </span>
                      <span className="text-xs font-mono text-[#716D7D] tabular-nums">
                        {anm.date || 'N/A'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#0A0A0C]">{anm.title}</p>
                    {anm.description && (
                      <p className="text-xs text-[#4B4856] leading-relaxed">{anm.description}</p>
                    )}
                    <div className="pt-1 flex items-center gap-4 text-xs font-mono tabular-nums text-[#716D7D]">
                      <span>Impact: {formatSignedGBP(anm.financialImpact, currencyScale)}</span>
                      <span>·</span>
                      <span>Variance: {formatPct(anm.variancePct, true)}</span>
                      <span>·</span>
                      <span>Status: {anm.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
