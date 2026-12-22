import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  FileSpreadsheet,
  Rows3,
  Search,
  Trash2,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import ImportMethods from '../components/ImportMethods';
import { EmptyState, QualityRing, Skeleton } from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import { fetchDatasetPreview, uploadDataset } from '../services/dataService';
import { formatNumber } from '../utils/format';
import '../styles/inner-pages.css';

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

/** Honest quality score: issues (missing + duplicates + invalid) per row. */
function qualityScore(quality) {
  if (!quality || !quality.totalRows) return null;
  const issues =
    (quality.missingValues || 0) + (quality.duplicateRows || 0) + (quality.invalidRows || 0);
  return Math.max(0, Math.min(100, Math.round(100 - (issues / quality.totalRows) * 100)));
}

function IssueBar({ label, value, totalRows }) {
  const percent = totalRows > 0 ? Math.min(100, ((value || 0) / totalRows) * 100) : 0;
  return (
    <div className="quality-issue">
      <div className="d-flex justify-content-between align-items-baseline gap-2">
        <span style={{ fontSize: '0.88rem' }}>{label}</span>
        <span className="fw-semibold" style={{ fontSize: '0.88rem', fontVariantNumeric: 'tabular-nums' }}>
          {formatNumber(value)}
          <span className="text-muted-syn fw-normal ms-2">{percent.toFixed(1)}% of rows</span>
        </span>
      </div>
      <div className="progress-track mt-1" role="progressbar"
        aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}
        aria-label={`${label}: ${formatNumber(value)}`}>
        <div
          className="progress-fill"
          style={{
            width: `${percent}%`,
            background: '#2DD4BF',
          }}
        />
      </div>
    </div>
  );
}

