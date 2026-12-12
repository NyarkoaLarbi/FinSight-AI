import type { AnomalyRecord, DatePreset, TrendPoint } from '../types/finance.ts';

export interface ParsedPeriodRange {
  startMs: number;
  endMs: number;
  startIso: string;
  endIso: string;
}

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function toIsoDateUTC(year: number, monthIndex: number, day: number): string {
  const d = new Date(Date.UTC(year, monthIndex, day));
  return d.toISOString().slice(0, 10);
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function parsePeriodLabel(label: string): ParsedPeriodRange | null {
  const raw = label.trim();
  if (!raw) return null;

  // 1. YYYY-MM-DD (or ISO datetime)
  const isoDayMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (isoDayMatch) {
    const y = Number(isoDayMatch[1]);
    const m = Number(isoDayMatch[2]) - 1;
    const d = Number(isoDayMatch[3]);
    const startMs = Date.UTC(y, m, d, 0, 0, 0, 0);
    const endMs = Date.UTC(y, m, d, 23, 59, 59, 999);
    const iso = toIsoDateUTC(y, m, d);
    return { startMs, endMs, startIso: iso, endIso: iso };
  }

  // 2. YYYY-MM
  const ymMatch = raw.match(/^(\d{4})[-/](\d{1,2})$/);
  if (ymMatch) {
    const y = Number(ymMatch[1]);
    const m = Number(ymMatch[2]) - 1;
    if (m >= 0 && m <= 11) {
      const last = daysInMonth(y, m);
      return {
        startMs: Date.UTC(y, m, 1, 0, 0, 0, 0),
        endMs: Date.UTC(y, m, last, 23, 59, 59, 999),
        startIso: toIsoDateUTC(y, m, 1),
        endIso: toIsoDateUTC(y, m, last),
      };
    }
  }

  // 3. Q1 2026 or 2026 Q1 or 2026-Q1
  const qMatchA = raw.match(/^Q([1-4])\s*[-/]?\s*(\d{4})$/i);
  const qMatchB = raw.match(/^(\d{4})\s*[-/]?\s*Q([1-4])$/i);
  if (qMatchA || qMatchB) {
    const q = qMatchA ? Number(qMatchA[1]) : Number(qMatchB![2]);
    const y = qMatchA ? Number(qMatchA[2]) : Number(qMatchB![1]);
    const startMonth = (q - 1) * 3;
    const endMonth = startMonth + 2;
    const last = daysInMonth(y, endMonth);
    return {
      startMs: Date.UTC(y, startMonth, 1, 0, 0, 0, 0),
      endMs: Date.UTC(y, endMonth, last, 23, 59, 59, 999),
      startIso: toIsoDateUTC(y, startMonth, 1),
      endIso: toIsoDateUTC(y, endMonth, last),
    };
  }

  // 4. Jan 2026 / January 2026 / Jan-2026
  const monthNameMatch = raw.match(/^([A-Za-z]+)\s*[-/]?\s*(\d{4})$/);
  if (monthNameMatch) {
    const mIdx = MONTH_MAP[monthNameMatch[1].toLowerCase()];
    const y = Number(monthNameMatch[2]);
    if (mIdx !== undefined && y >= 1900 && y <= 2100) {
      const last = daysInMonth(y, mIdx);
      return {
        startMs: Date.UTC(y, mIdx, 1, 0, 0, 0, 0),
        endMs: Date.UTC(y, mIdx, last, 23, 59, 59, 999),
        startIso: toIsoDateUTC(y, mIdx, 1),
        endIso: toIsoDateUTC(y, mIdx, last),
      };
    }
  }

  // 5. Fallback Date.parse
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    const iso = d.toISOString().slice(0, 10);
    return {
      startMs: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0),
      endMs: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999),
      startIso: iso,
      endIso: iso,
    };
  }

  return null;
}

