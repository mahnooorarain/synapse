import { useMemo, useRef, useState } from 'react';
import {
  ClipboardPaste,
  Database,
  Link2,
  PenLine,
  Plus,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { getErrorMessage } from '../services/api';
import {
  appendManualRows,
  createManualDataset,
  createSampleDataset,
  importGoogleSheet,
  pasteDataset,
} from '../services/dataService';
import { formatNumber } from '../utils/format';

const METHODS = [
  { id: 'upload', label: 'Upload file', icon: UploadCloud },
  { id: 'paste', label: 'Paste data', icon: ClipboardPaste },
  { id: 'sheets', label: 'Google Sheets', icon: Link2 },
  { id: 'sample', label: 'Sample dataset', icon: Sparkles },
  { id: 'manual', label: 'Manual entry', icon: PenLine },
];

const today = () => new Date().toISOString().slice(0, 10);
let rowSeq = 0;
const blankRow = () => ({
  key: `row-${++rowSeq}`,
  date: today(),
  product: '',
  category: '',
  customer: '',
  quantity: '1',
  unitPrice: '',
  cost: '',
});

/** Client-side preview counts for pasted CSV/TSV/semicolon text. */
function analysePaste(content) {
  const lines = content.split(/\r?\n/).filter((line) => line.trim() !== '');
  if (lines.length === 0) return null;
  const first = lines[0];
  const delimiter = ['\t', ',', ';']
    .map((d) => [d, first.split(d).length - 1])
    .sort((a, b) => b[1] - a[1])[0][0];
  const split = (line) => line.split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, ''));
  const headers = split(first);
  return {
    delimiterLabel: delimiter === '\t' ? 'tab-separated' : delimiter === ';' ? 'semicolon-separated' : 'comma-separated',
    columns: headers.length,
    headers,
    dataRows: Math.max(0, lines.length - 1),
    sampleRows: lines.slice(1, 4).map(split),
  };
}

function validateManualRow(row) {
  const errors = {};
  if (!row.date || Number.isNaN(Date.parse(row.date))) errors.date = 'Valid date required';
  if (!row.product.trim()) errors.product = 'Product required';
  const quantity = Number(row.quantity);
  if (row.quantity === '' || Number.isNaN(quantity) || quantity <= 0) {
    errors.quantity = 'Quantity must be above 0';
  }
  const unitPrice = Number(row.unitPrice);
  if (row.unitPrice === '' || Number.isNaN(unitPrice) || unitPrice < 0) {
    errors.unitPrice = 'Unit price must be 0 or more';
  }
  if (row.cost !== '' && (Number.isNaN(Number(row.cost)) || Number(row.cost) < 0)) {
    errors.cost = 'Cost must be 0 or more';
  }
  return errors;
}

function toManualPayload(row) {
  const payload = {
    date: row.date,
    product: row.product.trim(),
    quantity: Number(row.quantity),
    unitPrice: Number(row.unitPrice),
  };
  if (row.category.trim()) payload.category = row.category.trim();
  if (row.customer.trim()) payload.customer = row.customer.trim();
  if (row.cost !== '') payload.cost = Number(row.cost);
  return payload;
}

/**
 * Import method tabs for DataPage. The existing upload UI is passed in as
 * `uploadPanel` so its behaviour stays exactly as before; every other tab
 * calls the real backend endpoint and reports back through `onImported`.
 */
