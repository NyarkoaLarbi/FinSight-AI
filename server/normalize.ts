import type {
  AnomalyRecord,
  AnomalySeverity,
  BranchRecord,
  DashboardPayload,
  TrendPoint,
} from '../src/types/finance.ts';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unwrapPayload(raw: unknown): UnknownRecord {
  if (Array.isArray(raw)) {
    const first = raw[0];
    return isRecord(first) ? unwrapPayload(first) : {};
  }
  if (!isRecord(raw)) return {};
  if (isRecord(raw.data)) return unwrapPayload(raw.data);
  if (isRecord(raw.payload)) return unwrapPayload(raw.payload);
  if (isRecord(raw.result)) return unwrapPayload(raw.result);
  return raw;
}

function pick(obj: UnknownRecord, keys: string[]): unknown {
  for (const key of keys) {
    if (key in obj && obj[key] !== undefined) {
      return obj[key];
    }
  }
  return undefined;
}

export function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[£$€,\s%]/g, '');
    if (cleaned.length === 0) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toStringOrDefault(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return fallback;
}

function normalizeSeverity(value: unknown): AnomalySeverity {
  const s = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (s === 'critical' || s === 'crit' || s === 'p1' || s === 'severe') return 'critical';
  if (s === 'high' || s === 'p2' || s === 'major') return 'high';
  if (s === 'medium' || s === 'med' || s === 'moderate' || s === 'p3') return 'medium';
  return 'low';
}

function computeMarginPct(numerator: number | null, revenue: number | null): number | null {
  if (numerator === null || revenue === null || revenue === 0) return null;
  return Number(((numerator / revenue) * 100).toFixed(2));
}

