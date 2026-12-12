export type UserRole = 'controller' | 'analyst';

export type WorkspacePage = 'overview' | 'branches' | 'anomalies' | 'analyst';

export type DatePreset = 'all' | '3m' | '6m' | '12m' | 'ytd' | 'custom';

export type CurrencyScale = 'exact' | 'compact';

export type AnomalySeverity = 'critical' | 'high' | 'medium' | 'low';

export interface DashboardMetadata {
  companyName: string;
  currency: 'GBP';
  reportingMonth: string;
  generatedAt: string;
  isSamplePreview?: boolean;
}

export interface DashboardSummary {
  groupRevenue: number | null;
  cogs: number | null;
  grossProfit: number | null;
  opex: number | null;
  operatingProfit: number | null;
  grossMarginPct: number | null;
  operatingMarginPct: number | null;
  revenueGrowthPct: number | null;
  criticalAlerts: number | null;
  highAlerts: number | null;
  totalBudget: number | null;
}

export interface TrendPoint {
  period: string;
  revenue: number | null;
  cogs: number | null;
  grossProfit: number | null;
  opex: number | null;
  operatingProfit: number | null;
  grossMarginPct: number | null;
  operatingMarginPct: number | null;
  budget: number | null;
}

export interface BranchRecord {
  id: string;
  name: string;
  region: string;
  revenue: number | null;
  budget: number | null;
  budgetUtilisationPct: number | null;
  cogs: number | null;
  grossProfit: number | null;
  grossMarginPct: number | null;
  opex: number | null;
  operatingProfit: number | null;
  operatingMarginPct: number | null;
  revenueGrowthPct: number | null;
  varianceToBudget: number | null;
  anomalyCount: number | null;
}

export interface AnomalyRecord {
  id: string;
  date: string;
  branch: string;
  category: string;
  severity: AnomalySeverity;
  title: string;
  description: string;
  financialImpact: number | null;
  variancePct: number | null;
  status: string;
}

export interface DashboardPayload {
  metadata: DashboardMetadata;
  summary: DashboardSummary;
  trends: TrendPoint[];
  branches: BranchRecord[];
  anomalies: AnomalyRecord[];
}

export interface AuthStatusResponse {
  authenticated: boolean;
  needsBootstrap: boolean;
  passcodeConfigured: boolean;
  role: UserRole | null;
  expiresAt: number | null;
}

export interface ConfigStatusResponse {
  dashboardConfigured: boolean;
  chatConfigured: boolean;
  apiKeyConfigured: boolean;
  passcodeSource: 'env' | 'bootstrap' | 'unset';
  role: UserRole;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  error?: boolean;
}
