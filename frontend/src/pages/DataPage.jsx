import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  FileSpreadsheet,
  Rows3,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import { fetchDatasetPreview, uploadDataset } from '../services/dataService';
import { formatNumber } from '../utils/format';

const FIELDS = [
  ['orderId', 'Order ID'],
  ['orderDate', 'Order date'],
  ['product', 'Product'],
  ['category', 'Category'],
  ['quantity', 'Quantity'],
  ['unitPrice', 'Unit price'],
  ['revenue', 'Revenue'],
  ['cost', 'Cost'],
  ['profit', 'Profit'],
  ['customerId', 'Customer ID'],
  ['region', 'Region'],
  ['paymentStatus', 'Payment status'],
];

function QualityCards({ quality }) {
  if (!quality) return null;
  const cards = [
    { icon: Rows3, label: 'Rows processed', value: formatNumber(quality.totalRows) },
    { icon: AlertTriangle, label: 'Missing values', value: formatNumber(quality.missingValues) },
    { icon: Copy, label: 'Duplicate rows', value: formatNumber(quality.duplicateRows) },
    { icon: AlertTriangle, label: 'Invalid rows', value: formatNumber(quality.invalidRows) },
  ];
  return (
    <div className="row g-3 mb-4">
      {cards.map(({ icon: Icon, label, value }) => (
        <div className="col-6 col-lg-3" key={label}>
          <div className="card-syn p-3 h-100">
            <div className="d-flex align-items-center gap-2 text-muted-syn" style={{ fontSize: '0.85rem' }}>
              <Icon size={16} /> {label}
            </div>
            <div className="h4 fw-bold mb-0 mt-2">{value}</div>
          </div>
        </div>
      ))}
      {(quality.derivedRevenueRows > 0 || quality.derivedProfitRows > 0) && (
        <div className="col-12">
          <p className="text-muted-syn mb-0" style={{ fontSize: '0.9rem' }}>
            SYNAPSE derived revenue for {quality.derivedRevenueRows} row(s) and profit for{' '}
            {quality.derivedProfitRows} row(s) where the values were missing but calculable.
          </p>
        </div>
      )}
    </div>
  );
}

