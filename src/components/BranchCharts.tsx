import { useMemo, useState } from 'react';
import type { BranchRecord, CurrencyScale } from '../types/finance.ts';
import { formatGBP, formatPct, formatSignedGBP } from '../utils/formatters.ts';

interface BranchChartsProps {
  branches: BranchRecord[];
  selectedBranch: string;
  currencyScale: CurrencyScale;
  onSelectBranch: (branchName: string) => void;
  onOpenDossier: (branch: BranchRecord) => void;
}

type ChartMode = 'revVsBudget' | 'profitSplit' | 'efficiencyQuadrant';

export function BranchCharts({
  branches,
  selectedBranch,
  currencyScale,
  onSelectBranch,
  onOpenDossier,
}: BranchChartsProps) {
  const [mode, setMode] = useState<ChartMode>('efficiencyQuadrant');
  const [hoveredBranchId, setHoveredBranchId] = useState<string | null>(null);

  const visibleBranches = useMemo(() => {
    if (selectedBranch === 'ALL') return branches;
    const match = branches.filter((b) => b.name === selectedBranch);
    return match.length > 0 ? match : branches;
  }, [branches, selectedBranch]);

  const hoveredBranch =
    branches.find((b) => b.id === hoveredBranchId) || visibleBranches[0] || null;

  // Efficiency Quadrant stats (always computed over full branches for accurate group avg benchmark)
  const avgOpMargin = useMemo(() => {
    const vals = branches
      .map((b) => b.operatingMarginPct)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    if (vals.length === 0) return 15;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }, [branches]);

  return (
    <section className="border border-[#E5E2EE] bg-white flex flex-col">
      <div className="px-6 py-4 border-b border-[#E5E2EE] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#0A0A0C]">
            Branch Capital &amp; Margin Comparison
          </h3>
          <p className="text-xs text-[#716D7D] mt-0.5">
            Click any branch mark to filter · Double-click or open ledger for full dossier
          </p>
        </div>

        <div className="flex items-center p-0.5 bg-[#FAF9FC] border border-[#E5E2EE] rounded">
          <button
            type="button"
            onClick={() => setMode('revVsBudget')}
            className={`px-2.5 py-1 text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap ${
              mode === 'revVsBudget'
                ? 'bg-[#0A0A0C] text-white'
                : 'text-[#4B4856] hover:text-[#0A0A0C]'
            }`}
          >
            Revenue vs Budget
          </button>
          <button
            type="button"
            onClick={() => setMode('profitSplit')}
            className={`px-2.5 py-1 text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap ${
              mode === 'profitSplit'
                ? 'bg-[#0A0A0C] text-white'
                : 'text-[#4B4856] hover:text-[#0A0A0C]'
            }`}
          >
            Profit Split
          </button>
          <button
            type="button"
            onClick={() => setMode('efficiencyQuadrant')}
            className={`px-2.5 py-1 text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap ${
              mode === 'efficiencyQuadrant'
                ? 'bg-[#6D28D9] text-white'
                : 'text-[#4B4856] hover:text-[#0A0A0C]'
            }`}
          >
            Efficiency Quadrant
          </button>
        </div>
      </div>

      {/* Explicit Indicator Legend Strip */}
      <div className="px-6 py-2 border-b border-[#E5E2EE] bg-[#FAF9FC] flex flex-wrap items-center gap-4 text-[11px] text-[#4B4856]">
        {mode === 'efficiencyQuadrant' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#6D28D9]/15 border border-[#6D28D9]/40 inline-block" />
              <span>Optimal Zone (≤100% Budget &amp; ≥Avg Margin)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t border-dashed border-[#0A0A0C] inline-block" />
              <span>100% Budget Cap</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#6D28D9] inline-block" />
              <span>Within Cap</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#BE123C] inline-block" />
              <span>Over Budget Cap</span>
            </span>
          </>
        ) : mode === 'revVsBudget' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#6D28D9] inline-block" />
              <span>Actual Revenue</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#D4CFE3] inline-block" />
              <span>Approved Budget</span>
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#E5E2EE] inline-block" />
              <span>Gross Profit</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#0A0A0C] inline-block" />
              <span>Operating Profit</span>
            </span>
          </>
        )}
      </div>

      <div className="px-4 pt-3 pb-2 flex-1">
        {branches.length === 0 ? (
          <div className="py-16 text-center text-sm text-[#716D7D]">No branch records available.</div>
        ) : mode === 'efficiencyQuadrant' ? (
          <EfficiencyQuadrantSvg
            branches={branches}
            selectedBranch={selectedBranch}
            avgOpMargin={avgOpMargin}
            onHover={setHoveredBranchId}
            onSelectBranch={(name) =>
              onSelectBranch(selectedBranch === name ? 'ALL' : name)
            }
          />
        ) : (
          <BarComparisonSvg
            branches={visibleBranches}
            mode={mode}
            onHover={setHoveredBranchId}
            onOpenDossier={onOpenDossier}
          />
        )}
      </div>

      {/* Hover / Active Branch Readout */}
      {hoveredBranch && (
        <div className="px-6 py-3 border-t border-[#E5E2EE] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
          <button
            type="button"
            onClick={() => onOpenDossier(hoveredBranch)}
            className="font-sans font-semibold text-[#0A0A0C] hover:text-[#6D28D9] underline decoration-[#E5E2EE] underline-offset-4 cursor-pointer"
          >
            {hoveredBranch.name}
          </button>
          <div className="flex flex-wrap items-center gap-3 text-[#4B4856]">
            <span>Rev: {formatGBP(hoveredBranch.revenue, currencyScale)}</span>
            <span>·</span>
            <span>Util: {formatPct(hoveredBranch.budgetUtilisationPct)}</span>
            <span>·</span>
            <span>Op Margin: {formatPct(hoveredBranch.operatingMarginPct)}</span>
            <span>·</span>
            <span
              className={
                hoveredBranch.varianceToBudget !== null && hoveredBranch.varianceToBudget < 0
                  ? 'text-[#BE123C]'
                  : 'text-[#0A0A0C]'
              }
            >
              Var: {formatSignedGBP(hoveredBranch.varianceToBudget, currencyScale)}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

function EfficiencyQuadrantSvg({
  branches,
  selectedBranch,
  avgOpMargin,
  onHover,
  onSelectBranch,
}: {
  branches: BranchRecord[];
  selectedBranch: string;
  avgOpMargin: number;
  onHover: (id: string) => void;
  onSelectBranch: (name: string) => void;
}) {
  const width = 540;
  const height = 270;
  const pad = { top: 28, right: 24, bottom: 38, left: 54 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const utils = branches
    .map((b) => b.budgetUtilisationPct)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const margins = branches
    .map((b) => b.operatingMarginPct)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const minX = Math.min(80, ...(utils.length ? utils.map((u) => Math.floor(u - 5)) : [80]));
  const maxX = Math.max(112, ...(utils.length ? utils.map((u) => Math.ceil(u + 5)) : [115]));
  const minY = Math.min(5, ...(margins.length ? margins.map((m) => Math.floor(m - 3)) : [5]));
  const maxY = Math.max(24, ...(margins.length ? margins.map((m) => Math.ceil(m + 3)) : [24]));

  const xFor = (u: number) => pad.left + ((u - minX) / (maxX - minX || 1)) * plotW;
  const yFor = (m: number) => pad.top + plotH - ((m - minY) / (maxY - minY || 1)) * plotH;

  const capX = xFor(100);
  const avgY = yFor(avgOpMargin);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
      {/* Shaded Optimal Zone (<= 100% Budget Utilisation AND >= Avg Margin) */}
      <rect
        x={pad.left}
        y={pad.top}
        width={Math.max(0, capX - pad.left)}
        height={Math.max(0, avgY - pad.top)}
        fill="#6D28D9"
        fillOpacity="0.06"
      />
      <text
        x={pad.left + 8}
        y={pad.top + 14}
        className="fill-[#6D28D9] text-[9.5px] font-mono font-medium"
      >
        OPTIMAL ZONE
      </text>

      {/* Axes */}
      <line x1={pad.left} y1={pad.top + plotH} x2={width - pad.right} y2={pad.top + plotH} stroke="#E5E2EE" />
      <line x1={pad.left} y1={pad.top} x2={pad.left} y2={pad.top + plotH} stroke="#E5E2EE" />

      {/* 100% Budget Cap Vertical Reference Line + Framed SVG Placeholder Tag */}
      <line x1={capX} y1={pad.top} x2={capX} y2={pad.top + plotH} stroke="#0A0A0C" strokeDasharray="4 3" />
      <rect
        x={Math.min(capX - 54, width - pad.right - 110)}
        y={6}
        width="108"
        height="18"
        rx="2"
        fill="#FFFFFF"
        stroke="#E5E2EE"
      />
      <text
        x={Math.min(capX, width - pad.right - 56)}
        y={18}
        textAnchor="middle"
        className="fill-[#0A0A0C] text-[9px] font-mono"
      >
        Cap: 100% Budget
      </text>

      {/* Avg Margin Horizontal Reference Line + Framed SVG Placeholder Tag */}
      <line x1={pad.left} y1={avgY} x2={width - pad.right} y2={avgY} stroke="#6D28D9" strokeDasharray="4 3" />
      <rect
        x={width - pad.right - 92}
        y={avgY - 21}
        width="90"
        height="17"
        rx="2"
        fill="#FFFFFF"
        stroke="#E5E2EE"
      />
      <text
        x={width - pad.right - 47}
        y={avgY - 9}
        textAnchor="middle"
        className="fill-[#6D28D9] text-[9px] font-mono"
      >
        Avg Margin {avgOpMargin.toFixed(1)}%
      </text>

      {/* Axis labels */}
      <text x={pad.left + plotW / 2} y={height - 8} textAnchor="middle" className="fill-[#716D7D] text-[10px] font-mono">
        Budget Utilisation (%)
      </text>
      <text
        x={14}
        y={pad.top + plotH / 2}
        textAnchor="middle"
        transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
        className="fill-[#716D7D] text-[10px] font-mono"
      >
        Operating Margin (%)
      </text>

      {/* Branch Dots */}
      {branches.map((b) => {
        if (b.budgetUtilisationPct === null || b.operatingMarginPct === null) return null;
        const cx = xFor(b.budgetUtilisationPct);
        const cy = yFor(b.operatingMarginPct);
        const overCap = b.budgetUtilisationPct > 100;
        const isSelected = selectedBranch === b.name;
        const dimmed = selectedBranch !== 'ALL' && !isSelected;
        const shortName = b.name.split(' ')[0];

        return (
          <g
            key={b.id}
            onMouseEnter={() => onHover(b.id)}
            onClick={() => onSelectBranch(b.name)}
            className="cursor-pointer"
            opacity={dimmed ? 0.3 : 1}
          >
            <circle
              cx={cx}
              cy={cy}
              r={isSelected ? 7.5 : 5.5}
              fill={overCap ? '#BE123C' : '#6D28D9'}
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
            <text
              x={cx + 8}
              y={cy + 3}
              className="fill-[#0A0A0C] text-[9.5px] font-medium"
            >
              {shortName}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function BarComparisonSvg({
  branches,
  mode,
  onHover,
  onOpenDossier,
}: {
  branches: BranchRecord[];
  mode: 'revVsBudget' | 'profitSplit';
  onHover: (id: string) => void;
  onOpenDossier: (b: BranchRecord) => void;
}) {
  const width = 540;
  const height = 270;
  const pad = { top: 20, right: 24, bottom: 24, left: 132 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const list = branches.slice(0, 7);
  const maxVal = useMemo(() => {
    const vals = list.flatMap((b) =>
      mode === 'revVsBudget'
        ? [b.revenue ?? 0, b.budget ?? 0]
        : [b.grossProfit ?? 0, b.operatingProfit ?? 0],
    );
    return Math.max(100, ...vals) * 1.1;
  }, [list, mode]);

  const rowH = plotH / Math.max(1, list.length);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
      {[0, 0.5, 1].map((t, i) => {
        const x = pad.left + plotW * t;
        const val = maxVal * t;
        return (
          <g key={i}>
            <line x1={x} y1={pad.top} x2={x} y2={pad.top + plotH} stroke="#F1EFF7" />
            <text x={x} y={height - 6} textAnchor="middle" className="fill-[#716D7D] text-[9.5px] font-mono">
              {formatGBP(val, 'compact')}
            </text>
          </g>
        );
      })}

      {list.map((b, idx) => {
        const yCenter = pad.top + rowH * idx + rowH / 2;
        const primary = mode === 'revVsBudget' ? b.revenue : b.grossProfit;
        const secondary = mode === 'revVsBudget' ? b.budget : b.operatingProfit;

        const w1 = primary !== null ? Math.max(2, (Math.max(0, primary) / maxVal) * plotW) : 0;
        const w2 = secondary !== null ? Math.max(2, (Math.max(0, secondary) / maxVal) * plotW) : 0;

        return (
          <g
            key={b.id}
            onMouseEnter={() => onHover(b.id)}
            onClick={() => onOpenDossier(b)}
            className="cursor-pointer"
          >
            <text
              x={pad.left - 10}
              y={yCenter + 3}
              textAnchor="end"
              className="fill-[#0A0A0C] text-[10.5px] font-medium"
            >
              {b.name.length > 18 ? `${b.name.slice(0, 17)}…` : b.name}
            </text>

            {mode === 'revVsBudget' ? (
              <>
                <rect x={pad.left} y={yCenter - 9} width={w1} height={8} fill="#6D28D9" />
                <rect x={pad.left} y={yCenter + 1} width={w2} height={7} fill="#D4CFE3" />
              </>
            ) : (
              <>
                <rect x={pad.left} y={yCenter - 9} width={w1} height={8} fill="#E5E2EE" />
                <rect
                  x={pad.left}
                  y={yCenter + 1}
                  width={w2}
                  height={8}
                  fill={b.operatingProfit !== null && b.operatingProfit < 0 ? '#BE123C' : '#0A0A0C'}
                />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
