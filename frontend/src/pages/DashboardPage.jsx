import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  AlertTriangle, ArrowRight, AreaChart as AreaChartIcon, BarChart3, DollarSign,
  Download, FileSpreadsheet, Lightbulb, Percent, RefreshCw, ShoppingCart, TrendingDown, TrendingUp,
  UploadCloud, Users, Wallet,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import ChartCard from '../components/ChartCard';
import CustomerSegments from '../components/CustomerSegments';
import SavedViews from '../components/SavedViews';
import {
  AnimatedNumber, EmptyState, QualityRing, Reveal, Skeleton, SpotlightCard,
} from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import {
  fetchCategories, fetchOverview, fetchProducts, fetchRevenueSeries,
} from '../services/dataService';
import { downloadCsv, fetchAnomalies, fetchRecommendations } from '../services/insightsService';
import { downloadXlsx } from '../services/productService';
import { useToast } from '../hooks/useToast';
import { formatMoney, formatNumber, formatPercent } from '../utils/format';

const CHART_COLORS = ['#14B8A6', '#F59E0B', '#38BDF8', '#10B981', '#94A3B8', '#F97316'];
const tooltipStyle = {
  background: '#0A0E13',
  border: '1px solid rgba(20,184,166,0.35)',
  borderRadius: 12,
  color: '#E8EEF4',
  boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
};

// Revenue series points are { period, revenue, profit, orders } (verified in
// backend analytics), so all three metrics below are real series.
const METRICS = [
  { key: 'revenue', label: 'Revenue', color: '#14B8A6', money: true },
  { key: 'profit', label: 'Profit', color: '#10B981', money: true },
  { key: 'orders', label: 'Orders', color: '#F59E0B', money: false },
];

