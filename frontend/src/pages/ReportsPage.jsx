import { useCallback, useEffect, useState } from 'react';
import {
  Briefcase, Download, FileSpreadsheet, FileText, Package, Printer, ShoppingCart, Sparkles, TrendingUp,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import { EmptyState, Skeleton } from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import {
  downloadCsv, fetchReport, fetchReports, generateReport,
} from '../services/insightsService';
import { downloadXlsx } from '../services/productService';
import { clampRangeLow, cleanRangeText, formatMoney, formatNumber, formatPercent } from '../utils/format';
import WhatsAppShareButton from '../components/WhatsAppShareButton';
import '../styles/inner-pages.css';

const REPORT_TYPES = [
  {
    value: 'executive', label: 'Executive report', icon: Briefcase, accent: '#FF6A2B',
    description: 'Full summary.',
  },
  {
    value: 'sales', label: 'Sales report', icon: ShoppingCart, accent: '#F2B24C',
    description: 'Orders & categories.',
  },
  {
    value: 'revenue', label: 'Revenue report', icon: TrendingUp, accent: '#2DD4BF',
    description: 'Revenue & profit.',
  },
  {
    value: 'products', label: 'Product report', icon: Package, accent: '#8B98B8',
    description: 'By product.',
  },
  {
    value: 'forecast', label: 'Forecast report', icon: TrendingUp, accent: '#F2B24C',
    description: 'Forecast estimates.',
  },
  {
    value: 'ai-insights', label: 'AI insights report', icon: Sparkles, accent: '#5B6472',
    description: 'Alerts & actions.',
  },
];

// Severity / priority badge colours shared by the report view.
const LEVEL_COLORS = {
  critical: '#EF6B6B', high: '#F2B24C', medium: '#8B98B8', low: '#5B6472',
};
const PRIORITY_COLORS = { high: '#F2B24C', medium: '#8B98B8', low: '#5B6472' };

function levelBadgeStyle(level, palette = LEVEL_COLORS) {
  const color = palette[level] || palette.low;
  return { color, background: `${color}1F`, border: `1px solid ${color}73` };
}

const CSV_KINDS = [
  { value: 'records', label: 'Dataset records (CSV)' },
  { value: 'products', label: 'Product performance (CSV)' },
  { value: 'categories', label: 'Category performance (CSV)' },
  { value: 'revenue', label: 'Revenue series (CSV)' },
];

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

function SummaryTable({ title, headers, rows }) {
  if (!rows?.length) return null;
  return (
    <div className="mb-4">
      {title && <h3 className="h6 fw-bold">{title}</h3>}
      <div className="table-responsive">
        <table className="table table-syn align-middle mb-0">
          <thead><tr>{headers.map((header) => <th key={header} style={{ minWidth: /product/i.test(header) ? 180 : 110, whiteSpace: 'nowrap' }}>{header}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex} style={{ minWidth: /product/i.test(headers[cellIndex] || '') ? 180 : 110, whiteSpace: 'nowrap' }}>{cell}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function reportShareText(report) {
  const summary = report.summary || {};
  const overview = summary.overview || {};
  const has = (value) => value !== undefined && value !== null && value !== '';
  const typeLabel = REPORT_TYPES.find((item) => item.value === report.type)?.label || report.type;
  const kpis = [
    has(overview.totalRevenue) ? `Total revenue: ${formatMoney(overview.totalRevenue)}` : null,
    has(overview.totalProfit) ? `Total profit: ${formatMoney(overview.totalProfit)}` : null,
    has(overview.profitMargin) ? `Profit margin: ${formatPercent(overview.profitMargin)}` : null,
    has(overview.totalOrders) ? `Orders: ${formatNumber(overview.totalOrders)}` : null,
    has(overview.totalCustomers) ? `Customers: ${formatNumber(overview.totalCustomers)}` : null,
    has(overview.averageOrderValue)
      ? `Avg order value: ${formatMoney(overview.averageOrderValue)}` : null,
  ].filter(Boolean);
  return [
    'SYNAPSE report',
    report.title,
    typeLabel ? `Type: ${typeLabel}` : null,
    summary.dataset?.fileName ? `Dataset: ${summary.dataset.fileName}` : null,
    report.createdAt ? `Generated: ${new Date(report.createdAt).toLocaleString()}` : null,
    ...kpis,
  ].filter(Boolean).join('\n');
}

function ReportView({ report }) {
  const summary = report.summary || {};
  const overview = summary.overview || {};
  const products = summary.products || summary.topProducts;
  const forecast = summary.forecast;
  const maxProductRevenue = Math.max(
    0,
    ...(products || []).map((product) => Number(product.revenue) || 0),
  );

  return (
    <div className="print-area">
      <div className="syn-label">SYNAPSE report</div>
      <h2 className="h4 fw-bold">{report.title}</h2>
      <p className="text-muted-syn">
        Generated {report.createdAt ? new Date(report.createdAt).toLocaleString() : '—'}
        {report.type ? ` · Type: ${REPORT_TYPES.find((item) => item.value === report.type)?.label || report.type}` : ''}
        {summary.dataset?.fileName ? ` · Dataset: ${summary.dataset.fileName}` : ''}
        {summary.dataset?.rowCount ? ` · ${formatNumber(summary.dataset.rowCount)} rows` : ''}
      </p>
      <div className="glass-divider mb-4" />

      {/* Plain formatted values (no count-up animation) so print/PDF is exact. */}
      <div className="row g-3 mb-4">
        {[
          ['Total revenue', formatMoney(overview.totalRevenue)],
          ['Total profit', formatMoney(overview.totalProfit)],
          ['Profit margin', formatPercent(overview.profitMargin)],
          ['Orders', formatNumber(overview.totalOrders)],
          ['Customers', formatNumber(overview.totalCustomers)],
          ['Avg order value', formatMoney(overview.averageOrderValue)],
        ].map(([label, value]) => (
          <div key={label} className="col-6 col-lg-4">
            <div className="kpi-card kpi-card-premium premium-card card-syn p-3 h-100">
              <div className="syn-label">{label}</div>
              <div className="h3 fw-bold mb-0 mt-1" style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</div>
            </div>
          </div>
        ))}
      </div>

      <SummaryTable
        title="Revenue series"
        headers={['Period', 'Revenue', 'Profit', 'Orders']}
        rows={(summary.revenueSeries?.series || []).map((point) => [
          point.period, formatMoney(point.revenue), formatMoney(point.profit), formatNumber(point.orders),
        ])}
      />

      {(products?.length > 0) && (
        <div className="mb-4">
          <h3 className="h6 fw-bold">Top products by revenue</h3>
          <div className="d-grid gap-2 mb-3">
            {products.slice(0, 5).map((product) => (
              <div key={product.name} className="bar-row">
                <span className="text-break">
                  {product.name}
                </span>
                <div className="progress-track flex-grow-1">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${maxProductRevenue > 0
                        ? Math.max(2, ((Number(product.revenue) || 0) / maxProductRevenue) * 100)
                        : 0}%`,
                      background: '#2DD4BF',
                    }}
                  />
                </div>
                <strong>{formatMoney(product.revenue)}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      <SummaryTable
        title="Products"
        headers={['Product', 'Revenue', 'Profit', 'Margin', 'Units', 'Orders']}
        rows={(products || []).map((product) => [
          product.name, formatMoney(product.revenue), formatMoney(product.profit),
          formatPercent(product.profitMargin), formatNumber(product.quantity), formatNumber(product.orders),
        ])}
      />
      <SummaryTable
        title="Categories"
        headers={['Category', 'Revenue', 'Profit', 'Margin', 'Orders']}
        rows={(summary.categories || []).map((category) => [
          category.name, formatMoney(category.revenue), formatMoney(category.profit),
          formatPercent(category.profitMargin), formatNumber(category.orders),
        ])}
      />

      {forecast && (
        <div className="mb-4">
          <h3 className="h6 fw-bold">Forecast (estimate)</h3>
          {forecast.warning && <p className="text-muted-syn">{forecast.warning}</p>}
          <SummaryTable
            title=""
            headers={['Month', 'Predicted revenue', 'Confidence range']}
            rows={(forecast.forecast || []).map((point) => [
              point.period,
              formatMoney(point.predictedRevenue),
              `${formatMoney(clampRangeLow(point.lowerBound))} – ${formatMoney(point.upperBound)}`,
            ])}
          />
          <p className="text-muted-syn mb-0">
            Model: {forecast.model?.name || '—'}
            {forecast.model?.backtestMapePercent !== null && forecast.model?.backtestMapePercent !== undefined
              ? ` · Backtest MAPE ${forecast.model.backtestMapePercent}%`
              : ''}
          </p>
        </div>
      )}

      {(summary.anomalies?.length > 0) && (
        <div className="mb-4">
          <h3 className="h6 fw-bold">Top anomalies</h3>
          <ul className="list-unstyled d-grid gap-2 mb-0">
            {summary.anomalies.slice(0, 10).map((anomaly, index) => (
              <li key={index} className="d-flex flex-wrap align-items-center gap-2">
                <span
                  className={`severity-badge status-pill ${['critical','high'].includes(anomaly.severity) ? 'bad' : anomaly.severity === 'medium' ? 'warn' : 'ok'} ${anomaly.severity || 'low'} text-capitalize`}
                  style={levelBadgeStyle(anomaly.severity || 'low')}
                >
                  {String(anomaly.severity || 'low').replace(/^./, (c) => c.toUpperCase())}
                </span>
                <span>
                  {String(anomaly.metric || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())} on {anomaly.period}:{' '}
                  <strong>{formatNumber(anomaly.observedValue)}</strong>{' '}
                  <span className="text-muted-syn">
                    (expected {formatNumber(clampRangeLow(anomaly.expectedLow))}–{formatNumber(anomaly.expectedHigh)})
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(summary.recommendations?.length > 0) && (
        <div className="mb-4">
          <h3 className="h6 fw-bold">Recommendations</h3>
          <ol className="text-muted-syn">
            {summary.recommendations.map((item, index) => (
              <li key={index} className="mb-2">
                <span
                  className={`severity-badge status-pill ${item.priority === 'high' ? 'bad' : item.priority === 'medium' ? 'warn' : 'ok'} ${item.priority || 'low'} me-2 text-capitalize`}
                  style={levelBadgeStyle(item.priority || 'low', PRIORITY_COLORS)}
                >
                  {String(item.priority || 'low').replace(/^./, (c) => c.toUpperCase())}
                </span>
                <strong>{item.title}.</strong>{' '}
                {cleanRangeText(item.description)} Action: {item.suggestedAction}
              </li>
            ))}
          </ol>
        </div>
      )}

      {summary.note && <p className="text-muted-syn">{summary.note}</p>}
      {(overview.notes?.length > 0) && (
        <p className="text-muted-syn">Notes: {overview.notes.join(' ')}</p>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const { datasets, selectedDatasetId } = useDatasets();
  const { canEdit } = useAuth();
  const notify = useNotify();
  const [type, setType] = useState('executive');
  const [csvKind, setCsvKind] = useState('records');
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      setReports(await fetchReports());
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load reports.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadReports(); }, [loadReports]);

  async function generate() {
    if (!selectedDatasetId) return;
    setBusy('generate');
    setError('');
    setSuccess('');
    try {
      const report = await generateReport(selectedDatasetId, type);
      setSelectedReport(report);
      setSuccess('Report generated from your dataset.');
      notify('Report generated from your dataset.');
      loadReports();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not generate the report.'));
    } finally {
      setBusy('');
    }
  }

  async function openReport(id) {
    setError('');
    setBusy('open');
    try {
      setSelectedReport(await fetchReport(id));
    } catch (err) {
      setError(getErrorMessage(err, 'Could not open this report.'));
    } finally {
      setBusy('');
    }
  }

  async function downloadExcel() {
    if (!selectedDatasetId) return;
    setBusy('xlsx');
    setError('');
    setSuccess('');
    try {
      // Contract: GET /reports/export/xlsx?datasetId=&kind=records (blob).
      const fileName = await downloadXlsx(selectedDatasetId, 'records');
      setSuccess(`Downloaded ${fileName}.`);
      notify(`Downloaded ${fileName}.`);
    } catch (err) {
      const message = getErrorMessage(err, 'Excel export failed.');
      setError(message);
      notify(message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function download() {
    if (!selectedDatasetId) return;
    setBusy('csv');
    setError('');
    setSuccess('');
    try {
      const fileName = await downloadCsv(selectedDatasetId, csvKind);
      setSuccess(`Downloaded ${fileName}.`);
      notify(`Downloaded ${fileName}.`);
    } catch (err) {
      setError(getErrorMessage(err, 'CSV export failed.'));
    } finally {
      setBusy('');
    }
  }

  return (
    <AppShell
      title="Reports"
    >
      <div className="page-enter syn-inner syn-page-reports">
        <DatasetPicker />
        <NoDatasetEmptyState />
        {error && <div className="alert-syn-error mb-4 no-print d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => loadReports()}>Retry</button></div>}
        {success && <div className="alert-syn-success mb-4 no-print" role="status">{success}</div>}

        {datasets.length > 0 && (
          <div className="row g-4">
            <div className="col-lg-4 no-print">
              {!canEdit && (
                <div className="alert-syn-info mb-4" role="note">
                  Viewer role is read-only — you can open existing reports, but
                  generating and exporting needs an Analyst or Admin account.
                </div>
              )}
              {canEdit && (
                <div className="card-syn premium-card p-3 mb-4">
                  <div className="syn-label mb-1">Report builder</div>
                  <h2 className="h5 fw-bold mb-3">Report type</h2>
                  <div className="row g-2 mb-3" role="group" aria-label="Choose a report type">
                    {REPORT_TYPES.map((item) => {
                      const Icon = item.icon;
                      const active = type === item.value;
                      return (
                        <div key={item.value} className="col-6">
                          <button
                            type="button"
                            className={`report-type-card w-100 h-100 text-start ${active ? 'active' : ''}`}
                            style={active ? { borderColor: item.accent } : undefined}
                            aria-pressed={active}
                            onClick={() => setType(item.value)}
                          >
                            <span
                              className="icon-chip mb-2"
                              style={{ width: 36, height: 36, color: item.accent }}
                            >
                              <Icon size={18} />
                            </span>
                            <span className="d-block fw-semibold">{item.label}</span>
                            <small className="text-muted-syn d-block mt-1">{cleanRangeText(item.description)}</small>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="btn btn-syn w-100"
                    onClick={generate}
                    disabled={busy === 'generate'}
                  >
                    {busy === 'generate'
                      ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                      : <FileText size={16} className="me-2" />}
                    Generate report
                  </button>

                  <div className="glass-divider my-3" />
                  <label className="form-label" htmlFor="csv-kind">CSV export</label>
                  <select
                    id="csv-kind"
                    className="form-select form-control-syn mb-3"
                    value={csvKind}
                    onChange={(event) => setCsvKind(event.target.value)}
                  >
                    {CSV_KINDS.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-ghost-syn w-100"
                    onClick={download}
                    disabled={busy === 'csv'}
                  >
                    {busy === 'csv'
                      ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                      : <Download size={16} className="me-2" />}
                    Download CSV
                  </button>

                  <div className="glass-divider my-3" />
                  <div className="form-label">Excel export</div>
                  <button
                    type="button"
                    className="btn btn-ghost-syn w-100"
                    onClick={downloadExcel}
                    disabled={busy === 'xlsx'}
                  >
                    {busy === 'xlsx'
                      ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                      : <FileSpreadsheet size={16} className="me-2" />}
                    Download Excel
                  </button>
                </div>
              
              )}
                <div className="card-syn premium-card p-3">
                  <h2 className="h5 fw-bold mb-3">Report history</h2>
                  {loading && (
                    <div className="d-grid gap-2" aria-label="Loading report history">
                      <Skeleton height={54} />
                      <Skeleton height={54} />
                      <Skeleton height={54} />
                    </div>
                  )}
                  {!loading && reports.length === 0 && (
                    <p className="text-muted-syn mb-0">
                      No reports yet.
                    </p>
                  )}
                  <div className="d-grid gap-2">
                    {reports.map((report) => (
                      <button
                        key={report.id}
                        type="button"
                        className={`history-item ${selectedReport?.id === report.id ? 'active' : ''}`}
                        aria-current={selectedReport?.id === report.id ? 'true' : undefined}
                        onClick={() => openReport(report.id)}
                      >
                        <span className="d-block fw-semibold text-break">{report.title}</span>
                        <small className="text-muted-syn">
                          {REPORT_TYPES.find((item) => item.value === report.type)?.label || report.type}
                          {report.createdAt
                            ? ` · ${new Date(report.createdAt).toLocaleString()}`
                            : ''}
                        </small>
                      </button>
                    ))}
                  </div>
                </div>
              
            </div>

            <div className="col-lg-8">
                <div className="card-syn premium-card p-3 p-md-4">
                  {busy === 'open' || busy === 'generate' ? (
                    <div className="d-grid gap-3" aria-label="Loading report">
                      <Skeleton height={34} />
                      <Skeleton height={110} />
                      <Skeleton height={220} />
                    </div>
                  ) : selectedReport ? (
                    <>
                      <div className="d-flex justify-content-end gap-2 mb-3 no-print">
                        <WhatsAppShareButton
                          className="btn btn-ghost-syn syn-wa-subtle d-inline-flex align-items-center gap-2"
                          text={reportShareText(selectedReport)}
                        />
                        {canEdit && (
                          <button
                            type="button"
                            className="btn btn-ghost-syn"
                            onClick={() => window.print()}
                          >
                            <Printer size={16} className="me-2" />Print / PDF
                          </button>
                        )}
                      </div>
                      <ReportView report={selectedReport} />
                    </>
                  ) : (
                    <EmptyState
                      icon={FileText}
                      title="No report open"
                      message={canEdit ? 'Generate or open a report.' : 'Open a report from the history.'}
                    />
                  )}
                </div>
              
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
