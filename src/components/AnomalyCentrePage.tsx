import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { AnomalyRecord, CurrencyScale } from '../types/finance.ts';
import { downloadCSV, formatInteger, formatPct, formatSignedGBP } from '../utils/formatters.ts';

interface AnomalyCentrePageProps {
  anomalies: AnomalyRecord[];
  selectedBranch: string;
  currencyScale: CurrencyScale;
}

type SeverityTab = 'all' | 'critical' | 'high' | 'other';

export function AnomalyCentrePage({
  anomalies,
  selectedBranch,
  currencyScale,
}: AnomalyCentrePageProps) {
  const [tab, setTab] = useState<SeverityTab>('all');
  const [search, setSearch] = useState('');

  const branchScoped = useMemo(() => {
    if (selectedBranch === 'ALL') return anomalies;
    return anomalies.filter((a) => a.branch.toLowerCase() === selectedBranch.toLowerCase());
  }, [anomalies, selectedBranch]);

  const counts = useMemo(() => {
    const critical = branchScoped.filter((a) => a.severity === 'critical').length;
    const high = branchScoped.filter((a) => a.severity === 'high').length;
    const medium = branchScoped.filter((a) => a.severity === 'medium').length;
    const low = branchScoped.filter((a) => a.severity === 'low').length;
    return { critical, high, medium, low, other: medium + low, total: branchScoped.length };
  }, [branchScoped]);

  const displayed = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchScoped.filter((a) => {
      if (tab === 'critical' && a.severity !== 'critical') return false;
      if (tab === 'high' && a.severity !== 'high') return false;
      if (tab === 'other' && a.severity !== 'medium' && a.severity !== 'low') return false;
      if (q) {
        const hay = `${a.id} ${a.title} ${a.branch} ${a.category} ${a.description} ${a.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [branchScoped, tab, search]);

  function handleExportCsv() {
    downloadCSV(
      'sterlingbridge-anomalies.csv',
      ['ID', 'Date', 'Severity', 'Branch', 'Category', 'Title', 'Financial Impact (GBP)', 'Variance %', 'Status', 'Description'],
      displayed.map((a) => [
        a.id,
        a.date || 'N/A',
        a.severity.toUpperCase(),
        a.branch,
        a.category,
        a.title,
        a.financialImpact,
        a.variancePct,
        a.status,
        a.description,
      ]),
    );
  }

  const totalForBar = Math.max(1, counts.total);

  return (
    <div className="space-y-6">
      <header className="border-b border-[#E5E2EE] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#716D7D]">
            Zero-Pill Typographic Variance Audit · {selectedBranch === 'ALL' ? 'All Group Branches' : selectedBranch}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-[#0A0A0C]">
            Anomaly Centre
          </h1>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={displayed.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0A0A0C] hover:bg-[#4C1D95] disabled:opacity-40 rounded transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </header>

      {/* Summary Ledger Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E2EE] divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2EE] bg-white">
        <div className="px-6 py-4">
          <p className="text-xs text-[#716D7D]">Critical Alerts</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#BE123C]">
            {formatInteger(counts.critical)}
          </p>
        </div>
        <div className="px-6 py-4">
          <p className="text-xs text-[#716D7D]">High Severity Alerts</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#B45309]">
            {formatInteger(counts.high)}
          </p>
        </div>
        <div className="px-6 py-4">
          <p className="text-xs text-[#716D7D]">Displayed Anomalies</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#0A0A0C]">
            {formatInteger(displayed.length)}
          </p>
        </div>
      </div>

      {/* Segmented Severity Distribution Bar */}
      <section className="border border-[#E5E2EE] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[#0A0A0C]">Severity Distribution</span>
          <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] tabular-nums text-[#4B4856]">
            <span className="text-[#BE123C]">Critical: {counts.critical}</span>
            <span className="text-[#B45309]">High: {counts.high}</span>
            <span className="text-[#6D28D9]">Medium: {counts.medium}</span>
            <span className="text-[#716D7D]">Low: {counts.low}</span>
          </div>
        </div>
        <div className="h-2.5 w-full bg-[#FAF9FC] border border-[#E5E2EE] flex overflow-hidden">
          {counts.critical > 0 && (
            <div
              className="bg-[#BE123C] h-full"
              style={{ width: `${(counts.critical / totalForBar) * 100}%` }}
              title={`Critical: ${counts.critical}`}
            />
          )}
          {counts.high > 0 && (
            <div
              className="bg-[#D97706] h-full"
              style={{ width: `${(counts.high / totalForBar) * 100}%` }}
              title={`High: ${counts.high}`}
            />
          )}
          {counts.medium > 0 && (
            <div
              className="bg-[#6D28D9] h-full"
              style={{ width: `${(counts.medium / totalForBar) * 100}%` }}
              title={`Medium: ${counts.medium}`}
            />
          )}
          {counts.low > 0 && (
            <div
              className="bg-[#C4BFD4] h-full"
              style={{ width: `${(counts.low / totalForBar) * 100}%` }}
              title={`Low: ${counts.low}`}
            />
          )}
        </div>
      </section>

      {/* Filter Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center p-0.5 bg-[#FAF9FC] border border-[#E5E2EE] rounded">
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'critical', label: `Critical (${counts.critical})` },
              { id: 'high', label: `High (${counts.high})` },
              { id: 'other', label: `Other (${counts.other})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap ${
                tab === t.id ? 'bg-[#0A0A0C] text-white' : 'text-[#4B4856] hover:text-[#0A0A0C]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#716D7D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, title, category..."
            aria-label="Search anomalies"
            className="pl-8 pr-3 py-2 text-xs bg-white border border-[#E5E2EE] rounded text-[#0A0A0C] placeholder:text-[#9C97AD] focus:outline-none focus:border-[#6D28D9] w-64"
          />
        </div>
      </div>

      {/* Zero-Pill Typographic Audit Table */}
      <div className="border border-[#E5E2EE] bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[920px]">
          <thead>
            <tr className="border-b border-[#E5E2EE] bg-[#FAF9FC] text-[11px] font-medium text-[#716D7D]">
              <th className="py-3 px-4">Ref / Date</th>
              <th className="py-3 px-4">Severity</th>
              <th className="py-3 px-4">Branch</th>
              <th className="py-3 px-4">Category &amp; Finding</th>
              <th className="py-3 px-4 text-right">Impact (£)</th>
              <th className="py-3 px-4 text-right">Variance</th>
              <th className="py-3 px-4 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E2EE] text-xs">
            {displayed.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-sm text-[#716D7D]">
                  No anomalies match your active filters.
                </td>
              </tr>
            ) : (
              displayed.map((a) => (
                <tr key={a.id} className="hover:bg-[#FAF9FC] align-top">
                  <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                    <span className="text-[#0A0A0C] font-medium block">{a.id}</span>
                    <span className="text-[#716D7D]">{a.date || 'N/A'}</span>
                  </td>
                  <td className="py-3.5 px-4 font-mono uppercase font-semibold whitespace-nowrap">
                    <span
                      className={
                        a.severity === 'critical'
                          ? 'text-[#BE123C]'
                          : a.severity === 'high'
                            ? 'text-[#B45309]'
                            : a.severity === 'medium'
                              ? 'text-[#6D28D9]'
                              : 'text-[#4B4856]'
                      }
                    >
                      {a.severity}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-medium text-[#0A0A0C] whitespace-nowrap">
                    {a.branch}
                  </td>
                  <td className="py-3.5 px-4 max-w-md">
                    <p className="text-[11px] font-mono text-[#6D28D9]">{a.category}</p>
                    <p className="mt-0.5 font-medium text-[#0A0A0C] text-sm">{a.title}</p>
                    {a.description && (
                      <p className="mt-1 text-xs text-[#4B4856] leading-relaxed">
                        {a.description}
                      </p>
                    )}
                  </td>
                  <td
                    className={`py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap font-medium ${
                      a.financialImpact !== null && a.financialImpact < 0
                        ? 'text-[#BE123C]'
                        : 'text-[#0A0A0C]'
                    }`}
                  >
                    {formatSignedGBP(a.financialImpact, currencyScale)}
                  </td>
                  <td
                    className={`py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                      a.variancePct !== null && a.variancePct < 0
                        ? 'text-[#BE123C]'
                        : 'text-[#4B4856]'
                    }`}
                  >
                    {formatPct(a.variancePct, true)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-[#4B4856] whitespace-nowrap">
                    {a.status}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
