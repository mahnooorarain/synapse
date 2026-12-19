import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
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
import { EmptyState, QualityRing, Reveal, Skeleton } from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { useToast } from '../hooks/useToast';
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

/** Honest quality score: issues (missing + duplicates + invalid) per row. */
function qualityScore(quality) {
  if (!quality || !quality.totalRows) return null;
  const issues =
    (quality.missingValues || 0) + (quality.duplicateRows || 0) + (quality.invalidRows || 0);
  return Math.max(0, Math.min(100, Math.round(100 - (issues / quality.totalRows) * 100)));
}

function IssueBar({ label, value, totalRows, color, delay = 0 }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const percent = totalRows > 0 ? Math.min(100, ((value || 0) / totalRows) * 100) : 0;
  return (
    <div className="quality-issue">
      <div className="d-flex justify-content-between align-items-baseline gap-2">
        <span style={{ fontSize: '0.88rem' }}>{label}</span>
        <span className="fw-semibold" style={{ fontSize: '0.88rem' }}>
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
            width: mounted ? `${percent}%` : '0%',
            background: color,
            transition: `width 900ms cubic-bezier(0.22,1,0.36,1) ${delay}ms`,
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
    { icon: Rows3, label: 'Rows processed', value: formatNumber(quality.totalRows) },
    { icon: AlertTriangle, label: 'Missing values', value: formatNumber(quality.missingValues) },
    { icon: Copy, label: 'Duplicate rows', value: formatNumber(quality.duplicateRows) },
    { icon: AlertTriangle, label: 'Invalid rows', value: formatNumber(quality.invalidRows) },
  ];
  return (
    <div className="mb-4">
      <div className="row g-3 align-items-stretch">
        <div className="col-md-4">
          <div className="dataset-health card-syn p-3 h-100 d-flex align-items-center gap-3">
            {score !== null ? (
              <>
                <div className="ring-wrap flex-shrink-0">
                  <QualityRing value={score} score={score} label="Data quality" />
                </div>
                <div>
                  <div className="fw-bold">Data quality score</div>
                  <p className="text-muted-syn mb-0" style={{ fontSize: '0.84rem' }}>
                    Computed from missing, duplicate and invalid issues per row
                    ({formatNumber(quality.totalRows)} rows processed).
                  </p>
                </div>
              </>
            ) : (
              <p className="text-muted-syn mb-0" style={{ fontSize: '0.88rem' }}>
                No quality summary is available for this dataset yet.
              </p>
            )}
          </div>
        </div>
        <div className="col-md-8">
          <div className="card-syn p-3 h-100 d-flex flex-column justify-content-center gap-3">
            <IssueBar label="Missing values" value={quality.missingValues}
              totalRows={quality.totalRows} color="linear-gradient(90deg,#F59E0B,#F97316)" />
            <IssueBar label="Duplicate rows" value={quality.duplicateRows}
              totalRows={quality.totalRows} color="linear-gradient(90deg,#38BDF8,#14B8A6)" delay={90} />
            <IssueBar label="Invalid rows" value={quality.invalidRows}
              totalRows={quality.totalRows} color="linear-gradient(90deg,#10B981,#14B8A6)" delay={180} />
          </div>
        </div>
      </div>

      <div className="row g-3 mt-1">
        {cards.map(({ icon: Icon, label, value }, index) => (
          <div className="col-6 col-lg-3" key={label}>
            <Reveal delay={index * 60} className="h-100">
              <div className="card-syn p-3 h-100">
                <div className="d-flex align-items-center gap-2 text-muted-syn" style={{ fontSize: '0.85rem' }}>
                  <Icon size={16} /> {label}
                </div>
                <div className="h4 fw-bold mb-0 mt-2">{value}</div>
              </div>
            </Reveal>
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
            placeholder="Search loaded preview rows…"
            aria-label="Search loaded preview rows"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <span className="text-muted-syn" style={{ fontSize: '0.84rem' }} role="status">
          {formatNumber(filtered.length)} of {formatNumber(rows.length)} loaded preview rows
          {totalRows ? ` (first ${formatNumber(rows.length)} of ${formatNumber(totalRows)} dataset rows)` : ''}
        </span>
        <label className="d-flex align-items-center gap-2 mb-0" style={{ fontSize: '0.84rem' }}>
          Rows per page
          <select className="form-select form-control-syn" style={{ width: 'auto' }}
            aria-label="Rows per page" value={perPage}
            onChange={(e) => setPerPage(Number(e.target.value))}>
            {[10, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <div className="table-responsive" style={{ maxHeight: 420, overflowY: 'auto' }}>
        <table className="table table-syn table-sm mb-0">
          <thead>
            <tr>
              {columns.map((column) => {
                const active = sort.column === column;
                return (
                  <th key={column}
                    aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                    style={{
                      position: 'sticky', top: 0, zIndex: 1,
                      background: '#0A0E13', whiteSpace: 'nowrap',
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
                  No loaded preview rows match “{search}”. Clear the search to see all loaded rows.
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
                      style={numeric ? { fontVariantNumeric: 'tabular-nums' } : undefined}>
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
      const message =
        `Uploaded ${result.dataset.originalFileName}: ${result.dataset.rowCount} rows processed. ` +
        'Your dashboard now uses this dataset.';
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
    const message =
      `${label} complete: ${dataset.originalFileName || 'dataset'} ` +
      `(${formatNumber(dataset.rowCount)} rows) is now used by your dashboard.${qualityNote}`;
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
      title="Data Management"
      subtitle="Upload, paste, import or type in business data, check its quality, and choose the dataset your dashboard uses."
    >
      <div className="page-enter">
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
            <Reveal>
              <ImportMethods
                selectedDataset={selectedDataset}
                workspaceId={selectedDataset?.workspaceId}
                onImported={handleImported}
                uploadPanel={(
                  <>
                <div
                  className={`dropzone-syn${dragging ? ' dragging' : ''}`}
                  style={{
                    transform: dragging ? 'scale(1.015)' : 'scale(1)',
                    boxShadow: dragging
                      ? '0 0 0 2px rgba(20,184,166,0.65), 0 18px 44px rgba(20,184,166,0.25)'
                      : undefined,
                    transition: 'transform 200ms ease, box-shadow 200ms ease',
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
                    style={{
                      width: 64, height: 64,
                      transform: dragging ? 'translateY(-4px) scale(1.08)' : 'none',
                      transition: 'transform 200ms ease',
                    }}
                  >
                    <FileSpreadsheet size={32} />
                  </span>
                  <p className="mb-1 fw-semibold">
                    {dragging
                      ? 'Drop the file to select it'
                      : file ? file.name : 'Drag and drop your CSV or Excel file here'}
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
                    <div className="mt-3 text-start">
                      <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.86rem' }}>
                        <span className="text-muted-syn">Uploading and processing…</span>
                        <span className="fw-bold">{progress}%</span>
                      </div>
                      <div className="progress progress-syn progress-track" role="progressbar"
                        aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}
                        aria-label="Upload progress">
                        <div
                          className="progress-bar progress-fill"
                          style={{
                            width: `${progress}%`,
                            transition: 'width 300ms ease',
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
                <p className="text-muted-syn mt-3 mb-0" style={{ fontSize: '0.88rem' }}>
                  SYNAPSE auto-detects columns like <code>order_date</code>, <code>product</code>,{' '}
                  <code>quantity</code>, <code>revenue</code> and <code>profit</code>, then reports
                  missing, duplicate and invalid rows before your dashboard uses the data.
                </p>
                  </>
                )}
              />
            </Reveal>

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
              <Reveal delay={60}>
                <section className="card-syn p-4">
                  <div className="eyebrow">Step 2 · Review</div>
                  <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                    <div>
                      <h2 className="section-title h5 fw-bold mb-1">{selectedDataset.originalFileName}</h2>
                      <p className="text-muted-syn mb-3" style={{ fontSize: '0.9rem' }}>
                        {formatNumber(selectedDataset.rowCount)} rows · uploaded{' '}
                        {new Date(selectedDataset.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="stat-strip d-flex gap-2 flex-wrap">
                      <span className="chip">{formatNumber(detail.columns?.length || 0)} columns</span>
                      <span className="chip">{mappedCount}/{FIELDS.length} fields mapped</span>
                      <Link to="/dashboard" className="chip">
                        Open dashboard <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>

                  <QualityCards quality={detail.qualitySummary} />

                  <div className="glass-divider my-4" />
                  <h3 className="h6 fw-bold">Column mapping</h3>
                  <p className="text-muted-syn" style={{ fontSize: '0.88rem' }}>
                    Detected automatically. If a column was matched incorrectly, fix it here and
                    apply — the same file is re-processed with your mapping and replaces this dataset.
                  </p>
                  <div className="row g-3 mb-3">
                    {FIELDS.map(([field, label]) => (
                      <div className="col-md-6" key={field}>
                        <div
                          className="mapping-row"
                          style={{
                            border: mappingDraft[field]
                              ? '1px solid rgba(16,185,129,0.45)'
                              : '1px solid rgba(148,163,184,0.28)',
                            borderRadius: 14,
                            padding: '0.65rem 0.8rem',
                            transition: 'border-color 200ms ease',
                          }}
                        >
                          <label className="form-label d-flex justify-content-between align-items-center" htmlFor={`mapping-${field}`}>
                            <span>{label}</span>
                            <span className="chip" style={{ fontSize: '0.72rem' }}>
                              {mappingDraft[field] ? 'Mapped' : 'Not mapped'}
                            </span>
                          </label>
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
                  {mappingChanged && file && (
                    <span className="text-muted-syn ms-3" style={{ fontSize: '0.88rem' }}>
                      Mapping changed — applying re-processes {file.name} and replaces this dataset.
                    </span>
                  )}

                  <div className="glass-divider my-4" />
                  <h3 className="h6 fw-bold">Data preview</h3>
                  <p className="text-muted-syn" style={{ fontSize: '0.86rem' }}>
                    Searching, sorting and paging apply to the loaded preview rows only
                    (the API returns at most the first 100 rows), not the full dataset.
                  </p>
                  <PreviewTable
                    columns={detail.columns || []}
                    rows={detail.preview || []}
                    totalRows={selectedDataset.rowCount}
                  />
                </section>
              </Reveal>
            )}
          </div>

          <div className="col-lg-5">
            <Reveal delay={100}>
              <section className="card-syn p-4">
                <div className="eyebrow">Your library</div>
                <h2 className="section-title h5 fw-bold mb-3">
                  <Database size={20} className="me-2" />Your datasets
                </h2>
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
                    description="Upload a file, paste data, import a Google Sheet, load the sample dataset, or enter rows manually — it will appear here, ready for your dashboard."
                  />
                )}
                <div className="d-flex flex-column gap-3">
                  {datasets.map((dataset, index) => {
                    const score = qualityScore(dataset.qualitySummary);
                    const isSelected = dataset.id === selectedDatasetId;
                    return (
                      <Reveal key={dataset.id} delay={index * 50}>
                        <div className={`dataset-row${isSelected ? ' selected' : ''}`}>
                          <div className="min-w-0">
                            <div className="fw-semibold text-truncate">{dataset.originalFileName}</div>
                            <div className="text-muted-syn" style={{ fontSize: '0.85rem' }}>
                              {formatNumber(dataset.rowCount)} rows · {dataset.fileType?.toUpperCase() || 'DATA'} ·{' '}
                              {new Date(dataset.createdAt).toLocaleDateString()}
                            </div>
                            <div className="d-flex gap-2 flex-wrap mt-1">
                              {isSelected && <span className="chip">Used by dashboard</span>}
                              {score !== null && (
                                <span className="chip" title="Computed from missing, duplicate and invalid issues per row">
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
                      </Reveal>
                    );
                  })}
                </div>
                {selectedDataset && (
                  <>
                    <div className="glass-divider my-4" />
                    <div className="stat-strip">
                      <div className="eyebrow mb-1">Selected dataset</div>
                      <div className="fw-semibold text-truncate">{selectedDataset.originalFileName}</div>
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
            </Reveal>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
