import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area, CartesianGrid, ComposedChart, Legend, Line,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Download, Info, Maximize2, RefreshCw, RotateCcw, SlidersHorizontal,
  TriangleAlert, TrendingUp, X,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import {
  AnimatedNumber, EmptyState, QualityRing, Reveal, Skeleton, SpotlightCard,
} from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import { fetchLatestForecast, generateForecast } from '../services/insightsService';
import { formatMoney, formatPercent } from '../utils/format';

const HORIZONS = [3, 6, 12];

function useNotify() {
  const toastApi = useToast();
  return useCallback((message, type = 'success') => {
    try {
      if (typeof toastApi === 'function') toastApi(message, type);
      else if (toastApi?.showToast) toastApi.showToast(message, type);
      else if (typeof toastApi?.toast === 'function') toastApi.toast(message, type);
      else if (typeof toastApi?.[type] === 'function') toastApi[type](message);
      else if (toastApi?.success) toastApi.success(message);
    } catch { /* toast is decorative; never break the flow */ }
  }, [toastApi]);
}

function ForecastTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const seen = new Set();
  const entries = payload.filter((entry) => {
    if (seen.has(entry.name)) return false;
    seen.add(entry.name);
    return true;
  });
  return (
    <div
      className="p-2 px-3"
      style={{
        background: '#0D141B',
        border: '1px solid rgba(20,184,166,0.35)',
        borderRadius: 12,
        color: '#E8EEF4',
        fontSize: '0.85rem',
      }}
    >
      <div className="fw-semibold mb-1">{label}</div>
      {entries.map((entry) => (
        <div key={entry.dataKey} className="d-flex justify-content-between gap-3">
          <span style={{ color: entry.color || entry.stroke || '#94A3B8' }}>{entry.name}</span>
          <strong>
            {Array.isArray(entry.value)
              ? `${formatMoney(entry.value[0])} – ${formatMoney(entry.value[1])}`
              : formatMoney(entry.value)}
          </strong>
        </div>
      ))}
    </div>
  );
}

/** Download the chart SVG inside `container` as a PNG on the graphite background. */
function downloadChartPng(container, fileName) {
  const svg = container?.querySelector('svg');
  if (!svg) throw new Error('Chart is not ready yet.');
  const rect = svg.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  const backdrop = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  backdrop.setAttribute('width', '100%');
  backdrop.setAttribute('height', '100%');
  backdrop.setAttribute('fill', '#0A0E13');
  clone.insertBefore(backdrop, clone.firstChild);
  const markup = new XMLSerializer().serializeToString(clone);
  const svgUrl = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));
  const image = new Image();
  image.onload = () => {
    try {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const context = canvas.getContext('2d');
      context.fillStyle = '#0A0E13';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(svgUrl);
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    } catch {
      URL.revokeObjectURL(svgUrl);
    }
  };
  image.onerror = () => URL.revokeObjectURL(svgUrl);
  image.src = svgUrl;
}

