import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search } from 'lucide-react';
import type { BranchRecord, CurrencyScale } from '../types/finance.ts';
import { downloadCSV, formatGBP, formatPct, formatSignedGBP } from '../utils/formatters.ts';

interface BranchPerformancePageProps {
  branches: BranchRecord[];
  selectedBranch: string;
  onClearBranchFilter: () => void;
  currencyScale: CurrencyScale;
  onOpenDossier: (branch: BranchRecord) => void;
}

type SortKey =
  | 'name'
  | 'revenue'
  | 'revenueGrowthPct'
  | 'budget'
  | 'budgetUtilisationPct'
  | 'varianceToBudget'
  | 'cogs'
  | 'grossProfit'
  | 'grossMarginPct'
  | 'opex'
  | 'operatingProfit'
  | 'operatingMarginPct';

const COLUMNS: Array<{ key: SortKey; label: string; numeric: boolean }> = [
  { key: 'name', label: 'Branch', numeric: false },
  { key: 'revenue', label: 'Revenue', numeric: true },
  { key: 'revenueGrowthPct', label: 'Rev. Growth', numeric: true },
  { key: 'budget', label: 'Budget', numeric: true },
  { key: 'budgetUtilisationPct', label: 'Budget Util', numeric: true },
  { key: 'varianceToBudget', label: 'Variance', numeric: true },
  { key: 'cogs', label: 'COGS', numeric: true },
  { key: 'grossProfit', label: 'Gross Profit', numeric: true },
  { key: 'grossMarginPct', label: 'Gross Margin', numeric: true },
  { key: 'opex', label: 'OPEX', numeric: true },
  { key: 'operatingProfit', label: 'Op. Profit', numeric: true },
  { key: 'operatingMarginPct', label: 'Op. Margin', numeric: true },
];

export function BranchPerformancePage({
  branches,
  selectedBranch,
  onClearBranchFilter,
  currencyScale,
  onOpenDossier,
}: BranchPerformancePageProps) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('revenue');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  }

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = branches.filter((b) => {
      if (selectedBranch !== 'ALL' && b.name !== selectedBranch) return false;
      if (q && !b.name.toLowerCase().includes(q) && !b.region.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const na = Number(av);
      const nb = Number(bv);
      return sortDir === 'asc' ? na - nb : nb - na;
    });
  }, [branches, selectedBranch, search, sortKey, sortDir]);

  function handleExportCsv() {
    downloadCSV(
      'sterlingbridge-branch-performance.csv',
      ['Branch', 'Region', ...COLUMNS.slice(1).map((c) => c.label)],
      filteredAndSorted.map((b) => [
        b.name,
        b.region,
        b.revenue,
        b.revenueGrowthPct,
        b.budget,
        b.budgetUtilisationPct,
        b.varianceToBudget,
        b.cogs,
        b.grossProfit,
        b.grossMarginPct,
        b.opex,
        b.operatingProfit,
        b.operatingMarginPct,
      ]),
    );
  }

  return (
    <div className="space-y-6">
      <header className="border-b border-[#E5E2EE] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#716D7D]">
            12-Column P&amp;L &amp; Budget Ledger · Click any branch row to open Dossier
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-[#0A0A0C]">
            Branch Performance
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedBranch !== 'ALL' && (
            <button
              type="button"
              onClick={onClearBranchFilter}
              className="px-3 py-2 text-xs font-medium text-[#6D28D9] bg-[#FAF9FC] border border-[#E5E2EE] rounded cursor-pointer whitespace-nowrap"
            >
              Scoped: {selectedBranch} · Clear
            </button>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#716D7D] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search branch or region..."
              aria-label="Search branch or region"
              className="pl-8 pr-3 py-2 text-xs bg-white border border-[#E5E2EE] rounded text-[#0A0A0C] placeholder:text-[#9C97AD] focus:outline-none focus:border-[#6D28D9] w-56"
            />
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredAndSorted.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0A0A0C] hover:bg-[#4C1D95] disabled:opacity-40 rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </header>

      <div className="border border-[#E5E2EE] bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1160px]">
          <thead>
            <tr className="border-b border-[#E5E2EE] bg-[#FAF9FC]">
              {COLUMNS.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th key={col.key} className="py-3 px-3.5 text-[11px] font-medium text-[#4B4856]">
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className={`inline-flex items-center gap-1 cursor-pointer hover:text-[#0A0A0C] whitespace-nowrap ${
                        col.numeric ? 'w-full justify-end' : ''
                      }`}
                    >
                      <span>{col.label}</span>
                      {isSorted ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="w-3 h-3 text-[#6D28D9]" />
                        ) : (
                          <ArrowDown className="w-3 h-3 text-[#6D28D9]" />
                        )
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-[#B5B0C4]" />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E2EE] text-xs">
            {filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan={12} className="py-12 text-center text-sm text-[#716D7D]">
                  No branches match your current search or branch filter.
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((b) => {
                const overCap =
                  b.budgetUtilisationPct !== null && b.budgetUtilisationPct > 100;
                const negVar =
                  b.budgetUtilisationPct !== null
                    ? overCap && b.varianceToBudget !== null && b.varianceToBudget > 0
                    : b.varianceToBudget !== null && b.varianceToBudget < 0;
                const negOp = b.operatingProfit !== null && b.operatingProfit < 0;

                return (
                  <tr
                    key={b.id}
                    onClick={() => onOpenDossier(b)}
                    className="hover:bg-[#FAF9FC] transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-3.5 font-medium text-[#0A0A0C] whitespace-nowrap">
                      <span>{b.name}</span>
                      <span className="ml-2 text-[11px] font-mono text-[#716D7D]">{b.region}</span>
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[#0A0A0C]">
                      {formatGBP(b.revenue, currencyScale)}
                    </td>
                    <td
                      className={`py-3 px-3.5 text-right font-mono tabular-nums ${
                        b.revenueGrowthPct !== null && b.revenueGrowthPct < 0
                          ? 'text-[#BE123C]'
                          : 'text-[#0A0A0C]'
                      }`}
                    >
                      {formatPct(b.revenueGrowthPct, true)}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[#4B4856]">
                      {formatGBP(b.budget, currencyScale)}
                    </td>
                    <td
                      className={`py-3 px-3.5 text-right font-mono tabular-nums font-medium ${
                        overCap ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                      }`}
                    >
                      {formatPct(b.budgetUtilisationPct)}
                    </td>
                    <td
                      className={`py-3 px-3.5 text-right font-mono tabular-nums ${
                        negVar ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                      }`}
                    >
                      {formatSignedGBP(b.varianceToBudget, currencyScale)}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[#4B4856]">
                      {formatGBP(b.cogs, currencyScale)}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[#0A0A0C]">
                      {formatGBP(b.grossProfit, currencyScale)}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[#4B4856]">
                      {formatPct(b.grossMarginPct)}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[#4B4856]">
                      {formatGBP(b.opex, currencyScale)}
                    </td>
                    <td
                      className={`py-3 px-3.5 text-right font-mono tabular-nums font-medium ${
                        negOp ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                      }`}
                    >
                      {formatGBP(b.operatingProfit, currencyScale)}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[#6D28D9] font-medium">
                      {formatPct(b.operatingMarginPct)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
