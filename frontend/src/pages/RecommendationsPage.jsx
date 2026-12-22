import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Lightbulb, RefreshCw } from 'lucide-react';
import AppShell from '../components/AppShell';
import { DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import { EmptyState, Skeleton } from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import { fetchRecommendations, generateRecommendations } from '../services/insightsService';
import { cleanRangeText, formatMoney, formatNumber } from '../utils/format';
import WhatsAppShareButton from '../components/WhatsAppShareButton';
import '../styles/inner-pages.css';

const PRIORITY_ORDER = ['high', 'medium', 'low'];
const PRIORITY_LABELS = { high: 'High priority', medium: 'Medium priority', low: 'Low priority' };
const TABULAR = { fontVariantNumeric: 'tabular-nums' };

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

const EVIDENCE_LABELS = {
  product: 'Product',
  category: 'Category',
  productRevenue: 'Product revenue',
  categoryRevenue: 'Category revenue',
  categoryProfit: 'Category profit',
  totalRevenue: 'Total revenue',
  totalProfit: 'Total profit',
  forecastRevenue: 'Forecast revenue',
  latestActualRevenue: 'Latest actual revenue',
  averageOrderValue: 'Average order value',
  revenueSharePercent: 'Revenue share',
  categoryMarginPercent: 'Category margin',
  overallMarginPercent: 'Overall margin',
  marginPercent: 'Margin',
  profitMarginPercent: 'Profit margin',
  repeatCustomerRatePercent: 'Repeat customer rate',
  revenueGrowthPercent: 'Revenue growth',
  refundRatePercent: 'Refund rate',
  changePercent: 'Change',
  backtestMapePercent: 'Backtest MAPE',
  totalCustomers: 'Total customers',
  repeatCustomers: 'Repeat customers',
  totalOrders: 'Total orders',
  totalAnomalies: 'Total anomalies',
  seriousAnomalies: 'Serious anomalies',
  worstMetric: 'Metric',
  worstPeriod: 'Period',
  worstObservedValue: 'Observed value',
  forecastPeriod: 'Forecast period',
  refundRows: 'Refund rows',
  duplicateRows: 'Duplicate rows',
  missingValues: 'Missing values',
  invalidRows: 'Invalid rows',
  totalRows: 'Total rows',
  quantity: 'Quantity',
};

/** Raw key -> sentence-case label, e.g. productRevenue -> "Product revenue". */
function prettyKey(key) {
  if (EVIDENCE_LABELS[key]) return EVIDENCE_LABELS[key];
  const words = String(key)
    .replace(/Percent$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : String(key);
}

function fmtPlain(value) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(value));
}

/** Format an evidence value by what its key means: money, percent, count or text. */
function formatMetricValue(key, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value !== 'number') {
    return key === 'worstMetric' ? prettyKey(value) : String(value);
  }
  if (/Percent$/.test(key)) {
    const sign = value > 0 && /(Growth|Change)/.test(key) ? '+' : '';
    return `${sign}${fmtPlain(value)}%`;
  }
  if (/(Revenue|Profit|Price|Cost|Amount|Value)$/.test(key) || key === 'averageOrderValue') return formatMoney(value);
  return fmtPlain(value);
}

