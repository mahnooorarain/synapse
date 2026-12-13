import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AnalyticsService } from '../analytics/analytics.service';
import {
  calculateCategories,
  calculateCustomers,
  calculateOverview,
  calculateProducts,
  calculateRevenueSeries,
} from '../analytics/analytics-calculations';
import { DatasetsService } from '../datasets/datasets.service';
import {
  AiIntent,
  buildTemplateAnswer,
  chartForIntent,
  classifyIntent,
  SUGGESTED_QUESTIONS,
} from './ai-analyst';
import { detectAnomalies } from './anomaly-detection';
import {
  AIConversation,
  AIMessage,
  Anomaly,
  Forecast,
  Recommendation,
  Report,
  ReportType,
} from './entities';
import { generateForecast } from './forecasting';
import { GeminiClient } from './gemini.client';
import { generateRecommendations } from './recommendations-engine';

@Injectable()
export class InsightsService {
  constructor(
    private readonly datasetsService: DatasetsService,
    private readonly analyticsService: AnalyticsService,
    private readonly gemini: GeminiClient,
    @InjectRepository(AIConversation)
    private readonly conversations: Repository<AIConversation>,
    @InjectRepository(AIMessage)
    private readonly messages: Repository<AIMessage>,
    @InjectRepository(Forecast)
    private readonly forecasts: Repository<Forecast>,
    @InjectRepository(Anomaly)
    private readonly anomaliesRepo: Repository<Anomaly>,
    @InjectRepository(Recommendation)
    private readonly recommendationsRepo: Repository<Recommendation>,
    @InjectRepository(Report)
    private readonly reportsRepo: Repository<Report>,
  ) {}

  private async ownedRecords(userId: string, datasetId: string) {
    const dataset = await this.datasetsService.getOwned(userId, datasetId);
    const records = await this.datasetsService.getRecords(datasetId);
    return { dataset, records };
  }

  private refundStats(records: Awaited<ReturnType<DatasetsService['getRecords']>>) {
    const refundRows = records.filter(
      (record) => /refund|return/i.test(record.paymentStatus ?? '') || (record.revenue ?? 0) < 0,
    ).length;
    return { refundRows, totalRows: records.length };
  }

  private buildRecommendations(
    dataset: Awaited<ReturnType<DatasetsService['getOwned']>>,
    records: Awaited<ReturnType<DatasetsService['getRecords']>>,
  ) {
    return generateRecommendations({
      overview: calculateOverview(records),
      products: calculateProducts(records, 20),
      categories: calculateCategories(records, 20),
      customers: calculateCustomers(records, 10),
      anomalies: detectAnomalies(records),
      forecast: generateForecast(records, 3),
      qualitySummary: dataset.qualitySummary,
      ...this.refundStats(records),
    });
  }

  // ---------------- Forecasting ----------------

  async generateForecast(userId: string, datasetId: string, horizonMonths = 3) {
    const { records } = await this.ownedRecords(userId, datasetId);
    const result = generateForecast(records, horizonMonths);
    const saved = await this.forecasts.save(
      this.forecasts.create({
        ownerId: userId,
        datasetId,
        horizonMonths: result.horizonMonths,
        historical: result.historical,
        forecast: result.forecast,
        model: result.model as unknown as Record<string, unknown>,
        warning: result.warning,
      }),
    );
    return saved;
  }

  async latestForecast(userId: string, datasetId: string) {
    await this.datasetsService.getOwned(userId, datasetId);
    const forecast = await this.forecasts.findOne({
      where: { ownerId: userId, datasetId },
      order: { createdAt: 'DESC' },
    });
    return forecast ?? { forecast: null, message: 'No forecast generated yet for this dataset.' };
  }

  // ---------------- Anomalies ----------------

