import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  AlertTriangle, ArrowRight, AreaChart as AreaChartIcon, BarChart3,
  CalendarDays, ChevronDown, Coins, Database, Download, FileSpreadsheet, Lightbulb,
  Percent, RefreshCw, Send, ShoppingBag, ShoppingCart, Sparkles, TrendingDown, TrendingUp,
  UploadCloud, Wallet,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import ChartCard from '../components/ChartCard';
import SavedViews from '../components/SavedViews';
import WhatsAppShareButton from '../components/WhatsAppShareButton';
import { EmptyState, Skeleton, SpotlightCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import { fetchCategories, fetchOverview, fetchRevenueSeries } from '../services/dataService';
import { downloadCsv, fetchAnomalies, fetchRecommendations } from '../services/insightsService';
import { downloadXlsx } from '../services/productService';
import { useToast } from '../hooks/useToast';
import { cleanRangeText, clampRangeLow, formatNumber, formatPercent } from '../utils/format';
import { CURRENCIES, makeMoneyFormatter, readDisplayCurrency, saveDisplayCurrency } from '../utils/money';
import '../styles/inner-pages.css';
import '../styles/scope-b.css';

// Locked tokens. Ember is the single accent, used sparingly.
const EMBER = '#FF6A2B';
const TEAL = '#2DD4BF';
const SLATE = '#8B98B8';
const AMBER = '#F2B24C';
const GREY = '#5B6472';
const WARN = '#F2B24C';
const TEXT = '#ECEEF2';
const MUTED = '#9AA3B2';
const BORDER = '#232936';
const SURFACE = '#12151C';
const RAISED = '#181C25';
const BG = '#0A0C10';
// Category series in the locked chart order.
const CHART_COLORS = [EMBER, TEAL, SLATE, AMBER, GREY];
const tooltipStyle = {
  background: RAISED,
  border: `1px solid ${BORDER}`,
  borderRadius: 8,
  padding: '8px 12px',
  fontSize: '0.88rem',
  color: TEXT,
};
const tooltipLabelStyle = { color: TEXT, fontWeight: 600 };
const tooltipItemStyle = { color: TEXT };
const AXIS_TICK = { fill: MUTED, fontSize: 12 };
const AXIS_LINE = { stroke: BORDER };
const GRID_STROKE = BORDER;

// Revenue series points are { period, revenue, profit, orders } (verified in
// backend analytics), so all three metrics below are real series.
const METRICS = [
  { key: 'revenue', label: 'Revenue', color: EMBER, money: true },
  { key: 'profit', label: 'Profit', color: TEAL, money: true },
  { key: 'orders', label: 'Orders', color: SLATE, money: false },
];

/**
 * Plain-language anomaly line for the dashboard summary. The backend
 * explanation carries raw statistics (usual range, median, z-score); those
 * stay in the row tooltip and on the Anomalies page, not on the dashboard.
 */
function plainAnomalyText(anomaly) {
  const metric = String(anomaly?.metric || 'Metric')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const period = anomaly?.period ? ` on ${anomaly.period}` : '';
  const observed = Number(anomaly?.observedValue);
  const high = Number(anomaly?.expectedHigh);
  const low = clampRangeLow(anomaly?.expectedLow);
  if (Number.isFinite(observed) && Number.isFinite(high) && observed > high) {
    return `${metric} was much higher than usual${period}.`;
  }
  if (Number.isFinite(observed) && Number.isFinite(low) && observed < low) {
    return `${metric} was much lower than usual${period}.`;
  }
  return `${metric} looked unusual${period}.`;
}

function datasetQualityScore(dataset) {
  const q = dataset?.qualitySummary;
  if (!q || !q.totalRows) return null;
  const issues = (q.missingValues || 0) + (q.duplicateRows || 0) + (q.invalidRows || 0);
  return Math.max(0, Math.min(100, Math.round(100 - (issues / q.totalRows) * 100)));
}

/**
 * Honest client-side compare: split the loaded series into two equal-length
 * halves (a middle point is excluded when the count is odd) and compare the
 * summed current half against the summed previous half. No invented data.
 */
function compareHalves(series, key) {
  if (!series || series.length < 4) return null;
  const half = Math.floor(series.length / 2);
  const previous = series.slice(0, half);
  const current = series.slice(series.length - half);
  const sum = (rows) => rows.reduce(
    (total, point) => total + (typeof point?.[key] === 'number' ? point[key] : 0), 0,
  );
  const previousTotal = sum(previous);
  const currentTotal = sum(current);
  if (previousTotal === 0) return null;
  return {
    percent: ((currentTotal - previousTotal) / Math.abs(previousTotal)) * 100,
    periods: half,
    previousLabel: `${previous[0]?.period ?? ''} – ${previous[previous.length - 1]?.period ?? ''}`,
    currentLabel: `${current[0]?.period ?? ''} – ${current[current.length - 1]?.period ?? ''}`,
  };
}

const PRESETS = [
  { key: 'all', label: 'All time', days: null },
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: '6m', label: '6 months', days: 182 },
];

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function presetRange(days) {
  if (!days) return {};
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - (days - 1));
  return { startDate: isoDate(start), endDate: isoDate(end) };
}

/** Margin change in percentage points: mean margin, current half vs previous. */
function marginDeltaPp(series) {
  const margins = (series || [])
    .filter((pt) => typeof pt?.revenue === 'number' && pt.revenue > 0
      && typeof pt?.profit === 'number')
    .map((pt) => (pt.profit / pt.revenue) * 100);
  if (margins.length < 4) return null;
  const half = Math.floor(margins.length / 2);
  const mean = (rows) => rows.reduce((a, b) => a + b, 0) / rows.length;
  return mean(margins.slice(margins.length - half)) - mean(margins.slice(0, half));
}

function Sparkline({ data, dataKey, color }) {
  const values = (data || [])
    .map((point) => point?.[dataKey])
    .filter((v) => typeof v === 'number' && !Number.isNaN(v))
    .slice(-12);
  if (values.length < 2) return null;
  const max = Math.max(...values.map((v) => Math.abs(v)), 0);
  const barW = 5; const gap = 3; const H = 38;
  const W = values.length * (barW + gap) - gap;
  return (
    <svg className="kpi-bar-spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true" style={{ flexShrink: 0, alignSelf: 'flex-end' }}>
      {values.map((v, i) => {
        const h = max > 0 ? Math.max(3, (Math.abs(v) / max) * H) : 3;
        return (
          <rect key={i} className="kpi-spark-bar" x={i * (barW + gap)} y={H - h}
            width={barW} height={h} rx={1.5} fill={color}
            opacity={i === values.length - 1 ? 1 : 0.45 + (i / values.length) * 0.4} />
        );
      })}
    </svg>
  );
}

