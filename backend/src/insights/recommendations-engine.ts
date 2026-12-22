import {
  CustomerAnalytics,
  GroupPerformance,
  Overview,
} from '../analytics/analytics-calculations';
import { round2 } from '../datasets/data-processing';
import { DetectedAnomaly } from './anomaly-detection';
import { ForecastResult } from './forecasting';

/**
 * Rule-based recommendations generated only from real calculated metrics.
 * Wording is intentionally deterministic (not LLM-polished) so evidence
 * numbers can never drift from the analytics that produced them.
 */

export type RecommendationPriority = 'high' | 'medium' | 'low';

export interface GeneratedRecommendation {
  title: string;
  description: string;
  priority: RecommendationPriority;
  supportingMetrics: Record<string, number | string | null>;
  suggestedAction: string;
  category: string;
}

export interface RecommendationInput {
  overview: Overview;
  products: GroupPerformance[];
  categories: GroupPerformance[];
  customers: CustomerAnalytics;
  anomalies: DetectedAnomaly[];
  forecast: ForecastResult | null;
  qualitySummary?: {
    duplicateRows?: number;
    missingValues?: number;
    invalidRows?: number;
    totalRows?: number;
  } | null;
  refundRows?: number;
  totalRows?: number;
}

export function generateRecommendations(input: RecommendationInput): GeneratedRecommendation[] {
  const recommendations: GeneratedRecommendation[] = [];
  const { overview, products, categories, customers, anomalies, forecast } = input;

  // 1. Product concentration risk.
  const topProduct = products[0];
  if (topProduct && overview.totalRevenue > 0) {
    const share = round2((topProduct.revenue / overview.totalRevenue) * 100);
    if (share >= 25) {
      recommendations.push({
        title: `Reduce dependence on ${topProduct.name}`,
        description:
          `${topProduct.name} generated ${share}% of total revenue (${topProduct.revenue} of ${overview.totalRevenue}). ` +
          'A stock-out, price change, or demand drop for this single product would hit overall revenue hard.',
        priority: share >= 40 ? 'high' : 'medium',
        supportingMetrics: {
          product: topProduct.name,
          productRevenue: topProduct.revenue,
          totalRevenue: overview.totalRevenue,
          revenueSharePercent: share,
        },
        suggestedAction:
          'Promote the next-best products, bundle them with the top seller, and keep safety stock for the top product while diversifying the range.',
        category: 'product',
      });
    }
  }

  // 2. Low-margin category with meaningful revenue.
  const lowMargin = categories
    .filter((category) => category.profitMargin !== null && category.revenue > 0)
    .sort((a, b) => (a.profitMargin ?? 0) - (b.profitMargin ?? 0))[0];
  if (lowMargin && lowMargin.profitMargin !== null) {
    const overallMargin = overview.profitMargin;
    if (lowMargin.profitMargin < 10 || (overallMargin !== null && lowMargin.profitMargin < overallMargin - 10)) {
      recommendations.push({
        title: `Improve margin in ${lowMargin.name}`,
        description:
          `${lowMargin.name} earned ${lowMargin.revenue} revenue but only ${lowMargin.profit} profit ` +
          `(${lowMargin.profitMargin}% margin${overallMargin !== null ? ` vs ${overallMargin}% overall` : ''}).`,
        priority: lowMargin.profitMargin < 5 ? 'high' : 'medium',
        supportingMetrics: {
          category: lowMargin.name,
          categoryRevenue: lowMargin.revenue,
          categoryProfit: lowMargin.profit,
          categoryMarginPercent: lowMargin.profitMargin,
          overallMarginPercent: overallMargin,
        },
        suggestedAction:
          'Review supplier costs and pricing in this category, reduce discounting, and push higher-margin items within it.',
        category: 'margin',
      });
    }
  }

  // 3. High-margin product to scale.
  const scalable = products
    .filter((product) => product.profitMargin !== null && product.revenue > 0)
    .sort((a, b) => (b.profitMargin ?? 0) - (a.profitMargin ?? 0))[0];
  if (scalable && scalable.profitMargin !== null && scalable.profitMargin >= 35 && scalable.name !== topProduct?.name) {
    recommendations.push({
      title: `Scale up ${scalable.name}`,
      description:
        `${scalable.name} has a ${scalable.profitMargin}% profit margin on ${scalable.revenue} revenue ` +
        `(${scalable.quantity} units across ${scalable.orders} orders), well above typical margin.`,
      priority: 'medium',
      supportingMetrics: {
        product: scalable.name,
        productRevenue: scalable.revenue,
        productProfit: scalable.profit,
        marginPercent: scalable.profitMargin,
        quantity: scalable.quantity,
      },
      suggestedAction:
        'Increase visibility and stock for this product and test a small price increase to see if demand holds.',
      category: 'product',
    });
  }

  // 4. Repeat-customer rate.
  if (customers.repeatCustomerRate !== null && customers.totalCustomers) {
    if (customers.repeatCustomerRate < 30) {
      recommendations.push({
        title: 'Improve customer retention',
        description:
          `Only ${customers.repeatCustomerRate}% of ${customers.totalCustomers} customers ordered more than once ` +
          `(${customers.repeatCustomers} repeat customers). Acquiring new customers is usually costlier than retaining existing ones.`,
        priority: customers.repeatCustomerRate < 15 ? 'high' : 'medium',
        supportingMetrics: {
          totalCustomers: customers.totalCustomers,
          repeatCustomers: customers.repeatCustomers,
          repeatCustomerRatePercent: customers.repeatCustomerRate,
        },
        suggestedAction:
          'Add a follow-up offer after first purchase, a loyalty discount, and reminder campaigns for one-time buyers.',
        category: 'customers',
      });
    } else if (customers.repeatCustomerRate >= 50) {
      recommendations.push({
        title: 'Reward your loyal customer base',
        description:
          `${customers.repeatCustomerRate}% of ${customers.totalCustomers} customers are repeat buyers, ` +
          'which is a strong retention signal worth protecting.',
        priority: 'low',
        supportingMetrics: {
          totalCustomers: customers.totalCustomers,
          repeatCustomers: customers.repeatCustomers,
          repeatCustomerRatePercent: customers.repeatCustomerRate,
        },
        suggestedAction:
          'Launch a simple loyalty tier or early-access offers for repeat customers to keep this rate high.',
        category: 'customers',
      });
    }
  }

  // 5. Revenue growth direction.
  if (overview.revenueGrowthPercent !== null) {
    if (overview.revenueGrowthPercent < -5) {
      recommendations.push({
        title: 'Investigate the revenue decline',
        description:
          `Revenue changed by ${overview.revenueGrowthPercent}% versus the previous period. ` +
          'Check whether the drop comes from fewer orders, lower average order value, or specific products/categories.',
        priority: overview.revenueGrowthPercent < -20 ? 'high' : 'medium',
        supportingMetrics: {
          revenueGrowthPercent: overview.revenueGrowthPercent,
          totalRevenue: overview.totalRevenue,
          totalOrders: overview.totalOrders,
          averageOrderValue: overview.averageOrderValue,
        },
        suggestedAction:
          'Compare product and category performance between periods, then run a targeted promotion on the declining segments.',
        category: 'growth',
      });
    } else if (overview.revenueGrowthPercent > 10) {
      recommendations.push({
        title: 'Prepare inventory for continued growth',
        description:
          `Revenue grew ${overview.revenueGrowthPercent}% versus the previous period, ` +
          `reaching ${overview.totalRevenue} across ${overview.totalOrders} orders.`,
        priority: 'medium',
        supportingMetrics: {
          revenueGrowthPercent: overview.revenueGrowthPercent,
          totalRevenue: overview.totalRevenue,
          totalOrders: overview.totalOrders,
        },
        suggestedAction:
          'Increase stock of the top sellers before the next period and confirm supplier lead times can handle higher volume.',
        category: 'growth',
      });
    }
  }

  // 6. Serious anomalies need follow-up.
  const serious = anomalies.filter((anomaly) => anomaly.severity === 'critical' || anomaly.severity === 'high');
  if (serious.length > 0) {
    const worst = serious[0];
    recommendations.push({
      title: 'Review unusual trading patterns',
      description:
        `${serious.length} high-severity anomal${serious.length === 1 ? 'y was' : 'ies were'} detected. ` +
        `The most serious: ${worst.metric.replace(/_/g, ' ')} on ${worst.period} reached ${worst.observedValue} ` +
        `(usual range ${Math.max(0, worst.expectedLow)} to ${worst.expectedHigh}).`,
      priority: 'high',
      supportingMetrics: {
        seriousAnomalies: serious.length,
        totalAnomalies: anomalies.length,
        worstMetric: worst.metric,
        worstPeriod: worst.period,
        worstObservedValue: worst.observedValue,
      },
      suggestedAction:
        'Open the Anomalies page, verify these periods against invoices/refund records, and fix any data-entry errors before relying on forecasts.',
      category: 'anomalies',
    });
  }

  // 7. Refund rate.
  if (input.refundRows !== undefined && input.totalRows && input.totalRows > 0) {
    const refundRate = round2((input.refundRows / input.totalRows) * 100);
    if (refundRate >= 2) {
      recommendations.push({
        title: 'Reduce refunds',
        description:
          `${input.refundRows} of ${input.totalRows} records (${refundRate}%) are refunds/returns, ` +
          'which directly reduces revenue and signals product or expectation problems.',
        priority: refundRate >= 5 ? 'high' : 'medium',
        supportingMetrics: {
          refundRows: input.refundRows,
          totalRows: input.totalRows,
          refundRatePercent: refundRate,
        },
        suggestedAction:
          'Check which products are refunded most, review their descriptions/quality, and add a pre-dispatch quality check.',
        category: 'operations',
      });
    }
  }

  // 8. Forecast outlook.
  if (forecast && forecast.forecast.length > 0 && forecast.historical.length > 0) {
    const lastActual = forecast.historical[forecast.historical.length - 1].revenue;
    const nextForecast = forecast.forecast[0].predictedRevenue;
    if (lastActual > 0) {
      const change = round2(((nextForecast - lastActual) / lastActual) * 100);
      if (change <= -10) {
        recommendations.push({
          title: 'Plan for a softer next month',
          description:
            `The forecast for ${forecast.forecast[0].period} is ${nextForecast}, about ${Math.abs(change)}% below ` +
            `the latest actual month (${lastActual}). This is a statistical estimate, not a guarantee.`,
          priority: 'medium',
          supportingMetrics: {
            forecastPeriod: forecast.forecast[0].period,
            forecastRevenue: nextForecast,
            latestActualRevenue: lastActual,
            changePercent: change,
            backtestMapePercent: forecast.model.backtestMapePercent,
          },
          suggestedAction:
            'Delay non-essential inventory purchases and prepare a promotion to support demand next month.',
          category: 'forecast',
        });
      } else if (change >= 10) {
        recommendations.push({
          title: 'Prepare for forecast growth',
          description:
            `The forecast for ${forecast.forecast[0].period} is ${nextForecast}, about ${change}% above ` +
            `the latest actual month (${lastActual}). This is a statistical estimate, not a guarantee.`,
          priority: 'medium',
          supportingMetrics: {
            forecastPeriod: forecast.forecast[0].period,
            forecastRevenue: nextForecast,
            latestActualRevenue: lastActual,
            changePercent: change,
            backtestMapePercent: forecast.model.backtestMapePercent,
          },
          suggestedAction:
            'Confirm stock and staffing can handle higher demand, especially for the top-selling products.',
          category: 'forecast',
        });
      }
    }
  }

  // 9. Data quality.
  const quality = input.qualitySummary;
  if (quality && ((quality.duplicateRows ?? 0) > 0 || (quality.invalidRows ?? 0) > 0 || (quality.missingValues ?? 0) > 0)) {
    recommendations.push({
      title: 'Clean up source data quality',
      description:
        `The uploaded dataset contains ${quality.duplicateRows ?? 0} duplicate row(s), ` +
        `${quality.missingValues ?? 0} missing value(s), and ${quality.invalidRows ?? 0} invalid row(s) ` +
        `out of ${quality.totalRows ?? input.totalRows ?? 0} rows. These can distort KPIs and forecasts.`,
      priority: 'low',
      supportingMetrics: {
        duplicateRows: quality.duplicateRows ?? 0,
        missingValues: quality.missingValues ?? 0,
        invalidRows: quality.invalidRows ?? 0,
        totalRows: quality.totalRows ?? input.totalRows ?? null,
      },
      suggestedAction:
        'Fix duplicates and missing fields in the source system, then re-upload a cleaned file for more reliable analytics.',
      category: 'data-quality',
    });
  }

  // Always return at least one honest, evidence-based item.
  if (recommendations.length === 0) {
    recommendations.push({
      title: 'Keep monitoring performance monthly',
      description:
        `Current totals are ${overview.totalRevenue} revenue, ${overview.totalProfit} profit ` +
        `(${overview.profitMargin ?? '—'}% margin) across ${overview.totalOrders} orders. ` +
        'No major risk pattern crossed the recommendation thresholds in this dataset.',
      priority: 'low',
      supportingMetrics: {
        totalRevenue: overview.totalRevenue,
        totalProfit: overview.totalProfit,
        profitMarginPercent: overview.profitMargin,
        totalOrders: overview.totalOrders,
      },
      suggestedAction:
        'Upload next month\u2019s data and regenerate recommendations to spot changes early.',
      category: 'monitoring',
    });
  }

  const rank: Record<RecommendationPriority, number> = { high: 3, medium: 2, low: 1 };
  return recommendations.sort((a, b) => rank[b.priority] - rank[a.priority]);
}
