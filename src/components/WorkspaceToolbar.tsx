import { RotateCcw } from 'lucide-react';
import type { BranchRecord, CurrencyScale, DatePreset } from '../types/finance.ts';

interface WorkspaceToolbarProps {
  datePreset: DatePreset;
  onDatePresetChange: (preset: DatePreset) => void;
  customFrom: string;
  customTo: string;
  onCustomFromChange: (val: string) => void;
  onCustomToChange: (val: string) => void;
  filteredPeriodCount: number;
  totalPeriodCount: number;
  branches: BranchRecord[];
  selectedBranch: string;
  onSelectedBranchChange: (branch: string) => void;
  currencyScale: CurrencyScale;
  onCurrencyScaleChange: (scale: CurrencyScale) => void;
  onResetFilters: () => void;
}

const PRESETS: Array<{ id: DatePreset; label: string }> = [
  { id: 'all', label: 'All' },
  { id: '3m', label: '3M' },
  { id: '6m', label: '6M' },
  { id: '12m', label: '12M' },
  { id: 'ytd', label: 'YTD' },
];

export function WorkspaceToolbar({
  datePreset,
  onDatePresetChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
  filteredPeriodCount,
  totalPeriodCount,
  branches,
  selectedBranch,
  onSelectedBranchChange,
  currencyScale,
  onCurrencyScaleChange,
  onResetFilters,
}: WorkspaceToolbarProps) {
  const isModified =
    datePreset !== 'all' || customFrom !== '' || customTo !== '' || selectedBranch !== 'ALL';

  return (
    <div className="bg-[#FAF9FC] border-b border-[#E5E2EE] px-6 py-3">
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4">
        {/* Left: Date Range Presets + Custom From/To + Live Counter */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-0.5 p-0.5 bg-white border border-[#E5E2EE] rounded">
            {PRESETS.map((p) => {
              const active = datePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onDatePresetChange(p.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0A0A0C] text-white'
                      : 'text-[#4B4856] hover:text-[#0A0A0C]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Custom From / To Inputs */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#E5E2EE] rounded text-xs">
              <span className="text-[#716D7D] font-medium">From</span>
              <input
                type="date"
                aria-label="Filter from date"
                value={customFrom}
                onChange={(e) => onCustomFromChange(e.target.value)}
                className="font-mono text-xs text-[#0A0A0C] bg-transparent focus:outline-none"
              />
            </label>

            <label className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#E5E2EE] rounded text-xs">
              <span className="text-[#716D7D] font-medium">To</span>
              <input
                type="date"
                aria-label="Filter to date"
                value={customTo}
                onChange={(e) => onCustomToChange(e.target.value)}
                className="font-mono text-xs text-[#0A0A0C] bg-transparent focus:outline-none"
              />
            </label>
          </div>

          <span className="text-xs font-mono text-[#716D7D] tabular-nums whitespace-nowrap">
            {filteredPeriodCount}/{totalPeriodCount} periods
          </span>

          {isModified && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#6D28D9] hover:text-[#4C1D95] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Right: Branch Filter + Currency Scale Toggle */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 px-2.5 py-1 bg-white border border-[#E5E2EE] rounded text-xs">
            <span className="text-[#716D7D] font-medium whitespace-nowrap">Branch</span>
            <select
              aria-label="Filter by branch"
              value={selectedBranch}
              onChange={(e) => onSelectedBranchChange(e.target.value)}
              className="text-xs font-medium text-[#0A0A0C] bg-transparent focus:outline-none cursor-pointer max-w-[190px]"
            >
              <option value="ALL">All Group Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>

          <div
            className="flex items-center gap-0.5 p-0.5 bg-white border border-[#E5E2EE] rounded"
            role="group"
            aria-label="Currency scale"
          >
            <button
              type="button"
              onClick={() => onCurrencyScaleChange('exact')}
              className={`px-2.5 py-1 text-xs font-mono font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                currencyScale === 'exact'
                  ? 'bg-[#6D28D9] text-white'
                  : 'text-[#4B4856] hover:text-[#0A0A0C]'
              }`}
            >
              Exact £
            </button>
            <button
              type="button"
              onClick={() => onCurrencyScaleChange('compact')}
              className={`px-2.5 py-1 text-xs font-mono font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                currencyScale === 'compact'
                  ? 'bg-[#6D28D9] text-white'
                  : 'text-[#4B4856] hover:text-[#0A0A0C]'
              }`}
            >
              Compact
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