function prettyCategory(category) {
  const words = String(category || '').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

function EvidenceList({ metrics }) {
  // Plain-language label/value rows only; nested objects never leak raw keys.
  const entries = Object.entries(metrics || {})
    .filter(([, value]) => value === null || ['number', 'string', 'boolean'].includes(typeof value));
  if (entries.length === 0) return null;
  return (
    <div className="evidence-panel insights-panel mt-3">
      <div className="syn-label mb-2">Evidence</div>
      <div className="syn-evidence-grid">
        {entries.map(([key, value]) => (
          <div key={key} className="syn-evidence-row">
            <span className="text-muted-syn">{prettyKey(key)}</span>
            <strong style={TABULAR}>
              {typeof value === 'boolean' ? (value ? 'Yes' : 'No') : formatMetricValue(key, value)}
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScoreBar({ label, percent, caption }) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  return (
    <div className="mt-3">
      <div className="d-flex justify-content-between align-items-baseline mb-1">
        <span className="syn-label">{label}</span>
        <span className="text-muted-syn" style={{ fontSize: '0.82rem' }}>{caption}</span>
      </div>
      <div
        className="progress-track"
        role="img"
        aria-label={`${label}: ${caption}`}
      >
        <div className="progress-fill" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

function recommendationShareText(item, priority) {
  const evidence = Object.entries(item.supportingMetrics || {})
    .filter(([, value]) => value === null || ['number', 'string', 'boolean'].includes(typeof value))
    .slice(0, 4)
    .map(([key, value]) => `${prettyKey(key)} ${formatMetricValue(key, value)}`);
  return [
    'SYNAPSE recommendation',
    item.title,
    `Priority: ${PRIORITY_LABELS[priority] || priority}`,
    item.category ? `Category: ${prettyCategory(item.category)}` : null,
    cleanRangeText(item.description) || null,
    item.suggestedAction ? `Next: ${item.suggestedAction}` : null,
    evidence.length ? `Evidence: ${evidence.join('; ')}` : null,
  ].filter(Boolean).join('\n');
}

function RecommendationCard({ item, priority }) {
  const impact = [item.impactScore, item.impact].find((v) => typeof v === 'number');
  const effort = [item.effortScore, item.effort].find((v) => typeof v === 'number');
  return (
    <div className="card-syn premium-card syn-decision-card p-3 p-md-4 h-100">
      <article>
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
          <span className={`severity-badge status-pill priority-${priority}`}>{PRIORITY_LABELS[priority]}</span>
          {item.category && <span className="chip">{prettyCategory(item.category)}</span>}
        </div>
        <h3 className="h5 fw-bold">{item.title}</h3>
        <p className="text-muted-syn">{cleanRangeText(item.description)}</p>

        {impact !== undefined && (
          <ScoreBar label="Impact" percent={impact} caption={`${fmtPlain(impact)}/100`} />
        )}
        {effort !== undefined && (
          <ScoreBar label="Effort" percent={effort} caption={`${fmtPlain(effort)}/100`} />
        )}

        {item.suggestedAction && (
          <p className="mt-3 mb-0">
            <ArrowRight size={16} className="me-1" />
            <strong>Next:</strong> {item.suggestedAction}
          </p>
        )}
        <div className="syn-card-foot">
          <EvidenceList metrics={item.supportingMetrics} />
          <div className="mt-3 d-flex justify-content-end">
            <WhatsAppShareButton
              className="btn btn-sm btn-ghost-syn syn-wa-subtle d-inline-flex align-items-center gap-1"
              text={recommendationShareText(item, priority)}
            />
          </div>
        </div>
      </article>
    </div>
  );
}

export default function RecommendationsPage() {
  const { canEdit } = useAuth();
  const { datasets, selectedDatasetId } = useDatasets();
  const notify = useNotify();
  const [recommendations, setRecommendations] = useState([]);
  const [priorityFilter, setPriorityFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!selectedDatasetId) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchRecommendations(selectedDatasetId);
      setRecommendations(data.recommendations || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load recommendations.'));
    } finally {
      setLoading(false);
    }
  }, [selectedDatasetId]);

  useEffect(() => {
    setPriorityFilter('');
    load();
  }, [load]);

  async function generate() {
    if (!selectedDatasetId) return;
    setGenerating(true);
    setError('');
    try {
      const data = await generateRecommendations(selectedDatasetId);
      const items = data.recommendations || [];
      setRecommendations(items);
      notify(`Generated ${items.length} evidence-based recommendation${items.length === 1 ? '' : 's'}.`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not generate recommendations.'));
    } finally {
      setGenerating(false);
    }
  }

  const grouped = useMemo(() => {
    const groups = { high: [], medium: [], low: [] };
    for (const item of recommendations) {
      (groups[item.priority] || groups.low).push(item);
    }
    return groups;
  }, [recommendations]);

  const visiblePriorities = priorityFilter ? [priorityFilter] : PRIORITY_ORDER;
  const visibleCount = visiblePriorities.reduce((sum, p) => sum + grouped[p].length, 0);

  return (
    <AppShell
      title="Decision Studio"
    >
      <div className="page-enter syn-inner syn-page-decisions">
        <DatasetPicker />
        <NoDatasetEmptyState />
        {error && <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => load()}>Retry</button></div>}

        {datasets.length > 0 && (
          <>
            <div className="row g-3 mb-4">
              <div className="col-6 col-lg-3">
                <div className="kpi-card premium-card p-3 h-100">
                  <div className="syn-label">Total</div>
                  <div className="h3 fw-bold mb-0 mt-1" style={TABULAR}>{formatNumber(recommendations.length)}</div>
                </div>
              </div>
              {PRIORITY_ORDER.map((priority) => (
                <div key={priority} className="col-6 col-lg-3">
                  <div className="kpi-card premium-card p-3 h-100">
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <span className="syn-label">{PRIORITY_LABELS[priority]}</span>
                      <span className={`severity-badge status-pill priority-${priority}`}>{priority.charAt(0).toUpperCase() + priority.slice(1)}</span>
                    </div>
                    <div className="h3 fw-bold mb-0 mt-1" style={TABULAR}>{formatNumber(grouped[priority].length)}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="card-syn premium-card p-3 mb-4 no-print">
                <div className="d-flex flex-wrap align-items-center gap-3">
                  <button type="button" className="btn btn-syn" onClick={generate} disabled={generating || !canEdit} title={!canEdit ? 'Viewer role is read-only' : undefined}>
                    {generating
                      ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                      : <RefreshCw size={16} className="me-2" />}
                    {recommendations.length ? 'Regenerate' : 'Generate'}
                  </button>
                  <div className="d-flex flex-wrap gap-2" role="group" aria-label="Filter by priority">
                    <button
                      type="button"
                      className={`filter-chip ${priorityFilter === '' ? 'active' : ''}`}
                      aria-pressed={priorityFilter === ''}
                      onClick={() => setPriorityFilter('')}
                    >
                      All ({formatNumber(recommendations.length)})
                    </button>
                    {PRIORITY_ORDER.map((priority) => (
                      <button
                        key={priority}
                        type="button"
                        className={`filter-chip ${priorityFilter === priority ? 'active' : ''}`}
                        aria-pressed={priorityFilter === priority}
                        onClick={() => setPriorityFilter(priorityFilter === priority ? '' : priority)}
                      >
                        {PRIORITY_LABELS[priority]} ({formatNumber(grouped[priority].length)})
                      </button>
                    ))}
                  </div>
                </div>
            </div>

            {(loading || generating) && recommendations.length === 0 && (
              <div className="row g-4" aria-label="Loading recommendations">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="col-md-6"><Skeleton height={210} /></div>
                ))}
              </div>
            )}

            {!loading && !generating && recommendations.length === 0 && (
              <EmptyState
                  icon={Lightbulb}
                  title="No recommendations yet"
                  message="Generate suggestions for this dataset."
                  action={(
                    <button type="button" className="btn btn-syn" onClick={generate} disabled={generating || !canEdit} title={!canEdit ? 'Viewer role is read-only' : undefined}>
                      <RefreshCw size={15} className="me-2" />Generate recommendations
                    </button>
                  )}
              />
            )}

            {!loading && recommendations.length > 0 && visibleCount === 0 && (
              <EmptyState
                  icon={Lightbulb}
                  title={`No ${PRIORITY_LABELS[priorityFilter]?.toLowerCase() || ''} recommendations`}
                  message="Try another filter."
                  action={(
                    <button
                      type="button"
                      className="btn btn-ghost-syn"
                      onClick={() => setPriorityFilter('')}
                    >
                      Show all
                    </button>
                  )}
              />
            )}

            {visiblePriorities.map((priority) => (
              grouped[priority].length > 0 && (
                <section key={priority} className="mb-4">
                  <h2 className="h5 fw-bold mb-3">
                    {PRIORITY_LABELS[priority]}
                    <span className="text-muted-syn fw-normal">
                      {' '}· {formatNumber(grouped[priority].length)}
                    </span>
                  </h2>
                  <div className="row g-4">
                    {grouped[priority].map((item, index) => (
                      <div key={item.id ?? `${priority}-${index}`} className="col-md-6">
                        <RecommendationCard item={item} priority={priority} />
                      </div>
                    ))}
                  </div>
                </section>
              )
            ))}
          </>
        )}
      </div>
    </AppShell>
  );
}
