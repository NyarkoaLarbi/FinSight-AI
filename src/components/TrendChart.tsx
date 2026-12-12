import { useEffect, useMemo, useState } from 'react';
import { Pin, PinOff } from 'lucide-react';
import type { CurrencyScale, TrendPoint } from '../types/finance.ts';
import { formatGBP, formatPct } from '../utils/formatters.ts';

interface TrendChartProps {
  trends: TrendPoint[];
  currencyScale: CurrencyScale;
}

type CurveMode = 'silk' | 'linear';
type MetricMode = 'pnl' | 'margins';

interface SeriesConfig {
  key: 'revenue' | 'grossProfit' | 'operatingProfit' | 'grossMarginPct' | 'operatingMarginPct';
  label: string;
  color: string;
}

const PNL_SERIES: SeriesConfig[] = [
  { key: 'revenue', label: 'Revenue', color: '#6D28D9' },
  { key: 'grossProfit', label: 'Gross Profit', color: '#0A0A0C' },
  { key: 'operatingProfit', label: 'Operating Profit', color: '#8B5CF6' },
];

const MARGIN_SERIES: SeriesConfig[] = [
  { key: 'grossMarginPct', label: 'Gross Margin %', color: '#6D28D9' },
  { key: 'operatingMarginPct', label: 'Operating Margin %', color: '#0A0A0C' },
];

function buildLinearPath(points: Array<{ x: number; y: number } | null>): string {
  let d = '';
  let started = false;
  for (const pt of points) {
    if (!pt) {
      started = false;
      continue;
    }
    if (!started) {
      d += `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} `;
      started = true;
    } else {
      d += `L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} `;
    }
  }
  return d.trim();
}

