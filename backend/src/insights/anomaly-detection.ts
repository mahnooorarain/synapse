import { AnalyticsRecord } from '../analytics/analytics-calculations';
import { round2 } from '../datasets/data-processing';

/** Pure statistical anomaly detection. No DB / Nest dependencies. */

export type AnomalySeverity = 'low' | 'medium' | 'high' | 'critical';

export interface DetectedAnomaly {
  metric: string;
  period: string;
  observedValue: number;
  expectedLow: number;
  expectedHigh: number;
  baseline: number;
  severity: AnomalySeverity;
  method: string;
  explanation: string;
  product: string | null;
  category: string | null;
  zScore: number | null;
}

interface SeriesPoint {
  period: string;
  value: number;
  product?: string | null;
  category?: string | null;
}

function dateKey(value: string | Date | null): string | null {
  if (!value) return null;
  const text = value instanceof Date ? value.toISOString() : String(value);
  const key = text.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function stdDev(values: number[], average: number): number {
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const position = (sorted.length - 1) * q;
  const base = Math.floor(position);
  const rest = position - base;
  const next = sorted[base + 1];
  return next === undefined ? sorted[base] : sorted[base] + rest * (next - sorted[base]);
}

function severityFor(zScore: number | null, ratio: number): AnomalySeverity {
  const score = Math.max(Math.abs(zScore ?? 0), ratio);
  if (score >= 6) return 'critical';
  if (score >= 3.5) return 'high';
  if (score >= 2.5) return 'medium';
  return 'low';
}

function detectInSeries(
  metric: string,
  label: string,
  points: SeriesPoint[],
  options: { minimumValue?: number; unit?: string } = {},
): DetectedAnomaly[] {
  if (points.length < 5) return [];
  const values = points.map((point) => point.value);
  const average = mean(values);
  const deviation = stdDev(values, average);
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const iqrHigh = q3 + 1.5 * iqr;
  const iqrLow = q1 - 1.5 * iqr;
  const median = quantile(sorted, 0.5);
  const anomalies: DetectedAnomaly[] = [];

  for (const point of points) {
    if (options.minimumValue !== undefined && Math.abs(point.value) < options.minimumValue) continue;
    const zScore = deviation > 0 ? (point.value - average) / deviation : null;
    const isZOutlier = zScore !== null && Math.abs(zScore) >= 2.5;
    // Zero-inflated series (e.g. refunds on most days = 0) have IQR 0; there,
    // require a real z-score outlier too, otherwise every non-zero day flags.
    const isIqrOutlier =
      iqr > 0
        ? point.value > iqrHigh || point.value < iqrLow
        : point.value > q3 && point.value >= 3 && isZOutlier;
    if (!isIqrOutlier && !isZOutlier) continue;

    const expectedHigh = round2(Math.max(iqrHigh, average + 2 * deviation));
    // All tracked metrics (revenue, refunds, quantity, counts) are
    // non-negative, so the usual range never starts below zero.
    const expectedLow = round2(Math.max(0, Math.min(iqrLow, average - 2 * deviation)));
    const ratio = median !== 0 ? Math.abs(point.value / median) : 0;
    const direction = point.value >= average ? 'above' : 'below';
    const unit = options.unit ?? '';
    anomalies.push({
      metric,
      period: point.period,
      observedValue: round2(point.value),
      expectedLow,
      expectedHigh,
      baseline: round2(Math.max(0, median)),
      severity: severityFor(zScore, ratio >= 10 ? 6 : ratio >= 5 ? 3.5 : ratio >= 3 ? 2.5 : 0),
      method: isZOutlier && isIqrOutlier ? 'Z-score + IQR' : isZOutlier ? 'Z-score' : 'IQR',
      explanation:
        `${label} on ${point.period} was ${round2(point.value)}${unit}, ${direction} the usual range ` +
        `(${expectedLow}${unit} to ${expectedHigh}${unit}; median ${round2(Math.max(0, median))}${unit}` +
        `${zScore !== null ? `, z-score ${round2(zScore)}` : ''}). ` +
        'Check for bulk orders, promotions, refunds, or data-entry errors around this period.',
      product: point.product ?? null,
      category: point.category ?? null,
      zScore: zScore === null ? null : round2(zScore),
    });
  }
  return anomalies;
}

function aggregateDaily(
  records: AnalyticsRecord[],
  valueOf: (record: AnalyticsRecord) => number,
  includeZeroDaysFrom?: AnalyticsRecord[],
): SeriesPoint[] {
  const buckets = new Map<string, number>();
  for (const record of includeZeroDaysFrom ?? []) {
    const date = dateKey(record.orderDate);
    if (date && !buckets.has(date)) buckets.set(date, 0);
  }
  for (const record of records) {
    const date = dateKey(record.orderDate);
    if (!date) continue;
    buckets.set(date, round2((buckets.get(date) ?? 0) + valueOf(record)));
  }
  return [...buckets.entries()]
    .map(([period, value]) => ({ period, value }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

export function detectAnomalies(records: AnalyticsRecord[]): DetectedAnomaly[] {
  const dated = records.filter((record) => dateKey(record.orderDate));
  if (dated.length === 0) return [];

  const anomalies: DetectedAnomaly[] = [];

  anomalies.push(
    ...detectInSeries('daily_revenue', 'Daily revenue', aggregateDaily(dated, (r) => r.revenue ?? 0)),
  );
  anomalies.push(
    ...detectInSeries('daily_quantity', 'Daily quantity sold', aggregateDaily(dated, (r) => r.quantity ?? 0)),
  );

  // Monthly revenue (only meaningful with several months).
  const monthly = new Map<string, number>();
  for (const record of dated) {
    const period = dateKey(record.orderDate)!.slice(0, 7);
    monthly.set(period, round2((monthly.get(period) ?? 0) + (record.revenue ?? 0)));
  }
  anomalies.push(
    ...detectInSeries(
      'monthly_revenue',
      'Monthly revenue',
      [...monthly.entries()].map(([period, value]) => ({ period, value })),
    ),
  );

  // Refunds: rows marked refunded/returned, or negative revenue rows.
  const refundRows = dated.filter(
    (record) =>
      /refund|return/i.test(record.paymentStatus ?? '') || (record.revenue ?? 0) < 0,
  );
  if (refundRows.length > 0) {
    anomalies.push(
      ...detectInSeries(
        'daily_refund_count',
        'Daily refund count',
        aggregateDaily(refundRows, () => 1, dated),
        { minimumValue: 3 },
      ),
    );
    anomalies.push(
      ...detectInSeries(
        'daily_refund_value',
        'Daily refund value',
        aggregateDaily(refundRows, (r) => Math.abs(r.revenue ?? 0), dated),
        { minimumValue: 1 },
      ),
    );
  }

  // Product-day spikes (quantity and revenue), grouped per product.
  const productDays = new Map<string, SeriesPoint & { revenue: number }>();
  for (const record of dated) {
    if (!record.product) continue;
    const period = dateKey(record.orderDate)!;
    const key = `${record.product}|${period}`;
    const point = productDays.get(key) ?? {
      period, value: 0, revenue: 0, product: record.product, category: record.category,
    };
    point.value += record.quantity ?? 0;
    point.revenue = round2(point.revenue + (record.revenue ?? 0));
    productDays.set(key, point);
  }
  const byProduct = new Map<string, Array<SeriesPoint & { revenue: number }>>();
  for (const point of productDays.values()) {
    const list = byProduct.get(point.product!) ?? [];
    list.push(point);
    byProduct.set(point.product!, list);
  }
  for (const [product, points] of byProduct) {
    anomalies.push(
      ...detectInSeries('product_daily_quantity', `Daily quantity for ${product}`, points, {
        minimumValue: 5,
      }),
    );
  }

  // Dedupe (same metric+period+product), strongest severity first.
  const severityRank: Record<AnomalySeverity, number> = { critical: 4, high: 3, medium: 2, low: 1 };
  const unique = new Map<string, DetectedAnomaly>();
  for (const anomaly of anomalies) {
    const key = `${anomaly.metric}|${anomaly.period}|${anomaly.product ?? ''}`;
    const existing = unique.get(key);
    if (!existing || severityRank[anomaly.severity] > severityRank[existing.severity]) {
      unique.set(key, anomaly);
    }
  }
  return [...unique.values()]
    .sort(
      (a, b) =>
        severityRank[b.severity] - severityRank[a.severity] ||
        Math.abs(b.zScore ?? 0) - Math.abs(a.zScore ?? 0) ||
        b.period.localeCompare(a.period),
    )
    .slice(0, 100);
}
