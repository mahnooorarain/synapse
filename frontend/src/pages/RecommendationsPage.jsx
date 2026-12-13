import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lightbulb, RefreshCw } from 'lucide-react';
import AppShell from '../components/AppShell';
import { DatasetPicker, NoDatasetEmptyState, SeverityBadge } from '../components/DatasetPicker';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import { fetchRecommendations, generateRecommendations } from '../services/insightsService';

const PRIORITY_ORDER = ['high', 'medium', 'low'];
const PRIORITY_LABELS = { high: 'High priority', medium: 'Medium priority', low: 'Low priority' };
// Reuse severity colours: high=amber, medium=blue, low=green.
const PRIORITY_BADGE = { high: 'high', medium: 'medium', low: 'low' };

function EvidenceList({ metrics }) {
  const entries = Object.entries(metrics || {});
  if (entries.length === 0) return null;
  return (
    <div className="d-flex flex-wrap gap-2 mt-3">
      {entries.map(([key, value]) => (
        <span
          key={key}
          className="badge rounded-pill"
          style={{
            background: 'rgba(56,189,248,0.12)',
            color: '#bae6fd',
            border: '1px solid rgba(56,189,248,0.35)',
            fontWeight: 500,
          }}
        >
          {key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}: {String(value ?? '—')}
        </span>
      ))}
    </div>
  );
}

export default function RecommendationsPage() {
  const { datasets, selectedDatasetId } = useDatasets();
  const [recommendations, setRecommendations] = useState([]);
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

  useEffect(() => { load(); }, [load]);

  async function generate() {
    if (!selectedDatasetId) return;
    setGenerating(true);
    setError('');
    try {
      const data = await generateRecommendations(selectedDatasetId);
      setRecommendations(data.recommendations || []);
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

  return (
    <AppShell
      title="Recommendation Center"
      subtitle="Evidence-based actions generated from your real analytics, anomalies, and forecast — every card shows its supporting metrics."
    >
      <DatasetPicker />
      <NoDatasetEmptyState />
      {error && <div className="alert-syn-error mb-4" role="alert">{error}</div>}

      {datasets.length > 0 && (
        <>
          <div className="mb-4 no-print">
            <button type="button" className="btn btn-syn" onClick={generate} disabled={generating}>
              {generating
                ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                : <RefreshCw size={16} className="me-2" />}
              {recommendations.length ? 'Regenerate recommendations' : 'Generate recommendations'}
            </button>
          </div>

          {loading && <p className="text-muted-syn">Loading recommendations…</p>}

          {!loading && recommendations.length === 0 && (
            <div className="card-syn empty-state">
              <span className="icon-chip mb-3" style={{ width: 56, height: 56 }}>
                <Lightbulb size={28} />
              </span>
              <h2 className="h4 fw-bold">No recommendations yet</h2>
              <p className="text-muted-syn">
                Generate recommendations from this dataset&apos;s margins, concentration,
                retention, growth, anomalies, refunds, and forecast.
              </p>
            </div>
          )}

          {PRIORITY_ORDER.map((priority) => (
            grouped[priority].length > 0 && (
              <section key={priority} className="mb-4">
                <h2 className="h5 fw-bold mb-3">{PRIORITY_LABELS[priority]}</h2>
                <div className="row g-4">
                  {grouped[priority].map((item) => (
                    <div key={item.id} className="col-md-6">
                      <article className="card-syn p-3 p-md-4 h-100">
                        <div className="d-flex align-items-center gap-2 mb-2">
                          <SeverityBadge severity={PRIORITY_BADGE[priority]} />
                          <span className="text-muted-syn text-capitalize">{item.category}</span>
                        </div>
                        <h3 className="h5 fw-bold">{item.title}</h3>
                        <p className="text-muted-syn">{item.description}</p>
                        <p className="mb-0">
                          <strong>Suggested next action:</strong> {item.suggestedAction}
                        </p>
                        <EvidenceList metrics={item.supportingMetrics} />
                      </article>
                    </div>
                  ))}
                </div>
              </section>
            )
          ))}
        </>
      )}
    </AppShell>
  );
}
