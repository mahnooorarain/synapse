/**
 * Display currency: symbol only, amounts are never converted.
 * Default is Rs (PKR). The choice is persisted; the v2 key deliberately
 * ignores the old key so everyone lands on rupees first, and only an
 * explicit new choice (dashboard / settings selector) changes it.
 */
export const CURRENCIES = ['Rs', '$', '€', '£'];
export const CURRENCY_KEY = 'synapse-display-currency-v2';

export function readDisplayCurrency() {
  try {
    const saved = localStorage.getItem(CURRENCY_KEY);
    return CURRENCIES.includes(saved) ? saved : 'Rs';
  } catch {
    return 'Rs';
  }
}

export function saveDisplayCurrency(symbol) {
  const next = CURRENCIES.includes(symbol) ? symbol : 'Rs';
  try {
    localStorage.setItem(CURRENCY_KEY, next);
  } catch { /* private mode */ }
  return next;
}

export function makeMoneyFormatter(currency) {
  const symbol = CURRENCIES.includes(currency) ? currency : 'Rs';
  return (value) => {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
    const amount = new Intl.NumberFormat(symbol === 'Rs' ? 'en-PK' : 'en-US', {
      maximumFractionDigits: Math.abs(Number(value)) >= 1000 ? 0 : 2,
    }).format(Number(value));
    return symbol === 'Rs' ? `Rs ${amount}` : `${symbol}${amount}`;
  };
}

/** Formats with the currently selected display currency (Rs by default). */
export function formatMoney(value) {
  return makeMoneyFormatter(readDisplayCurrency())(value);
}

export function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-US').format(Number(value));
}

export function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const sign = Number(value) > 0 ? '+' : '';
  return `${sign}${Number(value).toFixed(1)}%`;
}

/** Non-negative metrics (revenue, refunds, quantity, counts) never show a
 *  negative usual-range lower bound, even for older persisted anomalies. */
export function clampRangeLow(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : value;
}

/** Strip negative lower bounds out of stored explanation/evidence text. */
export function cleanRangeText(text) {
  if (!text) return text;
  return String(text)
    .replace(/(usual range \()-?[\d,.]+/gi, '$10')
    .replace(/\(\s*-[\d,.]+(\s+to\s+)/g, '(0$1')
    .replace(/(expected[:\s]+)-[\d,.]+(\s+to\s+)/gi, '$10$2');
}
