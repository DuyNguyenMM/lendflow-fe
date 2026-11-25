/** Money is always an integer number of VND. */
export function formatVND(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return `${Math.round(amount).toLocaleString('en-US')} VND`;
}

/** Compact form for headings: 120M VND, 1.5B VND. */
export function formatVNDShort(amount: number): string {
  if (amount >= 1_000_000_000) return `${trim(amount / 1_000_000_000)}B VND`;
  if (amount >= 1_000_000) return `${trim(amount / 1_000_000)}M VND`;
  return formatVND(amount);
}
const trim = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''));

/** Interest rate is a percentage per year: 16.0 means 16% p.a. */
export function formatRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined) return '—';
  return `${rate.toFixed(2).replace(/\.?0+$/, '')}% p.a.`;
}

export function formatPercent(v: number, digits = 1): string {
  return `${v.toFixed(digits)}%`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** ISO date (YYYY-MM-DD) or ISO date-time → "15 Nov 2026". */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** ISO date-time → "15 Nov 2026, 14:05" in Asia/Ho_Chi_Minh. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(dt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('day')} ${get('month')} ${get('year')}, ${get('hour')}:${get('minute')}`;
}

/** Parses "120,000,000" or "120000000" → 120000000; returns null when not a whole number. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[,\s]/g, '').replace(/vnd$/i, '');
  if (!/^\d+$/.test(clean)) return null;
  return Number(clean);
}