export function resolveDateBounds(
  trends: TrendPoint[],
  preset: DatePreset,
  customFrom: string,
  customTo: string,
): { fromMs: number | null; toMs: number | null; label: string } {
  if (preset === 'all') {
    return { fromMs: null, toMs: null, label: 'All Periods' };
  }

  if (preset === 'custom') {
    const fromParsed = customFrom ? parsePeriodLabel(customFrom) : null;
    const toParsed = customTo ? parsePeriodLabel(customTo) : null;
    const label =
      customFrom && customTo
        ? `${customFrom} to ${customTo}`
        : customFrom
          ? `From ${customFrom}`
          : customTo
            ? `To ${customTo}`
            : 'Custom Window';
    return {
      fromMs: fromParsed ? fromParsed.startMs : null,
      toMs: toParsed ? toParsed.endMs : null,
      label,
    };
  }

  // Anchor relative presets to latest period in dataset
  const parsedEnds = trends
    .map((t) => parsePeriodLabel(t.period))
    .filter((p): p is ParsedPeriodRange => p !== null)
    .sort((a, b) => a.endMs - b.endMs);

  const anchorDate =
    parsedEnds.length > 0 ? new Date(parsedEnds[parsedEnds.length - 1].endMs) : new Date();
  const anchorYear = anchorDate.getUTCFullYear();
  const anchorMonth = anchorDate.getUTCMonth();
  const toMs = Date.UTC(anchorYear, anchorMonth, daysInMonth(anchorYear, anchorMonth), 23, 59, 59, 999);

  if (preset === 'ytd') {
    return {
      fromMs: Date.UTC(anchorYear, 0, 1, 0, 0, 0, 0),
      toMs,
      label: `YTD ${anchorYear}`,
    };
  }

  const monthsBack = preset === '3m' ? 2 : preset === '6m' ? 5 : 11;
  const startDate = new Date(Date.UTC(anchorYear, anchorMonth - monthsBack, 1, 0, 0, 0, 0));
  return {
    fromMs: startDate.getTime(),
    toMs,
    label: preset === '3m' ? 'Last 3 Months' : preset === '6m' ? 'Last 6 Months' : 'Last 12 Months',
  };
}

export function isPeriodInBounds(
  label: string,
  fromMs: number | null,
  toMs: number | null,
): boolean {
  if (fromMs === null && toMs === null) return true;
  const parsed = parsePeriodLabel(label);
  if (!parsed) return true;
  if (fromMs !== null && parsed.endMs < fromMs) return false;
  if (toMs !== null && parsed.startMs > toMs) return false;
  return true;
}

export function filterTrendsByDate(
  trends: TrendPoint[],
  fromMs: number | null,
  toMs: number | null,
): TrendPoint[] {
  return trends.filter((point) => isPeriodInBounds(point.period, fromMs, toMs));
}

export function filterAnomaliesByDate(
  anomalies: AnomalyRecord[],
  fromMs: number | null,
  toMs: number | null,
): AnomalyRecord[] {
  return anomalies.filter((item) => {
    if (!item.date) return fromMs === null && toMs === null;
    return isPeriodInBounds(item.date, fromMs, toMs);
  });
}

export interface DateWindowTotals {
  revenue: number | null;
  cogs: number | null;
  grossProfit: number | null;
  opex: number | null;
  operatingProfit: number | null;
  operatingMarginPct: number | null;
  rangeDeltaPct: number | null;
  peakPeriod: { period: string; revenue: number } | null;
}

function sumNullable(values: Array<number | null>): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((acc, v) => acc + v, 0);
}

export function computeDateWindowTotals(filteredTrends: TrendPoint[]): DateWindowTotals {
  const revenue = sumNullable(filteredTrends.map((t) => t.revenue));
  const cogs = sumNullable(filteredTrends.map((t) => t.cogs));
  const grossProfit = sumNullable(filteredTrends.map((t) => t.grossProfit));
  const opex = sumNullable(filteredTrends.map((t) => t.opex));
  const operatingProfit = sumNullable(filteredTrends.map((t) => t.operatingProfit));

  const operatingMarginPct =
    operatingProfit !== null && revenue !== null && revenue !== 0
      ? Number(((operatingProfit / revenue) * 100).toFixed(2))
      : null;

  const revPoints = filteredTrends.filter(
    (t): t is TrendPoint & { revenue: number } => t.revenue !== null && Number.isFinite(t.revenue),
  );

  let rangeDeltaPct: number | null = null;
  if (revPoints.length >= 2 && revPoints[0].revenue !== 0) {
    const first = revPoints[0].revenue;
    const last = revPoints[revPoints.length - 1].revenue;
    rangeDeltaPct = Number((((last - first) / Math.abs(first)) * 100).toFixed(1));
  }

  let peakPeriod: { period: string; revenue: number } | null = null;
  for (const pt of revPoints) {
    if (!peakPeriod || pt.revenue > peakPeriod.revenue) {
      peakPeriod = { period: pt.period, revenue: pt.revenue };
    }
  }

  return {
    revenue,
    cogs,
    grossProfit,
    opex,
    operatingProfit,
    operatingMarginPct,
    rangeDeltaPct,
    peakPeriod,
  };
}
