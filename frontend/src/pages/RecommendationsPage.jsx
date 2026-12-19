import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Lightbulb, RefreshCw } from 'lucide-react';
import AppShell from '../components/AppShell';
import { DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import { AnimatedNumber, EmptyState, Reveal, Skeleton, SpotlightCard } from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import { fetchRecommendations, generateRecommendations } from '../services/insightsService';
import { formatNumber } from '../utils/format';

const PRIORITY_ORDER = ['high', 'medium', 'low'];
const PRIORITY_LABELS = { high: 'High priority', medium: 'Medium priority', low: 'Low priority' };
// The backend returns priority only (no impact/effort scores), so the bar shows
// the priority level itself and is labelled as such.
const PRIORITY_LEVEL = { high: 100, medium: 66, low: 33 };
const PRIORITY_BADGE = { high: 'high', medium: 'medium', low: 'low' };
const PRIORITY_COLORS = { high: '#F59E0B', medium: '#38BDF8', low: '#10B981' };

function priorityBadgeStyle(priority) {
  const color = PRIORITY_COLORS[priority] || PRIORITY_COLORS.low;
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

function prettyKey(key) {
  return String(key)
    .replace(/_/g, ' ')
    .replace(/([A-Z])/g, ' $1')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

function formatMetricValue(value) {
  if (value === null || value === undefined) return '—';
  return typeof value === 'number' ? formatNumber(value) : String(value);
}

function EvidenceList({ metrics }) {
  const entries = Object.entries(metrics || {});
  if (entries.length === 0) return null;
  return (
    <div className="evidence-panel mt-3">
      <div className="eyebrow mb-2">Supporting evidence</div>
      <div className="d-flex flex-wrap gap-2">
        {entries.map(([key, value]) => (
          <span key={key} className="chip">
            {prettyKey(key)}: <strong>{formatMetricValue(value)}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}

function ScoreBar({ label, percent, caption, color = '#14B8A6' }) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  return (
    <div className="mt-3">
      <div className="d-flex justify-content-between align-items-baseline mb-1">
        <span className="eyebrow">{label}</span>
        <span className="text-muted-syn" style={{ fontSize: '0.82rem' }}>{caption}</span>
      </div>
      <div
        className="progress-track"
        role="img"
        aria-label={`${label}: ${caption}`}
      >
        <div className="progress-fill" style={{ width: `${clamped}%`, background: color }} />
      </div>
    </div>
  );
}

function RecommendationCard({ item, priority }) {
  const impact = [item.impactScore, item.impact].find((v) => typeof v === 'number');
  const effort = [item.effortScore, item.effort].find((v) => typeof v === 'number');
  return (
    <SpotlightCard className="card-syn p-3 p-md-4 h-100">
      <article>
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
          <span
            className={`severity-badge ${PRIORITY_BADGE[priority]}`}
            style={priorityBadgeStyle(priority)}
          >
            {PRIORITY_LABELS[priority]}
          </span>
          {item.category && <span className="chip text-capitalize">{item.category}</span>}
        </div>
        <h3 className="h5 fw-bold">{item.title}</h3>
        <p className="text-muted-syn">{item.description}</p>

        {impact !== undefined && (
          <ScoreBar label="Impact" percent={impact} caption={`${impact}/100`} color={PRIORITY_COLORS[priority]} />
        )}
        {effort !== undefined && (
          <ScoreBar label="Effort" percent={effort} caption={`${effort}/100`} color="#94A3B8" />
        )}
        {impact === undefined && effort === undefined && (
          <ScoreBar
            label="Priority level"
            percent={PRIORITY_LEVEL[priority]}
            caption={PRIORITY_LABELS[priority]}
            color={PRIORITY_COLORS[priority]}
          />
        )}

        {item.suggestedAction && (
          <p className="mt-3 mb-0">
            <ArrowRight size={16} className="me-1" style={{ color: PRIORITY_COLORS[priority] }} />
            <strong>Suggested next action:</strong> {item.suggestedAction}
          </p>
        )}
        <EvidenceList metrics={item.supportingMetrics} />
      </article>
    </SpotlightCard>
  );
}

export default function RecommendationsPage() {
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
      title="Recommendation Center"
      subtitle="Evidence-based actions generated from your real analytics, anomalies, and forecast — every card shows its supporting metrics."
    >
      <div className="page-enter">
        <DatasetPicker />
        <NoDatasetEmptyState />
        {error && <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => load()}>Retry</button></div>}

        {datasets.length > 0 && (
          <>
            <div className="row g-3 mb-4">
              <div className="col-6 col-lg-3">
                <SpotlightCard className="kpi-card p-3 h-100">
                  <div className="eyebrow">Total recommendations</div>
                  <div className="h4 fw-bold mb-0 mt-1">
                    <AnimatedNumber value={recommendations.length} format={formatNumber} />
                  </div>
                </SpotlightCard>
              </div>
              {PRIORITY_ORDER.map((priority) => (
                <div key={priority} className="col-6 col-lg-3">
                  <SpotlightCard className="kpi-card p-3 h-100">
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <span className="eyebrow">{PRIORITY_LABELS[priority]}</span>
                      <span
                        className={`severity-badge ${PRIORITY_BADGE[priority]}`}
                        style={priorityBadgeStyle(priority)}
                      >
                        {priority}
                      </span>
                    </div>
                    <div className="h4 fw-bold mb-0 mt-1">
                      <AnimatedNumber value={grouped[priority].length} format={formatNumber} />
                    </div>
                  </SpotlightCard>
                </div>
              ))}
            </div>

            <Reveal>
              <div className="card-syn p-3 mb-4 no-print">
                <div className="d-flex flex-wrap align-items-center gap-3">
                  <button type="button" className="btn btn-syn" onClick={generate} disabled={generating}>
                    {generating
                      ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                      : <RefreshCw size={16} className="me-2" />}
                    {recommendations.length ? 'Regenerate recommendations' : 'Generate recommendations'}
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
            </Reveal>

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
                  message="Generate recommendations from this dataset's margins, concentration, retention, growth, anomalies, refunds, and forecast."
                  action={(
                    <button type="button" className="btn btn-syn" onClick={generate} disabled={generating}>
                      <RefreshCw size={15} className="me-2" />Generate recommendations
                    </button>
                  )}
              />
            )}

            {!loading && recommendations.length > 0 && visibleCount === 0 && (
              <EmptyState
                  icon={Lightbulb}
                  title={`No ${PRIORITY_LABELS[priorityFilter]?.toLowerCase() || ''} recommendations`}
                  message="There are no recommendations at this priority level for the current dataset. Try another filter."
                  action={(
                    <button
                      type="button"
                      className="btn btn-ghost-syn"
                      onClick={() => setPriorityFilter('')}
                    >
                      Show all priorities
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
                        <Reveal delay={Math.min(index, 5) * 60} className="h-100">
                          <RecommendationCard item={item} priority={priority} />
                        </Reveal>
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