function KpiCard({ icon: Icon, label, value, format, detail, spark, chip, accent = EMBER }) {
  const numeric = value !== null && value !== undefined && !Number.isNaN(Number(value));
  return (
    <div className="h-100">
      <SpotlightCard className="kpi-card kpi-card-premium premium-card card-syn p-3 h-100 dash-kpi"
        style={{ '--kpi-accent': accent }}>
        <div className="d-flex align-items-stretch gap-3">
          <span className="dash-kpi-icon" aria-hidden="true" style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 46, height: 46, borderRadius: 13, flexShrink: 0, alignSelf: 'flex-start',
          }}>
            <Icon size={22} />
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="kpi-label dash-kpi-label" title={label} style={{
              fontSize: '0.86rem', fontWeight: 600, lineHeight: 1.2,
              whiteSpace: 'nowrap', overflow: 'visible', textOverflow: 'clip',
              textTransform: 'none', letterSpacing: '0.01em',
            }}>{label}</div>
            <div className="fw-bold kpi-value dash-kpi-value" style={{
              fontSize: 'clamp(1.45rem, 2.2vw, 1.9rem)', lineHeight: 1.15, marginTop: 2,
              fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', letterSpacing: '-0.02em',
            }}>
              {numeric ? format(Number(value)) : '—'}
            </div>
            {(chip || detail) && (
              <div className="dash-kpi-meta">
                {chip && (
                  <span className={`dash-kpi-delta ${chip.tone}`} title={chip.title}>
                    {chip.tone === 'up' && <TrendingUp size={13} aria-hidden="true" />}
                    {chip.tone === 'down' && <TrendingDown size={13} aria-hidden="true" />}
                    {chip.text}
                  </span>
                )}
                {detail && <span className="dash-kpi-detail text-muted-syn">{detail}</span>}
              </div>
            )}
          </div>
          {spark}
        </div>
      </SpotlightCard>
    </div>
  );
}

