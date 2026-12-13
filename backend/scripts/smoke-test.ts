/**
 * Smoke test: parsing + column mapping + quality summary + analytics
 * against sample-data/sample-sales.csv, with NO live database.
 * Run: npm run test:smoke
 */
import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { parseDatasetFile, processRows } from '../src/datasets/data-processing';
import {
  calculateCategories,
  calculateCustomers,
  calculateOverview,
  calculateProducts,
  calculateRevenueSeries,
  calculateTrends,
} from '../src/analytics/analytics-calculations';
import { generateForecast } from '../src/insights/forecasting';
import { detectAnomalies } from '../src/insights/anomaly-detection';
import { generateRecommendations } from '../src/insights/recommendations-engine';
import {
  buildTemplateAnswer,
  chartForIntent,
  classifyIntent,
} from '../src/insights/ai-analyst';

const csvPath = path.join(__dirname, '..', '..', 'sample-data', 'sample-sales.csv');
const buffer = fs.readFileSync(csvPath);
const rows = parseDatasetFile(buffer, 'sample-sales.csv');
const { mapping, records, qualitySummary } = processRows(rows);

console.log('Mapping:', mapping);
console.log('Quality:', JSON.stringify(qualitySummary, null, 2));

assert.strictEqual(rows.length, 259, 'sample CSV should have 259 data rows');
assert.strictEqual(mapping.revenue, 'revenue');
assert.strictEqual(mapping.orderDate, 'order_date');
assert.strictEqual(mapping.customerId, 'customer_id');
assert.strictEqual(qualitySummary.duplicateRows, 2, 'documented duplicate rows must be detected');
assert.strictEqual(qualitySummary.negativeQuantities, 1, 'documented negative quantity must be detected');
assert.ok(qualitySummary.missingValues >= 3, 'documented missing values must be detected');
assert.ok(qualitySummary.invalidRows >= 1, 'invalid rows must be reported');

const maxRevenue = Math.max(...records.map((r) => r.revenue ?? 0));
assert.ok(maxRevenue > 20000, `documented revenue spike should be present, max=${maxRevenue}`);

const overview = calculateOverview(records);
console.log('Overview:', overview);
assert.ok(overview.totalRevenue > 0 && overview.totalProfit > 0, 'totals must be positive');
assert.ok(overview.totalOrders > 200, 'orders should reflect the sample rows');
assert.ok((overview.totalCustomers ?? 0) > 50, 'repeat sample customers should be counted');
assert.ok(overview.averageOrderValue !== null && overview.averageOrderValue > 0);

const { granularity, series } = calculateRevenueSeries(records);
console.log(`Revenue series (${granularity}):`, series);
assert.strictEqual(granularity, 'month', 'six months of data should bucket monthly');
assert.strictEqual(series.length, 6, 'Jul-Dec 2026 should produce six monthly points');

const products = calculateProducts(records, 5);
const categories = calculateCategories(records);
const customers = calculateCustomers(records, 5);
const trends = calculateTrends(records);
console.log('Top products:', products.map((p) => `${p.name}=${p.revenue}`).join(', '));
console.log('Categories:', categories.map((c) => `${c.name}=${c.revenue}`).join(', '));
console.log('Customers:', customers.totalCustomers, 'repeat rate', customers.repeatCustomerRate);
assert.ok(products.length === 5 && products[0].revenue >= products[1].revenue);
assert.ok(categories.length >= 4);
assert.ok((customers.repeatCustomerRate ?? 0) > 0, 'sample data has repeat customers');
assert.ok(trends.series.some((point) => point.movingAverageRevenue !== null));

// Mapping override + derived revenue/profit, and graceful missing-customer handling.
const custom = processRows(
  [{ Date: '2026-01-05', Item: 'Widget', Qty: '2', Price: '10', Cost: '12' }],
  { orderDate: 'Date', product: 'Item', quantity: 'Qty', unitPrice: 'Price', cost: 'Cost' },
);
assert.strictEqual(custom.records[0].revenue, 20, 'revenue should derive from qty x unit price');
assert.strictEqual(custom.records[0].profit, 8, 'profit should derive from revenue - cost');
assert.strictEqual(calculateCustomers(custom.records).totalCustomers, null);

