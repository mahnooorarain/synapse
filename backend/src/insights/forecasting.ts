import { AnalyticsRecord } from '../analytics/analytics-calculations';
import { round2 } from '../datasets/data-processing';

/** Pure forecasting over monthly revenue. No DB / Nest dependencies. */

export interface MonthlyPoint {
  period: string; // YYYY-MM
  revenue: number;
  profit: number;
  orders: number;
}

export interface ForecastPoint {
  period: string;
  predictedRevenue: number;
  lowerBound: number;
  upperBound: number;
}

export interface ForecastResult {
  historical: MonthlyPoint[];
  forecast: ForecastPoint[];
  horizonMonths: number;
  warning: string | null;
  model: {
    name: string;
    methods: string[];
    weights: { linearTrend: number; exponentialSmoothing: number; movingAverage: number };
    alpha: number;
    movingAverageWindow: number;
    residualStdDev: number | null;
    backtestMapePercent: number | null;
    backtestNote: string;
    historicalMonths: number;
  };
}

function monthKey(value: string | Date | null): string | null {
  if (!value) return null;
  const text = value instanceof Date ? value.toISOString() : String(value);
  const key = text.slice(0, 7);
  return /^\d{4}-\d{2}$/.test(key) ? key : null;
}

function addMonths(period: string, count: number): string {
  const [year, month] = period.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + count, 1));
  return date.toISOString().slice(0, 7);
}

export function monthlyRevenueSeries(records: AnalyticsRecord[]): MonthlyPoint[] {
  const buckets = new Map<string, MonthlyPoint>();
  for (const record of records) {
    const period = monthKey(record.orderDate);
    if (!period) continue;
    const bucket = buckets.get(period) ?? { period, revenue: 0, profit: 0, orders: 0 };
    bucket.revenue = round2(bucket.revenue + (record.revenue ?? 0));
    bucket.profit = round2(bucket.profit + (record.profit ?? 0));
    bucket.orders += 1;
    buckets.set(period, bucket);
  }
  const sorted = [...buckets.values()].sort((a, b) => a.period.localeCompare(b.period));
  if (sorted.length === 0) return [];
  // Fill calendar gaps with explicit zero months so trend methods see real time.
  const filled: MonthlyPoint[] = [];
  let cursor = sorted[0].period;
  const last = sorted[sorted.length - 1].period;
  const byPeriod = new Map(sorted.map((point) => [point.period, point]));
  while (cursor <= last) {
    filled.push(byPeriod.get(cursor) ?? { period: cursor, revenue: 0, profit: 0, orders: 0 });
    cursor = addMonths(cursor, 1);
  }
  return filled;
}

function linearRegression(values: number[]): { slope: number; intercept: number } {
  const n = values.length;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((sum, value) => sum + value, 0) / n;
  let numerator = 0;
  let denominator = 0;
  values.forEach((value, index) => {
    numerator += (index - meanX) * (value - meanY);
    denominator += (index - meanX) ** 2;
  });
  const slope = denominator === 0 ? 0 : numerator / denominator;
  return { slope, intercept: meanY - slope * meanX };
}

function exponentialLevel(values: number[], alpha: number): number {
  let level = values[0];
  for (let index = 1; index < values.length; index += 1) {
    level = alpha * values[index] + (1 - alpha) * level;
  }
  return level;
}

function predict(values: number[], horizon: number, alpha: number, window: number): number[] {
  const { slope, intercept } = linearRegression(values);
  const level = exponentialLevel(values, alpha);
  const recent = values.slice(-window);
  const movingAverage = recent.reduce((sum, value) => sum + value, 0) / recent.length;
  const predictions: number[] = [];
  for (let step = 1; step <= horizon; step += 1) {
    const trend = intercept + slope * (values.length - 1 + step);
    // Exponential smoothing is flat multi-step; add a damped share of trend.
    const smoothed = level + slope * step * 0.5;
    const blended = 0.4 * trend + 0.35 * smoothed + 0.25 * movingAverage;
    predictions.push(round2(Math.max(0, blended)));
  }
  return predictions;
}

export function generateForecast(
  records: AnalyticsRecord[],
  horizonMonths = 3,
): ForecastResult {
  const horizon = Math.min(Math.max(Math.trunc(horizonMonths) || 3, 1), 12);
  const historical = monthlyRevenueSeries(records);
  const alpha = 0.5;
  const window = 3;
  const model: ForecastResult['model'] = {
    name: 'Blended trend + exponential smoothing + moving average',
    methods: ['Linear trend', 'Exponential smoothing (alpha 0.5, damped trend)', '3-month moving average'],
    weights: { linearTrend: 0.4, exponentialSmoothing: 0.35, movingAverage: 0.25 },
    alpha,
    movingAverageWindow: window,
    residualStdDev: null,
    backtestMapePercent: null,
    backtestNote: 'Backtest needs at least 6 historical months.',
    historicalMonths: historical.length,
  };

  if (historical.length < 4) {
    return {
      historical,
      forecast: [],
      horizonMonths: horizon,
      warning:
        `Insufficient data for a reliable forecast: only ${historical.length} month(s) of dated revenue found. ` +
        'At least 4 months are required, and 6+ months are recommended. No forecast values were invented.',
      model,
    };
  }

  const values = historical.map((point) => point.revenue);
  const predictions = predict(values, horizon, alpha, window);

  // Residuals around the fitted trend line estimate forecast uncertainty.
  const { slope, intercept } = linearRegression(values);
  const residuals = values.map((value, index) => value - (intercept + slope * index));
  const residualStdDev = round2(
    Math.sqrt(residuals.reduce((sum, residual) => sum + residual ** 2, 0) / residuals.length),
  );
  model.residualStdDev = residualStdDev;

  if (values.length >= 6) {
    const holdout = 2;
    const training = values.slice(0, -holdout);
    const actual = values.slice(-holdout);
    const backtest = predict(training, holdout, alpha, window);
    const errors = actual
      .map((value, index) => (value !== 0 ? Math.abs((value - backtest[index]) / value) * 100 : null))
      .filter((value): value is number => value !== null);
    if (errors.length > 0) {
      model.backtestMapePercent = round2(errors.reduce((sum, value) => sum + value, 0) / errors.length);
      model.backtestNote =
        `Backtest: trained on the first ${training.length} months and predicted the last ${holdout}; ` +
        'MAPE is the mean absolute percentage error on those held-out months.';
    }
  }

  const lastPeriod = historical[historical.length - 1].period;
  const forecast = predictions.map((predictedRevenue, index) => {
    const margin = 1.96 * residualStdDev * Math.sqrt(index + 1);
    return {
      period: addMonths(lastPeriod, index + 1),
      predictedRevenue,
      lowerBound: round2(Math.max(0, predictedRevenue - margin)),
      upperBound: round2(predictedRevenue + margin),
    };
  });

  return {
    historical,
    forecast,
    horizonMonths: horizon,
    warning:
      historical.length < 6
        ? 'Only 4-5 months of history are available, so treat this forecast as low-confidence.'
        : null,
    model,
  };
}