export default function ForecastPage() {
  const { datasets, selectedDatasetId } = useDatasets();
  const notify = useNotify();
  const [horizon, setHorizon] = useState(3);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [growth, setGrowth] = useState(0); // what-if %, client-side only
  const [chartExpanded, setChartExpanded] = useState(false);
  const chartRef = useRef(null);

  const loadLatest = useCallback(async () => {
    if (!selectedDatasetId) return;
    setError('');
    setGrowth(0);
    try {
      const data = await fetchLatestForecast(selectedDatasetId);
      setResult(data && data.id ? data : null);
      if (data?.horizonMonths) setHorizon(data.horizonMonths);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load the latest forecast.'));
    }
  }, [selectedDatasetId]);

  useEffect(() => { loadLatest(); }, [loadLatest]);

  useEffect(() => {
    if (!chartExpanded) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setChartExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chartExpanded]);

  async function generate() {
    if (!selectedDatasetId) return;
    setLoading(true);
    setError('');
    try {
      const data = await generateForecast(selectedDatasetId, horizon);
      setResult(data);
      setGrowth(0);
      notify(`Forecast generated for the next ${horizon} month${horizon > 1 ? 's' : ''}.`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not generate a forecast.'));
    } finally {
      setLoading(false);
    }
  }

  const forecastPoints = result?.forecast || [];
  const scenarioActive = growth !== 0 && forecastPoints.length > 0;
  const scenarioFactor = 1 + growth / 100;

  const totals = useMemo(() => {
    const base = forecastPoints.reduce((sum, p) => sum + (Number(p.predictedRevenue) || 0), 0);
    const scenario = base * scenarioFactor;
    return { base, scenario, delta: scenario - base };
  }, [forecastPoints, scenarioFactor]);

  const chartData = useMemo(() => {
    if (!result) return [];
    const historical = result.historical || [];
    const forecast = result.forecast || [];
    const last = historical[historical.length - 1];
    const bridge = last && forecast.length
      ? [{
        period: last.period,
        forecast: last.revenue,
        scenario: last.revenue,
        band: [last.revenue, last.revenue],
      }]
      : [];
    return [
      ...historical.map((point) => ({ period: point.period, actual: point.revenue })),
      ...bridge,
      ...forecast.map((point) => ({
        period: point.period,
        forecast: point.predictedRevenue,
        scenario: scenarioActive ? point.predictedRevenue * scenarioFactor : undefined,
        band: [point.lowerBound, point.upperBound],
      })),
    ];
  }, [result, scenarioActive, scenarioFactor]);

  const mape = result?.model?.backtestMapePercent;
  const hasMape = mape !== null && mape !== undefined && !Number.isNaN(Number(mape));
  const accuracy = hasMape ? Math.max(0, Math.min(100, 100 - Number(mape))) : null;

  const kpis = result && forecastPoints.length ? [
    {
      label: `Forecast total (${forecastPoints.length} mo)`,
      value: totals.base,
      format: formatMoney,
    },
    {
      label: 'Average forecast month',
      value: totals.base / forecastPoints.length,
      format: formatMoney,
    },
    {
      label: `Next month (${forecastPoints[0].period})`,
      value: forecastPoints[0].predictedRevenue,
      format: formatMoney,
    },
    {
      label: 'Historical months used',
      value: result.model?.historicalMonths ?? (result.historical || []).length,
      format: (v) => String(Math.round(Number(v) || 0)),
    },
  ] : [];

  return (
    <AppShell
      title="Predictive Analytics"
      subtitle="Monthly revenue forecast from your real history. Forecast values are statistical estimates — clearly separated from actual results."
    >
      <div className="page-enter">
        <DatasetPicker />
        <NoDatasetEmptyState />
        {error && <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => loadLatest()}>Retry</button></div>}

        {datasets.length > 0 && (
          <>
            <Reveal>
              <div className="card-syn p-3 mb-4 no-print">
                <div className="row g-3 align-items-end">
                  <div className="col-md-5">
                    <div className="form-label" id="horizon-label">Forecast horizon</div>
                    <div className="seg-control" role="group" aria-labelledby="horizon-label">
                      {HORIZONS.map((months) => (
                        <button
                          key={months}
                          type="button"
                          className={`seg-btn ${horizon === months ? 'active' : ''}`}
                          aria-pressed={horizon === months}
                          onClick={() => setHorizon(months)}
                        >
                          {months} months
                        </button>
                      ))}
                    </div>
                    {result?.horizonMonths && !HORIZONS.includes(result.horizonMonths) && (
                      <div className="text-muted-syn mt-1" style={{ fontSize: '0.8rem' }}>
                        Current saved forecast used {result.horizonMonths} month(s); pick 3, 6 or 12 to regenerate.
                      </div>
                    )}
                  </div>
                  <div className="col-md-4">
                    <button type="button" className="btn btn-syn" onClick={generate} disabled={loading}>
                      {loading
                        ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                        : <RefreshCw size={16} className="me-2" />}
                      {result ? 'Regenerate forecast' : 'Generate forecast'}
                    </button>
                  </div>
                </div>
              </div>
            </Reveal>

            {loading && !result && (
              <div className="d-grid gap-3 mb-4" aria-label="Generating forecast">
                <Skeleton height={110} />
                <Skeleton height={360} />
              </div>
            )}

            {!result && !loading && (
              <EmptyState
                  icon={TrendingUp}
                  title="No forecast yet"
                message="Choose a horizon above and generate a forecast from this dataset's monthly revenue."
              />
            )}

            {result?.warning && (
              <div className="alert-syn-error mb-4 d-flex gap-2" role="alert">
                <TriangleAlert size={19} className="flex-shrink-0" />
                <span>{result.warning}</span>
              </div>
            )}

            {result && (
              <>
                {kpis.length > 0 && (
                  <div className="row g-3 mb-4">
                    {kpis.map((kpi, index) => (
                      <div key={kpi.label} className="col-6 col-lg-3">
                        <Reveal delay={index * 70} className="h-100">
                          <SpotlightCard className="kpi-card p-3 h-100">
                            <div className="eyebrow">{kpi.label}</div>
                            <div className="h4 fw-bold mb-0 mt-1">
                              <AnimatedNumber value={kpi.value} format={kpi.format} />
                            </div>
                          </SpotlightCard>
                        </Reveal>
                      </div>
                    ))}
                  </div>
                )}

                <Reveal delay={60}>
                  <div className="card-syn p-3 p-md-4 mb-4">
                    <div className="d-flex flex-wrap align-items-start justify-content-between gap-2">
                      <div>
                        <div className="eyebrow">Revenue outlook</div>
                        <h2 className="h5 fw-bold mt-1">Historical vs forecast revenue</h2>
                      </div>
                      <div className="chart-actions d-flex gap-2 no-print">
                        <button
                          type="button"
                          className="btn btn-ghost-syn btn-sm"
                          title="Download chart as PNG"
                          aria-label="Download chart as PNG"
                          onClick={() => {
                            try {
                              downloadChartPng(chartRef.current, 'synapse-forecast-chart.png');
                            } catch (err) {
                              notify(err.message || 'Could not download the chart.', 'error');
                            }
                          }}
                        >
                          <Download size={15} className="me-1" />PNG
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost-syn btn-sm"
                          title="Expand chart"
                          aria-label="Expand chart"
                          onClick={() => setChartExpanded(true)}
                        >
                          <Maximize2 size={15} className="me-1" />Expand
                        </button>
                      </div>
                    </div>
                    <p className="text-muted-syn">
                      Solid teal line = actual monthly revenue. Dashed amber line = forecast
                      estimate. Shaded teal area = confidence range.
                      {scenarioActive && ' Dotted sky line = your what-if scenario (simulation).'}
                    </p>
                    <div ref={chartRef} style={{ height: 360 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={chartData}>
                          <defs>
                            <linearGradient id="forecastBand" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.22} />
                              <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.03} />
                            </linearGradient>
                            <linearGradient id="actualFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.14} />
                              <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.01} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="rgba(148,163,184,0.14)" vertical={false} />
                          <XAxis dataKey="period" tick={{ fill: '#94A3B8', fontSize: 12 }} tickLine={{ stroke: 'rgba(148,163,184,0.14)' }} axisLine={{ stroke: 'rgba(148,163,184,0.14)' }} />
                          <YAxis
                            tick={{ fill: '#94A3B8', fontSize: 12 }}
                            tickFormatter={(value) => `$${Math.round(value / 1000)}k`}
                            width={56}
                          />
                          <Tooltip content={<ForecastTooltip />} />
                          <Legend />
                          <Area dataKey="band" name="Confidence range" stroke="none" fill="url(#forecastBand)" />
                          <Area dataKey="actual" name="Actual revenue" stroke="none" fill="url(#actualFill)" connectNulls legendType="none" />
                          <Line type="monotone" dataKey="actual" name="Actual revenue" stroke="#14B8A6" strokeWidth={3} dot={{ r: 3, fill: '#14B8A6' }} connectNulls />
                          <Line type="monotone" dataKey="forecast" name="Forecast (estimate)" stroke="#F59E0B" strokeWidth={3} strokeDasharray="7 5" dot={{ r: 3, fill: '#F59E0B' }} connectNulls />
                          {scenarioActive && (
                            <Line
                              type="monotone"
                              dataKey="scenario"
                              name={`What-if scenario (${formatPercent(growth)})`}
                              stroke="#38BDF8"
                              strokeWidth={2.5}
                              strokeDasharray="2 4"
                              dot={{ r: 3 }}
                              connectNulls
                            />
                          )}
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </Reveal>

                {chartExpanded && (
                  <div
                    className="chart-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Historical vs forecast revenue, expanded"
                    onClick={() => setChartExpanded(false)}
                    style={{
                      position: 'fixed', inset: 0, zIndex: 1050,
                      background: 'rgba(10,14,19,0.82)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      padding: 16,
                    }}
                  >
                    <div
                      className="card-syn p-3 p-md-4"
                      style={{ width: 'min(1100px, 100%)', background: '#0D141B' }}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
                        <div>
                          <div className="eyebrow">Revenue outlook</div>
                          <h2 className="h5 fw-bold mt-1 mb-0">Historical vs forecast revenue</h2>
                          <p className="text-muted-syn mb-0" style={{ fontSize: '0.85rem' }}>
                            Solid teal = actual · dashed amber = forecast estimate · shaded teal = confidence range
                            {scenarioActive && ' · dotted sky = what-if scenario (simulation)'}.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost-syn btn-sm"
                          title="Close expanded chart"
                          aria-label="Close expanded chart"
                          autoFocus
                          onClick={() => setChartExpanded(false)}
                        >
                          <X size={16} />
                        </button>
                      </div>
                      <div style={{ height: 'min(62vh, 560px)' }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={chartData}>
                            <defs>
                              <linearGradient id="forecastBandExpanded" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.22} />
                                <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.03} />
                              </linearGradient>
                              <linearGradient id="actualFillExpanded" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.14} />
                                <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.01} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid stroke="rgba(148,163,184,0.14)" vertical={false} />
                            <XAxis dataKey="period" tick={{ fill: '#94A3B8', fontSize: 12 }} tickLine={{ stroke: 'rgba(148,163,184,0.14)' }} axisLine={{ stroke: 'rgba(148,163,184,0.14)' }} />
                            <YAxis
                              tick={{ fill: '#94A3B8', fontSize: 12 }}
                              tickFormatter={(value) => `$${Math.round(value / 1000)}k`}
                              width={56}
                            />
                            <Tooltip content={<ForecastTooltip />} />
                            <Legend />
                            <Area dataKey="band" name="Confidence range" stroke="none" fill="url(#forecastBandExpanded)" />
                            <Area dataKey="actual" name="Actual revenue" stroke="none" fill="url(#actualFillExpanded)" connectNulls legendType="none" />
                            <Line type="monotone" dataKey="actual" name="Actual revenue" stroke="#14B8A6" strokeWidth={3} dot={{ r: 3, fill: '#14B8A6' }} connectNulls />
                            <Line type="monotone" dataKey="forecast" name="Forecast (estimate)" stroke="#F59E0B" strokeWidth={3} strokeDasharray="7 5" dot={{ r: 3, fill: '#F59E0B' }} connectNulls />
                            {scenarioActive && (
                              <Line
                                type="monotone"
                                dataKey="scenario"
                                name={`What-if scenario (${formatPercent(growth)})`}
                                stroke="#38BDF8"
                                strokeWidth={2.5}
                                strokeDasharray="2 4"
                                dot={{ r: 3 }}
                                connectNulls
                              />
                            )}
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                )}

                {forecastPoints.length > 0 && (
                  <Reveal delay={80}>
                    <div className="scenario-panel card-syn p-3 p-md-4 mb-4 no-print">
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                        <h2 className="h5 fw-bold mb-0">
                          <SlidersHorizontal size={18} className="me-2" />What-if scenario
                        </h2>
                        <span className="chip">Simulation — client-side only, not saved</span>
                      </div>
                      <p className="text-muted-syn">
                        What-if simulation (client-side, not saved): drag to apply a growth
                        adjustment to every forecast month and see the scenario total update live.
                        Your saved forecast does not change.
                      </p>
                      <label className="form-label" htmlFor="growth-slider">
                        Growth adjustment: <strong>{formatPercent(growth)}</strong>
                      </label>
                      <input
                        id="growth-slider"
                        type="range"
                        className="slider-syn w-100"
                        min={-30}
                        max={50}
                        step={1}
                        value={growth}
                        onChange={(event) => setGrowth(Number(event.target.value))}
                        aria-valuetext={`${formatPercent(growth)} growth adjustment`}
                      />
                      <div className="d-flex justify-content-between text-muted-syn" style={{ fontSize: '0.8rem' }}>
                        <span>−30%</span><span>0%</span><span>+50%</span>
                      </div>
                      <div className="row g-3 mt-2 align-items-center">
                        <div className="col-6 col-md-3">
                          <div className="eyebrow">Base forecast total</div>
                          <div className="h5 fw-bold mb-0">{formatMoney(totals.base)}</div>
                        </div>
                        <div className="col-6 col-md-3">
                          <div className="eyebrow">Scenario total</div>
                          <div className="h5 fw-bold mb-0">
                            <AnimatedNumber value={totals.scenario} format={formatMoney} />
                          </div>
                        </div>
                        <div className="col-6 col-md-3">
                          <div className="eyebrow">Difference</div>
                          <div
                            className="h5 fw-bold mb-0"
                            style={{ color: totals.delta > 0 ? '#10B981' : totals.delta < 0 ? '#F87171' : undefined }}
                          >
                            {totals.delta > 0 ? '+' : ''}{formatMoney(totals.delta)}
                            {growth !== 0 && ` (${formatPercent(growth)})`}
                          </div>
                        </div>
                        <div className="col-6 col-md-3 text-md-end">
                          <button
                            type="button"
                            className="btn btn-ghost-syn"
                            onClick={() => setGrowth(0)}
                            disabled={growth === 0}
                          >
                            <RotateCcw size={15} className="me-2" />Reset scenario
                          </button>
                        </div>
                      </div>
                    </div>
                  </Reveal>
                )}

                <div className="row g-4">
                  <div className="col-lg-7">
                    <Reveal delay={100}>
                      <div className="card-syn p-3 p-md-4 h-100">
                        <h2 className="h5 fw-bold">Forecast values</h2>
                        {forecastPoints.length ? (
                          <div className="table-responsive">
                            <table className="table table-syn align-middle mb-0">
                              <thead>
                                <tr>
                                  <th>Month</th>
                                  <th>Predicted revenue</th>
                                  <th>Confidence range</th>
                                  {scenarioActive && <th>Scenario ({formatPercent(growth)})</th>}
                                </tr>
                              </thead>
                              <tbody>
                                {forecastPoints.map((point) => (
                                  <tr key={point.period}>
                                    <td>{point.period}</td>
                                    <td className="fw-semibold">{formatMoney(point.predictedRevenue)}</td>
                                    <td>{formatMoney(point.lowerBound)} – {formatMoney(point.upperBound)}</td>
                                    {scenarioActive && (
                                      <td>{formatMoney(point.predictedRevenue * scenarioFactor)}</td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="text-muted-syn mb-0">
                            No forecast values — see the insufficient-data warning above.
                          </p>
                        )}
                      </div>
                    </Reveal>
                  </div>
                  <div className="col-lg-5">
                    <Reveal delay={140}>
                      <SpotlightCard className="card-syn p-3 p-md-4 h-100">
                        <h2 className="h5 fw-bold d-flex align-items-center gap-2">
                          <Info size={18} /> Model information
                        </h2>
                        {hasMape && (
                          <div className="d-flex align-items-center gap-3 mb-3">
                            <div
                              style={accuracy >= 75
                                ? { '--accent': '#10B981', '--accent-3': '#14B8A6', '--accent-rgb': '16 185 129' }
                                : { '--accent': '#F59E0B', '--accent-3': '#F97316', '--accent-rgb': '245 158 11' }}
                            >
                              <QualityRing value={accuracy} size={104} label="Accuracy" />
                            </div>
                            <div>
                              <div className="eyebrow">Backtest accuracy</div>
                              <div className="h5 fw-bold mb-0">{accuracy.toFixed(1)}%</div>
                              <div className="text-muted-syn" style={{ fontSize: '0.82rem' }}>
                                100% − MAPE ({Number(mape)}%) on held-out months
                              </div>
                            </div>
                          </div>
                        )}
                        <ul className="text-muted-syn mb-0 ps-3">
                          <li><strong style={{ color: '#E8EEF4' }}>Model:</strong> {result.model?.name || '—'}</li>
                          <li><strong style={{ color: '#E8EEF4' }}>Methods:</strong> {(result.model?.methods || []).join('; ') || '—'}</li>
                          <li><strong style={{ color: '#E8EEF4' }}>Historical months:</strong> {result.model?.historicalMonths ?? '—'}</li>
                          <li>
                            <strong style={{ color: '#E8EEF4' }}>Backtest MAPE:</strong>{' '}
                            {hasMape ? `${Number(mape)}%` : 'unavailable'}
                          </li>
                          {result.model?.backtestNote && <li>{result.model.backtestNote}</li>}
                          <li>
                            Generated {result.createdAt ? new Date(result.createdAt).toLocaleString() : ''}.
                            Forecasts are estimates based on past patterns, not guarantees.
                          </li>
                        </ul>
                      </SpotlightCard>
                    </Reveal>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
