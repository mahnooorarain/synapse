import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import AppShell from '../components/AppShell';
import { DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import { EmptyState, Skeleton } from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import { fetchAnomalies } from '../services/insightsService';
import { clampRangeLow, cleanRangeText, formatMoney, formatNumber } from '../utils/format';
import WhatsAppShareButton from '../components/WhatsAppShareButton';
import '../styles/inner-pages.css';

const SEVERITIES = ['critical', 'high', 'medium', 'low'];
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

function prettyMetric(metric) {
  const words = String(metric || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

/** Money metrics carry the display currency; counts/quantity stay plain. */
function fmtMetric(anomaly, value) {
  if (/revenue|refund_value/i.test(String(anomaly?.metric || ''))) return formatMoney(value);
  return fmtValue(value);
}

/** Locale number, at most 2 decimal places. */
function fmtValue(value) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(value));
}

const TABULAR = { fontVariantNumeric: 'tabular-nums' };

function anomalyShareText(anomaly, datasetName) {
  const has = (value) => value !== undefined && value !== null && value !== '';
  return [
    'SYNAPSE anomaly',
    datasetName ? `Dataset: ${datasetName}` : null,
    anomaly.metric ? `Metric: ${prettyMetric(anomaly.metric)}` : null,
    anomaly.severity ? `Severity: ${anomaly.severity}` : null,
    anomaly.period ? `Period: ${anomaly.period}` : null,
    has(anomaly.observedValue) ? `Observed: ${fmtMetric(anomaly, anomaly.observedValue)}` : null,
    has(anomaly.expectedLow) && has(anomaly.expectedHigh)
      ? `Expected: ${fmtMetric(anomaly, clampRangeLow(anomaly.expectedLow))} to ${fmtMetric(anomaly, anomaly.expectedHigh)}`
      : null,
    anomaly.explanation ? `Evidence: ${cleanRangeText(anomaly.explanation)}` : null,
  ].filter(Boolean).join('\n');
}

function SeverityBadge({ severity }) {
  const level = SEVERITIES.includes(severity) ? severity : 'low';
  return (
    <span className={`severity-badge status-pill ${level}`}>
      {level.charAt(0).toUpperCase() + level.slice(1)}
    </span>
  );
}

function AnomalyDetail({ anomaly }) {
  const rows = [
    ['Period', anomaly.period],
    ['Observed value', fmtMetric(anomaly, anomaly.observedValue)],
    ['Expected range', `${fmtMetric(anomaly, clampRangeLow(anomaly.expectedLow))} to ${fmtMetric(anomaly, anomaly.expectedHigh)}`],
    ['Baseline', fmtMetric(anomaly, clampRangeLow(anomaly.baseline))],
    ['Method', anomaly.method],
    ...(anomaly.zScore !== null && anomaly.zScore !== undefined
      ? [['Z-score', fmtValue(anomaly.zScore)]] : []),
    ...(anomaly.product ? [['Product', anomaly.product]] : []),
    ...(anomaly.category ? [['Category', anomaly.category]] : []),
  ];
  return (
    <div className="detail-expand">
      <div className="glass-divider my-3" />
      <div className="row g-2">
        {rows.map(([label, value]) => (
          <div key={label} className="col-6 col-md-4">
            <div className="kpi-label">{label}</div>
            <div className="fw-semibold" style={TABULAR}>{value ?? '—'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AnomaliesPage() {
  const { canEdit } = useAuth();
  const { datasets, selectedDataset, selectedDatasetId } = useDatasets();
  const notify = useNotify();
  const [anomalies, setAnomalies] = useState([]);
  const [total, setTotal] = useState(0);
  const [severity, setSeverity] = useState('');
  const [metric, setMetric] = useState('');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fetch the full set once so severity counts are honest; severity/metric/search
  // filtering then happens client-side. Refresh re-runs backend detection.
  const load = useCallback(async (refresh = false) => {
    if (!selectedDatasetId) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchAnomalies(selectedDatasetId, { refresh });
      setAnomalies(data.anomalies || []);
      setTotal(data.total ?? (data.anomalies || []).length);
      if (refresh) {
        notify(`Detection re-run — ${(data.anomalies || []).length} anomalies found.`);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Could not run anomaly detection.'));
    } finally {
      setLoading(false);
    }
  }, [selectedDatasetId, notify]);

  useEffect(() => {
    setSeverity('');
    setMetric('');
    setSearch('');
    setExpandedId(null);
    load(false);
  }, [load]);

  const metrics = useMemo(
    () => [...new Set(anomalies.map((anomaly) => anomaly.metric).filter(Boolean))],
    [anomalies],
  );

  const counts = useMemo(() => {
    const result = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const anomaly of anomalies) {
      if (result[anomaly.severity] !== undefined) result[anomaly.severity] += 1;
    }
    return result;
  }, [anomalies]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return anomalies.filter((anomaly) => {
      if (severity && anomaly.severity !== severity) return false;
      if (metric && anomaly.metric !== metric) return false;
      if (!term) return true;
      const haystack = [
        prettyMetric(anomaly.metric), anomaly.metric, anomaly.explanation,
        anomaly.product, anomaly.category, anomaly.period, anomaly.method,
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(term);
    });
  }, [anomalies, severity, metric, search]);

  const filtersActive = Boolean(severity || metric || search.trim());
  function clearFilters() {
    setSeverity('');
    setMetric('');
    setSearch('');
  }

  return (
    <AppShell
      title="Anomalies"
    >
      <div className="page-enter syn-inner syn-page-anomalies">
        <DatasetPicker />
        <NoDatasetEmptyState />
        {error && <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => load()}>Retry</button></div>}

        {datasets.length > 0 && (
          <>
            <div className="row g-3 mb-4">
              <div className="col-6 col-lg">
                <div className="kpi-card premium-card p-3 h-100">
                  <div className="syn-label">Total anomalies</div>
                  <div className="h3 fw-bold mb-0 mt-1" style={TABULAR}>{formatNumber(total)}</div>
                </div>
              </div>
              {SEVERITIES.map((level) => (
                <div key={level} className="col-6 col-lg">
                  <div className="kpi-card premium-card p-3 h-100">
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <span className="syn-label">{level.charAt(0).toUpperCase() + level.slice(1)}</span>
                      <SeverityBadge severity={level} />
                    </div>
                    <div className="h3 fw-bold mb-0 mt-1" style={TABULAR}>{formatNumber(counts[level])}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="card-syn premium-card p-3 mb-4 no-print">
                <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter by severity">
                  <button
                    type="button"
                    className={`filter-chip ${severity === '' ? 'active' : ''}`}
                    aria-pressed={severity === ''}
                    onClick={() => setSeverity('')}
                  >
                    All ({formatNumber(anomalies.length)})
                  </button>
                  {SEVERITIES.map((level) => (
                    <button
                      key={level}
                      type="button"
                      className={`filter-chip ${severity === level ? 'active' : ''}`}
                      aria-pressed={severity === level}
                      onClick={() => setSeverity(severity === level ? '' : level)}
                    >
                      {level.charAt(0).toUpperCase() + level.slice(1)} ({formatNumber(counts[level])})
                    </button>
                  ))}
                </div>
                <div className="row g-3 align-items-end">
                  <div className="col-md-5">
                    <label className="form-label" htmlFor="anomaly-search">Search anomalies</label>
                    <div className="input-group">
                      <span className="input-group-text form-control-syn"><Search size={16} /></span>
                      <input
                        id="anomaly-search"
                        type="search"
                        className="form-control form-control-syn"
                        placeholder="Search…"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label" htmlFor="metric-filter">Metric</label>
                    <select
                      id="metric-filter"
                      className="form-select form-control-syn"
                      value={metric}
                      onChange={(event) => setMetric(event.target.value)}
                    >
                      <option value="">All metrics</option>
                      {metrics.map((item) => (
                        <option key={item} value={item}>{prettyMetric(item)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-4 d-flex flex-wrap align-items-center gap-2">
                    <button type="button" className="btn btn-ghost-syn" onClick={() => load(true)} disabled={loading || !canEdit} title={!canEdit ? 'Viewer role is read-only' : undefined}>
                      {loading
                        ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                        : <RefreshCw size={16} className="me-2" />}
                      Re-run
                    </button>
                    <span className="text-muted-syn">
                      {loading
                        ? 'Detecting…'
                        : `${formatNumber(visible.length)} shown · ${formatNumber(total)} total`}
                    </span>
                  </div>
                </div>
            </div>

            {loading && anomalies.length === 0 && (
              <div className="row g-3" aria-label="Running anomaly detection">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="col-12"><Skeleton height={96} /></div>
                ))}
              </div>
            )}

            {!loading && visible.length === 0 && (
              <EmptyState
                  icon={ShieldCheck}
                  title={total === 0 ? 'No anomalies detected' : 'No anomalies match'}
                  message={total === 0
                    ? 'Nothing unusual found.'
                    : 'Try different filters.'}
                  action={filtersActive ? (
                    <button type="button" className="btn btn-ghost-syn" onClick={clearFilters}>
                      <X size={15} className="me-1" />Clear filters
                    </button>
                  ) : undefined}
              />
            )}

            {visible.length > 0 && (
              <div className="card-syn premium-card syn-anomaly-list">
                {visible.map((anomaly) => {
                  const expanded = expandedId === anomaly.id;
                  return (
                    <div key={anomaly.id} className="syn-anomaly-row">
                      <div className="d-flex flex-wrap align-items-start gap-2">
                        <button
                          type="button"
                          className="btn p-0 text-start flex-grow-1"
                          style={{ color: 'inherit', minWidth: 220 }}
                          aria-expanded={expanded}
                          onClick={() => setExpandedId(expanded ? null : anomaly.id)}
                        >
                          <span className="d-flex flex-wrap align-items-center gap-2">
                            <SeverityBadge severity={anomaly.severity} />
                            <span className="fw-semibold">{prettyMetric(anomaly.metric)}</span>
                            {anomaly.period && <span className="text-muted-syn">{anomaly.period}</span>}
                            {anomaly.product && <span className="text-muted-syn">· {anomaly.product}</span>}
                            {expanded
                              ? <ChevronUp size={16} className="ms-auto text-muted-syn" aria-hidden="true" />
                              : <ChevronDown size={16} className="ms-auto text-muted-syn" aria-hidden="true" />}
                          </span>
                          <span className="syn-anomaly-values" style={TABULAR}>
                            <span>
                              <span className="syn-label">Observed</span>
                              <strong>{fmtMetric(anomaly, anomaly.observedValue)}</strong>
                            </span>
                            <span>
                              <span className="syn-label">Expected</span>
                              {fmtMetric(anomaly, clampRangeLow(anomaly.expectedLow))} to {fmtMetric(anomaly, anomaly.expectedHigh)}
                            </span>
                            {anomaly.method && (
                              <span>
                                <span className="syn-label">Method</span>
                                {anomaly.method}
                              </span>
                            )}
                          </span>
                          {anomaly.explanation && (
                            <span
                              className="d-block text-muted-syn mt-1"
                              style={{
                                fontSize: '0.88rem',
                                display: '-webkit-box',
                                WebkitLineClamp: expanded ? 'unset' : 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {cleanRangeText(anomaly.explanation)}
                            </span>
                          )}
                        </button>
                        <WhatsAppShareButton
                          className="btn btn-sm btn-ghost-syn syn-wa-subtle d-inline-flex align-items-center gap-1"
                          text={anomalyShareText(anomaly, selectedDataset?.originalFileName)}
                        />
                      </div>
                      {expanded && <AnomalyDetail anomaly={anomaly} />}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
