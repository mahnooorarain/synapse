/**
 * Deterministic intent classification + template answers for the AI analyst.
 *
 * Guardrail: the LLM never queries the database and never calculates official
 * metrics. The backend classifies the question into an approved analytics
 * function, computes real results, and only then (optionally) asks Gemini to
 * explain those exact results. Without a Gemini key, the template answer
 * below is built from the same computed evidence.
 */

export type AiIntent =
  | 'overview'
  | 'revenue_trend'
  | 'top_products'
  | 'categories'
  | 'customers'
  | 'forecast'
  | 'anomalies'
  | 'recommendations'
  | 'profit'
  | 'general';

export interface ChartSuggestion {
  type: 'bar' | 'line' | 'area';
  title: string;
  xKey: string;
  yKeys: string[];
  data: Array<Record<string, string | number | null>>;
}

const INTENT_PATTERNS: Array<{ intent: AiIntent; patterns: RegExp[] }> = [
  { intent: 'forecast', patterns: [/forecast|predict|next month|future|expected sales|projection/i] },
  { intent: 'anomalies', patterns: [/anomal|unusual|spike|outlier|refund|strange|abnormal|drop.*why|why.*drop|why.*decrease|why.*increase/i] },
  { intent: 'recommendations', patterns: [/recommend|suggest|improve|advice|what should|attention|opportunit/i] },
  { intent: 'customers', patterns: [/customer|client|repeat|retention|buyer/i] },
  { intent: 'categories', patterns: [/categor|segment|department/i] },
  { intent: 'top_products', patterns: [/product|item|best.?sell|top.?sell|sku/i] },
  { intent: 'profit', patterns: [/profit|margin|earning|cost/i] },
  { intent: 'revenue_trend', patterns: [/trend|monthly|month|growth|compare|revenue over|sales over|history/i] },
  { intent: 'overview', patterns: [/total|overview|summary|revenue|sales|orders|kpi|performance|how is|how are/i] },
];

export function classifyIntent(question: string): AiIntent {
  const text = question.trim();
  for (const { intent, patterns } of INTENT_PATTERNS) {
    if (patterns.some((pattern) => pattern.test(text))) return intent;
  }
  return 'general';
}