function buildSilkPath(points: Array<{ x: number; y: number } | null>): string {
  // Split into contiguous non-null segments
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let current: Array<{ x: number; y: number }> = [];
  for (const pt of points) {
    if (pt) {
      current.push(pt);
    } else if (current.length > 0) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length > 0) segments.push(current);

  const parts: string[] = [];
  for (const seg of segments) {
    if (seg.length === 1) {
      parts.push(`M ${seg[0].x.toFixed(1)} ${seg[0].y.toFixed(1)}`);
      continue;
    }
    let d = `M ${seg[0].x.toFixed(1)} ${seg[0].y.toFixed(1)}`;
    for (let i = 0; i < seg.length - 1; i++) {
      const p0 = seg[Math.max(0, i - 1)];
      const p1 = seg[i];
      const p2 = seg[i + 1];
      const p3 = seg[Math.min(seg.length - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    parts.push(d);
  }
  return parts.join(' ');
}

function buildAreaPath(
  points: Array<{ x: number; y: number } | null>,
  curveMode: CurveMode,
  baselineY: number,
): string {
  const valid = points.filter((p): p is { x: number; y: number } => p !== null);
  if (valid.length < 2) return '';
  const line = curveMode === 'silk' ? buildSilkPath(valid) : buildLinearPath(valid);
  const first = valid[0];
  const last = valid[valid.length - 1];
  return `${line} L ${last.x.toFixed(1)} ${baselineY.toFixed(1)} L ${first.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;
}

export function TrendChart({ trends, currencyScale }: TrendChartProps) {
  const [curveMode, setCurveMode] = useState<CurveMode>('silk');
  const [metricMode, setMetricMode] = useState<MetricMode>('pnl');
  const [showSma, setShowSma] = useState(true);
  const [hiddenKeys, setHiddenKeys] = useState<Record<string, boolean>>({});
  const [activeIndex, setActiveIndex] = useState<number>(Math.max(0, trends.length - 1));
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

  useEffect(() => {
    setActiveIndex(Math.max(0, trends.length - 1));
    setPinnedIndex(null);
  }, [trends]);

  const seriesList = metricMode === 'pnl' ? PNL_SERIES : MARGIN_SERIES;
  const visibleSeries = useMemo(
    () => seriesList.filter((s) => !hiddenKeys[s.key]),
    [seriesList, hiddenKeys],
  );

  function toggleSeries(key: string) {
    setHiddenKeys((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const remaining = seriesList.filter((s) => !next[s.key]);
      if (remaining.length === 0) return prev; // keep at least one active
      return next;
    });
  }

  // 3-period Moving Average for the primary series (revenue or grossMarginPct)
  const primaryKey = metricMode === 'pnl' ? 'revenue' : 'grossMarginPct';
  const smaValues = useMemo<Array<number | null>>(() => {
    return trends.map((_, idx) => {
      if (idx < 2) return null;
      const windowVals = [trends[idx - 2][primaryKey], trends[idx - 1][primaryKey], trends[idx][primaryKey]];
      if (windowVals.some((v) => v === null || v === undefined || !Number.isFinite(v))) {
        return null;
      }
      const nums = windowVals as number[];
      return (nums[0] + nums[1] + nums[2]) / 3;
    });
  }, [trends, primaryKey]);

  const width = 880;
  const height = 310;
  const pad = { top: 44, right: 24, bottom: 42, left: 72 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { minVal, maxVal } = useMemo(() => {
    const vals: number[] = [];
    for (const pt of trends) {
      for (const s of visibleSeries) {
        const v = pt[s.key];
        if (v !== null && Number.isFinite(v)) vals.push(v);
      }
    }
    if (showSma) {
      for (const v of smaValues) {
        if (v !== null && Number.isFinite(v)) vals.push(v);
      }
    }
    if (vals.length === 0) return { minVal: 0, maxVal: 100 };
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    if (metricMode === 'pnl') {
      const floor = rawMin < 0 ? rawMin * 1.1 : 0;
      const ceil = rawMax <= 0 ? 100 : rawMax * 1.12;
      return { minVal: floor, maxVal: ceil };
    }
    const span = Math.max(4, rawMax - rawMin);
    return {
      minVal: Math.max(0, Math.floor(rawMin - span * 0.2)),
      maxVal: Math.min(100, Math.ceil(rawMax + span * 0.2)),
    };
  }, [trends, visibleSeries, showSma, smaValues, metricMode]);

  const xFor = (idx: number) => {
    if (trends.length <= 1) return pad.left + plotW / 2;
    return pad.left + (idx / (trends.length - 1)) * plotW;
  };

  const yFor = (val: number) => {
    const span = maxVal - minVal || 1;
    return pad.top + plotH - ((val - minVal) / span) * plotH;
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minVal + (maxVal - minVal) * t);

  const safeIdx = Math.min(Math.max(activeIndex, 0), Math.max(0, trends.length - 1));
  const activePoint = trends[safeIdx] || null;
  const prevPoint = safeIdx > 0 ? trends[safeIdx - 1] : null;
  const pinnedPoint = pinnedIndex !== null ? trends[pinnedIndex] || null : null;

  const formatMetric = (v: number | null) =>
    metricMode === 'pnl' ? formatGBP(v, currencyScale) : formatPct(v);

  const calcDeltaPct = (curr: number | null, base: number | null): number | null => {
    if (curr === null || base === null || base === 0) return null;
    if (metricMode === 'margins') {
      return Number((curr - base).toFixed(1)); // percentage points delta
    }
    return Number((((curr - base) / Math.abs(base)) * 100).toFixed(1));
  };

  return (
    <section className="border border-[#E5E2EE] bg-white">
      <div className="px-6 py-4 border-b border-[#E5E2EE] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-xl font-semibold text-[#0A0A0C]">
            Group Financial Trajectory
          </h3>
          <p className="text-xs text-[#716D7D] mt-0.5">
            Hover or use ←/→ keys to step periods · Click any period to pin comparison
          </p>
        </div>

        {/* Chart Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 bg-[#FAF9FC] border border-[#E5E2EE] rounded">
            <button
              type="button"
              onClick={() => setMetricMode('pnl')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap ${
                metricMode === 'pnl' ? 'bg-[#0A0A0C] text-white' : 'text-[#4B4856] hover:text-[#0A0A0C]'
              }`}
            >
              P&amp;L (£)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('margins')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap ${
                metricMode === 'margins'
                  ? 'bg-[#0A0A0C] text-white'
                  : 'text-[#4B4856] hover:text-[#0A0A0C]'
              }`}
            >
              Margins (%)
            </button>
          </div>

          <div className="flex items-center p-0.5 bg-[#FAF9FC] border border-[#E5E2EE] rounded">
            <button
              type="button"
              onClick={() => setCurveMode('silk')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap ${
                curveMode === 'silk' ? 'bg-[#6D28D9] text-white' : 'text-[#4B4856] hover:text-[#0A0A0C]'
              }`}
            >
              Silk Curve
            </button>
            <button
              type="button"
              onClick={() => setCurveMode('linear')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap ${
                curveMode === 'linear' ? 'bg-[#6D28D9] text-white' : 'text-[#4B4856] hover:text-[#0A0A0C]'
              }`}
            >
              Linear
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSma((s) => !s)}
            className={`px-3 py-1.5 text-xs font-mono border rounded cursor-pointer whitespace-nowrap transition-colors ${
              showSma
                ? 'bg-[#FAF9FC] border-[#6D28D9] text-[#6D28D9]'
                : 'bg-white border-[#E5E2EE] text-[#716D7D] hover:text-[#0A0A0C]'
            }`}
          >
            3P Moving Avg
          </button>
        </div>
      </div>

      {/* Interactive Series Legend */}
      <div className="px-6 py-2.5 border-b border-[#E5E2EE] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          {seriesList.map((s) => {
            const hidden = Boolean(hiddenKeys[s.key]);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggleSeries(s.key)}
                className={`inline-flex items-center gap-2 text-xs font-medium transition-opacity cursor-pointer whitespace-nowrap ${
                  hidden ? 'opacity-40 line-through' : 'opacity-100'
                }`}
              >
                <span
                  className="w-3 h-0.5 inline-block"
                  style={{ backgroundColor: s.color }}
                />
                <span className="text-[#0A0A0C]">{s.label}</span>
              </button>
            );
          })}
          {showSma && (
            <span className="inline-flex items-center gap-2 text-xs font-mono text-[#6D28D9] whitespace-nowrap">
              <span className="w-4 border-t border-dashed border-[#6D28D9] inline-block" />
              <span>3P SMA ({metricMode === 'pnl' ? 'Revenue' : 'Gross Margin'})</span>
            </span>
          )}
        </div>

        {pinnedIndex !== null && pinnedPoint && (
          <button
            type="button"
            onClick={() => setPinnedIndex(null)}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[#6D28D9] hover:text-[#4C1D95] cursor-pointer"
          >
            <PinOff className="w-3.5 h-3.5" />
            <span>Unpin {pinnedPoint.period}</span>
          </button>
        )}
      </div>

      {trends.length === 0 ? (
        <div className="py-16 text-center text-sm text-[#716D7D]">
          No trend periods match the active date filter.
        </div>
      ) : (
        <>
          {/* Interactive SVG Canvas */}
          <div
            tabIndex={0}
            aria-label="Group financial trajectory chart"
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(trends.length - 1, i + 1));
              } else if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setPinnedIndex((prev) => (prev === safeIdx ? null : safeIdx));
              }
            }}
            className="px-4 pt-3 pb-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#6D28D9]"
          >
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
              <defs>
                <linearGradient id="finsightSilkWash" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6D28D9" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#6D28D9" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines & Y-Axis Labels */}
              {yTicks.map((tickVal, idx) => {
                const y = yFor(tickVal);
                return (
                  <g key={idx}>
                    <line
                      x1={pad.left}
                      y1={y}
                      x2={width - pad.right}
                      y2={y}
                      stroke="#E5E2EE"
                      strokeWidth="1"
                    />
                    <text
                      x={pad.left - 10}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-[#716D7D] text-[10px] font-mono"
                    >
                      {metricMode === 'pnl'
                        ? formatGBP(tickVal, 'compact')
                        : `${tickVal.toFixed(0)}%`}
                    </text>
                  </g>
                );
              })}

              {/* Silk Area Wash under primary series */}
              {visibleSeries[0] &&
                curveMode === 'silk' && (
                  <path
                    d={buildAreaPath(
                      trends.map((pt, i) => {
                        const val = pt[visibleSeries[0].key];
                        return val !== null && Number.isFinite(val)
                          ? { x: xFor(i), y: yFor(val) }
                          : null;
                      }),
                      curveMode,
                      pad.top + plotH,
                    )}
                    fill="url(#finsightSilkWash)"
                  />
                )}

              {/* Series Paths */}
              {visibleSeries.map((series) => {
                const coords = trends.map((pt, i) => {
                  const val = pt[series.key];
                  return val !== null && Number.isFinite(val)
                    ? { x: xFor(i), y: yFor(val) }
                    : null;
                });
                const d =
                  curveMode === 'silk' ? buildSilkPath(coords) : buildLinearPath(coords);
                return (
                  <path
                    key={series.key}
                    d={d}
                    fill="none"
                    stroke={series.color}
                    strokeWidth={series.key === visibleSeries[0]?.key ? 2.4 : 1.7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}

              {/* 3P Moving Average Dashed Overlay */}
              {showSma && (
                <path
                  d={buildLinearPath(
                    smaValues.map((v, i) =>
                      v !== null && Number.isFinite(v) ? { x: xFor(i), y: yFor(v) } : null,
                    ),
                  )}
                  fill="none"
                  stroke="#6D28D9"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                  opacity="0.85"
                />
              )}

              {/* Pinned Vertical Line */}
              {pinnedIndex !== null && trends[pinnedIndex] && (
                <g>
                  <line
                    x1={xFor(pinnedIndex)}
                    y1={pad.top}
                    x2={xFor(pinnedIndex)}
                    y2={pad.top + plotH}
                    stroke="#0A0A0C"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                  <rect
                    x={Math.min(Math.max(xFor(pinnedIndex) - 38, pad.left), width - pad.right - 76)}
                    y={pad.top + plotH + 6}
                    width="76"
                    height="18"
                    rx="2"
                    fill="#0A0A0C"
                  />
                  <text
                    x={Math.min(Math.max(xFor(pinnedIndex), pad.left + 38), width - pad.right - 38)}
                    y={pad.top + plotH + 18}
                    textAnchor="middle"
                    className="fill-white text-[9px] font-mono"
                  >
                    PIN: {trends[pinnedIndex].period}
                  </text>
                </g>
              )}

              {/* Active Crosshair + Framed SVG Reference Placeholder Tag */}
              {activePoint && (
                <g>
                  <line
                    x1={xFor(safeIdx)}
                    y1={pad.top - 4}
                    x2={xFor(safeIdx)}
                    y2={pad.top + plotH}
                    stroke="#6D28D9"
                    strokeWidth="1"
                    strokeDasharray="4 3"
                  />
                  {/* Framed SVG reference placeholder tag above crosshair */}
                  {(() => {
                    const cx = xFor(safeIdx);
                    const boxW = 152;
                    const boxX = Math.min(Math.max(cx - boxW / 2, pad.left), width - pad.right - boxW);
                    const primaryVal = activePoint[visibleSeries[0]?.key || primaryKey];
                    return (
                      <g>
                        <rect
                          x={boxX}
                          y={8}
                          width={boxW}
                          height={24}
                          rx="3"
                          fill="#FFFFFF"
                          stroke="#E5E2EE"
                          strokeWidth="1"
                        />
                        <text
                          x={boxX + boxW / 2}
                          y={23}
                          textAnchor="middle"
                          className="fill-[#0A0A0C] text-[10px] font-mono"
                        >
                          {activePoint.period} · {formatMetric(primaryVal)}
                        </text>
                      </g>
                    );
                  })()}
                </g>
              )}

              {/* Data Nodes & X-axis labels */}
              {trends.map((pt, idx) => {
                const x = xFor(idx);
                const isActive = idx === safeIdx;
                const isPinned = idx === pinnedIndex;
                const showLabel =
                  trends.length <= 8 ||
                  idx === 0 ||
                  idx === trends.length - 1 ||
                  idx % Math.ceil(trends.length / 7) === 0;

                const sliceW = trends.length > 1 ? plotW / (trends.length - 1) : plotW;

                return (
                  <g key={pt.period}>
                    {visibleSeries.map((series) => {
                      const val = pt[series.key];
                      if (val === null || !Number.isFinite(val)) return null;
                      const y = yFor(val);
                      return (
                        <circle
                          key={series.key}
                          cx={x}
                          cy={y}
                          r={isActive || isPinned ? 4.5 : 2.5}
                          fill={isActive ? '#FFFFFF' : series.color}
                          stroke={series.color}
                          strokeWidth={isActive ? 2 : 0}
                        />
                      );
                    })}

                    {showLabel && (
                      <text
                        x={x}
                        y={height - 12}
                        textAnchor="middle"
                        className={`text-[10px] font-mono ${
                          isActive ? 'fill-[#6D28D9] font-medium' : 'fill-[#716D7D]'
                        }`}
                      >
                        {pt.period}
                      </text>
                    )}

                    {/* Invisible hit column for smooth hover & click-to-pin */}
                    <rect
                      x={x - sliceW / 2}
                      y={pad.top}
                      width={Math.max(16, sliceW)}
                      height={plotH}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => setPinnedIndex((prev) => (prev === idx ? null : idx))}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Active / Pinned Period Comparison Strip */}
          {activePoint && (
            <div className="px-6 py-3.5 border-t border-[#E5E2EE] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <span className="text-[11px] font-mono text-[#716D7D] block">
                    Active Period
                  </span>
                  <span className="text-sm font-mono font-semibold text-[#0A0A0C]">
                    {activePoint.period}
                  </span>
                </div>

                {visibleSeries.map((s) => {
                  const val = activePoint[s.key];
                  const basePoint = pinnedPoint && pinnedIndex !== safeIdx ? pinnedPoint : prevPoint;
                  const baseVal = basePoint ? basePoint[s.key] : null;
                  const delta = calcDeltaPct(val, baseVal);
                  return (
                    <div key={s.key}>
                      <span className="text-[11px] text-[#716D7D] block">{s.label}</span>
                      <div className="flex items-baseline gap-2 font-mono tabular-nums">
                        <span className="text-sm font-medium text-[#0A0A0C]">
                          {formatMetric(val)}
                        </span>
                        {delta !== null && (
                          <span
                            className={`text-xs ${
                              delta < 0 ? 'text-[#BE123C]' : 'text-[#4C1D95]'
                            }`}
                          >
                            {delta > 0 ? '+' : ''}
                            {delta.toFixed(1)}
                            {metricMode === 'margins' ? 'pp' : '%'}
                            {pinnedPoint && pinnedIndex !== safeIdx
                              ? ` vs ${pinnedPoint.period}`
                              : ' MoM'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setPinnedIndex((prev) => (prev === safeIdx ? null : safeIdx))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E5E2EE] hover:border-[#6D28D9] text-[#0A0A0C] rounded cursor-pointer whitespace-nowrap"
              >
                <Pin className="w-3.5 h-3.5 text-[#6D28D9]" />
                <span>{pinnedIndex === safeIdx ? 'Pinned' : `Pin ${activePoint.period}`}</span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
