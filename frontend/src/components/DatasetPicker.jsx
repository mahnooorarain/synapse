import { Link } from 'react-router-dom';
import { UploadCloud } from 'lucide-react';
import { useDatasets } from '../context/DatasetContext';
import { formatNumber } from '../utils/format';

/** Dataset selector shared by the insight pages. */
export function DatasetPicker() {
  const { datasets, selectedDatasetId, selectDataset } = useDatasets();
  if (datasets.length === 0) return null;
  return (
    <div className="syn-dataset-picker d-flex align-items-center gap-2 mb-3 no-print">
      <label className="form-label mb-0 text-muted-syn" htmlFor="insights-dataset-select">Dataset</label>
      <select
        id="insights-dataset-select"
        className="form-select form-control-syn"
        style={{ maxWidth: 420 }}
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
    <div className="card-syn empty-state syn-dataset-empty">
      <span className="icon-chip mb-3" style={{ width: 60, height: 60 }}>
        <UploadCloud size={30} />
      </span>
      <h2 className="h4 fw-bold">Upload a dataset first</h2>
      <p className="text-muted-syn mx-auto" style={{ maxWidth: 540 }}>
        Sample file: <code>sample-data/sample-sales.csv</code>
      </p>
      <Link to="/data" className="btn btn-syn">Go to data</Link>
    </div>
  );
}

export const chartTooltipStyle = {
  background: '#12161F',
  border: '1px solid var(--border, #262D3D)',
  borderRadius: 8,
  color: '#E8EBF2',
};

export const chartTooltipLabelStyle = { color: '#E8EBF2', fontWeight: 600 };
export const chartTooltipItemStyle = { color: '#E8EBF2' };

export const SEVERITY_STYLES = {
  critical: { background: 'rgba(239,107,107,0.12)', color: '#EF6B6B', border: '1px solid rgba(239,107,107,0.45)' },
  high: { background: 'rgba(242,178,76,0.14)', color: '#F2B24C', border: '1px solid rgba(242,178,76,0.45)' },
  medium: { background: 'rgba(76,141,255,0.12)', color: '#7FB0FF', border: '1px solid rgba(76,141,255,0.45)' },
  low: { background: 'rgba(152,161,179,0.12)', color: '#98A1B3', border: '1px solid rgba(152,161,179,0.4)' },
};

export function SeverityBadge({ severity }) {
  return (
    <span
      className="badge rounded-pill severity-pill text-capitalize"
      style={SEVERITY_STYLES[severity] || SEVERITY_STYLES.low}
    >
      {severity}
    </span>
  );
}