function money(value: unknown): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return 'unavailable';
  return `Rs ${number.toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
}

function percent(value: unknown): string {
  const number = Number(value);
  return Number.isFinite(number) ? `${number}%` : 'unavailable';
}

/**
 * Build an evidence-based answer from computed results only.
 * `evidence` is the structured result of an approved analytics function.
 */
export function buildTemplateAnswer(intent: AiIntent, evidence: Record<string, any>): string {
  switch (intent) {
    case 'overview':
    case 'profit':
    case 'general': {
      const o = evidence.overview ?? evidence;
      const lines = [
        `Total revenue is ${money(o.totalRevenue)} with ${money(o.totalProfit)} profit ` +
          `(${percent(o.profitMargin)} margin) across ${o.totalOrders ?? '—'} orders.`,
      ];
      if (o.totalCustomers !== null && o.totalCustomers !== undefined) {
        lines.push(`There are ${o.totalCustomers} distinct customers, and the average order value is ${money(o.averageOrderValue)}.`);
      }
      if (o.revenueGrowthPercent !== null && o.revenueGrowthPercent !== undefined) {
        lines.push(`Revenue growth versus the previous period is ${percent(o.revenueGrowthPercent)}${o.growthBasis ? ` (${o.growthBasis})` : ''}.`);
      }
      if (Array.isArray(o.notes) && o.notes.length > 0) lines.push(`Note: ${o.notes.join(' ')}`);
      return lines.join(' ');
    }
    case 'revenue_trend': {
      const series = evidence.series ?? [];
      if (series.length === 0) return 'There is no dated revenue in this dataset, so a trend cannot be calculated.';
      const first = series[0];
      const last = series[series.length - 1];
      const best = [...series].sort((a, b) => b.revenue - a.revenue)[0];
      return (
        `Revenue moved from ${money(first.revenue)} in ${first.period} to ${money(last.revenue)} in ${last.period} ` +
        `(${evidence.granularity ?? 'period'} view, ${series.length} periods). ` +
        `The strongest period was ${best.period} with ${money(best.revenue)} revenue and ${money(best.profit)} profit.`
      );
    }
    case 'top_products': {
      const products = evidence.products ?? [];
      if (products.length === 0) return 'No product column was mapped in this dataset, so product performance is unavailable.';
      const top = products[0];
      const rest = products.slice(1, 4).map((p: any) => `${p.name} (${money(p.revenue)})`).join(', ');
      return (
        `${top.name} is the top product by revenue with ${money(top.revenue)} revenue, ${money(top.profit)} profit ` +
        `(${percent(top.profitMargin)} margin), ${top.quantity} units across ${top.orders} orders.` +
        (rest ? ` Next are ${rest}.` : '')
      );
    }
    case 'categories': {
      const categories = evidence.categories ?? [];
      if (categories.length === 0) return 'No category column was mapped in this dataset, so category performance is unavailable.';
      const top = categories[0];
      const weakest = [...categories]
        .filter((c: any) => c.profitMargin !== null)
        .sort((a: any, b: any) => a.profitMargin - b.profitMargin)[0];
      return (
        `${top.name} leads categories with ${money(top.revenue)} revenue and ${money(top.profit)} profit (${percent(top.profitMargin)} margin).` +
        (weakest && weakest.name !== top.name
          ? ` The weakest margin is ${weakest.name} at ${percent(weakest.profitMargin)} on ${money(weakest.revenue)} revenue.`
          : '')
      );
    }
    case 'customers': {
      if (evidence.totalCustomers === null || evidence.totalCustomers === undefined) {
        return evidence.note ?? 'Customer analytics are unavailable because no customer column was mapped.';
      }
      const top = evidence.topCustomers?.[0];
      return (
        `There are ${evidence.totalCustomers} customers; ${evidence.repeatCustomers} ordered more than once, ` +
        `a repeat-customer rate of ${percent(evidence.repeatCustomerRate)}.` +
        (top ? ` The top customer is ${top.customerId} with ${money(top.revenue)} revenue across ${top.orders} orders.` : '')
      );
    }
    case 'forecast': {
      if (evidence.warning && (!evidence.forecast || evidence.forecast.length === 0)) {
        return evidence.warning;
      }
      const points = (evidence.forecast ?? [])
        .map((p: any) => `${p.period}: ${money(p.predictedRevenue)} (range ${money(p.lowerBound)}–${money(p.upperBound)})`)
        .join('; ');
      return (
        `Forecast (${evidence.model?.name ?? 'statistical model'}): ${points}. ` +
        `These are estimates, not actual results.` +
        (evidence.model?.backtestMapePercent !== null && evidence.model?.backtestMapePercent !== undefined
          ? ` Backtest MAPE on held-out months was ${percent(evidence.model.backtestMapePercent)}.`
          : '') +
        (evidence.warning ? ` ${evidence.warning}` : '')
      );
    }
    case 'anomalies': {
      const anomalies = evidence.anomalies ?? [];
      if (anomalies.length === 0) {
        return 'No statistical anomalies were detected in daily/monthly revenue, quantity, refunds, or product-day sales for this dataset.';
      }
      const top = anomalies.slice(0, 3)
        .map((a: any) => `${String(a.metric).replace(/_/g, ' ')} on ${a.period} = ${a.observedValue} (${a.severity}, ${a.method})`)
        .join('; ');
      return `${anomalies.length} anomal${anomalies.length === 1 ? 'y was' : 'ies were'} detected. Most serious: ${top}. ${anomalies[0].explanation ?? ''}`;
    }
    case 'recommendations': {
      const recommendations = evidence.recommendations ?? [];
      if (recommendations.length === 0) return 'No recommendations could be generated from this dataset yet.';
      const lines = recommendations.slice(0, 4)
        .map((r: any, index: number) => `${index + 1}. [${r.priority}] ${r.title} — ${r.description} Action: ${r.suggestedAction}`);
      return lines.join('\n');
    }
    default:
      return 'I can answer questions about revenue, profit, products, categories, customers, trends, forecasts, anomalies, and recommendations for the selected dataset.';
  }
}

export function chartForIntent(intent: AiIntent, evidence: Record<string, any>): ChartSuggestion | null {
  switch (intent) {
    case 'revenue_trend': {
      const series = evidence.series ?? [];
      if (series.length === 0) return null;
      return {
        type: 'area',
        title: 'Revenue and profit trend',
        xKey: 'period',
        yKeys: ['revenue', 'profit'],
        data: series.map((p: any) => ({ period: p.period, revenue: p.revenue, profit: p.profit })),
      };
    }
    case 'top_products': {
      const products = (evidence.products ?? []).slice(0, 8);
      if (products.length === 0) return null;
      return {
        type: 'bar',
        title: 'Top products by revenue',
        xKey: 'name',
        yKeys: ['revenue', 'profit'],
        data: products.map((p: any) => ({ name: p.name, revenue: p.revenue, profit: p.profit })),
      };
    }
    case 'categories': {
      const categories = (evidence.categories ?? []).slice(0, 8);
      if (categories.length === 0) return null;
      return {
        type: 'bar',
        title: 'Category revenue and profit',
        xKey: 'name',
        yKeys: ['revenue', 'profit'],
        data: categories.map((c: any) => ({ name: c.name, revenue: c.revenue, profit: c.profit })),
      };
    }
    case 'forecast': {
      const historical = evidence.historical ?? [];
      const forecast = evidence.forecast ?? [];
      if (historical.length === 0) return null;
      return {
        type: 'line',
        title: 'Historical vs forecast revenue',
        xKey: 'period',
        yKeys: ['actual', 'forecast'],
        data: [
          ...historical.map((p: any) => ({ period: p.period, actual: p.revenue, forecast: null })),
          ...forecast.map((p: any) => ({ period: p.period, actual: null, forecast: p.predictedRevenue })),
        ],
      };
    }
    default:
      return null;
  }
}

export const SUGGESTED_QUESTIONS = [
  'What is my total revenue and profit?',
  'Which product generated the highest revenue?',
  'Compare revenue trend by month',
  'Which category has the lowest profit margin?',
  'How many repeat customers do I have?',
  'What are the expected sales next month?',
  'Are there any unusual sales patterns or refunds?',
  'What should I improve first?',
];