// Empty / unparseable inputs must fail clearly.
assert.throws(() => parseDatasetFile(Buffer.from('a,b\n'), 'empty.csv'), /no data rows/);
assert.throws(() => parseDatasetFile(Buffer.from('hello'), 'notes.txt'), /Only CSV/);


// ---- Forecasting ----
const forecast = generateForecast(records, 3);
console.log('Forecast historical:', forecast.historical.map((p) => `${p.period}=${p.revenue}`).join(', '));
console.log('Forecast:', forecast.forecast);
console.log('Forecast model:', forecast.model);
assert.strictEqual(forecast.historical.length, 6, 'six historical months expected');
assert.strictEqual(forecast.forecast.length, 3, 'three forecast months expected');
assert.strictEqual(forecast.forecast[0].period, '2027-01');
for (const point of forecast.forecast) {
  assert.ok(point.predictedRevenue >= 0, 'forecast must not be negative');
  assert.ok(point.lowerBound <= point.predictedRevenue && point.predictedRevenue <= point.upperBound,
    'confidence range must contain the prediction');
}
assert.ok(forecast.model.backtestMapePercent !== null, 'backtest MAPE expected with 6 months');
const shortForecast = generateForecast(records.slice(0, 5), 3);
assert.strictEqual(shortForecast.forecast.length, 0, 'insufficient data must not invent a forecast');
assert.ok(shortForecast.warning?.includes('Insufficient data'));

// ---- Anomaly detection ----
const anomalies = detectAnomalies(records);
console.log('Anomalies:', anomalies.map((a) => `${a.metric}@${a.period}=${a.observedValue} (${a.severity})`).join('; '));
assert.ok(anomalies.length > 0, 'sample anomalies must be detected');
assert.ok(
  anomalies.some((a) => a.period === '2026-11-18'),
  'documented 2026-11-18 revenue spike must be detected',
);
assert.ok(
  anomalies.some((a) => a.period === '2026-10-09' && a.metric.includes('refund')),
  'documented 2026-10-09 refund cluster must be detected',
);

// ---- Recommendations ----
const refundRows = records.filter(
  (r) => /refund|return/i.test(r.paymentStatus ?? '') || (r.revenue ?? 0) < 0,
).length;
const recommendations = generateRecommendations({
  overview,
  products: calculateProducts(records, 20),
  categories,
  customers,
  anomalies,
  forecast,
  qualitySummary,
  refundRows,
  totalRows: records.length,
});
console.log('Recommendations:', recommendations.map((r) => `[${r.priority}] ${r.title}`).join('; '));
assert.ok(recommendations.length >= 2, 'sample data should produce multiple recommendations');
for (const recommendation of recommendations) {
  assert.ok(recommendation.title && recommendation.description && recommendation.suggestedAction);
  assert.ok(Object.keys(recommendation.supportingMetrics).length > 0, 'evidence metrics required');
}

// ---- AI analyst: intent + no-key fallback template answers ----
assert.strictEqual(classifyIntent('What is my total revenue?'), 'overview');
assert.strictEqual(classifyIntent('Which product generated the highest profit?'), 'top_products');
assert.strictEqual(classifyIntent('What are the expected sales next month?'), 'forecast');
assert.strictEqual(classifyIntent('Why did revenue decrease?'), 'anomalies');
assert.strictEqual(classifyIntent('Which category has the lowest profit margin?'), 'categories');
assert.strictEqual(classifyIntent('How many repeat customers do I have?'), 'customers');
assert.strictEqual(classifyIntent('What should I improve first?'), 'recommendations');
const fallbackAnswer = buildTemplateAnswer('overview', { overview });
console.log('AI fallback answer:', fallbackAnswer);
assert.ok(fallbackAnswer.includes(String(Math.round(overview.totalRevenue).toLocaleString('en-US')).split(',')[0]),
  'fallback answer must cite the computed revenue');
assert.ok(buildTemplateAnswer('forecast', forecast as unknown as Record<string, any>).includes('2027-01'));
assert.ok(buildTemplateAnswer('anomalies', { anomalies }).includes('2026-'));
assert.ok(chartForIntent('top_products', { products }) !== null);
assert.ok(chartForIntent('forecast', forecast as unknown as Record<string, any>) !== null);

console.log('\nSMOKE TEST PASSED');
