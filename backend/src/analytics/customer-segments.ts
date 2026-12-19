import { round2 } from '../datasets/data-processing';
import type { AnalyticsRecord } from './analytics-calculations';

/**
 * RFM-style customer segmentation over real dataset records.
 *
 * Method (labelled in the API response): each customer is scored 1-5 on
 * Recency (days since their last order, measured from the latest order
 * date present in the dataset — not from today, so old datasets still
 * segment sensibly), Frequency (distinct orders) and Monetary (total
 * revenue). Scores are percentile ranks within this dataset, with tied
 * values sharing a score. Fixed rules on those scores assign one segment:
 *   Champions  R>=4, F>=4, M>=4
 *   Loyal      F>=4 and R>=3 (and not Champions)
 *   At-risk    R<=2 and (F>=3 or M>=3) — used to buy, gone quiet
 *   New        R>=4 and F<=2 — bought recently, not often yet
 *   Regular    everyone else
 */

export const CUSTOMER_SEGMENT_METHOD =
  'RFM rule-based segmentation: recency (days since last order, from the latest order date in the dataset), ' +
  'frequency (distinct orders) and monetary (total revenue) scored 1-5 by percentile within this dataset, ' +
  'then grouped by fixed rules into Champions / Loyal / At-risk / New / Regular.';

export interface CustomerSegment {
  segment: string;
  name: string;
  description: string;
  customerCount: number;
  count: number;
  percentage: number;
  revenue: number;
  averageSpend: number | null;
  avgRecencyDays: number | null;
  avgFrequency: number | null;
  /** Highest-spending customers in the segment (max 10), for display. */
  topCustomerIds: string[];
}

export interface CustomerSegmentsResult {
  method: string;
  referenceDate: string | null;
  totalCustomers: number | null;
  totalRevenue: number | null;
  segments: CustomerSegment[];
  note: string | null;
}

const SEGMENT_DEFS: Array<{ segment: string; description: string }> = [
  { segment: 'Champions', description: 'Bought recently, buy often, and spend the most.' },
  { segment: 'Loyal', description: 'Buy often and have bought recently.' },
  { segment: 'At-risk', description: 'Used to buy often or spend well, but have not bought for a while.' },
  { segment: 'New', description: 'Bought recently but only once or twice so far.' },
  { segment: 'Regular', description: 'Everyone else: occasional or mid-value customers.' },
];

interface CustomerStats {
  customerId: string;
  revenue: number;
  orders: Set<string>;
  rowCount: number;
  lastDate: string | null;
}

function dateKey(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

/**
 * Percentile score 1-5 where a higher raw value is better. Ties share the
 * score of the best rank they occupy, so e.g. every one-order customer gets
 * the same frequency score.
 */
function percentileScores(values: number[]): number[] {
  const n = values.length;
  if (n === 1) return [3];
  return values.map((value) => {
    const worse = values.filter((other) => other < value).length;
    const pct = worse / (n - 1); // 0 = worst in dataset, 1 = best
    return Math.min(5, Math.floor(pct * 5) + 1);
  });
}

export function calculateCustomerSegments(records: AnalyticsRecord[]): CustomerSegmentsResult {
  const customers = new Map<string, CustomerStats>();
  let referenceDate: string | null = null;
  for (const record of records) {
    const date = dateKey(record.orderDate);
    if (date && (!referenceDate || date > referenceDate)) referenceDate = date;
    if (!record.customerId) continue;
    const stats = customers.get(record.customerId) ?? {
      customerId: record.customerId,
      revenue: 0,
      orders: new Set<string>(),
      rowCount: 0,
      lastDate: null,
    };
    stats.revenue = round2(stats.revenue + (record.revenue ?? 0));
    if (record.orderId) stats.orders.add(record.orderId);
    stats.rowCount += 1;
    if (date && (!stats.lastDate || date > stats.lastDate)) stats.lastDate = date;
    customers.set(record.customerId, stats);
  }

  if (customers.size === 0) {
    return {
      method: CUSTOMER_SEGMENT_METHOD,
      referenceDate,
      totalCustomers: null,
      totalRevenue: null,
      segments: [],
      note: 'No customer column was mapped in this dataset, so customer segments are unavailable.',
    };
  }

  const list = [...customers.values()].map((stats) => {
    const frequency = stats.orders.size > 0 ? stats.orders.size : stats.rowCount;
    const recencyDays =
      referenceDate && stats.lastDate
        ? Math.round(
            (new Date(`${referenceDate}T00:00:00Z`).getTime() -
              new Date(`${stats.lastDate}T00:00:00Z`).getTime()) /
              86400000,
          )
        : null;
    return { ...stats, frequency, recencyDays };
  });

  const frequencyScores = percentileScores(list.map((c) => c.frequency));
  const monetaryScores = percentileScores(list.map((c) => c.revenue));
  // Recency: fewer days is better, so score the negated value. Customers
  // with no dated orders get no recency score (null) and are treated as
  // mid-recency by the rules, never as New or At-risk on recency alone.
  const dated = list.filter((c) => c.recencyDays !== null);
  const recencyScoreById = new Map<string, number>();
  percentileScores(dated.map((c) => -(c.recencyDays as number))).forEach((score, index) =>
    recencyScoreById.set(dated[index].customerId, score),
  );

  const buckets = new Map<string, typeof list>();
  for (const def of SEGMENT_DEFS) buckets.set(def.segment, []);
  list.forEach((customer, index) => {
    const r = recencyScoreById.get(customer.customerId) ?? null;
    const f = frequencyScores[index];
    const m = monetaryScores[index];
    const rForRules = r ?? 3;
    let segment = 'Regular';
    if (rForRules >= 4 && f >= 4 && m >= 4) segment = 'Champions';
    else if (f >= 4 && rForRules >= 3) segment = 'Loyal';
    else if (r !== null && r <= 2 && (f >= 3 || m >= 3)) segment = 'At-risk';
    else if (r !== null && r >= 4 && f <= 2) segment = 'New';
    buckets.get(segment)!.push(customer);
  });

  const totalRevenue = round2(list.reduce((total, c) => total + c.revenue, 0));
  const segments: CustomerSegment[] = SEGMENT_DEFS.map((def) => {
    const members = buckets.get(def.segment)!;
    const revenue = round2(members.reduce((total, c) => total + c.revenue, 0));
    const recencies = members
      .map((c) => c.recencyDays)
      .filter((value): value is number => value !== null);
    return {
      segment: def.segment,
      name: def.segment,
      description: def.description,
      customerCount: members.length,
      count: members.length,
      percentage: round2((members.length / list.length) * 100),
      revenue,
      averageSpend: members.length > 0 ? round2(revenue / members.length) : null,
      avgRecencyDays:
        recencies.length > 0
          ? round2(recencies.reduce((total, value) => total + value, 0) / recencies.length)
          : null,
      avgFrequency:
        members.length > 0
          ? round2(members.reduce((total, c) => total + c.frequency, 0) / members.length)
          : null,
      topCustomerIds: [...members]
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10)
        .map((c) => c.customerId),
    };
  });

  return {
    method: CUSTOMER_SEGMENT_METHOD,
    referenceDate,
    totalCustomers: list.length,
    totalRevenue,
    segments,
    note:
      referenceDate === null
        ? 'This dataset has no order dates, so recency could not be measured; segments use frequency and spend only.'
        : null,
  };
}