export function normalizeDashboardPayload(raw: unknown): DashboardPayload {
  const root = unwrapPayload(raw);

  const metaObj = isRecord(root.metadata) ? root.metadata : root;
  const summaryObj = isRecord(root.totals)
    ? root.totals
    : isRecord(root.summary)
      ? root.summary
      : isRecord(root.kpis)
        ? root.kpis
        : isRecord(root.groupSummary)
          ? root.groupSummary
          : root;

  const rawTrends = pick(root, [
    'trends',
    'trend',
    'monthlyTrends',
    'monthly_trends',
    'history',
    'series',
  ]);
  const trendsList: unknown[] = Array.isArray(rawTrends) ? rawTrends : [];

  const rawBranches = pick(root, [
    'branches',
    'branch_metrics',
    'branchMetrics',
    'branchPerformance',
    'branch_performance',
    'stores',
    'locations',
  ]);
  const branchesList: unknown[] = Array.isArray(rawBranches) ? rawBranches : [];

  const rawAnomalies = pick(root, ['anomalies', 'alerts', 'flags', 'incidents']);
  const anomaliesList: unknown[] = Array.isArray(rawAnomalies) ? rawAnomalies : [];

  const trends: TrendPoint[] = trendsList
    .filter(isRecord)
    .map((item, idx) => {
      const revenue = toNullableNumber(
        pick(item, ['revenue', 'groupRevenue', 'group_revenue', 'sales']),
      );
      const cogs = toNullableNumber(
        pick(item, ['cogs', 'costOfGoodsSold', 'cost_of_goods_sold', 'cost_of_sales']),
      );
      const rawGp = toNullableNumber(pick(item, ['grossProfit', 'gross_profit']));
      const grossProfit =
        rawGp !== null ? rawGp : revenue !== null && cogs !== null ? revenue - cogs : null;
      const opex = toNullableNumber(
        pick(item, ['opex', 'operatingExpenses', 'operating_expenses']),
      );
      const rawOp = toNullableNumber(
        pick(item, ['operatingProfit', 'operating_profit', 'ebit', 'netProfit']),
      );
      const operatingProfit =
        rawOp !== null ? rawOp : grossProfit !== null && opex !== null ? grossProfit - opex : null;

      const grossMarginPct =
        toNullableNumber(
          pick(item, ['grossMarginPct', 'gross_margin_pct', 'grossMargin', 'gross_margin']),
        ) ?? computeMarginPct(grossProfit, revenue);
      const operatingMarginPct =
        toNullableNumber(
          pick(item, [
            'operatingMarginPct',
            'operating_margin_pct',
            'operatingMargin',
            'operating_margin',
          ]),
        ) ?? computeMarginPct(operatingProfit, revenue);

      return {
        period: toStringOrDefault(
          pick(item, ['period', 'month', 'date', 'label']),
          `Period ${idx + 1}`,
        ),
        revenue,
        cogs,
        grossProfit,
        opex,
        operatingProfit,
        grossMarginPct,
        operatingMarginPct,
        budget: toNullableNumber(
          pick(item, ['budget', 'target', 'plannedRevenue', 'planned_revenue']),
        ),
      };
    });

  const reportingMonth = toStringOrDefault(
    pick(metaObj, ['reportingMonth', 'reporting_month', 'month', 'period', 'asOfMonth']),
    trends[trends.length - 1]?.period || 'Current Period',
  );

  const branches: BranchRecord[] = branchesList
    .filter(isRecord)
    .map((item, idx) => {
      const name = toStringOrDefault(
        pick(item, ['name', 'branch', 'branchName', 'branch_name']),
        `Branch ${idx + 1}`,
      );
      const id = toStringOrDefault(
        pick(item, ['id', 'branchId', 'branch_id', 'code']),
        name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      );
      const revenue = toNullableNumber(
        pick(item, ['revenue', 'sales', 'actualRevenue', 'actual_revenue']),
      );
      const budget = toNullableNumber(
        pick(item, ['budget', 'revenueBudget', 'budgetedRevenue', 'budget_revenue', 'opexBudget']),
      );
      const cogs = toNullableNumber(
        pick(item, ['cogs', 'costOfGoodsSold', 'cost_of_goods_sold']),
      );
      const rawGp = toNullableNumber(pick(item, ['grossProfit', 'gross_profit']));
      const grossProfit =
        rawGp !== null ? rawGp : revenue !== null && cogs !== null ? revenue - cogs : null;
      const opex = toNullableNumber(
        pick(item, ['opex', 'operatingExpenses', 'operating_expenses']),
      );
      const rawOp = toNullableNumber(pick(item, ['operatingProfit', 'operating_profit', 'ebit']));
      const operatingProfit =
        rawOp !== null ? rawOp : grossProfit !== null && opex !== null ? grossProfit - opex : null;

      const grossMarginPct =
        toNullableNumber(
          pick(item, ['grossMarginPct', 'gross_margin_pct', 'grossMargin', 'gross_margin']),
        ) ?? computeMarginPct(grossProfit, revenue);
      const operatingMarginPct =
        toNullableNumber(
          pick(item, [
            'operatingMarginPct',
            'operating_margin_pct',
            'operatingMargin',
            'operating_margin',
          ]),
        ) ?? computeMarginPct(operatingProfit, revenue);

      const budgetUtilisationPct =
        toNullableNumber(
          pick(item, [
            'budgetUtilisationPct',
            'budgetUtilizationPct',
            'budget_utilisation_pct',
            'budget_utilization_pct',
            'budget_utilisation',
            'budget_utilization',
            'utilisationPct',
            'utilisation',
          ]),
        ) ??
        (revenue !== null && budget !== null && budget !== 0
          ? Number(((revenue / budget) * 100).toFixed(2))
          : null);

      const varianceToBudget =
        toNullableNumber(
          pick(item, [
            'varianceToBudget',
            'variance_to_budget',
            'budgetVariance',
            'budget_variance',
            'variance',
          ]),
        ) ?? (revenue !== null && budget !== null ? revenue - budget : null);

      return {
        id,
        name,
        region: toStringOrDefault(pick(item, ['region', 'area', 'territory', 'country']), 'UK'),
        revenue,
        budget,
        budgetUtilisationPct,
        cogs,
        grossProfit,
        grossMarginPct,
        opex,
        operatingProfit,
        operatingMarginPct,
        revenueGrowthPct: toNullableNumber(
          pick(item, [
            'revenueGrowthPct',
            'revenue_growth_pct',
            'revenue_growth',
            'momGrowthPct',
            'yoyGrowthPct',
            'growthPct',
            'growth',
          ]),
        ),
        varianceToBudget,
        anomalyCount: toNullableNumber(
          pick(item, ['anomalyCount', 'anomaly_count', 'alertsCount', 'alerts']),
        ),
      };
    });

  const branchByName = new Map<string, BranchRecord>();
  for (const b of branches) {
    branchByName.set(b.name.toLowerCase(), b);
  }

  const anomalies: AnomalyRecord[] = anomaliesList
    .filter(isRecord)
    .map((item, idx) => {
      const id = toStringOrDefault(
        pick(item, ['id', 'anomalyId', 'anomaly_id', 'transactionId', 'transaction_id']),
        `ANM-${String(idx + 1).padStart(3, '0')}`,
      );
      const branch = toStringOrDefault(
        pick(item, ['branch', 'branchName', 'branch_name', 'location']),
        'Group',
      );
      const category = toStringOrDefault(
        pick(item, ['category', 'type', 'metric', 'rule']),
        'Financial Variance',
      );
      const rawTitle = pick(item, ['title', 'headline', 'summary', 'name']);
      const title =
        typeof rawTitle === 'string' && rawTitle.trim().length > 0
          ? rawTitle.trim()
          : `${category} — ${branch}`;

      const growthVal = toNullableNumber(pick(item, ['growth', 'revenue_growth']));
      const utilVal = toNullableNumber(pick(item, ['utilisation', 'utilization', 'budget_utilisation']));
      const amountVal = toNullableNumber(
        pick(item, ['financialImpact', 'financial_impact', 'impact', 'amount', 'varianceAmount']),
      );
      const variancePct =
        toNullableNumber(
          pick(item, ['variancePct', 'variance_pct', 'deviationPct', 'deltaPct', 'growth', 'utilisation']),
        ) ?? null;

      let description = toStringOrDefault(
        pick(item, ['description', 'detail', 'details', 'message', 'reason']),
        '',
      );
      if (!description) {
        const matchedBranch = branchByName.get(branch.toLowerCase());
        if (growthVal !== null) {
          description = `Observed revenue growth variance of ${growthVal.toFixed(2)}% in ${branch}.`;
        } else if (utilVal !== null) {
          description = `Budget utilisation reached ${utilVal.toFixed(2)}% against approved allocation.`;
        } else if (amountVal !== null) {
          description = `Flagged transaction/item ${id} with GBP value £${Math.abs(amountVal).toLocaleString('en-GB')}.`;
        } else if (category.toLowerCase().includes('negative profit') && matchedBranch?.operatingProfit !== null && matchedBranch?.operatingProfit !== undefined) {
          const opVal = matchedBranch.operatingProfit;
          const formattedOp = `${opVal < 0 ? '-' : ''}£${Math.abs(opVal).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
          description = `Branch operating profit fell to ${formattedOp} (${matchedBranch.operatingMarginPct?.toFixed(2) ?? 'N/A'}% margin).`;
        } else if (category.toLowerCase().includes('low margin') && matchedBranch?.operatingMarginPct !== null && matchedBranch?.operatingMarginPct !== undefined) {
          description = `Operating margin recorded at ${matchedBranch.operatingMarginPct.toFixed(2)}% (gross margin ${matchedBranch.grossMarginPct?.toFixed(2) ?? 'N/A'}%).`;
        }
      }

      const date = toStringOrDefault(
        pick(item, ['date', 'period', 'month', 'detectedAt', 'detected_at', 'timestamp']),
        reportingMonth,
      );

      return {
        id,
        date,
        branch,
        category,
        severity: normalizeSeverity(pick(item, ['severity', 'level', 'priority'])),
        title,
        description,
        financialImpact: amountVal,
        variancePct,
        status: toStringOrDefault(pick(item, ['status', 'state']), 'Open'),
      };
    });

  // Backfill branch anomalyCount if omitted by webhook
  const branchAnomalyCounts = new Map<string, number>();
  for (const a of anomalies) {
    const key = a.branch.toLowerCase();
    branchAnomalyCounts.set(key, (branchAnomalyCounts.get(key) || 0) + 1);
  }
  for (const b of branches) {
    if (b.anomalyCount === null) {
      b.anomalyCount = branchAnomalyCounts.get(b.name.toLowerCase()) ?? 0;
    }
  }

  const groupRevenue = toNullableNumber(
    pick(summaryObj, ['groupRevenue', 'group_revenue', 'totalRevenue', 'total_revenue', 'revenue']),
  );
  const cogs = toNullableNumber(
    pick(summaryObj, ['cogs', 'totalCogs', 'total_cogs', 'costOfGoodsSold']),
  );
  const rawGrossProfit = toNullableNumber(
    pick(summaryObj, ['grossProfit', 'gross_profit', 'totalGrossProfit']),
  );
  const grossProfit =
    rawGrossProfit !== null
      ? rawGrossProfit
      : groupRevenue !== null && cogs !== null
        ? groupRevenue - cogs
        : null;
  const opex = toNullableNumber(
    pick(summaryObj, ['opex', 'totalOpex', 'total_opex', 'operatingExpenses']),
  );
  const rawOperatingProfit = toNullableNumber(
    pick(summaryObj, ['operatingProfit', 'operating_profit', 'totalOperatingProfit', 'ebit']),
  );
  const operatingProfit =
    rawOperatingProfit !== null
      ? rawOperatingProfit
      : grossProfit !== null && opex !== null
        ? grossProfit - opex
        : null;

  const grossMarginPct =
    toNullableNumber(
      pick(summaryObj, ['grossMarginPct', 'gross_margin_pct', 'grossMargin', 'gross_margin']),
    ) ?? computeMarginPct(grossProfit, groupRevenue);
  const operatingMarginPct =
    toNullableNumber(
      pick(summaryObj, [
        'operatingMarginPct',
        'operating_margin_pct',
        'operatingMargin',
        'operating_margin',
      ]),
    ) ?? computeMarginPct(operatingProfit, groupRevenue);

  const countedCritical = anomalies.filter((a) => a.severity === 'critical').length;
  const countedHigh = anomalies.filter((a) => a.severity === 'high').length;

  const criticalAlerts =
    toNullableNumber(
      pick(summaryObj, ['criticalAlerts', 'critical_alerts', 'criticalCount', 'critical_count']),
    ) ??
    toNullableNumber(
      pick(root, ['criticalAlerts', 'critical_alerts', 'criticalCount', 'critical_count']),
    ) ??
    (anomalies.length > 0 ? countedCritical : null);

  const highAlerts =
    toNullableNumber(
      pick(summaryObj, ['highAlerts', 'high_alerts', 'highCount', 'high_count']),
    ) ??
    toNullableNumber(pick(root, ['highAlerts', 'high_alerts', 'highCount', 'high_count'])) ??
    (anomalies.length > 0 ? countedHigh : null);

  const branchBudgets = branches
    .map((b) => b.budget)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const summedBranchBudget =
    branchBudgets.length > 0 ? branchBudgets.reduce((acc, v) => acc + v, 0) : null;

  const totalBudget =
    toNullableNumber(pick(summaryObj, ['totalBudget', 'total_budget', 'groupBudget', 'budget'])) ??
    summedBranchBudget;

  return {
    metadata: {
      companyName: toStringOrDefault(
        pick(metaObj, ['companyName', 'company_name', 'group', 'entity']),
        'SterlingBridge Retail Group',
      ),
      currency: 'GBP',
      reportingMonth,
      generatedAt: toStringOrDefault(
        pick(metaObj, ['generatedAt', 'generated_at', 'updatedAt', 'updated_at', 'timestamp']),
        new Date().toISOString(),
      ),
    },
    summary: {
      groupRevenue,
      cogs,
      grossProfit,
      opex,
      operatingProfit,
      grossMarginPct,
      operatingMarginPct,
      revenueGrowthPct: toNullableNumber(
        pick(summaryObj, [
          'revenueGrowthPct',
          'revenue_growth_pct',
          'revenue_growth',
          'growthPct',
          'momGrowthPct',
          'growth',
        ]),
      ),
      criticalAlerts,
      highAlerts,
      totalBudget,
    },
    trends,
    branches,
    anomalies,
  };
}

export function extractChatAnswer(raw: unknown): string {
  if (typeof raw === 'string') {
    return raw.trim();
  }
  if (Array.isArray(raw)) {
    const first = raw[0];
    return extractChatAnswer(first);
  }
  if (isRecord(raw)) {
    const candidate = pick(raw, ['answer', 'output', 'response', 'text', 'message', 'reply', 'content']);
    if (typeof candidate === 'string') {
      return candidate.trim();
    }
    if (isRecord(candidate)) {
      return extractChatAnswer(candidate);
    }
  }
  return '';
}
