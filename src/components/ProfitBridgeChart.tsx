import { useMemo, useState } from 'react';
import type { BranchRecord, CurrencyScale } from '../types/finance.ts';
import type { DateWindowTotals } from '../utils/periodFilter.ts';
import { formatGBP, formatPct } from '../utils/formatters.ts';

interface ProfitBridgeChartProps {
  windowTotals: DateWindowTotals;
  snapshotSummary: {
    revenue: number | null;
    cogs: number | null;
    grossProfit: number | null;
    opex: number | null;
    operatingProfit: number | null;
  };
  focusedBranch: BranchRecord | null;
  currencyScale: CurrencyScale;
}

type BridgeMode = 'window' | 'snapshot';

interface BridgeStep {
  id: string;
  label: string;
  amount: number | null;
  start: number;
  end: number;
  kind: 'positive' | 'deduction' | 'net';
}

export function ProfitBridgeChart({
  windowTotals,
  snapshotSummary,
  focusedBranch,
  currencyScale,
}: ProfitBridgeChartProps) {
  const [mode, setMode] = useState<BridgeMode>('window');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const source = useMemo(() => {
    if (mode === 'snapshot') {
      if (focusedBranch) {
        return {
          title: focusedBranch.name,
          revenue: focusedBranch.revenue,
          cogs: focusedBranch.cogs,
          grossProfit: focusedBranch.grossProfit,
          opex: focusedBranch.opex,
          operatingProfit: focusedBranch.operatingProfit,
        };
      }
      return {
        title: 'Group Snapshot',
        ...snapshotSummary,
      };
    }
    return {
      title: 'Active Date Window',
      revenue: windowTotals.revenue,
      cogs: windowTotals.cogs,
      grossProfit: windowTotals.grossProfit,
      opex: windowTotals.opex,
      operatingProfit: windowTotals.operatingProfit,
    };
  }, [mode, focusedBranch, snapshotSummary, windowTotals]);

  const steps = useMemo<BridgeStep[]>(() => {
    const rev = source.revenue ?? 0;
    const cogs = source.cogs ?? 0;
    const gp = source.grossProfit ?? (source.revenue !== null && source.cogs !== null ? rev - cogs : 0);
    const opex = source.opex ?? 0;
    const op =
      source.operatingProfit ??
      (source.grossProfit !== null && source.opex !== null ? gp - opex : 0);

    return [
      {
        id: 'revenue',
        label: 'Revenue',
        amount: source.revenue,
        start: 0,
        end: rev,
        kind: 'positive',
      },
      {
        id: 'cogs',
        label: '−COGS',
        amount: source.cogs !== null ? -Math.abs(source.cogs) : null,
        start: gp,
        end: rev,
        kind: 'deduction',
      },
      {
        id: 'grossProfit',
        label: 'Gross Profit',
        amount: source.grossProfit,
        start: 0,
        end: gp,
        kind: 'positive',
      },
      {
        id: 'opex',
        label: '−OPEX',
        amount: source.opex !== null ? -Math.abs(source.opex) : null,
        start: op,
        end: gp,
        kind: 'deduction',
      },
      {
        id: 'operatingProfit',
        label: 'Op. Profit',
        amount: source.operatingProfit,
        start: Math.min(0, op),
        end: Math.max(0, op),
        kind: 'net',
      },
    ];
  }, [source]);

  const width = 540;
  const height = 270;
  const pad = { top: 28, right: 16, bottom: 38, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { minVal, maxVal } = useMemo(() => {
    const coords = steps.flatMap((s) => [s.start, s.end, 0]);
    const lo = Math.min(...coords);
    const hi = Math.max(...coords, 100);
    return { minVal: lo < 0 ? lo * 1.15 : 0, maxVal: hi * 1.1 };
  }, [steps]);

  const yFor = (val: number) => {
    const span = maxVal - minVal || 1;
    return pad.top + plotH - ((val - minVal) / span) * plotH;
  };

  const zeroY = yFor(0);
  const colW = plotW / steps.length;
  const barW = Math.min(54, colW * 0.56);

  const hoveredStep = steps.find((s) => s.id === hoveredId) || steps[steps.length - 1];
  const pctOfRev =
    hoveredStep.amount !== null && source.revenue !== null && source.revenue !== 0
      ? (Math.abs(hoveredStep.amount) / source.revenue) * 100
      : null;

  return (
    <section className="border border-[#E5E2EE] bg-white flex flex-col">
      <div className="px-6 py-4 border-b border-[#E5E2EE] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#0A0A0C]">
            P&amp;L Waterfall Bridge
          </h3>
          <p className="text-xs text-[#716D7D] mt-0.5">{source.title}</p>
        </div>

        <div className="flex items-center p-0.5 bg-[#FAF9FC] border border-[#E5E2EE] rounded">
          <button
            type="button"
            onClick={() => setMode('window')}
            className={`px-2.5 py-1 text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap ${
              mode === 'window' ? 'bg-[#0A0A0C] text-white' : 'text-[#4B4856] hover:text-[#0A0A0C]'
            }`}
          >
            Date Window
          </button>
          <button
            type="button"
            onClick={() => setMode('snapshot')}
            className={`px-2.5 py-1 text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap ${
              mode === 'snapshot' ? 'bg-[#0A0A0C] text-white' : 'text-[#4B4856] hover:text-[#0A0A0C]'
            }`}
          >
            {focusedBranch ? 'Focused Branch' : 'Group Snapshot'}
          </button>
        </div>
      </div>

      {/* Indicator Legend Strip */}
      <div className="px-6 py-2 border-b border-[#E5E2EE] bg-[#FAF9FC] flex flex-wrap items-center gap-4 text-[11px] text-[#4B4856]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[#6D28D9] inline-block" />
          <span>Revenue / Gross Profit</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[#BE123C] inline-block" />
          <span>Cost Deduction (−COGS / −OPEX)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[#0A0A0C] inline-block" />
          <span>Operating Profit</span>
        </span>
      </div>

      <div className="px-4 pt-3 pb-2 flex-1">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
          {/* Baseline */}
          <line x1={pad.left} y1={zeroY} x2={width - pad.right} y2={zeroY} stroke="#E5E2EE" strokeWidth="1" />

          {[0, 0.5, 1].map((t, i) => {
            const val = minVal + (maxVal - minVal) * t;
            const y = yFor(val);
            return (
              <g key={i}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
                  y2={y}
                  stroke="#F1EFF7"
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-[#716D7D] text-[10px] font-mono"
                >
                  {formatGBP(val, 'compact')}
                </text>
              </g>
            );
          })}

          {steps.map((step, idx) => {
            const cx = pad.left + colW * idx + colW / 2;
            const x = cx - barW / 2;
            const yTop = yFor(Math.max(step.start, step.end));
            const yBot = yFor(Math.min(step.start, step.end));
            const barH = Math.max(2, yBot - yTop);

            const fill =
              step.kind === 'deduction'
                ? '#BE123C'
                : step.kind === 'net'
                  ? step.amount !== null && step.amount < 0
                    ? '#BE123C'
                    : '#0A0A0C'
                  : '#6D28D9';

            const nextStep = steps[idx + 1];
            const connectorY =
              step.kind === 'deduction' ? yFor(step.start) : yFor(step.end);

            return (
              <g
                key={step.id}
                onMouseEnter={() => setHoveredId(step.id)}
                className="cursor-pointer"
              >
                {nextStep && (
                  <line
                    x1={x + barW}
                    y1={connectorY}
                    x2={pad.left + colW * (idx + 1) + colW / 2 - barW / 2}
                    y2={connectorY}
                    stroke="#C4BFD4"
                    strokeDasharray="3 2"
                    strokeWidth="1"
                  />
                )}

                <rect
                  x={x}
                  y={yTop}
                  width={barW}
                  height={barH}
                  fill={fill}
                  opacity={hoveredStep.id === step.id ? 1 : 0.88}
                />

                <text
                  x={cx}
                  y={yTop - 6}
                  textAnchor="middle"
                  className="fill-[#0A0A0C] text-[9.5px] font-mono"
                >
                  {step.amount !== null ? formatGBP(step.amount, 'compact') : 'N/A'}
                </text>

                <text
                  x={cx}
                  y={height - 14}
                  textAnchor="middle"
                  className={`text-[10px] font-medium ${
                    hoveredStep.id === step.id ? 'fill-[#6D28D9]' : 'fill-[#4B4856]'
                  }`}
                >
                  {step.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Hover % of Revenue Readout */}
      <div className="px-6 py-3 border-t border-[#E5E2EE] bg-[#FAF9FC] flex items-center justify-between text-xs font-mono tabular-nums">
        <span className="text-[#4B4856]">{hoveredStep.label}</span>
        <div className="flex items-center gap-3 text-[#0A0A0C]">
          <span>{formatGBP(hoveredStep.amount, currencyScale)}</span>
          <span className="text-[#716D7D]">·</span>
          <span className="text-[#6D28D9]">
            {pctOfRev !== null ? `${formatPct(pctOfRev)} of Revenue` : 'N/A'}
          </span>
        </div>
      </div>
    </section>
  );
}