export default function DataPage() {
  const {
    datasets, loading, error: listError, selectedDataset, selectedDatasetId,
    selectDataset, addDataset, removeDataset, refreshDatasets,
  } = useDatasets();
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [detail, setDetail] = useState(null); // { columns, mapping, qualitySummary, preview }
  const [mappingDraft, setMappingDraft] = useState({});
  const [deletingId, setDeletingId] = useState(null);
  const inputRef = useRef(null);

  // Load preview/quality for the selected dataset.
  useEffect(() => {
    if (!selectedDatasetId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    fetchDatasetPreview(selectedDatasetId, 10)
      .then((data) => {
        if (cancelled) return;
        setDetail(data);
        setMappingDraft(data.mapping || {});
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, 'Could not load dataset preview.'));
      });
    return () => { cancelled = true; };
  }, [selectedDatasetId]);

  function chooseFile(candidate) {
    setError('');
    setSuccess('');
    if (!candidate) return;
    const extension = candidate.name.split('.').pop()?.toLowerCase();
    if (!['csv', 'xlsx', 'xls'].includes(extension)) {
      setError('Only CSV (.csv) and Excel (.xlsx) files are supported.');
      return;
    }
    if (candidate.size > 10 * 1024 * 1024) {
      setError('File is too large. Maximum upload size is 10 MB.');
      return;
    }
    setFile(candidate);
  }

  async function handleUpload(mapping) {
    if (!file) {
      setError('Choose a CSV or Excel file first.');
      return;
    }
    setUploading(true);
    setProgress(0);
    setError('');
    setSuccess('');
    const previousDatasetId = mapping ? selectedDatasetId : null;
    try {
      const result = await uploadDataset(file, { mapping, onProgress: setProgress });
      addDataset(result.dataset);
      setDetail(result);
      setMappingDraft(result.mapping || {});
      setSuccess(
        `Uploaded ${result.dataset.originalFileName}: ${result.dataset.rowCount} rows processed. ` +
          'Your dashboard now uses this dataset.',
      );
      // Applying a corrected mapping replaces the earlier upload of this file.
      if (previousDatasetId && previousDatasetId !== result.dataset.id) {
        await removeDataset(previousDatasetId).catch(() => {});
        selectDataset(result.dataset.id);
      }
      refreshDatasets();
    } catch (err) {
      setError(getErrorMessage(err, 'Upload failed. Please check the file and try again.'));
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(dataset) {
    if (!window.confirm(`Delete "${dataset.originalFileName}" and all its records?`)) return;
    setDeletingId(dataset.id);
    setError('');
    try {
      await removeDataset(dataset.id);
      setSuccess(`Deleted ${dataset.originalFileName}.`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not delete this dataset.'));
    } finally {
      setDeletingId(null);
    }
  }

  const mappingChanged =
    detail && JSON.stringify(mappingDraft) !== JSON.stringify(detail.mapping || {});

  return (
    <AppShell
      title="Data Management"
      subtitle="Upload business data, check its quality, and choose the dataset your dashboard uses."
    >
      {(error || listError) && (
        <div className="alert-syn-error mb-4" role="alert">{error || listError}</div>
      )}
      {success && (
        <div className="alert-syn-success mb-4" role="status">
          <CheckCircle2 size={18} className="me-2" />{success}{' '}
          <Link to="/dashboard">View dashboard</Link>
        </div>
      )}

      <div className="row g-4">
        <div className="col-lg-7">
          <section className="card-syn p-4 mb-4">
            <h2 className="h5 fw-bold mb-3">
              <UploadCloud size={20} className="me-2" />Upload dataset
            </h2>
            <div
              className={`dropzone-syn${dragging ? ' dragging' : ''}`}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                chooseFile(event.dataTransfer.files?.[0]);
              }}
            >
              <FileSpreadsheet size={36} className="mb-2" />
              <p className="mb-1 fw-semibold">
                {file ? file.name : 'Drag and drop your CSV or Excel file here'}
              </p>
              <p className="text-muted-syn mb-3" style={{ fontSize: '0.9rem' }}>
                {file
                  ? `${(file.size / 1024).toFixed(1)} KB — ready to upload`
                  : 'CSV or XLSX, up to 10 MB. Try sample-data/sample-sales.csv from this project.'}
              </p>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="d-none"
                onChange={(event) => chooseFile(event.target.files?.[0])}
              />
              <button
                type="button"
                className="btn btn-ghost-syn me-2"
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
              >
                Choose file
              </button>
              <button
                type="button"
                className="btn btn-syn"
                onClick={() => handleUpload()}
                disabled={!file || uploading}
              >
                {uploading ? 'Processing…' : 'Upload and process'}
              </button>
              {uploading && (
                <div className="progress progress-syn mt-3" role="progressbar" aria-valuenow={progress}>
                  <div className="progress-bar" style={{ width: `${progress}%` }} />
                </div>
              )}
            </div>
            <p className="text-muted-syn mt-3 mb-0" style={{ fontSize: '0.88rem' }}>
              SYNAPSE auto-detects columns like <code>order_date</code>, <code>product</code>,{' '}
              <code>quantity</code>, <code>revenue</code> and <code>profit</code>, then reports
              missing, duplicate and invalid rows before your dashboard uses the data.
            </p>
          </section>

          {selectedDataset && detail && (
            <section className="card-syn p-4">
              <h2 className="h5 fw-bold mb-1">{selectedDataset.originalFileName}</h2>
              <p className="text-muted-syn mb-4" style={{ fontSize: '0.9rem' }}>
                {formatNumber(selectedDataset.rowCount)} rows · uploaded{' '}
                {new Date(selectedDataset.createdAt).toLocaleString()}
              </p>

              <QualityCards quality={detail.qualitySummary} />

              <h3 className="h6 fw-bold">Column mapping</h3>
              <p className="text-muted-syn" style={{ fontSize: '0.88rem' }}>
                Detected automatically. If a column was matched incorrectly, fix it here and
                apply — the same file is re-processed with your mapping and replaces this dataset.
              </p>
              <div className="row g-3 mb-3">
                {FIELDS.map(([field, label]) => (
                  <div className="col-md-6" key={field}>
                    <label className="form-label" htmlFor={`mapping-${field}`}>{label}</label>
                    <select
                      id={`mapping-${field}`}
                      className="form-select form-control-syn"
                      value={mappingDraft[field] || ''}
                      onChange={(event) =>
                        setMappingDraft((current) => ({
                          ...current,
                          [field]: event.target.value || null,
                        }))
                      }
                    >
                      <option value="">Not in this file</option>
                      {(detail.columns || []).map((column) => (
                        <option key={column} value={column}>{column}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-syn"
                disabled={!mappingChanged || !file || uploading}
                onClick={() => handleUpload(mappingDraft)}
                title={!file ? 'Choose the same file again to apply a new mapping' : undefined}
              >
                Apply mapping
              </button>
              {mappingChanged && !file && (
                <span className="text-muted-syn ms-3" style={{ fontSize: '0.88rem' }}>
                  Choose the same file above first, then apply.
                </span>
              )}

              <h3 className="h6 fw-bold mt-4">Preview (first {detail.preview?.length ?? 0} rows)</h3>
              <div className="table-responsive">
                <table className="table table-syn table-sm mb-0">
                  <thead>
                    <tr>{(detail.columns || []).map((column) => <th key={column}>{column}</th>)}</tr>
                  </thead>
                  <tbody>
                    {(detail.preview || []).map((row, index) => (
                      <tr key={index}>
                        {(detail.columns || []).map((column) => (
                          <td key={column}>{row[column] === null || row[column] === undefined ? '—' : String(row[column])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        <div className="col-lg-5">
          <section className="card-syn p-4">
            <h2 className="h5 fw-bold mb-3">
              <Database size={20} className="me-2" />Your datasets
            </h2>
            {loading && <p className="text-muted-syn mb-0">Loading datasets…</p>}
            {!loading && datasets.length === 0 && (
              <p className="text-muted-syn mb-0">
                No datasets yet. Upload a CSV or Excel file and it will appear here.
              </p>
            )}
            <div className="d-flex flex-column gap-3">
              {datasets.map((dataset) => (
                <div
                  key={dataset.id}
                  className={`dataset-row${dataset.id === selectedDatasetId ? ' selected' : ''}`}
                >
                  <div className="min-w-0">
                    <div className="fw-semibold text-truncate">{dataset.originalFileName}</div>
                    <div className="text-muted-syn" style={{ fontSize: '0.85rem' }}>
                      {formatNumber(dataset.rowCount)} rows · {dataset.fileType.toUpperCase()} ·{' '}
                      {new Date(dataset.createdAt).toLocaleDateString()}
                    </div>
                    {dataset.id === selectedDatasetId && (
                      <span className="badge-soon">Used by dashboard</span>
                    )}
                  </div>
                  <div className="d-flex gap-2 flex-shrink-0">
                    {dataset.id !== selectedDatasetId && (
                      <button
                        type="button"
                        className="btn btn-ghost-syn btn-sm"
                        onClick={() => selectDataset(dataset.id)}
                      >
                        Use
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost-syn btn-sm"
                      onClick={() => handleDelete(dataset)}
                      disabled={deletingId === dataset.id}
                      aria-label={`Delete ${dataset.originalFileName}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
