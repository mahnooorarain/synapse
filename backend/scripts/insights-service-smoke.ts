/**
 * Service-level smoke test for the insight modules with in-memory fake
 * repositories and NO Gemini key — this exercises the AI fallback path,
 * forecasting/anomaly/recommendation persistence, reports and CSV export
 * without a live database or AI credentials.
 * Run: npm run test:insights
 */
import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { AnalyticsService } from '../src/analytics/analytics.service';
import { parseDatasetFile, processRows } from '../src/datasets/data-processing';
import { GeminiClient } from '../src/insights/gemini.client';
import { InsightsService } from '../src/insights/insights.service';

const csvPath = path.join(__dirname, '..', '..', 'sample-data', 'sample-sales.csv');
const { records, qualitySummary } = processRows(
  parseDatasetFile(fs.readFileSync(csvPath), 'sample-sales.csv'),
);
const dataset = {
  id: 'dataset-1',
  ownerId: 'user-1',
  workspaceId: 'workspace-1',
  originalFileName: 'sample-sales.csv',
  rowCount: records.length,
  qualitySummary,
};

const datasetsService: any = {
  getOwned: async (userId: string, datasetId: string) => {
    assert.strictEqual(userId, 'user-1');
    assert.strictEqual(datasetId, 'dataset-1');
    return dataset;
  },
  getRecords: async () => records,
};

function fakeRepository() {
  const rows: any[] = [];
  let counter = 0;
  return {
    rows,
    create: (value: any) => ({ ...value }),
    save: async (value: any) => {
      const items = Array.isArray(value) ? value : [value];
      for (const item of items) {
        if (!item.id) item.id = `id-${++counter}`;
        item.createdAt = item.createdAt ?? new Date();
        item.updatedAt = new Date();
        const existing = rows.findIndex((row) => row.id === item.id);
        if (existing >= 0) rows[existing] = item;
        else rows.push(item);
      }
      return value;
    },
    find: async ({ where = {}, order, take }: any = {}) => {
      let result = rows.filter((row) =>
        Object.entries(where).every(([key, value]) => row[key] === value),
      );
      if (order) {
        const [[key, direction]] = Object.entries(order) as Array<[string, string]>;
        result = [...result].sort((a, b) =>
          direction === 'DESC' ? String(b[key]).localeCompare(String(a[key])) : String(a[key]).localeCompare(String(b[key])),
        );
      }
      return take ? result.slice(0, take) : result;
    },
    findOne: async ({ where = {}, order }: any = {}) => {
      const result = await (async () => {
        let found = rows.filter((row) =>
          Object.entries(where).every(([key, value]) => row[key] === value),
        );
        if (order) {
          const [[key, direction]] = Object.entries(order) as Array<[string, string]>;
          found = [...found].sort((a, b) =>
            direction === 'DESC' ? String(b[key]).localeCompare(String(a[key])) : String(a[key]).localeCompare(String(b[key])),
          );
        }
        return found;
      })();
      return result[0] ?? null;
    },
    delete: async (where: any) => {
      for (let index = rows.length - 1; index >= 0; index -= 1) {
        if (Object.entries(where).every(([key, value]) => rows[index][key] === value)) {
          rows.splice(index, 1);
        }
      }
      return { affected: 1 };
    },
    update: async () => ({ affected: 1 }),
  };
}

async function main() {
  const analyticsService = new AnalyticsService(datasetsService);
  // No GEMINI_API_KEY in config -> fallback path must be used and labelled.
  const gemini = new GeminiClient({ get: (_key: string, fallback?: string) => fallback } as any);
  assert.strictEqual(gemini.isConfigured, false);

  const conversations = fakeRepository();
  const messages = fakeRepository();
  const service = new InsightsService(
    datasetsService,
    analyticsService,
    gemini,
    conversations as any,
    messages as any,
    fakeRepository() as any,
    fakeRepository() as any,
    fakeRepository() as any,
    fakeRepository() as any,
  );

  // AI ask (fallback) + persistence + follow-up in same conversation.
  const answer = await service.askAi('user-1', 'dataset-1', 'What is my total revenue?');
  console.log('AI fallback answer:', answer.answer);
  assert.strictEqual(answer.source, 'fallback');
  assert.ok(answer.sourceLabel.includes('without AI'));
  assert.ok(answer.answer.includes('95,490'));
  assert.strictEqual(conversations.rows.length, 1);
  assert.strictEqual(messages.rows.length, 2);

  const followUp = await service.askAi(
    'user-1',
    'dataset-1',
    'Which product generated the highest revenue?',
    answer.conversationId,
  );
  assert.strictEqual(followUp.intent, 'top_products');
  assert.ok(followUp.chart && followUp.chart.type === 'bar');
  assert.strictEqual(messages.rows.length, 4);

  const history = await service.aiHistory('user-1', 'dataset-1');
  assert.strictEqual(history.conversations.length, 1);
  const conversation = await service.getConversation('user-1', answer.conversationId);
  assert.strictEqual(conversation.messages.length, 4);

  // Forecast persistence + latest lookup.
  const forecast: any = await service.generateForecast('user-1', 'dataset-1', 3);
  assert.strictEqual(forecast.forecast.length, 3);
  const latest: any = await service.latestForecast('user-1', 'dataset-1');
  assert.strictEqual(latest.id, forecast.id);

  // Anomalies persist and filter.
  const anomalies = await service.listAnomalies('user-1', 'dataset-1');
  assert.ok(anomalies.total > 0);
  assert.ok(anomalies.anomalies.some((a: any) => a.period === '2026-11-18'));
  const critical = await service.listAnomalies('user-1', 'dataset-1', 'critical');
  assert.ok(critical.anomalies.every((a: any) => a.severity === 'critical'));
  const one = await service.getAnomaly('user-1', anomalies.anomalies[0].id);
  assert.strictEqual(one.id, anomalies.anomalies[0].id);

  // Recommendations persist.
  const generated = await service.generateRecommendations('user-1', 'dataset-1');
  assert.ok(generated.recommendations.length >= 2);
  const listed = await service.listRecommendations('user-1', 'dataset-1');
  assert.strictEqual(listed.recommendations.length, generated.recommendations.length);

  // Reports + CSV export.
  const report: any = await service.generateReport('user-1', 'dataset-1', 'executive');
  assert.ok(report.summary.overview.totalRevenue > 0);
  const reports = await service.listReports('user-1');
  assert.strictEqual(reports.reports.length, 1);
  const fetched = await service.getReport('user-1', report.id);
  assert.strictEqual(fetched.id, report.id);

  const csv = await service.csvExport('user-1', 'dataset-1', 'products');
  assert.ok(csv.fileName.endsWith('-products.csv'));
  assert.ok(csv.csv.startsWith('product,revenue,profit'));
  assert.ok(csv.csv.includes('Standing Desk'));

  console.log('\nINSIGHTS SERVICE SMOKE TEST PASSED');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
