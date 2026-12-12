import type { CurrencyScale } from '../types/finance.ts';

export function formatGBP(value: number | null | undefined, scale: CurrencyScale = 'exact'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  if (scale === 'compact') {
    if (abs >= 1_000_000) {
      return `${sign}£${(abs / 1_000_000).toFixed(2)}M`;
    }
    if (abs >= 1_000) {
      return `${sign}£${(abs / 1_000).toFixed(1)}K`;
    }
    return `${sign}£${Math.round(abs).toLocaleString('en-GB')}`;
  }

  const decimals = Number.isInteger(value) ? 0 : 2;
  const formatted = new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return `${sign}${formatted}`;
}

export function formatSignedGBP(value: number | null | undefined, scale: CurrencyScale = 'exact'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  const formatted = formatGBP(value, scale);
  if (value > 0 && formatted !== 'N/A') {
    return `+${formatted}`;
  }
  return formatted;
}

export function formatPct(value: number | null | undefined, showPlus = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  const prefix = showPlus && value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(1)}%`;
}

export function formatInteger(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  return Math.round(value).toLocaleString('en-GB');
}

export function formatTimestampUK(iso: string | null | undefined): string {
  if (!iso) return 'N/A';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ts));
}

export function isStaleTimestamp(iso: string | null | undefined, hoursThreshold = 24): boolean {
  if (!iso) return false;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts > hoursThreshold * 60 * 60 * 1000;
}

function escapeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return 'N/A';
  let str = String(raw);
  // Prevent CSV formula injection while preserving negative numeric literals
  if (/^[=@\t\r]/.test(str) || (/^[+]/.test(str) && Number.isNaN(Number(str)))) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function downloadCSV(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): void {
  const lines = [
    headers.map((h) => escapeCsvCell(h)).join(','),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