function QualityCards({ quality }) {
  if (!quality) return null;
  const score = qualityScore(quality);
  const cards = [
    { icon: Rows3, label: 'Rows processed', value: formatNumber(quality.totalRows), accent: '#9AA3B2' },
    { icon: AlertTriangle, label: 'Missing values', value: formatNumber(quality.missingValues), accent: '#F2B24C' },
    { icon: Copy, label: 'Duplicate rows', value: formatNumber(quality.duplicateRows), accent: '#8B98B8' },
    { icon: AlertTriangle, label: 'Invalid rows', value: formatNumber(quality.invalidRows), accent: '#EF6B6B' },
  ];
  return (
    <div className="mb-4">
      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
        <h3 className="h6 fw-bold mb-0" style={{ letterSpacing: '0.02em' }}>
          Smart data profiling
        </h3>
        {score !== null && (
          <span className="chip" style={{ fontVariantNumeric: 'tabular-nums' }}>
            Quality {score}/100
          </span>
        )}
      </div>
      <div className="row g-3 align-items-stretch">
        <div className="col-md-4">
          <div className="dataset-health card-syn p-3 h-100 d-flex align-items-center gap-3"
            >
            {score !== null ? (
              <>
                <div className="ring-wrap flex-shrink-0">
                  <QualityRing value={score} score={score} label="Data quality" />
                </div>
                <div>
                  <div className="fw-bold">Quality score</div>
                  <p className="text-muted-syn mb-0" style={{ fontSize: '0.84rem' }}>{formatNumber(quality.totalRows)} rows</p>
                </div>
              </>
            ) : (
              <p className="text-muted-syn mb-0" style={{ fontSize: '0.88rem' }}>
                No quality summary yet.
              </p>
            )}
          </div>
        </div>
        <div className="col-md-8">
          <div className="card-syn p-3 h-100 d-flex flex-column justify-content-center gap-3">
            <IssueBar label="Missing values" value={quality.missingValues}
              totalRows={quality.totalRows} />
            <IssueBar label="Duplicate rows" value={quality.duplicateRows}
              totalRows={quality.totalRows} />
            <IssueBar label="Invalid rows" value={quality.invalidRows}
              totalRows={quality.totalRows} />
          </div>
        </div>
      </div>

      <div className="row g-3 mt-1">
        {cards.map(({ icon: Icon, label, value, accent }) => (
          <div className="col-6 col-lg-3" key={label}>
              <div className="card-syn kpi-card p-3 h-100">
                <div className="d-flex align-items-center gap-2 text-muted-syn" style={{ fontSize: '0.85rem' }}>
                  <Icon size={16} style={{ color: accent }} /> {label}
                </div>
                <div className="h3 fw-bold mb-0 mt-2" style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</div>
              </div>
          </div>
        ))}
        {(quality.derivedRevenueRows > 0 || quality.derivedProfitRows > 0) && (
          <div className="col-12">
            <p className="text-muted-syn mb-0" style={{ fontSize: '0.9rem' }}>
Derived revenue: {quality.derivedRevenueRows} rows · profit: {quality.derivedProfitRows} rows.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function isNumericCell(value) {
  if (value === null || value === undefined || value === '') return false;
  return !Number.isNaN(Number(String(value).replace(/[$,]/g, '')));
}

/**
 * Searchable / sortable / paginated view over the preview rows already
 * loaded from the API (backend caps preview at 100 rows). Scope is labelled
 * honestly in the toolbar; this never claims to search the full dataset.
 */
function columnMinWidth(column) {
  const name = String(column).toLowerCase();
  if (/product|item|title/.test(name)) return 180;
  if (/customer|category|region|name/.test(name)) return 160;
  if (/date|period|month/.test(name)) return 120;
  return 120;
}

function PreviewTable({ columns, rows, totalRows }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ column: null, direction: 'asc' });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  useEffect(() => { setPage(1); }, [search, perPage, rows]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matched = !query ? rows : rows.filter((row) =>
      columns.some((column) => String(row[column] ?? '').toLowerCase().includes(query)));
    if (!sort.column) return matched;
    const direction = sort.direction === 'asc' ? 1 : -1;
    return [...matched].sort((a, b) => {
      const av = a[sort.column];
      const bv = b[sort.column];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (isNumericCell(av) && isNumericCell(bv)) {
        return (Number(String(av).replace(/[$,]/g, '')) - Number(String(bv).replace(/[$,]/g, ''))) * direction;
      }
      return String(av).localeCompare(String(bv), undefined, { numeric: true }) * direction;
    });
  }, [rows, columns, search, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  function toggleSort(column) {
    setSort((current) => (current.column === column
      ? { column, direction: current.direction === 'asc' ? 'desc' : 'asc' }
      : { column, direction: 'asc' }));
  }

  return (
    <div>
      <div className="table-toolbar d-flex align-items-center flex-wrap gap-2 mb-2">
        <div className="d-flex align-items-center gap-2 flex-grow-1" style={{ minWidth: 220 }}>
          <Search size={16} className="flex-shrink-0" aria-hidden="true" />
          <input type="search" className="form-control form-control-syn"
            placeholder="Search preview…"
            aria-label="Search loaded preview rows"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <span className="text-muted-syn" style={{ fontSize: '0.84rem' }} role="status">
{formatNumber(filtered.length)} of {formatNumber(rows.length)} preview rows{totalRows ? ` · ${formatNumber(totalRows)} total` : ''}
        </span>
        <label className="d-flex align-items-center gap-2 mb-0" style={{ fontSize: '0.84rem' }}>
          Rows
          <select className="form-select form-control-syn" style={{ width: 'auto' }}
            aria-label="Rows per page" value={perPage}
            onChange={(e) => setPerPage(Number(e.target.value))}>
            {[10, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <div className="table-responsive" style={{ maxHeight: 420, overflow: 'auto' }}>
        <table className="table table-syn syn-preview-table mb-0" style={{ minWidth: Math.max(640, columns.length * 140) }}>
          <thead>
            <tr>
              {columns.map((column) => {
                const active = sort.column === column;
                return (
                  <th key={column}
                    aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                    style={{
                      position: 'sticky', top: 0, zIndex: 1,
                      background: '#12151C', color: '#ECEEF2',
                      whiteSpace: 'nowrap', minWidth: columnMinWidth(column),
                    }}>
                    <button type="button" className="sort-header"
                      onClick={() => toggleSort(column)}
                      aria-label={`Sort by ${column}${active ? ` (currently ${sort.direction === 'asc' ? 'ascending' : 'descending'})` : ''}`}
                      style={{
                        background: 'none', border: 0, padding: 0, color: 'inherit',
                        font: 'inherit', whiteSpace: 'nowrap', cursor: 'pointer',
                      }}>
                      {column}{' '}
                      {active
                        ? (sort.direction === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)
                        : <ArrowUpDown size={12} style={{ opacity: 0.55 }} />}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={Math.max(1, columns.length)} className="text-muted-syn">
                  No rows match “{search}”.
                </td>
              </tr>
            ) : pageRows.map((row, index) => (
              <tr key={(safePage - 1) * perPage + index}>
                {columns.map((column) => {
                  const value = row[column];
                  const numeric = isNumericCell(value);
                  return (
                    <td key={column}
                      className={numeric ? 'text-end' : undefined}
                      style={{ minWidth: columnMinWidth(column), whiteSpace: 'nowrap', ...(numeric ? { fontVariantNumeric: 'tabular-nums' } : {}) }}>
                      {value === null || value === undefined ? '—' : String(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mt-2">
        <span className="text-muted-syn" style={{ fontSize: '0.84rem' }}>
          Page {safePage} of {pageCount}
          {filtered.length > 0
            ? ` · showing ${(safePage - 1) * perPage + 1}–${Math.min(safePage * perPage, filtered.length)} of ${formatNumber(filtered.length)}`
            : ''}
        </span>
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-ghost-syn btn-sm"
            disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
            <ChevronLeft size={14} className="me-1" />Previous
          </button>
          <button type="button" className="btn btn-ghost-syn btn-sm"
            disabled={safePage >= pageCount} onClick={() => setPage(safePage + 1)}>
            Next<ChevronRight size={14} className="ms-1" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DataPage() {
  const {
    datasets, loading, error: listError, selectedDataset, selectedDatasetId,
    selectDataset, addDataset, removeDataset, refreshDatasets,
  } = useDatasets();
  const { canEdit } = useAuth();
  const toast = useToast();
  const notifySuccess = (message) => {
    if (typeof toast === 'function') toast(message, 'success');
    else toast?.success?.(message);
  };
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [detail, setDetail] = useState(null); // { columns, mapping, qualitySummary, preview }
  const [detailLoading, setDetailLoading] = useState(false);
  const [mappingDraft, setMappingDraft] = useState({});
  const [deletingId, setDeletingId] = useState(null);
  // Mapping + preview start hidden so profiling stays demo-clean;
  // quality score and issue boxes above remain always visible.
  const [showMapping, setShowMapping] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const inputRef = useRef(null);

  // Load preview/quality for the selected dataset.
  useEffect(() => {
    if (!selectedDatasetId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    fetchDatasetPreview(selectedDatasetId, 100)
      .then((data) => {
        if (cancelled) return;
        setDetail(data);
        setMappingDraft(data.mapping || {});
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, 'Could not load dataset preview.'));
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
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
const message = `Uploaded ${result.dataset.originalFileName} (${result.dataset.rowCount} rows).`;
      setSuccess(message);
      notifySuccess(message);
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

  /**
   * Shared success path for paste / Google Sheets / sample / manual imports.
   * Accepts either the upload-style envelope ({ dataset, columns, mapping,
   * qualitySummary, preview }) or a bare dataset object.
   */
  async function handleImported(result, label) {
    const dataset = result?.dataset || result;
    if (!dataset?.id) throw new Error(`${label} did not return a dataset.`);
    addDataset(dataset);
    if (result?.columns || result?.preview || result?.qualitySummary) {
      setDetail(result);
      setMappingDraft(result.mapping || {});
    } else {
      // Bare dataset (or rows appended to the already-selected dataset, where
      // the preview effect would not re-run): reload preview/quality.
      const data = await fetchDatasetPreview(dataset.id, 100).catch(() => null);
      if (data) {
        setDetail(data);
        setMappingDraft(data.mapping || {});
      }
    }
    const quality = result?.qualitySummary || dataset.qualitySummary;
    const qualityNote = quality
      ? ` Quality: ${formatNumber(quality.missingValues || 0)} missing, ` +
        `${formatNumber(quality.duplicateRows || 0)} duplicate, ` +
        `${formatNumber(quality.invalidRows || 0)} invalid row(s).`
      : '';
const message = `${label} complete: ${dataset.originalFileName || 'dataset'} (${formatNumber(dataset.rowCount)} rows).${qualityNote}`;
    setError('');
    setSuccess(message);
    notifySuccess(message);
    await refreshDatasets();
    selectDataset(dataset.id);
  }

  async function handleDelete(dataset) {
    if (!window.confirm(`Delete "${dataset.originalFileName}" and all its records?`)) return;
    setDeletingId(dataset.id);
    setError('');
    try {
      await removeDataset(dataset.id);
      setSuccess(`Deleted ${dataset.originalFileName}.`);
      notifySuccess(`Deleted ${dataset.originalFileName}.`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not delete this dataset.'));
    } finally {
      setDeletingId(null);
    }
  }

  const mappingChanged =
    detail && JSON.stringify(mappingDraft) !== JSON.stringify(detail.mapping || {});
  const mappedCount = FIELDS.filter(([field]) => mappingDraft[field]).length;

  return (
    <AppShell
      title="Data"
    >
      <div className="syn-inner syn-page-data">
        {(error || listError) && (
          <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error || listError}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => refreshDatasets()}>Retry</button></div>
        )}
        {success && (
          <div className="alert-syn-success mb-4" role="status">
            <CheckCircle2 size={18} className="me-2" />{success}{' '}
            <Link to="/dashboard">View dashboard</Link>
          </div>
        )}

        <div className="row g-4">
          <div className="col-lg-7">
            {!canEdit && (
              <div className="alert-syn-info mb-4" role="note">
                Viewer role is read-only — you can browse datasets and previews,
                but importing, editing and deleting data needs an Analyst or Admin account.
              </div>
            )}
            {canEdit && (
              <ImportMethods
                selectedDataset={selectedDataset}
                workspaceId={selectedDataset?.workspaceId}
                onImported={handleImported}
                uploadPanel={(
                  <>
                <div
                  className={`dropzone-syn${dragging ? ' dragging' : ''}`}
                  style={{
                    outline: dragging ? '1px solid #FF6A2B' : 'none',
                    outlineOffset: 2,
                  }}
                  onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    chooseFile(event.dataTransfer.files?.[0]);
                  }}
                >
                  <span
                    className="dropzone-icon icon-chip mb-2"
                    style={{ width: 64, height: 64 }}
                  >
                    <FileSpreadsheet size={32} />
                  </span>
                  <p className="mb-1 fw-semibold">
                    {dragging
                      ? 'Drop the file to select it'
                      : file ? file.name : 'Drop CSV or Excel here'}
                  </p>
                  <p className="text-muted-syn mb-3" style={{ fontSize: '0.9rem' }}>
                    {file
                      ? `${(file.size / 1024).toFixed(1)} KB — ready to upload`
                      : 'CSV or XLSX · max 10 MB'}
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
                    {uploading ? 'Processing…' : 'Upload'}
                  </button>
                  {uploading && (
                    <div className="mt-3 text-start">
                      <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.86rem' }}>
                        <span className="text-muted-syn">Uploading and processing…</span>
                        <span className="fw-bold" style={{ fontVariantNumeric: 'tabular-nums' }}>{progress}%</span>
                      </div>
                      <div className="progress progress-syn progress-track" role="progressbar"
                        aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}
                        aria-label="Upload progress">
                        <div
                          className="progress-bar progress-fill"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
                  </>
                )}
              />
            )}

            {selectedDataset && detailLoading && !detail && (
              <section className="card-syn p-4" aria-label="Loading dataset details">
                <Skeleton className="skeleton mb-3" style={{ height: 28, width: '55%', borderRadius: 10 }} />
                <div className="row g-3 mb-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div className="col-6 col-lg-3" key={i}>
                      <Skeleton className="skeleton" style={{ height: 92, borderRadius: 14 }} />
                    </div>
                  ))}
                </div>
                <Skeleton className="skeleton" style={{ height: 220, borderRadius: 14 }} />
                <p className="text-muted-syn mt-3 mb-0">Loading dataset preview…</p>
              </section>
            )}

            {selectedDataset && detail && (
                <section className="card-syn p-4">
                  <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                    <div>
                      <h2 className="section-title h5 fw-bold mb-1 text-break">{selectedDataset.originalFileName}</h2>
                      <p className="text-muted-syn mb-3" style={{ fontSize: '0.9rem' }}>
                        {formatNumber(selectedDataset.rowCount)} rows · uploaded{' '}
                        {new Date(selectedDataset.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="stat-strip d-flex gap-2 flex-wrap">
                      <span className="chip" style={{ fontVariantNumeric: 'tabular-nums' }}>{formatNumber(detail.columns?.length || 0)} columns</span>
                      <span className="chip" style={{ fontVariantNumeric: 'tabular-nums' }}>{mappedCount}/{FIELDS.length} fields mapped</span>
                      <Link to="/dashboard" className="chip">
                        Open dashboard <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>

                  <QualityCards quality={detail.qualitySummary} />

                  <div className="glass-divider my-4" />
                  <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap">
                    <h3 className="h6 fw-bold mb-0">Column mapping</h3>
                    <button
                      type="button"
                      className="btn btn-ghost-syn btn-sm syn-collapse-btn"
                      aria-expanded={showMapping}
                      aria-controls="syn-column-mapping"
                      onClick={() => setShowMapping((v) => !v)}
                    >
                      {showMapping ? 'Hide column mapping' : 'Show column mapping'}
                      <ChevronDown size={15} className={`syn-collapse-chevron${showMapping ? ' is-open' : ''}`} aria-hidden="true" />
                    </button>
                  </div>
                  <div id="syn-column-mapping" className={`syn-collapse${showMapping ? ' is-open' : ''}`} hidden={!showMapping}>
                  <p className="text-muted-syn mb-3 mt-2" style={{ fontSize: '0.88rem' }}>Fix any wrong match, then apply.</p>
                  <div className="table-responsive mb-3">
                    <table className="table table-syn syn-mapping-table align-middle mb-0" aria-label="Column mapping">
                      <thead>
                        <tr>
                          <th scope="col" style={{ fontWeight: 600 }}>Source column</th>
                          <th scope="col" aria-hidden="true" style={{ width: 32 }} />
                          <th scope="col" style={{ fontWeight: 600 }}>Mapped field</th>
                          <th scope="col" className="text-end" style={{ fontWeight: 600 }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {FIELDS.map(([field, label]) => (
                          <tr key={field}>
                            <td style={{ minWidth: 200 }}>
                              <label className="visually-hidden" htmlFor={`mapping-${field}`}>
                                Source column for {label}
                              </label>
                              <select
                                id={`mapping-${field}`}
                                className="form-select form-select-sm form-control-syn"
                                disabled={!canEdit}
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
                            </td>
                            <td aria-hidden="true" className="text-muted-syn" style={{ width: 32 }}>
                              <ArrowRight size={14} />
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>{label}</td>
                            <td className="text-end" style={{ whiteSpace: 'nowrap' }}>
                              <span className={mappingDraft[field] ? 'status-pill ok' : 'chip'} style={{ fontSize: '0.72rem' }}>
                                {mappingDraft[field] ? 'Mapped' : 'Not mapped'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {canEdit && (
                  <button
                    type="button"
                    className="btn btn-syn"
                    disabled={!mappingChanged || !file || uploading}
                    onClick={() => handleUpload(mappingDraft)}
                    title={!file ? 'Choose the same file again to apply a new mapping' : undefined}
                  >
                    Apply mapping
                  </button>
                  )}
                  {canEdit && mappingChanged && !file && (
                    <span className="text-muted-syn ms-3" style={{ fontSize: '0.88rem' }}>
                      Choose the same file above first, then apply.
                    </span>
                  )}
                  {canEdit && mappingChanged && file && (
                    <span className="text-muted-syn ms-3" style={{ fontSize: '0.88rem' }}>
                      Applying replaces this dataset.
                    </span>
                  )}

                  </div>

                  <div className="glass-divider my-4" />
                  <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap">
                    <h3 className="h6 fw-bold mb-0">Data preview</h3>
                    <button
                      type="button"
                      className="btn btn-ghost-syn btn-sm syn-collapse-btn"
                      aria-expanded={showPreview}
                      aria-controls="syn-data-preview"
                      onClick={() => setShowPreview((v) => !v)}
                    >
                      {showPreview ? 'Hide preview' : 'Show preview'}
                      <ChevronDown size={15} className={`syn-collapse-chevron${showPreview ? ' is-open' : ''}`} aria-hidden="true" />
                    </button>
                  </div>
                  <div id="syn-data-preview" className={`syn-collapse${showPreview ? ' is-open' : ''}`} hidden={!showPreview}>
                    <div className="mt-3">
                      <PreviewTable
                        columns={detail.columns || []}
                        rows={detail.preview || []}
                        totalRows={selectedDataset.rowCount}
                      />
                    </div>
                  </div>
                </section>
            )}
          </div>

          <div className="col-lg-5">
              <section className="card-syn p-4">
                <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
                  <h2 className="section-title h5 fw-bold mb-0">
                    <Database size={20} className="me-2" style={{ color: '#FF6A2B' }} aria-hidden="true" />Your datasets
                  </h2>
                  {datasets.length > 0 && <span className="chip" style={{ fontVariantNumeric: 'tabular-nums' }}>{datasets.length}</span>}
                </div>
                {loading && datasets.length === 0 && (
                  <div aria-label="Loading datasets" className="d-flex flex-column gap-3">
                    {[0, 1, 2].map((i) => (
                      <Skeleton key={i} className="skeleton" style={{ height: 76, borderRadius: 14 }} />
                    ))}
                    <p className="text-muted-syn mb-0">Loading datasets…</p>
                  </div>
                )}
                {!loading && datasets.length === 0 && (
                  <EmptyState
                    icon={Database}
                    title="No datasets yet"
                    description="Add data to get started."
                  />
                )}
                <div className="d-flex flex-column gap-3">
                  {datasets.map((dataset) => {
                    const score = qualityScore(dataset.qualitySummary);
                    const isSelected = dataset.id === selectedDatasetId;
                    return (
                        <div key={dataset.id} className={`dataset-row${isSelected ? ' selected' : ''}`}
                          style={isSelected ? { borderColor: '#FF6A2B' } : undefined}>
                          <div className="min-w-0">
                            <div className="fw-semibold text-break">{dataset.originalFileName}</div>
                            <div className="text-muted-syn" style={{ fontSize: '0.85rem' }}>
                              {formatNumber(dataset.rowCount)} rows · {dataset.fileType?.toUpperCase() || 'DATA'} ·{' '}
                              {new Date(dataset.createdAt).toLocaleDateString()}
                            </div>
                            <div className="d-flex gap-2 flex-wrap mt-1">
                              {isSelected && <span className="status-pill ok">Active</span>}
                              {score !== null && (
                                <span className="status-pill ok" title="Data quality">
                                  Quality {score}/100
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="d-flex gap-2 flex-shrink-0">
                            {!isSelected && (
                              <button
                                type="button"
                                className="btn btn-ghost-syn btn-sm"
                                onClick={() => selectDataset(dataset.id)}
                              >
                                Use
                              </button>
                            )}
                            {canEdit && (
                            <button
                              type="button"
                              className="btn btn-ghost-syn btn-sm"
                              onClick={() => handleDelete(dataset)}
                              disabled={deletingId === dataset.id}
                              aria-label={`Delete ${dataset.originalFileName}`}
                            >
                              <Trash2 size={15} />
                            </button>
                            )}
                          </div>
                        </div>
                    );
                  })}
                </div>
                {selectedDataset && (
                  <>
                    <div className="glass-divider my-4" />
                    <div className="stat-strip">
                      <div className="syn-label mb-1">Selected dataset</div>
                      <div className="fw-semibold text-break">{selectedDataset.originalFileName}</div>
                      <p className="text-muted-syn mb-2" style={{ fontSize: '0.86rem' }}>
                        {formatNumber(selectedDataset.rowCount)} rows ·{' '}
                        {selectedDataset.fileType?.toUpperCase()} · uploaded{' '}
                        {new Date(selectedDataset.createdAt).toLocaleDateString()}
                        {qualityScore(selectedDataset.qualitySummary) !== null
                          ? ` · quality ${qualityScore(selectedDataset.qualitySummary)}/100`
                          : ''}
                      </p>
                      <Link to="/dashboard" className="btn btn-syn btn-sm">
                        View dashboard <ArrowRight size={14} />
                      </Link>
                    </div>
                  </>
                )}
              </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