export default function ImportMethods({ uploadPanel, selectedDataset, workspaceId, onImported }) {
  const [method, setMethod] = useState('upload');
  const [busy, setBusy] = useState(''); // method id currently submitting
  const [error, setError] = useState('');
  const tabRefs = useRef({});

  // Paste
  const [pasteName, setPasteName] = useState('');
  const [pasteContent, setPasteContent] = useState('');
  const pastePreview = useMemo(() => analysePaste(pasteContent), [pasteContent]);

  // Google Sheets
  const [sheetUrl, setSheetUrl] = useState('');
  const [sheetName, setSheetName] = useState('');

  // Manual
  const [manualMode, setManualMode] = useState('create'); // 'create' | 'append'
  const [manualName, setManualName] = useState('');
  const [manualRows, setManualRows] = useState(() => [blankRow()]);
  const [manualErrors, setManualErrors] = useState({}); // key -> {field: msg}
  const appendTarget = selectedDataset || null;
  const effectiveManualMode = manualMode === 'append' && appendTarget ? 'append' : 'create';

  function selectMethod(id, focus = false) {
    setMethod(id);
    setError('');
    if (focus) tabRefs.current[id]?.focus();
  }

  function onTabKeyDown(event) {
    const index = METHODS.findIndex((m) => m.id === method);
    let next = null;
    if (event.key === 'ArrowRight') next = METHODS[(index + 1) % METHODS.length];
    else if (event.key === 'ArrowLeft') next = METHODS[(index - 1 + METHODS.length) % METHODS.length];
    else if (event.key === 'Home') next = METHODS[0];
    else if (event.key === 'End') next = METHODS[METHODS.length - 1];
    if (next) {
      event.preventDefault();
      selectMethod(next.id, true);
    }
  }

  async function submit(id, action, label) {
    setBusy(id);
    setError('');
    try {
      const result = await action();
      await onImported(result, label);
      return true;
    } catch (err) {
      setError(getErrorMessage(err, `${label} failed. Please check your input and try again.`));
      return false;
    } finally {
      setBusy('');
    }
  }

  function handlePaste(event) {
    event.preventDefault();
    if (!pastePreview || pastePreview.dataRows < 1) {
      setError('Paste a header row plus at least one data row first.');
      return;
    }
    submit(
      'paste',
      () => pasteDataset({ name: pasteName.trim() || undefined, workspaceId, content: pasteContent }),
      'Paste import',
    ).then((ok) => {
      if (ok) {
        setPasteContent('');
        setPasteName('');
      }
    });
  }

  function handleSheets(event) {
    event.preventDefault();
    const url = sheetUrl.trim();
    if (!/^https?:\/\/(docs\.google\.com\/spreadsheets|drive\.google\.com)\//i.test(url)) {
      setError('Enter a Google Sheets link (it should start with https://docs.google.com/spreadsheets/…).');
      return;
    }
    submit(
      'sheets',
      () => importGoogleSheet({ url, name: sheetName.trim() || undefined, workspaceId }),
      'Google Sheets import',
    ).then((ok) => {
      if (ok) {
        setSheetUrl('');
        setSheetName('');
      }
    });
  }

  function handleSample() {
    submit('sample', () => createSampleDataset({ workspaceId }), 'Sample dataset');
  }

  function updateRow(key, field, value) {
    setManualRows((rows) => rows.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
    setManualErrors((errors) => {
      if (!errors[key]?.[field]) return errors;
      const next = { ...errors, [key]: { ...errors[key] } };
      delete next[key][field];
      return next;
    });
  }

  function handleManual(event) {
    event.preventDefault();
    const errors = {};
    manualRows.forEach((row) => {
      const rowErrors = validateManualRow(row);
      if (Object.keys(rowErrors).length) errors[row.key] = rowErrors;
    });
    setManualErrors(errors);
    if (Object.keys(errors).length) {
      setError('Fix the highlighted manual-entry rows: date and product are required, quantity must be above 0, and prices cannot be negative.');
      return;
    }
    const rows = manualRows.map(toManualPayload);
    const action = effectiveManualMode === 'append'
      ? () => appendManualRows(appendTarget.id, rows)
      : () => createManualDataset({ name: manualName.trim() || undefined, workspaceId, rows });
    submit('manual', action, effectiveManualMode === 'append' ? 'Adding rows' : 'Manual entry')
      .then((ok) => {
        if (ok) {
          setManualRows([blankRow()]);
          setManualErrors({});
          if (effectiveManualMode === 'create') setManualName('');
        }
      });
  }

  const manualField = (row, field, label, props = {}) => (
    <div>
      <label className="form-label" htmlFor={`manual-${row.key}-${field}`} style={{ fontSize: '0.82rem' }}>
        {label}
      </label>
      <input
        id={`manual-${row.key}-${field}`}
        className={`form-control form-control-syn${manualErrors[row.key]?.[field] ? ' is-invalid' : ''}`}
        value={row[field]}
        onChange={(e) => updateRow(row.key, field, e.target.value)}
        aria-invalid={Boolean(manualErrors[row.key]?.[field])}
        disabled={busy === 'manual'}
        {...props}
      />
      {manualErrors[row.key]?.[field] && (
        <div className="mt-1" style={{ fontSize: '0.78rem', color: '#F59E0B' }} role="alert">
          {manualErrors[row.key][field]}
        </div>
      )}
    </div>
  );

  return (
    <section className="card-syn p-4 mb-4">
      <div className="eyebrow">Step 1 · Add data</div>
      <h2 className="section-title h5 fw-bold mb-3">
        <Database size={20} className="me-2" />Add a dataset
      </h2>

      <div
        role="tablist"
        aria-label="Dataset import methods"
        className="d-flex flex-wrap gap-2 mb-3"
        onKeyDown={onTabKeyDown}
      >
        {METHODS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            ref={(el) => { tabRefs.current[id] = el; }}
            type="button"
            role="tab"
            id={`import-tab-${id}`}
            aria-selected={method === id}
            aria-controls={`import-panel-${id}`}
            tabIndex={method === id ? 0 : -1}
            className={`filter-chip${method === id ? ' active' : ''}`}
            onClick={() => selectMethod(id)}
          >
            <Icon size={15} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert-syn-error mb-3" role="alert">{error}</div>
      )}

      <div
        role="tabpanel"
        id={`import-panel-${method}`}
        aria-labelledby={`import-tab-${method}`}
      >
        {method === 'upload' && uploadPanel}

        {method === 'paste' && (
          <form onSubmit={handlePaste}>
            <p className="text-muted-syn" style={{ fontSize: '0.9rem' }}>
              Copy rows from Excel or Google Sheets (including the header row) and paste them
              here — or paste raw CSV text. Columns like <code>order_date</code>,{' '}
              <code>product</code>, <code>quantity</code> and <code>revenue</code> are detected
              automatically.
            </p>
            <div className="mb-3">
              <label className="form-label" htmlFor="paste-name">Dataset name (optional)</label>
              <input
                id="paste-name"
                className="form-control form-control-syn"
                placeholder="e.g. March sales (pasted)"
                value={pasteName}
                onChange={(e) => setPasteName(e.target.value)}
                disabled={busy === 'paste'}
              />
            </div>
            <div className="mb-3">
              <label className="form-label" htmlFor="paste-content">Pasted data</label>
              <textarea
                id="paste-content"
                className="form-control form-control-syn"
                rows={8}
                placeholder={'order_date,product,quantity,unit_price\n2026-01-05,Wireless Mouse,12,24.99'}
                value={pasteContent}
                onChange={(e) => setPasteContent(e.target.value)}
                disabled={busy === 'paste'}
                style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.85rem' }}
              />
            </div>
            <div className="d-flex align-items-center flex-wrap gap-2 mb-3" role="status" aria-live="polite">
              {pastePreview ? (
                <>
                  <span className="chip">{formatNumber(pastePreview.dataRows)} data row{pastePreview.dataRows === 1 ? '' : 's'}</span>
                  <span className="chip">{formatNumber(pastePreview.columns)} column{pastePreview.columns === 1 ? '' : 's'}</span>
                  <span className="chip">{pastePreview.delimiterLabel}</span>
                  <span className="text-muted-syn text-truncate" style={{ fontSize: '0.85rem', maxWidth: '100%' }}>
                    Columns: {pastePreview.headers.join(', ')}
                  </span>
                </>
              ) : (
                <span className="text-muted-syn" style={{ fontSize: '0.88rem' }}>
                  Nothing pasted yet — a live row and column count will appear here.
                </span>
              )}
            </div>
            {pastePreview?.sampleRows.length > 0 && (
              <div className="table-responsive mb-3" style={{ maxHeight: 180, overflowY: 'auto' }}>
                <table className="table table-syn table-sm mb-0" aria-label="Preview of pasted rows">
                  <thead>
                    <tr>{pastePreview.headers.map((h, i) => <th key={i}>{h || `Column ${i + 1}`}</th>)}</tr>
                  </thead>
                  <tbody>
                    {pastePreview.sampleRows.map((row, i) => (
                      <tr key={i}>
                        {pastePreview.headers.map((_, j) => <td key={j}>{row[j] ?? '—'}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-muted-syn mt-1 mb-0" style={{ fontSize: '0.82rem' }}>
                  Showing the first {pastePreview.sampleRows.length} pasted row(s) of{' '}
                  {formatNumber(pastePreview.dataRows)}.
                </p>
              </div>
            )}
            <button
              type="submit"
              className="btn btn-syn"
              disabled={busy === 'paste' || !pastePreview || pastePreview.dataRows < 1}
            >
              {busy === 'paste' ? 'Importing…' : 'Import pasted data'}
            </button>
          </form>
        )}

        {method === 'sheets' && (
          <form onSubmit={handleSheets}>
            <p className="text-muted-syn" style={{ fontSize: '0.9rem' }}>
              Paste the link to a Google Sheet and SYNAPSE will import its first sheet as a
              dataset. <strong>The sheet must be shared as “Anyone with the link”</strong> —
              private sheets cannot be read and the import will fail with an error from Google.
            </p>
            <div className="mb-3">
              <label className="form-label" htmlFor="sheet-url">Google Sheets link</label>
              <input
                id="sheet-url"
                type="url"
                className="form-control form-control-syn"
                placeholder="https://docs.google.com/spreadsheets/d/…"
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                disabled={busy === 'sheets'}
              />
            </div>
            <div className="mb-3">
              <label className="form-label" htmlFor="sheet-name">Dataset name (optional)</label>
              <input
                id="sheet-name"
                className="form-control form-control-syn"
                placeholder="e.g. Sales tracker (Google Sheet)"
                value={sheetName}
                onChange={(e) => setSheetName(e.target.value)}
                disabled={busy === 'sheets'}
              />
            </div>
            <button type="submit" className="btn btn-syn" disabled={busy === 'sheets' || !sheetUrl.trim()}>
              {busy === 'sheets' ? 'Importing from Google Sheets…' : 'Import from Google Sheets'}
            </button>
          </form>
        )}

        {method === 'sample' && (
          <div>
            <p className="text-muted-syn" style={{ fontSize: '0.9rem' }}>
              No data handy? Load the built-in <strong>sample dataset</strong> — realistic demo
              sales data generated by SYNAPSE so you can explore the dashboard, forecasts and AI
              analyst. It is sample data, not your business data, and you can delete it any time.
            </p>
            <button type="button" className="btn btn-syn" onClick={handleSample} disabled={busy === 'sample'}>
              <Sparkles size={16} className="me-2" aria-hidden="true" />
              {busy === 'sample' ? 'Creating sample dataset…' : 'Load sample dataset'}
            </button>
          </div>
        )}

        {method === 'manual' && (
          <form onSubmit={handleManual}>
            <p className="text-muted-syn" style={{ fontSize: '0.9rem' }}>
              Type sales rows in by hand. Date, product, quantity and unit price are required;
              category, customer and cost are optional. Revenue is calculated from quantity ×
              unit price.
            </p>
            <fieldset className="mb-3">
              <legend className="form-label" style={{ fontSize: '0.95rem' }}>Where should these rows go?</legend>
              <div className="d-flex flex-wrap gap-2">
                <button
                  type="button"
                  className={`filter-chip${effectiveManualMode === 'create' ? ' active' : ''}`}
                  aria-pressed={effectiveManualMode === 'create'}
                  onClick={() => setManualMode('create')}
                >
                  Create new dataset
                </button>
                <button
                  type="button"
                  className={`filter-chip${effectiveManualMode === 'append' ? ' active' : ''}`}
                  aria-pressed={effectiveManualMode === 'append'}
                  onClick={() => setManualMode('append')}
                  disabled={!appendTarget}
                  title={appendTarget ? undefined : 'Select a dataset first to append rows to it'}
                >
                  Append to selected dataset
                </button>
              </div>
              <p className="text-muted-syn mt-2 mb-0" style={{ fontSize: '0.86rem' }}>
                {effectiveManualMode === 'append'
                  ? `Rows will be added to “${appendTarget.originalFileName}” (${formatNumber(appendTarget.rowCount)} rows now).`
                  : appendTarget
                    ? 'A brand-new dataset will be created from these rows.'
                    : 'No dataset is selected, so these rows will create a new dataset.'}
              </p>
            </fieldset>

            {effectiveManualMode === 'create' && (
              <div className="mb-3">
                <label className="form-label" htmlFor="manual-name">Dataset name (optional)</label>
                <input
                  id="manual-name"
                  className="form-control form-control-syn"
                  placeholder="e.g. Shop counter sales"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  disabled={busy === 'manual'}
                />
              </div>
            )}

            <div className="d-flex flex-column gap-3 mb-3">
              {manualRows.map((row, index) => (
                <div
                  key={row.key}
                  className="p-3"
                  style={{ border: '1px solid rgba(148,163,184,0.28)', borderRadius: 14 }}
                >
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="fw-semibold" style={{ fontSize: '0.9rem' }}>Row {index + 1}</span>
                    <button
                      type="button"
                      className="btn btn-ghost-syn btn-sm"
                      onClick={() => setManualRows((rows) => rows.filter((r) => r.key !== row.key))}
                      disabled={manualRows.length === 1 || busy === 'manual'}
                      aria-label={`Remove row ${index + 1}`}
                    >
                      <Trash2 size={14} className="me-1" aria-hidden="true" />Remove
                    </button>
                  </div>
                  <div className="row g-2">
                    <div className="col-6 col-md-3">{manualField(row, 'date', 'Date *', { type: 'date', required: true })}</div>
                    <div className="col-6 col-md-3">{manualField(row, 'product', 'Product *', { placeholder: 'e.g. Wireless Mouse', required: true })}</div>
                    <div className="col-6 col-md-3">{manualField(row, 'category', 'Category', { placeholder: 'Optional' })}</div>
                    <div className="col-6 col-md-3">{manualField(row, 'customer', 'Customer', { placeholder: 'Optional' })}</div>
                    <div className="col-4 col-md-3">{manualField(row, 'quantity', 'Quantity *', { type: 'number', min: '0', step: 'any', required: true })}</div>
                    <div className="col-4 col-md-3">{manualField(row, 'unitPrice', 'Unit price *', { type: 'number', min: '0', step: 'any', placeholder: '0.00', required: true })}</div>
                    <div className="col-4 col-md-3">{manualField(row, 'cost', 'Cost (total)', { type: 'number', min: '0', step: 'any', placeholder: 'Optional' })}</div>
                    <div className="col-12 col-md-3 d-flex align-items-end">
                      <span className="text-muted-syn" style={{ fontSize: '0.85rem' }} role="status">
                        Revenue:{' '}
                        {row.quantity !== '' && row.unitPrice !== '' && !Number.isNaN(Number(row.quantity) * Number(row.unitPrice))
                          ? formatNumber(Number(row.quantity) * Number(row.unitPrice))
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-ghost-syn"
                onClick={() => setManualRows((rows) => [...rows, blankRow()])}
                disabled={busy === 'manual'}
              >
                <Plus size={15} className="me-1" aria-hidden="true" />Add row
              </button>
              <button type="submit" className="btn btn-syn" disabled={busy === 'manual'}>
                {busy === 'manual'
                  ? 'Saving…'
                  : effectiveManualMode === 'append'
                    ? `Add ${manualRows.length} row${manualRows.length === 1 ? '' : 's'} to selected dataset`
                    : `Create dataset from ${manualRows.length} row${manualRows.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
