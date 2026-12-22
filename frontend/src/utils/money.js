import { formatMoney } from './format';

/** Display currency symbol only; amounts are never converted. */
export function makeMoneyFormatter(currency) {
  if (currency !== 'Rs') return formatMoney;
  return (value) => {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
    const amount = new Intl.NumberFormat('en-PK', {
      maximumFractionDigits: Math.abs(Number(value)) >= 1000 ? 0 : 2,
    }).format(Number(value));
    return `Rs ${amount}`;
  };
}

/** The dashboard's display-currency choice, shared by the other pages. */
export function readDisplayCurrency() {
  try {
    return localStorage.getItem('synapse-display-currency') === 'Rs' ? 'Rs' : '$';
  } catch {
    return '$';
  }
}
