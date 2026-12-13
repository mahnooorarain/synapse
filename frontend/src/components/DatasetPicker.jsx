import { Link } from 'react-router-dom';
import { UploadCloud } from 'lucide-react';
import { useDatasets } from '../context/DatasetContext';
import { formatNumber } from '../utils/format';

/** Dataset selector shared by the insight pages. */
export function DatasetPicker() {
  const { datasets, selectedDatasetId, selectDataset } = useDatasets();
  if (datasets.length === 0) return null;
  return (
    <div className="card-syn p-3 mb-4 no-print">
      <label className="form-label" htmlFor="insights-dataset-select">Dataset</label>
      <select
        id="insights-dataset-select"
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
  );
}

/** Honest empty state when no dataset exists yet. Returns true if shown. */
export function NoDatasetEmptyState() {
  const { datasets, loading } = useDatasets();
  if (loading || datasets.length > 0) return null;
  return (
    <div className="card-syn empty-state">
      <span className="icon-chip mb-3" style={{ width: 60, height: 60 }}>
        <UploadCloud size={30} />
      </span>
      <h2 className="h4 fw-bold">Upload a dataset first</h2>
      <p className="text-muted-syn mx-auto" style={{ maxWidth: 540 }}>
        This page works on your real uploaded data — nothing is shown until a dataset exists.
        A ready-to-use sample file is included at <code>sample-data/sample-sales.csv</code>.
      </p>
      <Link to="/data" className="btn btn-syn">Go to Data Management</Link>
    </div>
  );
}

export const chartTooltipStyle = {
  background: '#0e1630',
  border: '1px solid rgba(129,140,248,0.35)',
  borderRadius: 12,
  color: '#eef1ff',
};

export const SEVERITY_STYLES = {
  critical: { background: 'rgba(248,113,113,0.18)', color: '#fecaca', border: '1px solid rgba(248,113,113,0.5)' },
  high: { background: 'rgba(251,191,36,0.16)', color: '#fde68a', border: '1px solid rgba(251,191,36,0.45)' },
  medium: { background: 'rgba(56,189,248,0.14)', color: '#bae6fd', border: '1px solid rgba(56,189,248,0.4)' },
  low: { background: 'rgba(52,211,153,0.14)', color: '#a7f3d0', border: '1px solid rgba(52,211,153,0.4)' },
};

export function SeverityBadge({ severity }) {
  return (
    <span
      className="badge rounded-pill text-capitalize"
      style={SEVERITY_STYLES[severity] || SEVERITY_STYLES.low}
    >
      {severity}
    </span>
  );
}
