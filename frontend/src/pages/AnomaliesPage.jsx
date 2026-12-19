import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import AppShell from '../components/AppShell';
import { DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import { AnimatedNumber, EmptyState, Reveal, Skeleton, SpotlightCard } from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import { fetchAnomalies } from '../services/insightsService';
import { formatNumber } from '../utils/format';

const SEVERITIES = ['critical', 'high', 'medium', 'low'];
// Visual scale only: position of the severity level itself (critical = full bar).
const SEVERITY_SCALE = { critical: 100, high: 75, medium: 50, low: 25 };
const SEVERITY_COLORS = {
  critical: '#F87171', high: '#F97316', medium: '#F59E0B', low: '#38BDF8',
};

function severityBadgeStyle(level) {
  const color = SEVERITY_COLORS[level] || SEVERITY_COLORS.low;
  return { color, background: `${color}1F`, border: `1px solid ${color}73` };
}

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
  return String(metric || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function SeverityBadge({ severity }) {
  const level = SEVERITIES.includes(severity) ? severity : 'low';
  return (
    <span className={`severity-badge ${level} text-capitalize`} style={severityBadgeStyle(level)}>
      {severity || 'low'}
    </span>
  );
}

function AnomalyDetail({ anomaly }) {
  const rows = [
    ['Period', anomaly.period],
    ['Observed value', formatNumber(anomaly.observedValue)],
    ['Expected range', `${formatNumber(anomaly.expectedLow)} to ${formatNumber(anomaly.expectedHigh)}`],
    ['Baseline (median)', formatNumber(anomaly.baseline)],
    ['Detection method', anomaly.method],
    ...(anomaly.zScore !== null && anomaly.zScore !== undefined
      ? [['Z-score', anomaly.zScore]] : []),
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
            <div className="fw-semibold">{value ?? '—'}</div>
          </div>
        ))}
      </div>
      {anomaly.explanation && <p className="text-muted-syn mt-3 mb-0">{anomaly.explanation}</p>}
    </div>
  );
}

export default function AnomaliesPage() {
  const { datasets, selectedDatasetId } = useDatasets();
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
      title="Anomaly Detection"
      subtitle="Statistical outliers (z-score and IQR) in revenue, quantity, refunds, and product-day sales."
    >
      <div className="page-enter">
        <DatasetPicker />
        <NoDatasetEmptyState />
        {error && <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => load()}>Retry</button></div>}

        {datasets.length > 0 && (
          <>
            <div className="row g-3 mb-4">
              <div className="col-6 col-lg">
                <SpotlightCard className="kpi-card p-3 h-100">
                  <div className="eyebrow">Total anomalies</div>
                  <div className="h4 fw-bold mb-0 mt-1">
                    <AnimatedNumber value={total} format={formatNumber} />
                  </div>
                </SpotlightCard>
              </div>
              {SEVERITIES.map((level) => (
                <div key={level} className="col-6 col-lg">
                  <SpotlightCard className="kpi-card p-3 h-100">
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <span className="eyebrow text-capitalize">{level}</span>
                      <SeverityBadge severity={level} />
                    </div>
                    <div className="h4 fw-bold mb-2 mt-1">
                      <AnimatedNumber value={counts[level]} format={formatNumber} />
                    </div>
                    <div
                      className={`severity-bar ${level}`}
                      role="img"
                      aria-label={`${level} severity level`}
                      style={{
                        '--severity-level': `${SEVERITY_SCALE[level]}%`,
                        background: 'rgba(148,163,184,0.14)',
                      }}
                    >
                      <span
                        className="d-block"
                        style={{ width: `${SEVERITY_SCALE[level]}%`, background: SEVERITY_COLORS[level] }}
                      />
                    </div>
                  </SpotlightCard>
                </div>
              ))}
            </div>

            <Reveal>
              <div className="card-syn p-3 mb-4 no-print">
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
                      className={`filter-chip text-capitalize ${severity === level ? 'active' : ''}`}
                      aria-pressed={severity === level}
                      onClick={() => setSeverity(severity === level ? '' : level)}
                    >
                      {level} ({formatNumber(counts[level])})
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
                        placeholder="Search metric, product, explanation…"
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
                    <button type="button" className="btn btn-ghost-syn" onClick={() => load(true)} disabled={loading}>
                      {loading
                        ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                        : <RefreshCw size={16} className="me-2" />}
                      Re-run detection
                    </button>
                    <span className="text-muted-syn">
                      {loading
                        ? 'Detecting…'
                        : `${formatNumber(visible.length)} shown · ${formatNumber(total)} total`}
                    </span>
                  </div>
                </div>
              </div>
            </Reveal>

            {loading && anomalies.length === 0 && (
              <div className="row g-3" aria-label="Running anomaly detection">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="col-lg-6"><Skeleton height={120} /></div>
                ))}
              </div>
            )}

            {!loading && visible.length === 0 && (
              <EmptyState
                  icon={ShieldCheck}
                  title={total === 0 ? 'No anomalies detected' : 'No anomalies match'}
                  message={total === 0
                    ? 'No statistical anomalies were detected in this dataset.'
                    : 'No anomalies match the current severity, metric, or search filters.'}
                  action={filtersActive ? (
                    <button type="button" className="btn btn-ghost-syn" onClick={clearFilters}>
                      <X size={15} className="me-1" />Clear filters
                    </button>
                  ) : undefined}
              />
            )}

            <div className="row g-3">
              {visible.map((anomaly, index) => {
                const expanded = expandedId === anomaly.id;
                const level = SEVERITIES.includes(anomaly.severity) ? anomaly.severity : 'low';
                return (
                  <div key={anomaly.id} className="col-lg-6">
                    <Reveal delay={Math.min(index, 6) * 50} className="h-100">
                      <SpotlightCard className="card-syn p-3 h-100">
                        <button
                          type="button"
                          className="btn p-0 text-start w-100"
                          style={{ color: 'inherit' }}
                          aria-expanded={expanded}
                          onClick={() => setExpandedId(expanded ? null : anomaly.id)}
                        >
                          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                            <SeverityBadge severity={anomaly.severity} />
                            <span className="fw-semibold">{prettyMetric(anomaly.metric)}</span>
                            <span className="text-muted-syn">{anomaly.period}</span>
                            {anomaly.product && <span className="text-muted-syn">· {anomaly.product}</span>}
                            <ChevronDown
                              size={17}
                              className="ms-auto"
                              style={{
                                transform: expanded ? 'rotate(180deg)' : 'none',
                                transition: 'transform 0.2s ease',
                              }}
                            />
                          </div>
                          <div
                            className={`severity-bar ${level} mb-2`}
                            role="img"
                            aria-label={`${level} severity level`}
                            style={{ background: 'rgba(148,163,184,0.14)' }}
                          >
                            <span
                              className="d-block"
                              style={{ width: `${SEVERITY_SCALE[level]}%`, background: SEVERITY_COLORS[level] }}
                            />
                          </div>
                          <div>
                            Observed <strong>{formatNumber(anomaly.observedValue)}</strong>
                            <span className="text-muted-syn">
                              {' '}· expected {formatNumber(anomaly.expectedLow)} to{' '}
                              {formatNumber(anomaly.expectedHigh)}
                              {anomaly.method ? ` · ${anomaly.method}` : ''}
                            </span>
                          </div>
                          <span className="text-muted-syn" style={{ fontSize: '0.82rem' }}>
                            {expanded ? 'Hide details' : 'Show expected range, method & explanation'}
                          </span>
                        </button>
                        {expanded && <AnomalyDetail anomaly={anomaly} />}
                      </SpotlightCard>
                    </Reveal>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
