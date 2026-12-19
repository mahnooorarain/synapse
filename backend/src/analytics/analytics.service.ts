import { BadRequestException, Injectable } from '@nestjs/common';
import { DatasetsService } from '../datasets/datasets.service';
import { round2 } from '../datasets/data-processing';
import {
  calculateCategories,
  calculateCustomers,
  calculateOverview,
  calculateProducts,
  calculateRevenueSeries,
  calculateTrends,
} from './analytics-calculations';
import { calculateCustomerSegments } from './customer-segments';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly datasetsService: DatasetsService) {}

  private async recordsFor(userId: string, query: AnalyticsQueryDto) {
    if (query.startDate && query.endDate && query.startDate > query.endDate) {
      throw new BadRequestException('startDate must be before endDate.');
    }
    const dataset = await this.datasetsService.getOwned(userId, query.datasetId);
    const records = await this.datasetsService.getRecords(
      query.datasetId,
      query.startDate,
      query.endDate,
    );
    return { dataset, records };
  }

  async overview(userId: string, query: AnalyticsQueryDto) {
    const { dataset, records } = await this.recordsFor(userId, query);

    // Growth: compare against the previous equal-length period. When no
    // range is selected, compare the latest month in the data with the
    // month before it (labelled in growthBasis, totals stay for all data).
    let previousRecords: typeof records = [];
    let growthBasis: string | null = null;
    let currentForGrowth: typeof records | null = null;

    if (query.startDate && query.endDate) {
      const lengthDays =
        Math.round(
          (new Date(query.endDate).getTime() - new Date(query.startDate).getTime()) / 86400000,
        ) + 1;
      previousRecords = await this.datasetsService.getRecords(
        query.datasetId,
        addDays(query.startDate, -lengthDays),
        addDays(query.startDate, -1),
      );
      growthBasis = `${query.startDate} to ${query.endDate} vs previous ${lengthDays} days`;
    } else if (!query.startDate && !query.endDate) {
      const dates = records.map((r) => r.orderDate).filter(Boolean).sort() as string[];
      if (dates.length > 0) {
        const latestMonth = dates[dates.length - 1].slice(0, 7);
        const [year, month] = latestMonth.split('-').map(Number);
        const previousMonthDate = new Date(Date.UTC(year, month - 2, 1));
        const previousMonth = previousMonthDate.toISOString().slice(0, 7);
        currentForGrowth = records.filter((r) => r.orderDate?.startsWith(latestMonth));
        previousRecords = records.filter((r) => r.orderDate?.startsWith(previousMonth));
        growthBasis = `${latestMonth} vs ${previousMonth} revenue`;
      }
    }

    const overview = calculateOverview(records, previousRecords);
    if (currentForGrowth) {
      const currentRevenue = round2(
        currentForGrowth.reduce((total, r) => total + (r.revenue ?? 0), 0),
      );
      const previousRevenue = round2(
        previousRecords.reduce((total, r) => total + (r.revenue ?? 0), 0),
      );
      overview.revenueGrowthPercent =
        previousRevenue !== 0
          ? round2(((currentRevenue - previousRevenue) / Math.abs(previousRevenue)) * 100)
          : null;
      overview.notes = overview.notes.filter(
        (note) => !note.startsWith('Growth needs'),
      );
      if (overview.revenueGrowthPercent === null) {
        overview.notes.push('Growth is unavailable because the previous month has no revenue.');
      }
    }

    return { datasetId: dataset.id, ...overview, growthBasis };
  }

  async revenue(userId: string, query: AnalyticsQueryDto) {
    const { records } = await this.recordsFor(userId, query);
    return calculateRevenueSeries(records);
  }

  async products(userId: string, query: AnalyticsQueryDto) {
    const { records } = await this.recordsFor(userId, query);
    return { products: calculateProducts(records, query.limit ?? 10) };
  }

  async categories(userId: string, query: AnalyticsQueryDto) {
    const { records } = await this.recordsFor(userId, query);
    return { categories: calculateCategories(records, query.limit ?? 20) };
  }

  async customers(userId: string, query: AnalyticsQueryDto) {
    const { records } = await this.recordsFor(userId, query);
    return calculateCustomers(records, query.limit ?? 10);
  }

  async customerSegments(userId: string, query: AnalyticsQueryDto) {
    const { dataset, records } = await this.recordsFor(userId, query);
    return { datasetId: dataset.id, ...calculateCustomerSegments(records) };
  }

  async trends(userId: string, query: AnalyticsQueryDto) {
    const { records } = await this.recordsFor(userId, query);
    return calculateTrends(records);
  }
}