  /**
   * Return persisted anomalies, detecting+persisting on first request.
   * Dataset records are immutable after upload, so the persisted run stays
   * valid (and anomaly ids stable for GET /anomalies/:id) until refresh=true
   * forces a re-run, which replaces the previous run.
   */
  async listAnomalies(
    userId: string,
    datasetId: string,
    severity?: string,
    metric?: string,
    refresh = false,
  ) {
    const { records } = await this.ownedRecords(userId, datasetId);
    let saved = refresh
      ? []
      : await this.anomaliesRepo.find({
          where: { ownerId: userId, datasetId },
          order: { createdAt: 'ASC' },
        });
    if (refresh || saved.length === 0) {
      const detected = detectAnomalies(records);
      await this.anomaliesRepo.delete({ ownerId: userId, datasetId });
      saved = detected.length
        ? await this.anomaliesRepo.save(
            detected.map((anomaly) =>
              this.anomaliesRepo.create({ ownerId: userId, datasetId, ...anomaly }),
            ),
          )
        : [];
    }
    const filtered = saved.filter(
      (anomaly) =>
        (!severity || anomaly.severity === severity) && (!metric || anomaly.metric === metric),
    );
    return { datasetId, total: saved.length, anomalies: filtered };
  }

  async getAnomaly(userId: string, id: string) {
    const anomaly = await this.anomaliesRepo.findOne({ where: { id, ownerId: userId } });
    if (!anomaly) throw new NotFoundException('Anomaly not found.');
    return anomaly;
  }

  // ---------------- Recommendations ----------------

  async generateRecommendations(userId: string, datasetId: string) {
    const { dataset, records } = await this.ownedRecords(userId, datasetId);
    const generated = this.buildRecommendations(dataset, records);
    await this.recommendationsRepo.delete({ ownerId: userId, datasetId });
    const saved = await this.recommendationsRepo.save(
      generated.map((item) =>
        this.recommendationsRepo.create({
          ownerId: userId,
          datasetId,
          title: item.title,
          description: item.description,
          priority: item.priority,
          supportingMetrics: item.supportingMetrics as Record<string, unknown>,
          suggestedAction: item.suggestedAction,
          category: item.category,
        }),
      ),
    );
    return { datasetId, recommendations: saved };
  }

  async listRecommendations(userId: string, datasetId: string) {
    await this.datasetsService.getOwned(userId, datasetId);
    const recommendations = await this.recommendationsRepo.find({
      where: { ownerId: userId, datasetId },
      order: { createdAt: 'ASC' },
    });
    return { datasetId, recommendations };
  }

  // ---------------- AI Data Analyst ----------------

  private async evidenceFor(
    userId: string,
    datasetId: string,
    intent: AiIntent,
  ): Promise<Record<string, any>> {
    const query = { datasetId } as never;
    switch (intent) {
      case 'revenue_trend':
        return this.analyticsService.revenue(userId, query);
      case 'top_products':
        return this.analyticsService.products(userId, query);
      case 'categories':
        return this.analyticsService.categories(userId, query);
      case 'customers':
        return this.analyticsService.customers(userId, query);
      case 'forecast': {
        const { records } = await this.ownedRecords(userId, datasetId);
        return generateForecast(records, 3) as unknown as Record<string, any>;
      }
      case 'anomalies': {
        const { records } = await this.ownedRecords(userId, datasetId);
        return { anomalies: detectAnomalies(records) };
      }
      case 'recommendations': {
        const { dataset, records } = await this.ownedRecords(userId, datasetId);
        return { recommendations: this.buildRecommendations(dataset, records) };
      }
      case 'overview':
      case 'profit':
      case 'general':
      default:
        return { overview: await this.analyticsService.overview(userId, query) };
    }
  }

