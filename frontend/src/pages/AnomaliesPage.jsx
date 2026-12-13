import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import AppShell from '../components/AppShell';
import { DatasetPicker, NoDatasetEmptyState, SeverityBadge } from '../components/DatasetPicker';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import { fetchAnomalies } from '../services/insightsService';
import { formatNumber } from '../utils/format';

function prettyMetric(metric) {
  return metric.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AnomaliesPage() {
  const { datasets, selectedDatasetId } = useDatasets();
  const [anomalies, setAnomalies] = useState([]);
  const [total, setTotal] = useState(0);
  const [severity, setSeverity] = useState('');
  const [metric, setMetric] = useState('');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (refresh = false) => {
    if (!selectedDatasetId) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchAnomalies(selectedDatasetId, { severity, metric, refresh });
      setAnomalies(data.anomalies || []);
      setTotal(data.total ?? (data.anomalies || []).length);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not run anomaly detection.'));
    } finally {
      setLoading(false);
    }
  }, [selectedDatasetId, severity, metric]);

  useEffect(() => { load(false); }, [load]);

  const metrics = useMemo(
    () => [...new Set(anomalies.map((anomaly) => anomaly.metric))],
    [anomalies],
  );

  return (
    <AppShell
      title="Anomaly Detection"
      subtitle="Statistical outliers (z-score and IQR) in revenue, quantity, refunds, and product-day sales."
    >
      <DatasetPicker />
      <NoDatasetEmptyState />
      {error && <div className="alert-syn-error mb-4" role="alert">{error}</div>}

      {datasets.length > 0 && (
        <>
          <div className="card-syn p-3 mb-4 no-print">
            <div className="row g-3 align-items-end">
              <div className="col-md-3">
                <label className="form-label" htmlFor="severity-filter">Severity</label>
                <select
                  id="severity-filter"
                  className="form-select form-control-syn"
                  value={severity}
                  onChange={(event) => setSeverity(event.target.value)}
                >
                  <option value="">All severities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div className="col-md-4">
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
              <div className="col-md-3">
                <button type="button" className="btn btn-ghost-syn" onClick={() => load(true)} disabled={loading}>
                  <RefreshCw size={16} className="me-2" />Re-run detection
                </button>
              </div>
              <div className="col-md-2 text-muted-syn">
                {loading ? 'Detecting…' : `${formatNumber(anomalies.length)} shown · ${formatNumber(total)} total`}
              </div>
            </div>
          </div>

          {!loading && anomalies.length === 0 && (
            <div className="card-syn empty-state">
              <span className="icon-chip mb-3" style={{ width: 56, height: 56 }}>
                <ShieldCheck size={28} />
              </span>
              <h2 className="h4 fw-bold">No anomalies match</h2>
              <p className="text-muted-syn mb-0">
                {total === 0
                  ? 'No statistical anomalies were detected in this dataset.'
                  : 'Try clearing the severity/metric filters.'}
              </p>
            </div>
          )}

          <div className="row g-4">
            <div className="col-lg-7">
              <div className="d-grid gap-3">
                {anomalies.map((anomaly) => (
                  <button
                    key={anomaly.id}
                    type="button"
                    className="card-syn p-3 text-start w-100"
                    style={{
                      color: 'inherit',
                      borderColor: selected?.id === anomaly.id ? 'rgba(168,85,247,0.7)' : undefined,
                    }}
                    onClick={() => setSelected(anomaly)}
                  >
                    <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                      <SeverityBadge severity={anomaly.severity} />
                      <span className="fw-semibold">{prettyMetric(anomaly.metric)}</span>
                      <span className="text-muted-syn">{anomaly.period}</span>
                      {anomaly.product && <span className="text-muted-syn">· {anomaly.product}</span>}
                    </div>
                    <div>
                      Observed <strong>{formatNumber(anomaly.observedValue)}</strong>
                      <span className="text-muted-syn">
                        {' '}· expected {formatNumber(anomaly.expectedLow)} to {formatNumber(anomaly.expectedHigh)}
                        {' '}· {anomaly.method}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
            <div className="col-lg-5">
              <div className="card-syn p-3 p-md-4" style={{ position: 'sticky', top: 24 }}>
                {selected ? (
                  <>
                    <div className="d-flex align-items-center gap-2 mb-3">
                      <SeverityBadge severity={selected.severity} />
                      <h2 className="h5 fw-bold mb-0">{prettyMetric(selected.metric)}</h2>
                    </div>
                    <ul className="text-muted-syn ps-3">
                      <li><strong className="text-white">Period:</strong> {selected.period}</li>
                      <li><strong className="text-white">Observed:</strong> {formatNumber(selected.observedValue)}</li>
                      <li>
                        <strong className="text-white">Expected range:</strong>{' '}
                        {formatNumber(selected.expectedLow)} to {formatNumber(selected.expectedHigh)}
                      </li>
                      <li><strong className="text-white">Baseline (median):</strong> {formatNumber(selected.baseline)}</li>
                      <li><strong className="text-white">Method:</strong> {selected.method}</li>
                      {selected.zScore !== null && selected.zScore !== undefined && (
                        <li><strong className="text-white">Z-score:</strong> {selected.zScore}</li>
                      )}
                      {selected.product && <li><strong className="text-white">Product:</strong> {selected.product}</li>}
                      {selected.category && <li><strong className="text-white">Category:</strong> {selected.category}</li>}
                    </ul>
                    <p className="mb-0">{selected.explanation}</p>
                  </>
                ) : (
                  <p className="text-muted-syn mb-0">
                    Select an anomaly to see its explanation, expected range, and detection method.
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
