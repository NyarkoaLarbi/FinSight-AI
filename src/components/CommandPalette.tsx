import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { BranchRecord, CurrencyScale, DatePreset, WorkspacePage } from '../types/finance.ts';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  branches: BranchRecord[];
  onNavigate: (page: WorkspacePage) => void;
  onSelectBranchFilter: (branchName: string) => void;
  onOpenBranchDossier: (branch: BranchRecord) => void;
  onSelectDatePreset: (preset: DatePreset) => void;
  onToggleCurrencyScale: (scale: CurrencyScale) => void;
  onOpenConnectionModal: () => void;
  onRefresh: () => void;
}

export function CommandPalette({
  open,
  onClose,
  branches,
  onNavigate,
  onSelectBranchFilter,
  onOpenBranchDossier,
  onSelectDatePreset,
  onToggleCurrencyScale,
  onOpenConnectionModal,
  onRefresh,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: 'nav-overview',
        group: 'Navigation',
        label: 'Go to Group Overview',
        hint: 'Page',
        action: () => onNavigate('overview'),
      },
      {
        id: 'nav-branches',
        group: 'Navigation',
        label: 'Go to Branch Performance',
        hint: 'Page',
        action: () => onNavigate('branches'),
      },
      {
        id: 'nav-anomalies',
        group: 'Navigation',
        label: 'Go to Anomaly Centre',
        hint: 'Page',
        action: () => onNavigate('anomalies'),
      },
      {
        id: 'nav-analyst',
        group: 'Navigation',
        label: 'Go to AI Analyst',
        hint: 'Page',
        action: () => onNavigate('analyst'),
      },
      {
        id: 'date-all',
        group: 'Date Window',
        label: 'Date Range: All Periods',
        hint: 'Filter',
        action: () => onSelectDatePreset('all'),
      },
      {
        id: 'date-3m',
        group: 'Date Window',
        label: 'Date Range: Last 3 Months (3M)',
        hint: 'Filter',
        action: () => onSelectDatePreset('3m'),
      },
      {
        id: 'date-6m',
        group: 'Date Window',
        label: 'Date Range: Last 6 Months (6M)',
        hint: 'Filter',
        action: () => onSelectDatePreset('6m'),
      },
      {
        id: 'date-12m',
        group: 'Date Window',
        label: 'Date Range: Last 12 Months (12M)',
        hint: 'Filter',
        action: () => onSelectDatePreset('12m'),
      },
      {
        id: 'date-ytd',
        group: 'Date Window',
        label: 'Date Range: Year to Date (YTD)',
        hint: 'Filter',
        action: () => onSelectDatePreset('ytd'),
      },
      {
        id: 'scale-exact',
        group: 'Currency Format',
        label: 'Switch Currency Format to Exact £',
        hint: 'Display',
        action: () => onToggleCurrencyScale('exact'),
      },
      {
        id: 'scale-compact',
        group: 'Currency Format',
        label: 'Switch Currency Format to Compact (£K / £M)',
        hint: 'Display',
        action: () => onToggleCurrencyScale('compact'),
      },
      {
        id: 'branch-all',
        group: 'Branch Scope',
        label: 'Scope to All Group Branches',
        hint: 'Filter',
        action: () => onSelectBranchFilter('ALL'),
      },
      {
        id: 'action-refresh',
        group: 'Workspace',
        label: 'Refresh Financial Feed',
        hint: 'Action',
        action: onRefresh,
      },
      {
        id: 'action-setup',
        group: 'Workspace',
        label: 'Open Connection & Setup Status',
        hint: 'Settings',
        action: onOpenConnectionModal,
      },
    ];

    for (const branch of branches) {
      base.push({
        id: `filter-branch-${branch.id}`,
        group: 'Branch Scope',
        label: `Filter Workspace by ${branch.name}`,
        hint: branch.region,
        action: () => onSelectBranchFilter(branch.name),
      });
      base.push({
        id: `dossier-branch-${branch.id}`,
        group: 'Branch Dossier',
        label: `Inspect Dossier: ${branch.name}`,
        hint: 'Drawer',
        action: () => onOpenBranchDossier(branch),
      });
    }

    return base;
  }, [
    branches,
    onNavigate,
    onOpenBranchDossier,
    onOpenConnectionModal,
    onRefresh,
    onSelectBranchFilter,
    onSelectDatePreset,
    onToggleCurrencyScale,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A0A0C]/45 flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-xl bg-white border border-[#E5E2EE] rounded-lg overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#E5E2EE]">
          <Search className="w-4 h-4 text-[#716D7D] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) =>
                  filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0,
                );
              } else if (e.key === 'Enter' && filtered[activeIndex]) {
                e.preventDefault();
                filtered[activeIndex].action();
                onClose();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Jump to page, branch, date window, or currency format..."
            className="w-full text-sm text-[#0A0A0C] placeholder:text-[#9C97AD] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 text-[#716D7D] hover:text-[#0A0A0C] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[#F2F0F7]">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[#716D7D]">
              No matching commands found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer ${
                    active ? 'bg-[#FAF9FC]' : 'bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono text-[#6D28D9] mr-2.5">{item.group}</span>
                    <span className="text-sm text-[#0A0A0C] truncate">{item.label}</span>
                  </div>
                  <span className="text-xs font-mono text-[#716D7D] shrink-0">{item.hint}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-[#FAF9FC] border-t border-[#E5E2EE] flex items-center justify-between text-[11px] font-mono text-[#716D7D]">
          <span>↑↓ Navigate · Enter Select · Esc Close</span>
          <span>⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
