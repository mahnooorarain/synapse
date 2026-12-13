import { round2 } from '../datasets/data-processing';

/**
 * Pure analytics calculations over normalized data records.
 * The AI analyst (next phase) must use these backend results — it never
 * calculates official metrics itself.
 */
export interface AnalyticsRecord {
  orderId: string | null;
  orderDate: string | Date | null;
  product: string | null;
  category: string | null;
  quantity: number | null;
  unitPrice: number | null;
  revenue: number | null;
  cost: number | null;
  profit: number | null;
  customerId: string | null;
  region: string | null;
  paymentStatus: string | null;
}

const sum = (values: Array<number | null>): number =>
  round2(values.reduce<number>((total, value) => total + (value ?? 0), 0));

function dateKey(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export interface Overview {
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  profitMargin: number | null;
  totalOrders: number;
  totalCustomers: number | null;
  averageOrderValue: number | null;
  revenueGrowthPercent: number | null;
  recordCount: number;
  notes: string[];
}

export function calculateOverview(
  records: AnalyticsRecord[],
  previousRecords: AnalyticsRecord[] = [],
): Overview {
  const notes: string[] = [];
  const totalRevenue = sum(records.map((r) => r.revenue));
  const totalCost = sum(records.map((r) => r.cost));
  const totalProfit = sum(records.map((r) => r.profit));
  const orderIds = new Set(records.map((r) => r.orderId).filter(Boolean));
  const totalOrders = orderIds.size > 0 ? orderIds.size : records.length;
  if (orderIds.size === 0 && records.length > 0) {
    notes.push('No order ID column was mapped, so each row is counted as one order.');
  }
  const customerIds = new Set(records.map((r) => r.customerId).filter(Boolean));
  const totalCustomers = customerIds.size > 0 ? customerIds.size : null;
  if (totalCustomers === null) notes.push('No customer column was mapped, so customer metrics are unavailable.');

  const previousRevenue = sum(previousRecords.map((r) => r.revenue));
  const revenueGrowthPercent =
    previousRecords.length > 0 && previousRevenue !== 0
      ? round2(((totalRevenue - previousRevenue) / Math.abs(previousRevenue)) * 100)
      : null;
  if (revenueGrowthPercent === null) {
    notes.push('Growth needs a previous period with revenue; it is unavailable for this range.');
  }

  return {
    totalRevenue,
    totalCost,
    totalProfit,
    profitMargin: totalRevenue !== 0 ? round2((totalProfit / totalRevenue) * 100) : null,
    totalOrders,
    totalCustomers,
    averageOrderValue: totalOrders > 0 ? round2(totalRevenue / totalOrders) : null,
    revenueGrowthPercent,
    recordCount: records.length,
    notes,
  };
}

export interface RevenuePoint {
  period: string;
  revenue: number;
  profit: number;
  orders: number;
}

/** Daily series for ranges up to ~92 days, monthly for longer ranges. */
export function calculateRevenueSeries(records: AnalyticsRecord[]): {
  granularity: 'day' | 'month';
  series: RevenuePoint[];
} {
  const dated = records
    .map((record) => ({ record, date: dateKey(record.orderDate) }))
    .filter((item): item is { record: AnalyticsRecord; date: string } => item.date !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (dated.length === 0) return { granularity: 'month', series: [] };

  const spanDays =
    (new Date(dated[dated.length - 1].date).getTime() - new Date(dated[0].date).getTime()) / 86400000;
  const granularity: 'day' | 'month' = spanDays <= 92 ? 'day' : 'month';

  const buckets = new Map<string, RevenuePoint>();
  for (const { record, date } of dated) {
    const period = granularity === 'day' ? date : date.slice(0, 7);
    const bucket = buckets.get(period) ?? { period, revenue: 0, profit: 0, orders: 0 };
    bucket.revenue = round2(bucket.revenue + (record.revenue ?? 0));
    bucket.profit = round2(bucket.profit + (record.profit ?? 0));
    bucket.orders += 1;
    buckets.set(period, bucket);
  }
  return { granularity, series: [...buckets.values()].sort((a, b) => a.period.localeCompare(b.period)) };
}

export interface GroupPerformance {
  name: string;
  revenue: number;
  profit: number;
  cost: number;
  quantity: number;
  orders: number;
  profitMargin: number | null;
}

function groupPerformance(
  records: AnalyticsRecord[],
  key: 'product' | 'category',
  limit: number,
): GroupPerformance[] {
  const groups = new Map<string, GroupPerformance>();
  for (const record of records) {
    const name = record[key]?.trim();
    if (!name) continue;
    const group = groups.get(name) ?? {
      name, revenue: 0, profit: 0, cost: 0, quantity: 0, orders: 0, profitMargin: null,
    };
    group.revenue = round2(group.revenue + (record.revenue ?? 0));
    group.profit = round2(group.profit + (record.profit ?? 0));
    group.cost = round2(group.cost + (record.cost ?? 0));
    group.quantity += record.quantity ?? 0;
    group.orders += 1;
    groups.set(name, group);
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      profitMargin: group.revenue !== 0 ? round2((group.profit / group.revenue) * 100) : null,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit);
}

export const calculateProducts = (records: AnalyticsRecord[], limit = 10) =>
  groupPerformance(records, 'product', limit);
export const calculateCategories = (records: AnalyticsRecord[], limit = 20) =>
  groupPerformance(records, 'category', limit);

export interface CustomerAnalytics {
  totalCustomers: number | null;
  repeatCustomers: number | null;
  repeatCustomerRate: number | null;
  topCustomers: Array<{ customerId: string; revenue: number; profit: number; orders: number }>;
  note: string | null;
}

export function calculateCustomers(records: AnalyticsRecord[], limit = 10): CustomerAnalytics {
  const customers = new Map<string, { customerId: string; revenue: number; profit: number; orders: number }>();
  for (const record of records) {
    if (!record.customerId) continue;
    const customer = customers.get(record.customerId) ?? {
      customerId: record.customerId, revenue: 0, profit: 0, orders: 0,
    };
    customer.revenue = round2(customer.revenue + (record.revenue ?? 0));
    customer.profit = round2(customer.profit + (record.profit ?? 0));
    customer.orders += 1;
    customers.set(record.customerId, customer);
  }
  if (customers.size === 0) {
    return {
      totalCustomers: null,
      repeatCustomers: null,
      repeatCustomerRate: null,
      topCustomers: [],
      note: 'No customer column was mapped in this dataset, so customer analytics are unavailable.',
    };
  }
  const repeatCustomers = [...customers.values()].filter((c) => c.orders > 1).length;
  return {
    totalCustomers: customers.size,
    repeatCustomers,
    repeatCustomerRate: round2((repeatCustomers / customers.size) * 100),
    topCustomers: [...customers.values()].sort((a, b) => b.revenue - a.revenue).slice(0, limit),
    note: null,
  };
}

export interface TrendPoint extends RevenuePoint {
  movingAverageRevenue: number | null;
}

/** Revenue series with a trailing moving average (default window 3 periods). */
export function calculateTrends(records: AnalyticsRecord[], windowSize = 3): {
  granularity: 'day' | 'month';
  windowSize: number;
  series: TrendPoint[];
} {
  const { granularity, series } = calculateRevenueSeries(records);
  return {
    granularity,
    windowSize,
    series: series.map((point, index) => {
      const window = series.slice(Math.max(0, index - windowSize + 1), index + 1);
      return {
        ...point,
        movingAverageRevenue:
          window.length === windowSize
            ? round2(window.reduce((total, item) => total + item.revenue, 0) / windowSize)
            : null,
      };
    }),
  };
}
