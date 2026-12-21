import { format, startOfDay, endOfDay, startOfMonth, subDays } from 'date-fns';

/**
 * Generates a unique document ID matching Kotlin UUID-style IDs.
 */
export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Formats numeric calculations compactly across the app (NO currency symbol ever):
 * - >= 1,000,000,000 -> B (e.g., 1.2B)
 * - >= 1,000,000     -> M (e.g., 2.5M)
 * - >= 1,000         -> K (e.g., 1K, 1.5K, 12.4K)
 * - < 1,000          -> clean plain number (e.g., 500, 40.5)
 */
export function formatCompactAmount(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const absVal = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  const trim = (n: number) => {
    const raw = n.toFixed(2);
    return raw.replace(/0+$/, '').replace(/\.$/, '') || '0';
  };
  if (absVal >= 1_000_000_000) return `${sign}${trim(absVal / 1_000_000_000)}B`;
  if (absVal >= 1_000_000) return `${sign}${trim(absVal / 1_000_000)}M`;
  if (absVal >= 1_000) return `${sign}${trim(absVal / 1_000)}K`;
  return `${sign}${trim(absVal)}`;
}

export function formatCompactAmountAbs(value: number): string {
  return formatCompactAmount(Math.abs(value));
}

/**
 * Comma-grouped plain number for B2B statement & receipt views (NO currency symbol ever).
 */
export function formatPlainAmount(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const isWhole = Math.abs(safe % 1) < 0.005;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  });
}

/**
 * Integer if whole, else 1 decimal (e.g., 2 or 2.5).
 */
export function formatPlainQty(qty: number): string {
  const safe = Number.isFinite(qty) ? qty : 0;
  return Math.abs(safe % 1) < 0.0001 ? String(Math.round(safe)) : safe.toFixed(1);
}

/**
 * Strict 2-decimal number for customer order/payment receipt copy text (NO currency symbol).
 */
export function formatFixed2(value: number): string {
  return (Number.isFinite(value) ? value : 0).toFixed(2);
}

// Date formats matching Android spec exactly
export const fmtShortDate = (ts: number) => format(ts || Date.now(), 'dd MMM yy');
export const fmtDayMonth = (ts: number) => format(ts || Date.now(), 'dd MMM');
export const fmtFullDate = (ts: number) => format(ts || Date.now(), 'dd MMM yyyy');
export const fmtDateTime = (ts: number) => format(ts || Date.now(), 'dd MMM yyyy, hh:mm a');
export const fmtSlashDateTime = (ts: number) => format(ts || Date.now(), 'dd/MM/yyyy hh:mm a');
export const fmtTime = (ts: number) => format(ts || Date.now(), 'hh:mm a');

export type PeriodFilter = 'ALL' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'RANGE';

export function getPeriodBounds(
  period: PeriodFilter,
  rangeStart?: number | null,
  rangeEnd?: number | null
): { start: number | null; end: number | null; label: string } {
  const now = new Date();
  switch (period) {
    case 'DAILY':
      return {
        start: startOfDay(now).getTime(),
        end: endOfDay(now).getTime(),
        label: 'Today',
      };
    case 'WEEKLY':
      return {
        start: startOfDay(subDays(now, 6)).getTime(),
        end: endOfDay(now).getTime(),
        label: 'Last 7 Days',
      };
    case 'MONTHLY':
      return {
        start: startOfMonth(now).getTime(),
        end: endOfDay(now).getTime(),
        label: 'This Month',
      };
    case 'RANGE': {
      const a = rangeStart ?? startOfDay(subDays(now, 6)).getTime();
      const b = rangeEnd ?? endOfDay(now).getTime();
      const lo = startOfDay(Math.min(a, b)).getTime();
      const hi = endOfDay(Math.max(a, b)).getTime();
      return {
        start: lo,
        end: hi,
        label: `${fmtDayMonth(lo)} - ${fmtDayMonth(hi)}`,
      };
    }
    default:
      return { start: null, end: null, label: 'All Records' };
  }
}

export function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export const PLACEHOLDER_SHOP_NAMES = new Set(['TailorShopManager', '']);
export const PLACEHOLDER_PHONES = new Set(['+1 (555) 019-9922', '']);
export const PLACEHOLDER_ADDRESSES = new Set(['City Tailoring Blvd, Suite 100', '']);

export function cleanShopValue(val: string | undefined, placeholders: Set<string>): string {
  const t = (val || '').trim();
  return placeholders.has(t) ? '' : t;
}

export function resolveSavedFieldValue(value: string, subValue?: string, note?: string): string {
  const bad = new Set(['', '-', '—', 'Not Set', 'N/A']);
  const main = (value || '').trim();
  const sub = (subValue || '').trim();
  const n = (note || '').trim();
  if (bad.has(main) && bad.has(sub) && bad.has(n)) return '';
  let out = bad.has(main) ? '' : main;
  if (!bad.has(sub)) out = out ? `${out} (${sub})` : sub;
  if (!bad.has(n)) out = out ? `${out} [${n}]` : `[${n}]`;
  return out;
}

export function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function shareText(title: string, text: string): Promise<'shared' | 'copied'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      // Fall back to clipboard copy if user dismissed or unavailable
    }
  }
  await copyToClipboard(text);
  return 'copied';
}

export function openWhatsAppShare(text: string): void {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.click();
}