  async askAi(userId: string, datasetId: string, question: string, conversationId?: string) {
    await this.datasetsService.getOwned(userId, datasetId);

    let conversation: AIConversation;
    if (conversationId) {
      const existing = await this.conversations.findOne({
        where: { id: conversationId, ownerId: userId },
      });
      if (!existing) throw new NotFoundException('Conversation not found.');
      if (existing.datasetId !== datasetId) {
        throw new BadRequestException('This conversation belongs to a different dataset.');
      }
      conversation = existing;
    } else {
      conversation = await this.conversations.save(
        this.conversations.create({
          ownerId: userId,
          datasetId,
          title: question.trim().slice(0, 120),
        }),
      );
    }

    const intent = classifyIntent(question);
    const evidence = await this.evidenceFor(userId, datasetId, intent);
    const chart = chartForIntent(intent, evidence);

    const geminiAnswer = await this.gemini.explain(question, { intent, ...evidence });
    const source = geminiAnswer ? 'gemini' : 'fallback';
    const answer = geminiAnswer ?? buildTemplateAnswer(intent, evidence);

    await this.messages.save([
      this.messages.create({
        conversationId: conversation.id,
        ownerId: userId,
        role: 'user',
        content: question.trim(),
        metadata: null,
      }),
      this.messages.create({
        conversationId: conversation.id,
        ownerId: userId,
        role: 'assistant',
        content: answer,
        metadata: {
          intent,
          evidence,
          chart,
          source,
          model: geminiAnswer ? this.gemini.model : null,
        } as Record<string, unknown>,
      }),
    ]);
    // Touch updatedAt so history sorts by recent activity.
    await this.conversations.update({ id: conversation.id }, { title: conversation.title });

    return {
      conversationId: conversation.id,
      datasetId,
      question: question.trim(),
      answer,
      intent,
      evidence,
      chart,
      source,
      sourceLabel:
        source === 'gemini'
          ? `Explained by Gemini (${this.gemini.model}) from backend-calculated evidence`
          : 'Generated from backend-calculated evidence without AI (no Gemini key configured or AI unavailable)',
      suggestedQuestions: SUGGESTED_QUESTIONS,
    };
  }

  async aiHistory(userId: string, datasetId?: string) {
    if (datasetId) await this.datasetsService.getOwned(userId, datasetId);
    const conversations = await this.conversations.find({
      where: datasetId ? { ownerId: userId, datasetId } : { ownerId: userId },
      order: { updatedAt: 'DESC' },
      take: 50,
    });
    return { conversations, suggestedQuestions: SUGGESTED_QUESTIONS };
  }

  async getConversation(userId: string, id: string) {
    const conversation = await this.conversations.findOne({
      where: { id, ownerId: userId },
    });
    if (!conversation) throw new NotFoundException('Conversation not found.');
    const messages = await this.messages.find({
      where: { conversationId: id, ownerId: userId },
      order: { createdAt: 'ASC' },
    });
    return { conversation, messages };
  }

  // ---------------- Reports ----------------