export default function DashboardPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { canEdit } = useAuth();
  const { datasets, selectedDataset, selectedDatasetId, selectDataset, loading: datasetsLoading } = useDatasets();
  const [range, setRange] = useState({ startDate: '', endDate: '' });
  const [appliedRange, setAppliedRange] = useState({});
  const [preset, setPreset] = useState('all');
  const [overview, setOverview] = useState(null);
  const [revenue, setRevenue] = useState({ granularity: 'month', series: [] });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [chartType, setChartType] = useState('bar');
  const [metricKey, setMetricKey] = useState('revenue');
  // null = not loaded / failed; otherwise { anomalies, recommendations } counts.
  const [compare, setCompare] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [liveRefresh, setLiveRefresh] = useState(() => {
    try { return localStorage.getItem('synapse-dashboard-live-refresh') === 'on'; }
    catch { return false; }
  });
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshError, setRefreshError] = useState('');
  const analyticsInFlightRef = useRef(false);
  const [currency, setCurrency] = useState(() => readDisplayCurrency());
  const [insights, setInsights] = useState(null);
  const [insightsError, setInsightsError] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [aiQuestion, setAiQuestion] = useState('');
  const [vintraDetailOpen, setVintraDetailOpen] = useState(false);
  const [showAlertLayer, setShowAlertLayer] = useState(true);

  // silent=true is used by live-refresh polling: no loading dim/disable, and
  // a failed poll keeps the previous data with an inline note instead of
  // replacing the dashboard with an error. Overlapping polls are skipped.
  const loadAnalytics = useCallback(async (options) => {
    const silent = options?.silent === true;
    if (!selectedDatasetId) return;
    if (silent && analyticsInFlightRef.current) return;
    analyticsInFlightRef.current = true;
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [overviewData, revenueData, categoryData] = await Promise.all([
        fetchOverview(selectedDatasetId, appliedRange),
        fetchRevenueSeries(selectedDatasetId, appliedRange),
        fetchCategories(selectedDatasetId, appliedRange),
      ]);
      setOverview(overviewData);
      setRevenue(revenueData);
      setCategories(categoryData);
      setLastUpdated(new Date());
      setRefreshError('');
      setError('');
    } catch (err) {
      if (silent) {
        setRefreshError(
          `Refresh failed ${new Date().toLocaleTimeString()} — previous data shown.`,
        );
      } else {
        setError(getErrorMessage(err, 'Could not load analytics for this dataset.'));
      }
    } finally {
      analyticsInFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, [selectedDatasetId, appliedRange]);

  useEffect(() => { loadAnalytics(); }, [loadAnalytics]);

  // Insights strip: real counts, independent of the date range. Failures are
  // shown honestly instead of inventing numbers. keepPrevious=true (live
  // polling) avoids flickering back to the loading state every 30s.
  const insightsRequestRef = useRef(0);
  const loadInsights = useCallback((keepPrevious = false) => {
    if (!selectedDatasetId) {
      setInsights(null);
      return;
    }
    const requestId = insightsRequestRef.current + 1;
    insightsRequestRef.current = requestId;
    if (!keepPrevious) {
      setInsights(null);
      setInsightsError(false);
    }
    Promise.allSettled([
      fetchAnomalies(selectedDatasetId),
      fetchRecommendations(selectedDatasetId),
    ]).then(([anomalyResult, recommendationResult]) => {
      if (insightsRequestRef.current !== requestId) return;
      if (anomalyResult.status === 'rejected' && recommendationResult.status === 'rejected') {
        setInsightsError(true);
        return;
      }
      const anomalyData = anomalyResult.status === 'fulfilled' ? anomalyResult.value : null;
      const recommendationData =
        recommendationResult.status === 'fulfilled' ? recommendationResult.value : null;
      const anomalyList = Array.isArray(anomalyData?.anomalies) ? anomalyData.anomalies : [];
      const recommendationList = Array.isArray(recommendationData?.recommendations)
        ? recommendationData.recommendations
        : (Array.isArray(recommendationData) ? recommendationData : []);
      setInsights({
        anomalies: anomalyData
          ? (anomalyData.total ?? anomalyData.anomalies?.length ?? null)
          : null,
        recommendations: recommendationData
          ? (recommendationData.recommendations?.length
            ?? recommendationData.total
            ?? (Array.isArray(recommendationData) ? recommendationData.length : null))
          : null,
        topAnomaly: anomalyList[0] || null,
        topRecommendation: recommendationList[0] || null,
        anomalyList: anomalyList.slice(0, 3),
        recommendationList: recommendationList.slice(0, 3),
      });
      setInsightsError(false);
    });
  }, [selectedDatasetId]);

  useEffect(() => { loadInsights(); }, [loadInsights]);

  // Live refresh: one 30s interval while ON, paused while the tab is hidden,
  // refreshed immediately when the tab becomes visible again. The effect
  // cleanup clears the interval/listener, so toggling or changing dataset /
  // range can never stack duplicate intervals.
  useEffect(() => {
    if (!liveRefresh || !selectedDatasetId) return undefined;
    const poll = () => {
      if (document.hidden) return;
      loadAnalytics({ silent: true });
      loadInsights(true);
    };
    const intervalId = setInterval(poll, 30000);
    const onVisibilityChange = () => { if (!document.hidden) poll(); };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [liveRefresh, selectedDatasetId, loadAnalytics, loadInsights]);

  const growth = overview?.revenueGrowthPercent;
  const hasMargin = overview?.profitMargin !== null && overview?.profitMargin !== undefined;
  const series = revenue?.series || [];
  // Only offer metrics that actually exist as numbers in the series.
  const availableMetrics = useMemo(
    () => METRICS.filter((m) => series.some((point) => typeof point?.[m.key] === 'number')),
    [series],
  );
  const metric = availableMetrics.find((m) => m.key === metricKey) || availableMetrics[0] || METRICS[0];
  const categoryTotal = categories.reduce((sum, c) => sum + (c.revenue || 0), 0);

  const fmtMoney = useMemo(() => makeMoneyFormatter(currency), [currency]);
  const metricFormat = metric.money ? fmtMoney : formatNumber;
  const compares = useMemo(() => ({
    revenue: compareHalves(series, 'revenue'),
    profit: compareHalves(series, 'profit'),
    orders: compareHalves(series, 'orders'),
  }), [series]);
  const compareAvailable = Boolean(compares.revenue || compares.profit || compares.orders);
  // Real derived series: AOV = revenue/orders and margin = profit/revenue per period.
  const aovSeries = useMemo(() => series
    .filter((pt) => typeof pt?.revenue === 'number' && typeof pt?.orders === 'number' && pt.orders > 0)
    .map((pt) => ({ period: pt.period, aov: pt.revenue / pt.orders })), [series]);
  const marginSeries = useMemo(() => series
    .filter((pt) => typeof pt?.revenue === 'number' && pt.revenue > 0 && typeof pt?.profit === 'number')
    .map((pt) => ({ period: pt.period, margin: (pt.profit / pt.revenue) * 100 })), [series]);
  const aovCompare = useMemo(() => compareHalves(aovSeries, 'aov'), [aovSeries]);
  const marginPp = useMemo(() => marginDeltaPp(series), [series]);
  const deltaChip = (cmp, basis) => (cmp ? {
    text: formatPercent(cmp.percent),
    tone: cmp.percent >= 0 ? 'up' : 'down',
    title: `${basis}: ${cmp.currentLabel} vs ${cmp.previousLabel} (${cmp.periods} periods each)`,
  } : null);


  // Compare overlay: align the previous half of the series under the current
  // half (same real points compareHalves uses). Only when compare is on.
  const chartData = useMemo(() => {
    if (!compare || series.length < 4) return series;
    const half = Math.floor(series.length / 2);
    const previous = series.slice(0, half);
    const current = series.slice(series.length - half);
    return current.map((point, i) => ({
      ...point,
      previous: typeof previous[i]?.[metric.key] === 'number' ? previous[i][metric.key] : null,
      previousPeriod: previous[i]?.period || '',
    }));
  }, [compare, series, metric.key]);
  const hasPreviousSeries = chartData.some((point) => typeof point.previous === 'number');
  const lastPoint = [...series].reverse()
    .find((point) => typeof point?.[metric.key] === 'number') || null;

  const topCategory = categories.length
    ? [...categories].sort((a, b) => (b.revenue || 0) - (a.revenue || 0))[0]
    : null;
  const topCategoryShare = topCategory && categoryTotal > 0
    ? ((topCategory.revenue || 0) / categoryTotal) * 100 : null;
  // AI takeaway: 2-3 clean lines only. The raw anomaly explanation (median /
  // range dump) is NOT pasted into the panel — its key numbers live in the
  // evidence chips, and the full text stays on the chip tooltip + Anomalies page.
  const aiTakeaway = (() => {
    const lines = [];
    if (growth !== null && growth !== undefined) {
      lines.push(`Revenue ${growth >= 0 ? 'grew' : 'fell'} ${Math.abs(growth).toFixed(1)}% versus the previous period.`);
    } else if (compares.revenue) {
      lines.push(`Revenue ${compares.revenue.percent >= 0 ? 'rose' : 'fell'} ${Math.abs(compares.revenue.percent).toFixed(1)}% in the latest half of this data.`);
    }
    if (topCategory) {
      lines.push(topCategoryShare !== null
        ? `${topCategory.name} leads with ${topCategoryShare.toFixed(1)}% of category revenue.`
        : `${topCategory.name} is your top category.`);
    }
    const anomalyCount = insights?.anomalies;
    if (typeof anomalyCount === 'number' && anomalyCount > 0) {
      const top = insights.topAnomaly;
      const flag = top?.period
        ? ` Latest flag: ${String(top.metric || 'revenue').replace(/_/g, ' ')} on ${top.period}.`
        : '';
      lines.push(`${formatNumber(anomalyCount)} ${anomalyCount === 1 ? 'anomaly needs' : 'anomalies need'} review.${flag}`);
    }
    return lines.slice(0, 3).join(' ')
      || 'Ask me anything about this dataset — totals, trends, top products or what to do next.';
  })();
  const aiEvidence = [
    (growth !== null && growth !== undefined)
      ? { label: 'Revenue growth', value: formatPercent(growth),
          tone: growth >= 0 ? 'up' : 'down', title: overview?.growthBasis || undefined }
      : (compares.revenue
        ? { label: 'Revenue vs prev. half', value: formatPercent(compares.revenue.percent),
            tone: compares.revenue.percent >= 0 ? 'up' : 'down',
            title: `${compares.revenue.currentLabel} vs ${compares.revenue.previousLabel}` }
        : null),
    topCategory
      ? { label: 'Top category',
          value: topCategoryShare !== null
            ? `${topCategory.name} · ${topCategoryShare.toFixed(1)}%` : topCategory.name,
          title: `${topCategory.name} revenue ${fmtMoney(topCategory.revenue)}` }
      : null,
    hasMargin
      ? { label: 'Profit margin', value: `${Number(overview.profitMargin).toFixed(1)}%`,
          title: `Total profit ${fmtMoney(overview.totalProfit)}` }
      : (overview?.totalProfit !== null && overview?.totalProfit !== undefined
        ? { label: 'Total profit', value: fmtMoney(overview.totalProfit) } : null),
    (typeof insights?.anomalies === 'number')
      ? { label: 'Anomalies', value: formatNumber(insights.anomalies),
          tone: insights.anomalies > 0 ? 'warn' : 'up',
          title: cleanRangeText(insights.topAnomaly?.explanation) || undefined }
      : null,
  ].filter(Boolean).slice(0, 4);

  function askAiPanel(event) {
    event.preventDefault();
    const question = aiQuestion.trim();
    if (question) navigate(`/ai?q=${encodeURIComponent(question)}`);
  }

  function chooseCurrency(next) {
    setCurrency(saveDisplayCurrency(next));
  }

  function chooseLiveRefresh(next) {
    setLiveRefresh(next);
    try {
      localStorage.setItem('synapse-dashboard-live-refresh', next ? 'on' : 'off');
    } catch { /* private mode */ }
  }

  async function handleExportXlsx() {
    if (!selectedDatasetId) return;
    setExportingXlsx(true);
    try {
      const fileName = await downloadXlsx(selectedDatasetId, 'records');
      toast.success(`Downloaded ${fileName}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Excel export failed.'));
    } finally {
      setExportingXlsx(false);
    }
  }

  async function handleExportCsv() {
    if (!selectedDatasetId) return;
    setExportingCsv(true);
    try {
      const fileName = await downloadCsv(selectedDatasetId, 'records');
      toast.success(`Downloaded ${fileName}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'CSV export failed.'));
    } finally {
      setExportingCsv(false);
    }
  }

  // Saved views snapshot exactly this configuration (see SavedViews.jsx).
  const currentViewConfig = {
    preset,
    range,
    appliedRange,
    chartType,
    metricKey: metric.key,
    compare,
    currency,
  };

  function applySavedView(config) {
    setChartType(config.chartType);
    setMetricKey(config.metricKey);
    setCompare(config.compare);
    chooseCurrency(config.currency);
    if (config.preset === 'custom') {
      // Custom ranges restore the exact saved dates.
      setPreset('custom');
      setRange(config.range);
      setAppliedRange(config.appliedRange);
    } else {
      // Presets recompute relative to today, like clicking the preset.
      const presetItem = PRESETS.find((item) => item.key === config.preset) || PRESETS[0];
      applyPreset(presetItem);
    }
    toast.success('Saved view applied.');
  }

  function applyPreset(next) {
    setPreset(next.key);
    const nextRange = presetRange(next.days);
    setRange({ startDate: nextRange.startDate || '', endDate: nextRange.endDate || '' });
    setAppliedRange(nextRange);
  }

  return (
    <AppShell
      title="Dashboard"
      subtitle={selectedDataset
        ? `${selectedDataset.originalFileName} · ${formatNumber(selectedDataset.rowCount)} rows`
        : 'Upload a dataset to get started.'}
    >
      <div className="page-enter syn-inner syn-b syn-page-dashboard vintra-dashboard">
        <div className="dash-welcome d-flex align-items-center flex-wrap gap-3 mb-3">
          {datasets.length > 0 && (
            <div className="dash-welcome-controls d-flex align-items-center flex-wrap gap-2 ms-auto">
              <label className="dash-select-wrap d-inline-flex align-items-center gap-2" htmlFor="dataset-select"
                style={{
                  padding: '4px 6px 4px 12px', borderRadius: 12,
                  background: SURFACE, border: `1px solid ${BORDER}`,
                }}>
                <Database size={15} aria-hidden="true" style={{ color: SLATE, flexShrink: 0 }} />
                <span className="visually-hidden">Dataset</span>
                <select
                  id="dataset-select"
                  className="form-select form-control-syn dash-select"
                  style={{ border: 'none', background: 'transparent', maxWidth: 230, paddingRight: 28 }}
                  value={selectedDatasetId || ''}
                  onChange={(event) => selectDataset(event.target.value)}
                >
                  {datasets.map((dataset) => (
                    <option key={dataset.id} value={dataset.id}>
                      {dataset.originalFileName} ({formatNumber(dataset.rowCount)} rows)
                    </option>
                  ))}
                </select>
              </label>
              <label className="dash-select-wrap d-inline-flex align-items-center gap-2" htmlFor="preset-select"
                style={{
                  padding: '4px 6px 4px 12px', borderRadius: 12,
                  background: SURFACE, border: `1px solid ${BORDER}`,
                }}>
                <CalendarDays size={15} aria-hidden="true" style={{ color: SLATE, flexShrink: 0 }} />
                <span className="visually-hidden">Date range</span>
                <select
                  id="preset-select"
                  className="form-select form-control-syn dash-select"
                  style={{ border: 'none', background: 'transparent', paddingRight: 28 }}
                  value={preset}
                  disabled={loading}
                  onChange={(event) => {
                    const next = PRESETS.find((item) => item.key === event.target.value);
                    if (next) applyPreset(next);
                  }}
                >
                  {PRESETS.map((item) => (
                    <option key={item.key} value={item.key}>{item.label}</option>
                  ))}
                  {preset === 'custom' && <option value="custom">Custom range</option>}
                </select>
              </label>
              {liveRefresh && (
                <span className="chip" role="status" title="Live refresh is on (every 30s)">
                  <span className="status-dot online" aria-hidden="true" />
                  Live{lastUpdated ? ` · ${lastUpdated.toLocaleTimeString()}` : ''}
                </span>
              )}
              <button type="button" className="btn btn-ghost-syn btn-sm text-nowrap dash-more-btn"
                aria-expanded={moreOpen} onClick={() => setMoreOpen((open) => !open)}>
                More options <ChevronDown size={14} aria-hidden="true" className={moreOpen ? 'dash-chevron-open' : undefined} />
              </button>
            </div>
          )}
        </div>

        {datasets.length > 0 && moreOpen && (
          <div className="card-syn premium-card p-3 mb-3 dash-more-panel">
            <div className="d-flex align-items-center flex-wrap gap-2 mb-3">
              <span className="text-muted-syn" style={{ fontSize: '0.82rem', fontWeight: 600 }}>Custom dates</span>
              <label className="visually-hidden" htmlFor="start-date">From</label>
              <input id="start-date" type="date" aria-label="From date"
                className="form-control form-control-syn" style={{ width: 148 }}
                value={range.startDate}
                onChange={(e) => setRange((r) => ({ ...r, startDate: e.target.value }))} />
              <span className="text-muted-syn" aria-hidden="true">–</span>
              <label className="visually-hidden" htmlFor="end-date">To</label>
              <input id="end-date" type="date" aria-label="To date"
                className="form-control form-control-syn" style={{ width: 148 }}
                value={range.endDate}
                onChange={(e) => setRange((r) => ({ ...r, endDate: e.target.value }))} />
              <button type="button" className="btn btn-syn btn-sm text-nowrap" disabled={loading}
                onClick={() => {
                  setPreset('custom');
                  setAppliedRange({
                    startDate: range.startDate || undefined,
                    endDate: range.endDate || undefined,
                  });
                }}>
                Apply
              </button>
              <button type="button" className="btn btn-ghost-syn btn-sm text-nowrap" disabled={loading}
                onClick={() => {
                  setRange({ startDate: '', endDate: '' });
                  setPreset('all');
                  setAppliedRange({});
                }}>
                Clear
              </button>
              {appliedRange.startDate && (
                <span className="text-muted-syn" style={{ fontSize: '0.82rem' }}>
                  {appliedRange.startDate} – {appliedRange.endDate || 'today'}
                  {loading && overview ? ' · refreshing…' : ''}
                </span>
              )}
            </div>
            {refreshError && (
              <div className="mb-3" style={{ fontSize: '0.82rem', color: WARN }} role="alert">
                {refreshError}
              </div>
            )}
            <div className="d-flex align-items-center flex-wrap gap-3">
              <div className="form-check form-switch mb-0">
                <input id="compare-toggle" type="checkbox" className="form-check-input"
                  checked={compare && compareAvailable} disabled={!compareAvailable}
                  onChange={(e) => setCompare(e.target.checked)} />
                <label className="form-check-label" htmlFor="compare-toggle"
                  style={{ fontSize: '0.88rem' }}
                  title={compareAvailable ? 'Compare the two halves of the loaded series' : 'Needs 4+ dated periods'}>
                  Compare previous
                </label>
              </div>
              <div className="form-check form-switch mb-0">
                <input id="live-refresh-toggle" type="checkbox" className="form-check-input"
                  checked={liveRefresh}
                  onChange={(e) => chooseLiveRefresh(e.target.checked)} />
                <label className="form-check-label" htmlFor="live-refresh-toggle"
                  style={{ fontSize: '0.88rem' }}>
                  Live refresh
                </label>
              </div>
              <span className="text-muted-syn" style={{ fontSize: '0.82rem' }} role="status">
                {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : 'Not updated yet'}
              </span>
              <div className="d-flex align-items-center gap-2 ms-md-auto flex-wrap">
                <div className="seg-control" role="group" aria-label="Currency" title="Display currency (symbol only, amounts are not converted)">
                  {CURRENCIES.map((symbol) => (
                    <button key={symbol} type="button"
                      className={`seg-btn${currency === symbol ? ' active' : ''}`}
                      aria-pressed={currency === symbol}
                      onClick={() => chooseCurrency(symbol)}>
                      {symbol}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn-ghost-syn btn-sm text-nowrap"
                  disabled={exportingCsv || !selectedDatasetId || !canEdit}
                  title={!canEdit ? 'Viewer role is read-only' : undefined}
                  onClick={handleExportCsv}>
                  <Download size={14} className="me-1" />
                  {exportingCsv ? 'Exporting…' : 'Export CSV'}
                </button>
                <button type="button" className="btn btn-ghost-syn btn-sm text-nowrap"
                  disabled={exportingXlsx || !selectedDatasetId || !canEdit}
                  title={!canEdit ? 'Viewer role is read-only' : undefined}
                  onClick={handleExportXlsx}>
                  <FileSpreadsheet size={14} className="me-1" />
                  {exportingXlsx ? 'Exporting…' : 'Export Excel'}
                </button>
              </div>
            </div>
            <SavedViews
              currentConfig={currentViewConfig}
              onApply={applySavedView}
              onSaved={(message) => toast.success(message)}
            />
          </div>
        )}


        {datasets.length > 0 && (
          <section className="vintra-stage" aria-label="Executive command map">
            <div className="vintra-stage-grid" aria-hidden="true" />
            <div className="vintra-workorder">
              <div className="vintra-eyebrow">Dataset work order</div>
              <h2>{selectedDataset?.originalFileName || 'Selected dataset'}</h2>
              <p>{formatNumber(selectedDataset?.rowCount)} rows · {currency} display · {canEdit ? 'Analyst workspace' : 'Viewer · read-only'}</p>
              {(() => { const score = datasetQualityScore(selectedDataset); return (
                <>
                  <div className="vintra-progress-row"><span>Data quality</span><strong>{score === null ? '—' : `${score}%`}</strong></div>
                  <div className="vintra-segments" aria-label={score === null ? 'Data quality unavailable' : `Data quality ${score} percent`}>
                    {[0,1,2,3].map((i) => <span key={i} className={score !== null && score >= (i + 1) * 25 ? 'on' : ''} />)}
                  </div>
                  <div className="vintra-workorder-meta">
                    <span>{formatNumber(selectedDataset?.qualitySummary?.missingValues ?? 0)} missing</span>
                    <span>{formatNumber(selectedDataset?.qualitySummary?.duplicateRows ?? 0)} duplicates</span>
                    <span>{formatNumber(selectedDataset?.qualitySummary?.invalidRows ?? 0)} invalid</span>
                  </div>
                </>); })()}
              <Link className="vintra-text-link" to="/data-quality">Open data quality <ArrowRight size={14} /></Link>
            </div>

            <div className="vintra-map" aria-label="Live insight markers">
              <Link className="vintra-marker m-anomaly" to="/anomalies">
                <span className="vintra-marker-dot" /><span className="vintra-marker-stem" />
                <span className="vintra-marker-pill"><i />Anomalies <em>· {typeof insights?.anomalies === 'number' ? formatNumber(insights.anomalies) : 'checking'}</em></span>
              </Link>
              <Link className="vintra-marker m-forecast" to="/forecast">
                <span className="vintra-marker-dot" /><span className="vintra-marker-stem" />
                <span className="vintra-marker-pill"><i />Forecast <em>· {series.length ? `${series.length} periods` : 'needs data'}</em></span>
              </Link>
              <button type="button" className="vintra-marker m-ready" aria-expanded={vintraDetailOpen}
                onClick={() => setVintraDetailOpen((open) => !open)}>
                <span className="vintra-marker-dot ready" /><span className="vintra-marker-stem" />
                <span className="vintra-marker-pill ready"><i />Top insight <em>· Ready</em></span>
              </button>
              <Link className="vintra-marker m-decision" to="/recommendations">
                <span className="vintra-marker-dot" /><span className="vintra-marker-stem" />
                <span className="vintra-marker-pill"><i />Decision Studio <em>· {typeof insights?.recommendations === 'number' ? formatNumber(insights.recommendations) : 'checking'}</em></span>
              </Link>

              {vintraDetailOpen && (
                <article className="vintra-detail" aria-label="Top insight detail">
                  <div className="vintra-detail-photo"><span><i />{insights?.topAnomaly ? 'Needs review' : 'Business insight'}</span></div>
                  <div className="vintra-detail-body">
                    <h3>{insights?.topRecommendation?.title || (insights?.topAnomaly ? plainAnomalyText(insights.topAnomaly) : 'Your executive insight')}</h3>
                    <p>{insights?.topRecommendation?.description || insights?.topRecommendation?.suggestedAction || aiTakeaway}</p>
                    <div className="vintra-detail-stats">
                      <span>Revenue <strong>{overview ? fmtMoney(overview.totalRevenue) : '—'}</strong></span>
                      <span>Orders <strong>{overview ? formatNumber(overview.totalOrders) : '—'}</strong></span>
                      <span>Anomalies <strong>{typeof insights?.anomalies === 'number' ? formatNumber(insights.anomalies) : '—'}</strong></span>
                    </div>
                    <div className="vintra-detail-actions">
                      {canEdit ? <Link className="vintra-go" to="/ai?q=What%20should%20I%20do%20next%3F">Ask AI what to do</Link>
                        : <Link className="vintra-go" to="/anomalies">View anomalies</Link>}
                      <button type="button" className="vintra-refresh" disabled={loading}
                        onClick={() => { loadAnalytics(); loadInsights(true); toast.success('Refreshing live dashboard data.'); }}>
                        <RefreshCw size={15} /> Refresh
                      </button>
                    </div>
                  </div>
                </article>
              )}
            </div>

            <div className="vintra-layers" aria-label="Dashboard layers">
              <div className="vintra-layer-group" role="group" aria-label="Currency layer">
                {CURRENCIES.map((symbol) => (
                  <button key={symbol} type="button" className={`vintra-layer${currency === symbol ? ' on' : ''}`}
                    aria-pressed={currency === symbol} title="Display currency (symbol only)"
                    onClick={() => chooseCurrency(symbol)}>{symbol}</button>
                ))}
              </div>
              <button type="button" className={`vintra-layer${showAlertLayer ? ' on' : ''}`}
                aria-pressed={showAlertLayer} onClick={() => setShowAlertLayer((v) => !v)}>Alerts</button>
              <button type="button" className={`vintra-layer${compare && compareAvailable ? ' on' : ''}`}
                aria-pressed={compare && compareAvailable} disabled={!compareAvailable}
                title={compareAvailable ? 'Compare previous half' : 'Needs 4+ dated periods'}
                onClick={() => setCompare((v) => !v)}>Compare</button>
            </div>

            <div className="vintra-stage-caption">
              <span>Executive overview</span>
              <strong>{overview ? `${fmtMoney(overview.totalRevenue)} revenue · ${formatNumber(overview.totalOrders)} orders` : 'Loading live totals…'}</strong>
            </div>
            <div className="vintra-revenue-bars" aria-label="Revenue by period">
              <div className="vintra-bars-head"><span>Revenue by {revenue.granularity === 'day' ? 'day' : 'month'}</span><strong>{overview ? fmtMoney(overview.totalRevenue) : '—'}</strong></div>
              {series.length ? (
                <div className="vintra-bars">
                  {series.slice(-12).map((point, i, rows) => {
                    const max = Math.max(...rows.map((r) => Math.abs(r.revenue || 0)), 1);
                    const h = Math.max(8, (Math.abs(point.revenue || 0) / max) * 100);
                    const isMax = Math.abs(point.revenue || 0) === max;
                    return (
                      <button key={`${point.period}-${i}`} type="button" className={isMax ? 'on' : ''}
                        title={`${point.period} · ${fmtMoney(point.revenue)}`}
                        aria-label={`${point.period}, revenue ${fmtMoney(point.revenue)}`}
                        onClick={() => { setMetricKey('revenue'); setChartType('bar'); }}>
                        <span style={{ height: `${h}%` }} /><small>{String(point.period).slice(-2)}</small>
                      </button>
                    );
                  })}
                </div>
              ) : <p className="vintra-empty">No dated revenue yet. Upload dated sales data to see monthly bars.</p>}
            </div>
          </section>
        )}

        {error && <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => loadAnalytics()}>Retry</button></div>}

        {!datasetsLoading && datasets.length === 0 && (
          <EmptyState
            icon={UploadCloud}
            title="Upload your first dataset"
            description="Sample file: sample-data/sample-sales.csv"
          >
            <Link to="/data" className="btn btn-syn">Go to data</Link>
          </EmptyState>
        )}

        {datasetsLoading && datasets.length === 0 && (
          <div className="bento-grid" aria-label="Loading datasets">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="skeleton" style={{ height: 112, borderRadius: 8 }} />
            ))}
          </div>
        )}

        {datasets.length > 0 && (
          <>
            {loading && !overview && (
              <div aria-label="Calculating analytics">
                <div className="bento-grid mb-3">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="skeleton" style={{ height: 112, borderRadius: 8 }} />
                  ))}
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-lg-7 col-xl-6">
                    <Skeleton className="skeleton" style={{ height: 448, borderRadius: 8 }} />
                  </div>
                  <div className="col-md-6 col-lg-5 col-xl-3">
                    <Skeleton className="skeleton" style={{ height: 448, borderRadius: 8 }} />
                  </div>
                  <div className="col-md-6 col-lg-12 col-xl-3">
                    <Skeleton className="skeleton" style={{ height: 448, borderRadius: 8 }} />
                  </div>
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <Skeleton className="skeleton" style={{ height: 240, borderRadius: 8 }} />
                  </div>
                  <div className="col-md-6">
                    <Skeleton className="skeleton" style={{ height: 240, borderRadius: 8 }} />
                  </div>
                </div>
              </div>
            )}

            {overview && (
              <div style={{ opacity: loading ? 0.65 : 1, transition: 'opacity 150ms ease' }}>
                <div className="bento-grid mb-3">
                  <KpiCard icon={Coins} label="Total revenue" value={overview.totalRevenue}
                    format={fmtMoney} accent={EMBER}
                    chip={(growth !== null && growth !== undefined)
                      ? { text: formatPercent(growth), tone: growth >= 0 ? 'up' : 'down',
                          title: overview.growthBasis || 'Revenue growth vs previous period' }
                      : deltaChip(compares.revenue, 'Current half vs previous half')}
                    detail={compare && compares.revenue
                      ? `${compares.revenue.currentLabel} vs ${compares.revenue.previousLabel}` : undefined}
                    spark={<Sparkline data={series} dataKey="revenue" color={EMBER} />} />
                  <KpiCard icon={ShoppingCart} label="Total orders" value={overview.totalOrders}
                    format={formatNumber} accent={TEAL}
                    chip={deltaChip(compares.orders, 'Current half vs previous half')
                      || (overview.totalCustomers
                        ? { text: `${formatNumber(overview.totalCustomers)} customers`, tone: 'neutral', title: 'Distinct customers in this dataset' }
                        : null)}
                    detail={compare && compares.orders
                      ? `${compares.orders.currentLabel} vs ${compares.orders.previousLabel}` : undefined}
                    spark={<Sparkline data={series} dataKey="orders" color={TEAL} />} />
                  <KpiCard icon={ShoppingBag} label="Avg. order value" value={overview.averageOrderValue}
                    format={fmtMoney} accent={SLATE}
                    chip={deltaChip(aovCompare, 'AOV (revenue/orders), current half vs previous half')}
                    detail={compare && aovCompare
                      ? `${aovCompare.currentLabel} vs ${aovCompare.previousLabel}` : undefined}
                    spark={<Sparkline data={aovSeries} dataKey="aov" color={SLATE} />} />
                  {hasMargin ? (
                    <KpiCard icon={Percent} label="Profit margin" value={overview.profitMargin}
                      format={(v) => `${Number(v).toFixed(1)}%`} accent={TEAL}
                      chip={marginPp !== null
                        ? { text: `${marginPp >= 0 ? '+' : ''}${marginPp.toFixed(1)} pp`,
                            tone: marginPp >= 0 ? 'up' : 'down',
                            title: 'Mean margin change, current half vs previous half (percentage points)' }
                        : { text: `Profit ${fmtMoney(overview.totalProfit)}`, tone: 'neutral', title: 'Total profit' }}
                      detail={`Profit ${fmtMoney(overview.totalProfit)}`}
                      spark={<Sparkline data={marginSeries} dataKey="margin" color={TEAL} />} />
                  ) : (
                    <KpiCard icon={Wallet} label="Total profit" value={overview.totalProfit}
                      format={fmtMoney} accent={SLATE}
                      chip={deltaChip(compares.profit, 'Current half vs previous half')}
                      detail={compare && compares.profit
                        ? `${compares.profit.currentLabel} vs ${compares.profit.previousLabel}` : undefined}
                      spark={<Sparkline data={series} dataKey="profit" color={TEAL} />} />
                  )}
                </div>

                {overview.notes?.length > 0 && (
                  <p className="text-muted-syn" style={{ fontSize: '0.82rem', margin: '0 0 16px' }}>
                    {overview.notes.join(' ')}
                  </p>
                )}

                <div className="row g-3 mb-3 dash-row2">
                  <div className="col-lg-7 col-xl-6">
                    <div className="h-100">
                      <ChartCard
                        title={metric.key === 'revenue' ? 'Revenue trend' : `${metric.label} trend`}
                        subtitle={`${revenue.granularity === 'day' ? 'Daily' : 'Monthly'}${series.length ? ` · ${series.length} periods` : ''}`}
                        height={300}
                        fileName={`synapse-${metric.key}-trend.png`}
                        onError={(m) => toast.error(m)} onSuccess={(m) => toast.success(m)}
                        headerExtra={(
                          <div className="dash-chart-controls">
                            {availableMetrics.length > 1 && (
                              <div className="seg-control" role="group" aria-label="Chart metric">
                                {availableMetrics.map((item) => (
                                  <button key={item.key} type="button"
                                    className={`seg-btn${metric.key === item.key ? ' active' : ''}`}
                                    aria-pressed={metric.key === item.key}
                                    onClick={() => setMetricKey(item.key)}>
                                    {item.label}
                                  </button>
                                ))}
                              </div>
                            )}
                            <div className="seg-control" role="group" aria-label="Chart type">
                              <button type="button"
                                className={`seg-btn${chartType === 'area' ? ' active' : ''}`}
                                aria-pressed={chartType === 'area'}
                                onClick={() => setChartType('area')}>
                                <AreaChartIcon size={14} className="me-1" />Area
                              </button>
                              <button type="button"
                                className={`seg-btn${chartType === 'bar' ? ' active' : ''}`}
                                aria-pressed={chartType === 'bar'}
                                onClick={() => setChartType('bar')}>
                                <BarChart3 size={14} className="me-1" />Bar
                              </button>
                            </div>
                            <button type="button"
                              className={`btn btn-ghost-syn btn-sm dash-refresh-btn${loading ? ' is-loading' : ''}`}
                              onClick={loadAnalytics} disabled={loading}
                              aria-label="Refresh dashboard data" title="Refresh data">
                              <RefreshCw size={14} className="dash-refresh-icon" aria-hidden="true" />
                              {loading ? 'Refreshing…' : 'Refresh'}
                            </button>
                          </div>
                        )}
                      >
                        {(chartHeight) => (
                        series.length === 0 ? (
                          <p className="text-muted-syn mb-0" style={{ minHeight: chartHeight }}>
                            No dated records in this range.
                          </p>
                        ) : (
                          <div className="dash-trend-wrap">
                            <div className="dash-trend-legend d-flex align-items-center justify-content-center flex-wrap gap-3 mb-1"
                              style={{ fontSize: '0.8rem' }} aria-hidden="true">
                              <span className="d-inline-flex align-items-center gap-1">
                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: metric.color }} />
                                Current period
                              </span>
                              {hasPreviousSeries && chartType === 'area' && (
                                <span className="d-inline-flex align-items-center gap-1 text-muted-syn">
                                  <span style={{ width: 18, borderTop: `2px dashed ${TEAL}` }} />
                                  Previous period
                                </span>
                              )}
                              {!hasPreviousSeries && metric.key === 'revenue' && chartType === 'area'
                                && availableMetrics.some((m) => m.key === 'profit') && (
                                <span className="d-inline-flex align-items-center gap-1 text-muted-syn">
                                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: TEAL }} />
                                  Profit
                                </span>
                              )}
                              {lastPoint && (
                                <span className="dash-endpoint-chip" title={`${metric.label} · ${lastPoint.period}`}>
                                  {metricFormat(lastPoint[metric.key])}
                                </span>
                              )}
                            </div>
                          <ResponsiveContainer width="100%" height={chartHeight}>
                            {chartType === 'area' ? (
                              <AreaChart data={chartData} key={`area-${metric.key}-${hasPreviousSeries ? 'cmp' : 'one'}`}>
                                <CartesianGrid stroke={GRID_STROKE} />
                                <XAxis dataKey="period" tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} />
                                <YAxis tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} width={80}
                                  tickFormatter={(v) => metricFormat(v)} />
                                <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} itemStyle={tooltipItemStyle} cursor={{ stroke: 'rgba(255,106,43,0.5)' }}
                                  formatter={(value, name) => [metricFormat(value), name]} />
                                {hasPreviousSeries && (
                                  <Area type="monotone" dataKey="previous" name="Previous period"
                                    stroke={TEAL} strokeWidth={2} strokeDasharray="6 5"
                                    fill="transparent" dot={false} connectNulls
                                    isAnimationActive={false} />
                                )}
                                <Area type="monotone" dataKey={metric.key} name="Current period"
                                  stroke={metric.color} strokeWidth={2} fill={metric.color} fillOpacity={0.14}
                                  dot={false}
                                  activeDot={{ r: 5, fill: BG, stroke: metric.color, strokeWidth: 2 }} isAnimationActive={false} />
                                {!hasPreviousSeries && metric.key === 'revenue' && availableMetrics.some((m) => m.key === 'profit') && (
                                  <Area type="monotone" dataKey="profit" name="Profit"
                                    stroke={TEAL} strokeWidth={2} fill="transparent" dot={false}
                                    isAnimationActive={false} />
                                )}
                              </AreaChart>
                            ) : (
                              <BarChart data={chartData} key={`bar-${metric.key}`}>
                                <CartesianGrid stroke={GRID_STROKE} />
                                <XAxis dataKey="period" tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} />
                                <YAxis tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} width={80}
                                  tickFormatter={(v) => metricFormat(v)} />
                                <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} itemStyle={tooltipItemStyle} cursor={{ fill: 'rgba(255,106,43,0.08)' }}
                                  formatter={(value, name) => [metricFormat(value), name]} />
                                <Bar dataKey={metric.key} name="Current period" fill={metric.color} fillOpacity={0.85}
                                  radius={[6, 6, 0, 0]} isAnimationActive={false} />
                              </BarChart>
                            )}
                          </ResponsiveContainer>
                          </div>
                        )
                        )}
                      </ChartCard>
                    </div>
                  </div>

                  <div className="col-md-6 col-lg-5 col-xl-3">
                    <div className="h-100">
                      <ChartCard title="Category breakdown" height={215} className="dash-category-card"
                        fileName="synapse-category-performance.png"
                        onError={(m) => toast.error(m)} onSuccess={(m) => toast.success(m)}>
                        {(chartHeight) => (
                        categories.length === 0 ? (
                          <p className="text-muted-syn mb-0" style={{ minHeight: chartHeight }}>No category data.</p>
                        ) : (
                          <>
                            <div className="position-relative">
                              <ResponsiveContainer width="100%" height={chartHeight}>
                                <PieChart>
                                  <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} itemStyle={tooltipItemStyle}
                                    formatter={(value, name) => [fmtMoney(value), name]} />
                                  <Pie data={categories} dataKey="revenue" nameKey="name"
                                    innerRadius="62%" outerRadius="88%" paddingAngle={2}
                                    stroke={BG} strokeWidth={2}
                                    isAnimationActive={false}>
                                    {categories.map((category, index) => (
                                      <Cell key={category.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                                    ))}
                                  </Pie>
                                </PieChart>
                              </ResponsiveContainer>
                              <div className="position-absolute top-50 start-50 translate-middle text-center" aria-hidden="true">
                                <div className="fw-bold" style={{ fontSize: '1.25rem', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
                                  {fmtMoney(categoryTotal)}
                                </div>
                                <div className="text-muted-syn" style={{ fontSize: '0.75rem' }}>
                                  Total
                                </div>
                              </div>
                            </div>
                            <div className="d-flex flex-column gap-1 mt-2">
                              {categories.slice(0, 6).map((category, index) => (
                                <div key={category.name} className="d-flex align-items-center gap-2"
                                  style={{ fontSize: '0.86rem', fontVariantNumeric: 'tabular-nums' }}>
                                  <span aria-hidden="true" style={{
                                    width: 9, height: 9, borderRadius: '50%', flexShrink: 0,
                                    background: CHART_COLORS[index % CHART_COLORS.length],
                                  }} />
                                  <span className="flex-grow-1" style={{ overflowWrap: "anywhere" }} title={`${category.name} · ${fmtMoney(category.revenue)}`}>{category.name}</span>
                                  <span className="fw-semibold dash-cat-pct">
                                    {categoryTotal > 0
                                      ? `${(((category.revenue || 0) / categoryTotal) * 100).toFixed(1)}%`
                                      : '—'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </>
                        )
                        )}
                      </ChartCard>
                    </div>
                  </div>

                  <div className="col-md-6 col-lg-12 col-xl-3">
                    <div className="h-100">
                      <section className="card-syn premium-card p-3 h-100 dash-ai-panel" aria-label="AI analyst">
                        <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                          <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
                            <Sparkles size={17} aria-hidden="true" style={{ color: SLATE }} />
                            AI analyst
                          </h2>
                        </div>
                        <div className="dash-ai-insight">
                          <p className="dash-ai-takeaway mb-0">{aiTakeaway}</p>
                          {aiEvidence.length > 0 && (
                            <div className="dash-ai-evidence" aria-label="Evidence">
                              {aiEvidence.map((chip) => (
                                <span key={chip.label} title={chip.title}
                                  className={`dash-ai-evidence-chip${chip.tone ? ` ${chip.tone}` : ''}`}>
                                  <span className="dash-ai-evidence-label">{chip.label}</span>
                                  <span className="dash-ai-evidence-value">{chip.value}</span>
                                </span>
                              ))}
                            </div>
                          )}
                          {aiEvidence.length > 0 && (
                            <div className="mt-2 d-flex justify-content-end">
                              <WhatsAppShareButton
                                className="btn btn-sm btn-ghost-syn d-inline-flex align-items-center gap-2"
                                text={[
                                  'SYNAPSE insight',
                                  selectedDataset?.originalFileName
                                    ? `Dataset: ${selectedDataset.originalFileName}` : null,
                                  aiTakeaway,
                                  ...aiEvidence.map((chip) => `${chip.label}: ${chip.value}`),
                                ].filter(Boolean).join('\n')}
                              />
                            </div>
                          )}
                        </div>
                        {canEdit ? (
                        <>
                        <div className="d-flex flex-wrap gap-2 mb-3 dash-ai-suggestions">
                          {['Why did revenue drop?', 'Top products?', 'Forecast next month'].map((q) => (
                            <Link key={q} to={`/ai?q=${encodeURIComponent(q)}`}
                              className="dash-ai-chip" style={{
                                padding: '5px 12px', borderRadius: 999, fontSize: '0.8rem',
                                textDecoration: 'none', color: TEXT,
                                background: RAISED,
                                border: `1px solid ${BORDER}`,
                              }}>{q}</Link>
                          ))}
                        </div>
                        <form onSubmit={askAiPanel} className="dash-ai-form d-flex align-items-center gap-2"
                          style={{
                            padding: '4px 4px 4px 14px', borderRadius: 12,
                            background: BG,
                            border: `1px solid ${BORDER}`,
                          }}>
                          <label className="visually-hidden" htmlFor="dash-ai-input">Ask anything about your data</label>
                          <input id="dash-ai-input" type="text" value={aiQuestion}
                            onChange={(e) => setAiQuestion(e.target.value)}
                            placeholder="Ask anything about your data…"
                            className="dash-ai-input"
                            style={{
                              flex: 1, minWidth: 0, border: 'none', outline: 'none',
                              background: 'transparent', color: TEXT, fontSize: '0.88rem',
                            }} />
                          <button type="submit" className="btn btn-syn btn-sm dash-ai-send"
                            disabled={!aiQuestion.trim()} aria-label="Ask AI"
                            style={{ borderRadius: '50%', width: 34, height: 34, padding: 0, flexShrink: 0 }}>
                            <Send size={15} aria-hidden="true" />
                          </button>
                        </form>
                        </>
                        ) : (
                          <p className="text-muted-syn mb-0" style={{ fontSize: '0.88rem' }}>
                            Viewer role is read-only — Ask AI needs an Analyst or Admin account.
                          </p>
                        )}
                      </section>
                    </div>
                  </div>
                </div>

                {/* Row 3: recent anomalies / top recommendations */}
                {showAlertLayer && (<div className="row g-3 mb-3 dash-row3">
                  <div className="col-md-6 col-xl-6">
                    <div className="h-100">
                      <section className="card-syn premium-card p-3 h-100 dash-anomalies-card" aria-label="Recent anomalies">
                        <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                          <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
                            <AlertTriangle size={17} aria-hidden="true" style={{ color: WARN }} />
                            Recent alerts
                            {insights?.anomalies > 0 && (
                              <span className="status-pill warn">{formatNumber(insights.anomalies)}</span>
                            )}
                          </h2>
                          {canEdit && (
                          <Link to="/anomalies" style={{ fontSize: '0.84rem', whiteSpace: 'nowrap' }}>
                            View all <ArrowRight size={13} aria-hidden="true" />
                          </Link>
                          )}
                        </div>
                        {insightsError && (
                          <p className="dash-summary-list text-muted-syn mb-0" style={{ fontSize: '0.88rem' }} role="alert">
                            Anomalies unavailable right now.
                          </p>
                        )}
                        {!insights && !insightsError && (
                          <div className="dash-summary-list d-flex flex-column gap-2" aria-label="Loading anomalies">
                            {[0, 1, 2].map((i) => (
                              <Skeleton key={i} className="skeleton" style={{ height: 48, borderRadius: 8 }} />
                            ))}
                          </div>
                        )}
                        {insights && (insights.anomalyList?.length > 0 ? (
                          <div className="dash-summary-list d-flex flex-column">
                            {insights.anomalyList.map((anomaly, i) => (
                              <div key={anomaly.id || i}
                                className="dash-anomaly-row d-flex align-items-center gap-3 py-2"
                                style={{ borderTop: i ? `1px solid ${BORDER}` : 'none' }}>
                                <TrendingDown size={18} aria-hidden="true" style={{ color: WARN, flexShrink: 0 }} />
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div className="fw-semibold" style={{ fontSize: '0.9rem' }}
                                    title={anomaly.explanation || anomaly.metric || ''}>
                                    {plainAnomalyText(anomaly)}
                                  </div>
                                  <div className="text-muted-syn" style={{ fontSize: '0.78rem', fontVariantNumeric: 'tabular-nums' }}>
                                    {[anomaly.metric, anomaly.period].filter(Boolean).join(' · ')}
                                  </div>
                                </div>
                                {anomaly.severity && (
                                  <span className={`status-pill ${['critical', 'high'].includes(String(anomaly.severity).toLowerCase()) ? 'bad' : 'warn'} text-capitalize`}
                                    style={{ flexShrink: 0 }}>
                                    {anomaly.severity}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="dash-summary-list text-muted-syn mb-0" style={{ fontSize: '0.88rem' }}>
                            No anomalies detected in this dataset.
                          </p>
                        ))}
                      </section>
                    </div>
                  </div>

                  <div className="col-md-6 col-xl-6">
                    <div className="h-100">
                      <section className="card-syn premium-card p-3 h-100 dash-recs-card" aria-label="Top recommendations">
                        <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                          <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
                            <Lightbulb size={17} aria-hidden="true" style={{ color: SLATE }} />
                            Top recommendations
                          </h2>
                          {canEdit && (
                          <Link to="/recommendations" style={{ fontSize: '0.84rem', whiteSpace: 'nowrap' }}>
                            View all <ArrowRight size={13} aria-hidden="true" />
                          </Link>
                          )}
                        </div>
                        {insightsError && (
                          <p className="dash-summary-list text-muted-syn mb-0" style={{ fontSize: '0.88rem' }} role="alert">
                            Recommendations unavailable right now.
                          </p>
                        )}
                        {!insights && !insightsError && (
                          <div className="dash-summary-list d-flex flex-column gap-2" aria-label="Loading recommendations">
                            {[0, 1, 2].map((i) => (
                              <Skeleton key={i} className="skeleton" style={{ height: 48, borderRadius: 8 }} />
                            ))}
                          </div>
                        )}
                        {insights && (insights.recommendationList?.length > 0 ? (
                          <div className="dash-summary-list d-flex flex-column">
                            {insights.recommendationList.map((rec, i) => (
                              <div key={rec.id || i}
                                className="dash-rec-row d-flex align-items-center gap-3 py-2"
                                style={{ borderTop: i ? `1px solid ${BORDER}` : 'none' }}>
                                <span aria-hidden="true" style={{
                                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                  width: 40, height: 40, borderRadius: 11, flexShrink: 0,
                                  
                                  border: `1px solid ${BORDER}`,
                                }}>
                                  <TrendingUp size={18} style={{ color: SLATE }} />
                                </span>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div className="fw-semibold" style={{ fontSize: '0.92rem' }} title={rec.title || ''}>
                                    {rec.title}
                                  </div>
                                  <div className="text-muted-syn" style={{ fontSize: '0.8rem' }}
                                    title={rec.description || rec.suggestedAction || ''}>
                                    {rec.description || rec.suggestedAction
                                      || [rec.category, rec.impact].filter(Boolean).join(' · ')}
                                  </div>
                                </div>
                                {rec.priority && (
                                  <span className={`status-pill ${rec.priority === 'high' ? 'bad' : rec.priority === 'medium' ? 'warn' : 'ok'} text-capitalize`}
                                    style={{ flexShrink: 0 }}>
                                    {rec.priority}
                                  </span>
                                )}
                                {canEdit && (
                                <Link to="/recommendations" aria-label={`Open recommendation: ${rec.title || ''}`}
                                  style={{ flexShrink: 0, color: SLATE }}>
                                  <ArrowRight size={16} aria-hidden="true" />
                                </Link>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="dash-summary-list text-muted-syn mb-0" style={{ fontSize: '0.88rem' }}>
                            No recommendations yet — open Decision Studio to generate them.
                          </p>
                        ))}
                      </section>
                    </div>
                  </div>
                </div>)}

              </div>
            )}

          </>
        )}
      </div>
    </AppShell>
  );
}
