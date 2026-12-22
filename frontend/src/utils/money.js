/**
 * Backwards-compatible re-exports. Currency logic lives in format.js so
 * every page (dashboard, customers, forecast, reports, AI evidence, ...)
 * shares one Rs-by-default display currency.
 */
export {
  CURRENCIES,
  CURRENCY_KEY,
  makeMoneyFormatter,
  readDisplayCurrency,
  saveDisplayCurrency,
} from './format';