  async generateReport(userId: string, datasetId: string, type: ReportType) {
    const { dataset, records } = await this.ownedRecords(userId, datasetId);
    const overview = calculateOverview(records);
    const revenue = calculateRevenueSeries(records);
    const products = calculateProducts(records, 10);
    const categories = calculateCategories(records, 10);
    const customers = calculateCustomers(records, 10);
    const forecast = generateForecast(records, 3);
    const anomalies = detectAnomalies(records);
    const recommendations = this.buildRecommendations(dataset, records);

    const titles: Record<ReportType, string> = {
      executive: 'Executive Summary Report',
      sales: 'Sales Report',
      revenue: 'Revenue Report',
      products: 'Product Performance Report',
      forecast: 'Forecast Report',
      'ai-insights': 'AI Insights Report',
    };

    const summary: Record<string, unknown> = {
      generatedAt: new Date().toISOString(),
      dataset: {
        id: dataset.id,
        fileName: dataset.originalFileName,
        rowCount: dataset.rowCount,
        qualitySummary: dataset.qualitySummary,
      },
      overview,
    };

    if (type === 'executive' || type === 'sales') {
      summary.revenueSeries = revenue;
      summary.topProducts = products.slice(0, 5);
      summary.categories = categories;
      summary.customers = customers;
      summary.recommendations = recommendations.slice(0, 5);
    }
    if (type === 'revenue') {
      summary.revenueSeries = revenue;
      summary.categories = categories;
    }
    if (type === 'products') {
      summary.products = products;
      summary.categories = categories;
    }
    if (type === 'forecast') {
      summary.forecast = forecast;
      summary.revenueSeries = revenue;
    }
    if (type === 'ai-insights') {
      summary.anomalies = anomalies.slice(0, 20);
      summary.recommendations = recommendations;
      summary.forecast = forecast;
      const recentConversations = await this.conversations.find({
        where: { ownerId: userId, datasetId },
        order: { updatedAt: 'DESC' },
        take: 5,
      });
      summary.aiConversations = recentConversations.map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        updatedAt: conversation.updatedAt,
      }));
      summary.note =
        recentConversations.length === 0
          ? 'No AI analyst conversations yet for this dataset; insights above are rule/statistical results from your data.'
          : 'Insights combine statistical detection, rule-based recommendations, and your AI analyst conversations.';
    }

    const report = await this.reportsRepo.save(
      this.reportsRepo.create({
        ownerId: userId,
        datasetId,
        type,
        title: `${titles[type]} — ${dataset.originalFileName}`,
        summary,
      }),
    );
    return report;
  }

  async listReports(userId: string) {
    const reports = await this.reportsRepo.find({
      where: { ownerId: userId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    // List view does not need the full summary payload.
    return {
      reports: reports.map(({ summary, ...rest }) => ({
        ...rest,
        hasSummary: Boolean(summary),
      })),
    };
  }

  async getReport(userId: string, id: string) {
    const report = await this.reportsRepo.findOne({ where: { id, ownerId: userId } });
    if (!report) throw new NotFoundException('Report not found.');
    return report;
  }

  async csvExport(
    userId: string,
    datasetId: string,
    kind: 'records' | 'products' | 'categories' | 'revenue' = 'records',
  ): Promise<{ fileName: string; csv: string }> {
    const { dataset, records } = await this.ownedRecords(userId, datasetId);
    const escape = (value: unknown): string => {
      if (value === null || value === undefined) return '';
      const text = String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const toCsv = (headers: string[], rows: unknown[][]) =>
      [headers.join(','), ...rows.map((row) => row.map(escape).join(','))].join('\n');

    const baseName = dataset.originalFileName.replace(/\.[^.]+$/, '');
    switch (kind) {
      case 'products': {
        const products = calculateProducts(records, 1000);
        return {
          fileName: `${baseName}-products.csv`,
          csv: toCsv(
            ['product', 'revenue', 'profit', 'cost', 'quantity', 'orders', 'profit_margin_percent'],
            products.map((p) => [p.name, p.revenue, p.profit, p.cost, p.quantity, p.orders, p.profitMargin]),
          ),
        };
      }
      case 'categories': {
        const categories = calculateCategories(records, 1000);
        return {
          fileName: `${baseName}-categories.csv`,
          csv: toCsv(
            ['category', 'revenue', 'profit', 'cost', 'quantity', 'orders', 'profit_margin_percent'],
            categories.map((c) => [c.name, c.revenue, c.profit, c.cost, c.quantity, c.orders, c.profitMargin]),
          ),
        };
      }
      case 'revenue': {
        const { series } = calculateRevenueSeries(records);
        return {
          fileName: `${baseName}-revenue.csv`,
          csv: toCsv(
            ['period', 'revenue', 'profit', 'orders'],
            series.map((point) => [point.period, point.revenue, point.profit, point.orders]),
          ),
        };
      }
      case 'records':
      default:
        return {
          fileName: `${baseName}-records.csv`,
          csv: toCsv(
            [
              'order_id', 'order_date', 'product', 'category', 'quantity', 'unit_price',
              'revenue', 'cost', 'profit', 'customer_id', 'region', 'payment_status',
            ],
            records.map((record) => [
              record.orderId,
              record.orderDate ? String(record.orderDate).slice(0, 10) : null,
              record.product,
              record.category,
              record.quantity,
              record.unitPrice,
              record.revenue,
              record.cost,
              record.profit,
              record.customerId,
              record.region,
              record.paymentStatus,
            ]),
          ),
        };
    }
  }
}