/** Display-currency formatting only — the underlying value is never converted. */
function makeMoneyFormatter(currency) {
  if (currency !== 'Rs') return formatMoney;
  return (value) => {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
    const amount = new Intl.NumberFormat('en-PK', {
      maximumFractionDigits: Math.abs(Number(value)) >= 1000 ? 0 : 2,
    }).format(Number(value));
    return `Rs ${amount}`;
  };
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
  { key: '30d', label: 'Last 30 days', days: 30 },
  { key: '90d', label: 'Last 90 days', days: 90 },
  { key: '6m', label: 'Last 6 months', days: 182 },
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

/** Honest quality score: issues (missing + duplicates + invalid) per row. */
function qualityScore(quality) {
  if (!quality || !quality.totalRows) return null;
  const issues =
    (quality.missingValues || 0) + (quality.duplicateRows || 0) + (quality.invalidRows || 0);
  return Math.max(0, Math.min(100, Math.round(100 - (issues / quality.totalRows) * 100)));
}

function Sparkline({ data, dataKey, color }) {
  if (!data || data.length < 2) return null;
  return (
    <div className="spark-wrap" aria-hidden="true">
      <ResponsiveContainer width="100%" height={36}>
        <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`spark-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.5} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Area
            type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2}
            fill={`url(#spark-${dataKey})`} isAnimationActive
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, format, detail, spark, delay = 0, compare }) {
  const numeric = value !== null && value !== undefined && !Number.isNaN(Number(value));
  return (
    <div className="col-6 col-xl-2 col-lg-4">
      <Reveal delay={delay} className="h-100">
        <SpotlightCard className="kpi-card card-syn p-3 h-100">
          <div className="d-flex align-items-center gap-2 text-muted-syn kpi-label"
            style={{ fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
            <Icon size={16} className="flex-shrink-0" /> <span style={{ whiteSpace: 'nowrap' }}>{label}</span>
          </div>
          <div className="h4 fw-bold mb-1 mt-2 kpi-value">
            {numeric ? <AnimatedNumber value={Number(value)} format={format} /> : '—'}
          </div>
          {detail && <div className="text-muted-syn" style={{ fontSize: '0.8rem' }}>{detail}</div>}
          {compare && (
            <div className="mt-1">
              <span className={`compare-badge ${compare.percent >= 0 ? 'up' : 'down'}`}
                title={`Current ${compare.currentLabel} vs previous ${compare.previousLabel}, summed from the loaded series`}>
                {compare.percent >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                {' '}{formatPercent(compare.percent)} vs previous period
              </span>
            </div>
          )}
          {spark}
        </SpotlightCard>
      </Reveal>
    </div>
  );
}

function ProductBars({ products, fmtMoney = formatMoney }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(false);
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, [products]);

  const maxRevenue = Math.max(...products.map((p) => Math.abs(p.revenue || 0)), 0);
  const totalRevenue = products.reduce((sum, p) => sum + (p.revenue || 0), 0);

  return (
    <div className="d-flex flex-column gap-3">
      {products.map((product, index) => {
        const width = maxRevenue > 0 ? (Math.abs(product.revenue || 0) / maxRevenue) * 100 : 0;
        const share = totalRevenue > 0 ? ((product.revenue || 0) / totalRevenue) * 100 : null;
        return (
          <div key={product.name} className="bar-row">
            <div className="d-flex justify-content-between align-items-baseline gap-3 flex-wrap">
              <span className="fw-semibold">
                <span className="chip me-2">#{index + 1}</span>{product.name}
              </span>
              <span className="fw-bold">
                {fmtMoney(product.revenue)}
                {share !== null && (
                  <span className="text-muted-syn fw-normal ms-2" style={{ fontSize: '0.82rem' }}>
                    {share.toFixed(1)}% of top {products.length}
                  </span>
                )}
              </span>
            </div>
            <div className="progress-track mt-1" role="progressbar"
              aria-valuenow={Math.round(width)} aria-valuemin={0} aria-valuemax={100}
              aria-label={`${product.name} revenue relative to top product`}>
              <div
                className="progress-fill"
                style={{
                  width: mounted ? `${width}%` : '0%',
                  background: `linear-gradient(90deg, ${CHART_COLORS[index % CHART_COLORS.length]}, #38BDF8)`,
                  transition: `width 900ms cubic-bezier(0.22,1,0.36,1) ${index * 70}ms`,
                }}
              />
            </div>
            <div className="text-muted-syn mt-1" style={{ fontSize: '0.82rem' }}>
              Profit {fmtMoney(product.profit)}
              {' · '}Margin {product.profitMargin === null || product.profitMargin === undefined ? '—' : `${product.profitMargin}%`}
              {' · '}{formatNumber(product.quantity)} units
              {' · '}{formatNumber(product.orders)} orders
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function DashboardPage() {
  const toast = useToast();
  const { datasets, selectedDataset, selectedDatasetId, selectDataset, loading: datasetsLoading } = useDatasets();
  const [range, setRange] = useState({ startDate: '', endDate: '' });
  const [appliedRange, setAppliedRange] = useState({});
  const [preset, setPreset] = useState('all');
  const [overview, setOverview] = useState(null);
  const [revenue, setRevenue] = useState({ granularity: 'month', series: [] });
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [chartType, setChartType] = useState('area');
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
  const [currency, setCurrency] = useState(() => {
    try { return localStorage.getItem('synapse-display-currency') === 'Rs' ? 'Rs' : '$'; }
    catch { return '$'; }
  });
  const [insights, setInsights] = useState(null);
  const [insightsError, setInsightsError] = useState(false);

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
      const [overviewData, revenueData, categoryData, productData] = await Promise.all([
        fetchOverview(selectedDatasetId, appliedRange),
        fetchRevenueSeries(selectedDatasetId, appliedRange),
        fetchCategories(selectedDatasetId, appliedRange),
        fetchProducts(selectedDatasetId, appliedRange),
      ]);
      setOverview(overviewData);
      setRevenue(revenueData);
      setCategories(categoryData);
      setProducts(productData);
      setLastUpdated(new Date());
      setRefreshError('');
      setError('');
    } catch (err) {
      if (silent) {
        setRefreshError(
          `Live refresh failed at ${new Date().toLocaleTimeString()} — showing previous data.`,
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
      setInsights({
        anomalies: anomalyData
          ? (anomalyData.total ?? anomalyData.anomalies?.length ?? null)
          : null,
        recommendations: recommendationData
          ? (recommendationData.recommendations?.length
            ?? recommendationData.total
            ?? (Array.isArray(recommendationData) ? recommendationData.length : null))
          : null,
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
  const series = revenue?.series || [];
  // Only offer metrics that actually exist as numbers in the series.
  const availableMetrics = useMemo(
    () => METRICS.filter((m) => series.some((point) => typeof point?.[m.key] === 'number')),
    [series],
  );
  const metric = availableMetrics.find((m) => m.key === metricKey) || availableMetrics[0] || METRICS[0];
  const quality = selectedDataset?.qualitySummary || null;
  const score = qualityScore(quality);
  const categoryTotal = categories.reduce((sum, c) => sum + (c.revenue || 0), 0);

  const fmtMoney = useMemo(() => makeMoneyFormatter(currency), [currency]);
  const metricFormat = metric.money ? fmtMoney : formatNumber;
  const compares = useMemo(() => ({
    revenue: compareHalves(series, 'revenue'),
    profit: compareHalves(series, 'profit'),
    orders: compareHalves(series, 'orders'),
  }), [series]);
  const compareAvailable = Boolean(compares.revenue || compares.profit || compares.orders);

  function chooseCurrency(next) {
    setCurrency(next);
    try { localStorage.setItem('synapse-display-currency', next); } catch { /* private mode */ }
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
    toast.success('Saved view applied — data reloading from the backend.');
  }

  function applyPreset(next) {
    setPreset(next.key);
    const nextRange = presetRange(next.days);
    setRange({ startDate: nextRange.startDate || '', endDate: nextRange.endDate || '' });
    setAppliedRange(nextRange);
  }

  return (
    <AppShell
      title="Business Overview"
      subtitle={selectedDataset
        ? `Real analytics from ${selectedDataset.originalFileName}.`
        : 'Upload a dataset to see your business overview.'}
    >
      <div className="page-enter">
        {error && <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => loadAnalytics()}>Retry</button></div>}

        {!datasetsLoading && datasets.length === 0 && (
          <EmptyState
            icon={UploadCloud}
            title="Upload your first dataset"
            description="Your KPI dashboard and charts are calculated from your real uploaded data — nothing is shown until a dataset exists. A ready-to-use sample file is included in this project at sample-data/sample-sales.csv."
          >
            <Link to="/data" className="btn btn-syn">Go to Data Management</Link>
          </EmptyState>
        )}

        {datasetsLoading && datasets.length === 0 && (
          <div className="row g-3" aria-label="Loading datasets">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div className="col-6 col-xl-2 col-lg-4" key={i}>
                <Skeleton className="skeleton" style={{ height: 110, borderRadius: 16 }} />
              </div>
            ))}
          </div>
        )}

        {datasets.length > 0 && (
          <>
            {/* Header: dataset + date-range presets */}
            <Reveal>
              <div className="d-flex justify-content-between align-items-end flex-wrap gap-3 mb-3">
                <div>
                  <div className="eyebrow">Overview</div>
                  <h2 className="section-title h4 fw-bold mb-1">
                    {selectedDataset?.originalFileName || 'Dashboard'}
                  </h2>
                  <p className="text-muted-syn mb-0" style={{ fontSize: '0.9rem' }}>
                    {selectedDataset
                      ? `${formatNumber(selectedDataset.rowCount)} rows`
                      : ''}
                    {appliedRange.startDate
                      ? ` · ${appliedRange.startDate} to ${appliedRange.endDate || 'today'}`
                      : ' · all dates in this dataset'}
                    {loading && overview ? ' · refreshing…' : ''}
                  </p>
                </div>
                <div className="seg-control" role="group" aria-label="Date range preset">
                  {PRESETS.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`seg-btn${preset === item.key ? ' active' : ''}`}
                      aria-pressed={preset === item.key}
                      disabled={loading}
                      onClick={() => applyPreset(item)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </Reveal>

            <div className="card-syn p-3 mb-4">
              <div className="row g-3 align-items-end">
                <div className="col-md-4">
                  <label className="form-label" htmlFor="dataset-select">Dataset</label>
                  <select
                    id="dataset-select"
                    className="form-select form-control-syn"
                    value={selectedDatasetId || ''}
                    onChange={(event) => selectDataset(event.target.value)}
                  >
                    {datasets.map((dataset) => (
                      <option key={dataset.id} value={dataset.id}>
                        {dataset.originalFileName} ({formatNumber(dataset.rowCount)} rows)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-3">
                  <label className="form-label" htmlFor="start-date">From</label>
                  <input id="start-date" type="date" className="form-control form-control-syn"
                    value={range.startDate}
                    onChange={(e) => setRange((r) => ({ ...r, startDate: e.target.value }))} />
                </div>
                <div className="col-md-3">
                  <label className="form-label" htmlFor="end-date">To</label>
                  <input id="end-date" type="date" className="form-control form-control-syn"
                    value={range.endDate}
                    onChange={(e) => setRange((r) => ({ ...r, endDate: e.target.value }))} />
                </div>
                <div className="col-md-2 d-flex gap-2 flex-wrap">
                  <button type="button" className="btn btn-syn flex-grow-1 text-nowrap"
                    style={{ minWidth: 92, whiteSpace: 'nowrap' }} disabled={loading}
                    onClick={() => {
                      setPreset('custom');
                      setAppliedRange({
                        startDate: range.startDate || undefined,
                        endDate: range.endDate || undefined,
                      });
                    }}>
                    Apply
                  </button>
                  <button type="button" className="btn btn-ghost-syn text-nowrap"
                    style={{ minWidth: 76, whiteSpace: 'nowrap' }} disabled={loading}
                    onClick={() => {
                      setRange({ startDate: '', endDate: '' });
                      setPreset('all');
                      setAppliedRange({});
                    }}>
                    Clear
                  </button>
                </div>
              </div>
              <div className="d-flex align-items-center flex-wrap gap-3 mt-3">
                <div className="form-check form-switch mb-0">
                  <input id="compare-toggle" type="checkbox" className="form-check-input"
                    checked={compare && compareAvailable} disabled={!compareAvailable}
                    onChange={(e) => setCompare(e.target.checked)} />
                  <label className="form-check-label" htmlFor="compare-toggle" style={{ fontSize: '0.88rem' }}>
                    Compare with previous period (computed from series)
                  </label>
                </div>
                <div className="form-check form-switch mb-0">
                  <input id="live-refresh-toggle" type="checkbox" className="form-check-input"
                    checked={liveRefresh}
                    onChange={(e) => chooseLiveRefresh(e.target.checked)} />
                  <label className="form-check-label" htmlFor="live-refresh-toggle" style={{ fontSize: '0.88rem' }}>
                    Live refresh (every 30s)
                  </label>
                </div>
                <span className="text-muted-syn" style={{ fontSize: '0.82rem' }} role="status">
                  {lastUpdated
                    ? `Last updated ${lastUpdated.toLocaleTimeString()}`
                    : 'Not updated yet'}
                  {liveRefresh ? ' · pauses while this tab is hidden' : ''}
                </span>
                {refreshError && (
                  <span style={{ fontSize: '0.82rem', color: '#F59E0B' }} role="alert">
                    {refreshError}
                  </span>
                )}
                {!compareAvailable && overview && (
                  <span className="text-muted-syn" style={{ fontSize: '0.82rem' }}>
                    Needs at least 4 dated periods in the loaded series to compare equal halves.
                  </span>
                )}
                <div className="d-flex align-items-center gap-2 ms-md-auto flex-wrap">
                  <span className="text-muted-syn" style={{ fontSize: '0.82rem' }}>
                    Display currency (formatting only, no conversion)
                  </span>
                  <div className="seg-control" role="group"
                    aria-label="Display currency (formatting only, no conversion)">
                    {['$', 'Rs'].map((symbol) => (
                      <button key={symbol} type="button"
                        className={`seg-btn${currency === symbol ? ' active' : ''}`}
                        aria-pressed={currency === symbol}
                        onClick={() => chooseCurrency(symbol)}>
                        {symbol}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="btn btn-ghost-syn btn-sm text-nowrap"
                    style={{ whiteSpace: 'nowrap' }} disabled={exportingCsv || !selectedDatasetId}
                    onClick={handleExportCsv}>
                    <Download size={14} className="me-1" />
                    {exportingCsv ? 'Exporting…' : 'Export CSV'}
                  </button>
                  <button type="button" className="btn btn-ghost-syn btn-sm text-nowrap"
                    style={{ whiteSpace: 'nowrap' }} disabled={exportingXlsx || !selectedDatasetId}
                    onClick={handleExportXlsx}
                    title="Download this dataset's records as an Excel (.xlsx) file">
                    <FileSpreadsheet size={14} className="me-1" />
                    {exportingXlsx ? 'Exporting…' : 'Export Excel'}
                  </button>
                </div>
              </div>
              {compare && compareAvailable && (
                <p className="text-muted-syn mb-0 mt-2" style={{ fontSize: '0.82rem' }}>
                  Compare method: the loaded series is split into two equal-length halves
                  ({compares.revenue?.periods ?? compares.profit?.periods ?? compares.orders?.periods} periods each;
                  a middle period is excluded when the count is odd) and summed revenue, profit and
                  orders are compared. Customers and average order value are not in the series, so
                  they get no compare badge.
                </p>
              )}
            </div>

            <SavedViews
              currentConfig={currentViewConfig}
              onApply={applySavedView}
              onSaved={(message) => toast.success(message)}
            />

            {loading && !overview && (
              <div aria-label="Calculating analytics">
                <div className="row g-3 mb-4">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div className="col-6 col-xl-2 col-lg-4" key={i}>
                      <Skeleton className="skeleton" style={{ height: 118, borderRadius: 16 }} />
                    </div>
                  ))}
                </div>
                <Skeleton className="skeleton" style={{ height: 380, borderRadius: 20 }} />
                <p className="text-muted-syn mt-3">Calculating analytics…</p>
              </div>
            )}

            {overview && (
              <div style={{ opacity: loading ? 0.65 : 1, transition: 'opacity 250ms ease' }}>
                <div className="row g-3 mb-4">
                  <KpiCard icon={DollarSign} label="Total revenue" value={overview.totalRevenue}
                    format={fmtMoney} delay={0} compare={compare ? compares.revenue : null}
                    detail={growth !== null && growth !== undefined
                      ? `${formatPercent(growth)} vs previous period`
                      : undefined}
                    spark={<Sparkline data={series} dataKey="revenue" color="#14B8A6" />} />
                  <KpiCard icon={Wallet} label="Total profit" value={overview.totalProfit}
                    format={fmtMoney} delay={60} compare={compare ? compares.profit : null}
                    detail={overview.profitMargin !== null && overview.profitMargin !== undefined
                      ? `${overview.profitMargin}% margin` : undefined}
                    spark={<Sparkline data={series} dataKey="profit" color="#10B981" />} />
                  <KpiCard icon={ShoppingCart} label="Orders" value={overview.totalOrders}
                    format={formatNumber} delay={120} compare={compare ? compares.orders : null}
                    spark={<Sparkline data={series} dataKey="orders" color="#F59E0B" />} />
                  <KpiCard icon={Users} label="Customers" value={overview.totalCustomers}
                    format={formatNumber} delay={180}
                    detail={overview.totalCustomers === null || overview.totalCustomers === undefined
                      ? 'No customer column mapped' : undefined} />
                  <KpiCard icon={Percent} label="Avg. order value" value={overview.averageOrderValue}
                    format={fmtMoney} delay={240} />
                  <KpiCard icon={growth !== null && growth !== undefined && growth < 0 ? TrendingDown : TrendingUp}
                    label="Revenue growth" value={growth} format={formatPercent} delay={300}
                    detail={overview.growthBasis || undefined} />
                </div>

                {/* Insights strip: real anomaly / recommendation counts */}
                <Reveal delay={80}>
                  <section className="insight-strip card-syn p-3 mb-4" aria-label="Insights summary">
                    <div className="row g-3 align-items-center">
                      <div className="col-md-4 d-flex align-items-center gap-3">
                        <span className="icon-chip"><AlertTriangle size={18} /></span>
                        <div>
                          <div className="fw-bold">
                            {insights?.anomalies !== null && insights?.anomalies !== undefined
                              ? `${formatNumber(insights.anomalies)} anomalies detected`
                              : 'Anomalies not generated yet'}
                          </div>
                          <Link to="/anomalies" className="text-muted-syn" style={{ fontSize: '0.86rem' }}>
                            Review anomalies <ArrowRight size={13} />
                          </Link>
                        </div>
                      </div>
                      <div className="col-md-4 d-flex align-items-center gap-3">
                        <span className="icon-chip"><Lightbulb size={18} /></span>
                        <div>
                          <div className="fw-bold">
                            {insights?.recommendations !== null && insights?.recommendations !== undefined
                              ? (insights.recommendations > 0
                                ? `${formatNumber(insights.recommendations)} recommendations ready`
                                : 'No recommendations generated yet')
                              : 'Recommendations not generated yet'}
                          </div>
                          <Link to="/recommendations" className="text-muted-syn" style={{ fontSize: '0.86rem' }}>
                            View recommendations <ArrowRight size={13} />
                          </Link>
                        </div>
                      </div>
                      <div className="col-md-4">
                        {insightsError && (
                          <span className="text-muted-syn" style={{ fontSize: '0.86rem' }}>
                            Insight counts could not be loaded right now — open a page above to retry.
                          </span>
                        )}
                        {!insights && !insightsError && (
                          <span className="text-muted-syn" style={{ fontSize: '0.86rem' }}>
                            Loading insight counts…
                          </span>
                        )}
                        {score !== null && (
                          <div className="dataset-health d-flex align-items-center gap-3">
                            <div className="ring-wrap">
                              <QualityRing value={score} score={score} label="Data quality" />
                            </div>
                            <div style={{ fontSize: '0.86rem' }}>
                              <div className="fw-bold">Dataset health</div>
                              <div className="text-muted-syn">
                                {formatNumber(quality.missingValues)} missing ·{' '}
                                {formatNumber(quality.duplicateRows)} duplicates ·{' '}
                                {formatNumber(quality.invalidRows)} invalid of{' '}
                                {formatNumber(quality.totalRows)} rows
                              </div>
                              <Link to="/data" className="text-muted-syn">
                                Inspect data quality <ArrowRight size={13} />
                              </Link>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>
                </Reveal>

                {overview.notes?.length > 0 && (
                  <div className="card-syn p-3 mb-4">
                    {overview.notes.map((note) => (
                      <p key={note} className="text-muted-syn mb-1" style={{ fontSize: '0.9rem' }}>{note}</p>
                    ))}
                  </div>
                )}

                <div className="row g-4">
                  <div className="col-lg-8">
                    <Reveal className="h-100">
                      <ChartCard
                        title={`${metric.label} trend (${revenue.granularity === 'day' ? 'daily' : 'monthly'})`}
                        fileName={`synapse-${metric.key}-trend.png`}
                        onError={(m) => toast.error(m)} onSuccess={(m) => toast.success(m)}
                        headerExtra={(
                          <div className="d-flex align-items-center gap-2 flex-wrap">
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
                            <button type="button" className="btn btn-ghost-syn btn-sm"
                              onClick={loadAnalytics} disabled={loading}>
                              <RefreshCw size={14} className="me-1" />Refresh
                            </button>
                          </div>
                        )}
                      >
                        {(chartHeight) => (
                        series.length === 0 ? (
                          <p className="text-muted-syn mb-0">
                            No dated records in this range, so a {metric.label.toLowerCase()} trend cannot be drawn.
                          </p>
                        ) : (
                          <ResponsiveContainer width="100%" height={chartHeight}>
                            {chartType === 'area' ? (
                              <AreaChart data={series} key={`area-${metric.key}`}>
                                <defs>
                                  <linearGradient id="metricFill" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor={metric.color} stopOpacity={0.55} />
                                    <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.05} />
                                  </linearGradient>
                                </defs>
                                <CartesianGrid stroke="rgba(148,163,184,0.16)" />
                                <XAxis dataKey="period" stroke="#94A3B8" fontSize={12} />
                                <YAxis stroke="#94A3B8" fontSize={12} width={80}
                                  tickFormatter={(v) => metricFormat(v)} />
                                <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: 'rgba(20,184,166,0.45)' }}
                                  formatter={(value, name) => [metricFormat(value), name]} />
                                <Area type="monotone" dataKey={metric.key} name={metric.label}
                                  stroke={metric.color} strokeWidth={2.5} fill="url(#metricFill)"
                                  activeDot={{ r: 5 }} isAnimationActive animationDuration={900} />
                                {metric.key === 'revenue' && availableMetrics.some((m) => m.key === 'profit') && (
                                  <Area type="monotone" dataKey="profit" name="Profit"
                                    stroke="#10B981" strokeWidth={2} fill="transparent"
                                    isAnimationActive animationDuration={900} />
                                )}
                              </AreaChart>
                            ) : (
                              <BarChart data={series} key={`bar-${metric.key}`}>
                                <defs>
                                  <linearGradient id="metricBarFill" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor={metric.color} stopOpacity={0.95} />
                                    <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.55} />
                                  </linearGradient>
                                </defs>
                                <CartesianGrid stroke="rgba(148,163,184,0.16)" />
                                <XAxis dataKey="period" stroke="#94A3B8" fontSize={12} />
                                <YAxis stroke="#94A3B8" fontSize={12} width={80}
                                  tickFormatter={(v) => metricFormat(v)} />
                                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(20,184,166,0.08)' }}
                                  formatter={(value, name) => [metricFormat(value), name]} />
                                <Bar dataKey={metric.key} name={metric.label} fill="url(#metricBarFill)"
                                  radius={[6, 6, 0, 0]} isAnimationActive animationDuration={900} />
                              </BarChart>
                            )}
                          </ResponsiveContainer>
                        )
                        )}
                      </ChartCard>
                    </Reveal>
                  </div>

                  <div className="col-lg-4">
                    <Reveal delay={100} className="h-100">
                      <ChartCard title="Category performance" height={260}
                        fileName="synapse-category-performance.png"
                        onError={(m) => toast.error(m)} onSuccess={(m) => toast.success(m)}>
                        {(chartHeight) => (
                        categories.length === 0 ? (
                          <p className="text-muted-syn mb-0">No category column was mapped in this dataset.</p>
                        ) : (
                          <>
                            <ResponsiveContainer width="100%" height={chartHeight}>
                              <BarChart data={categories} layout="vertical">
                                <CartesianGrid stroke="rgba(148,163,184,0.16)" />
                                <XAxis type="number" stroke="#94A3B8" fontSize={12}
                                  tickFormatter={(v) => fmtMoney(v)} />
                                <YAxis type="category" dataKey="name" stroke="#94A3B8" fontSize={12} width={90} />
                                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(20,184,166,0.08)' }}
                                  formatter={(value, name) => [fmtMoney(value), name]} />
                                <Bar dataKey="revenue" name="Revenue" radius={[0, 8, 8, 0]}
                                  isAnimationActive animationDuration={900}>
                                  {categories.map((category, index) => (
                                    <Cell key={category.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                                  ))}
                                </Bar>
                              </BarChart>
                            </ResponsiveContainer>
                            <div className="d-flex flex-wrap gap-2 mt-3">
                              {categories.slice(0, 6).map((category, index) => (
                                <span key={category.name} className="chip">
                                  <span aria-hidden="true" style={{
                                    display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
                                    background: CHART_COLORS[index % CHART_COLORS.length], marginRight: 6,
                                  }} />
                                  {category.name}
                                  {categoryTotal > 0
                                    ? ` · ${(((category.revenue || 0) / categoryTotal) * 100).toFixed(1)}%`
                                    : ''}
                                </span>
                              ))}
                            </div>
                          </>
                        )
                        )}
                      </ChartCard>
                    </Reveal>
                  </div>

                  <div className="col-12">
                    <Reveal delay={120}>
                      <section className="card-syn p-4">
                        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                          <h2 className="h5 fw-bold mb-0">Top products by revenue</h2>
                          {products.length > 0 && (
                            <span className="chip">{products.length} products · real totals for this range</span>
                          )}
                        </div>
                        {products.length === 0 ? (
                          <p className="text-muted-syn mb-0">No product column was mapped in this dataset.</p>
                        ) : (
                          <ProductBars products={products} fmtMoney={fmtMoney} />
                        )}
                      </section>
                    </Reveal>
                  </div>
                </div>
              </div>
            )}

            <CustomerSegments datasetId={selectedDatasetId} fmtMoney={fmtMoney} />
          </>
        )}
      </div>
    </AppShell>
  );
}
