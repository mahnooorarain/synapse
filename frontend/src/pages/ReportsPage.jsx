import { useCallback, useEffect, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import AppShell from '../components/AppShell';
import { DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import {
  downloadCsv, fetchReport, fetchReports, generateReport,
} from '../services/insightsService';
import { formatMoney, formatNumber, formatPercent } from '../utils/format';

const REPORT_TYPES = [
  { value: 'executive', label: 'Executive report' },
  { value: 'sales', label: 'Sales report' },
  { value: 'revenue', label: 'Revenue report' },
  { value: 'products', label: 'Product report' },
  { value: 'forecast', label: 'Forecast report' },
  { value: 'ai-insights', label: 'AI insights report' },
];

const CSV_KINDS = [
  { value: 'records', label: 'Dataset records (CSV)' },
  { value: 'products', label: 'Product performance (CSV)' },
  { value: 'categories', label: 'Category performance (CSV)' },
  { value: 'revenue', label: 'Revenue series (CSV)' },
];

function SummaryTable({ title, headers, rows }) {
  if (!rows?.length) return null;
  return (
    <div className="mb-4">
      <h3 className="h6 fw-bold">{title}</h3>
      <div className="table-responsive">
        <table className="table table-syn align-middle mb-0">
          <thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ReportView({ report }) {
  const summary = report.summary || {};
  const overview = summary.overview || {};
  const products = summary.products || summary.topProducts;
  const forecast = summary.forecast;

  return (
    <div className="print-area">
      <h2 className="h4 fw-bold">{report.title}</h2>
      <p className="text-muted-syn">
        Generated {new Date(report.createdAt).toLocaleString()}
        {summary.dataset?.fileName ? ` · Dataset: ${summary.dataset.fileName}` : ''}
        {summary.dataset?.rowCount ? ` · ${formatNumber(summary.dataset.rowCount)} rows` : ''}
      </p>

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
            <div className="card-syn p-3 h-100">
              <div className="text-muted-syn" style={{ fontSize: '0.85rem' }}>{label}</div>
              <div className="h5 fw-bold mb-0 mt-1">{value}</div>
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
          <h3 className="h6 fw-bold">Forecast (estimate, not actual results)</h3>
          {forecast.warning && <p className="text-muted-syn">{forecast.warning}</p>}
          <SummaryTable
            title=""
            headers={['Month', 'Predicted revenue', 'Confidence range']}
            rows={(forecast.forecast || []).map((point) => [
              point.period,
              formatMoney(point.predictedRevenue),
              `${formatMoney(point.lowerBound)} – ${formatMoney(point.upperBound)}`,
            ])}
          />
          <p className="text-muted-syn mb-0">
            Model: {forecast.model?.name}
            {forecast.model?.backtestMapePercent !== null && forecast.model?.backtestMapePercent !== undefined
              ? ` · Backtest MAPE ${forecast.model.backtestMapePercent}%`
              : ''}
          </p>
        </div>
      )}

      {(summary.anomalies?.length > 0) && (
        <div className="mb-4">
          <h3 className="h6 fw-bold">Top anomalies</h3>
          <ul className="text-muted-syn">
            {summary.anomalies.slice(0, 10).map((anomaly, index) => (
              <li key={index}>
                [{anomaly.severity}] {String(anomaly.metric).replace(/_/g, ' ')} on {anomaly.period}:{' '}
                {formatNumber(anomaly.observedValue)} (expected {formatNumber(anomaly.expectedLow)}–
                {formatNumber(anomaly.expectedHigh)})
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
                <strong className="text-white">[{item.priority}] {item.title}.</strong>{' '}
                {item.description} Action: {item.suggestedAction}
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
      loadReports();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not generate the report.'));
    } finally {
      setBusy('');
    }
  }

  async function openReport(id) {
    setError('');
    try {
      setSelectedReport(await fetchReport(id));
    } catch (err) {
      setError(getErrorMessage(err, 'Could not open this report.'));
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
    } catch (err) {
      setError(getErrorMessage(err, 'CSV export failed.'));
    } finally {
      setBusy('');
    }
  }

  return (
    <AppShell
      title="Reports & Exports"
      subtitle="Generate reports from real analytics, download CSV exports, or print / save a report as PDF."
    >
      <DatasetPicker />
      <NoDatasetEmptyState />
      {error && <div className="alert-syn-error mb-4 no-print" role="alert">{error}</div>}
      {success && <div className="alert-syn-success mb-4 no-print" role="status">{success}</div>}

      {datasets.length > 0 && (
        <div className="row g-4">
          <div className="col-lg-4 no-print">
            <div className="card-syn p-3 mb-4">
              <h2 className="h5 fw-bold">Generate report</h2>
              <label className="form-label" htmlFor="report-type">Report type</label>
              <select
                id="report-type"
                className="form-select form-control-syn mb-3"
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                {REPORT_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
              <button type="button" className="btn btn-syn w-100" onClick={generate} disabled={busy === 'generate'}>
                {busy === 'generate'
                  ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                  : <FileText size={16} className="me-2" />}
                Generate report
              </button>

              <hr style={{ borderColor: 'rgba(129,140,248,0.2)' }} />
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
              <button type="button" className="btn btn-ghost-syn w-100" onClick={download} disabled={busy === 'csv'}>
                <Download size={16} className="me-2" />Download CSV
              </button>
            </div>

            <div className="card-syn p-3">
              <h2 className="h5 fw-bold">Report history</h2>
              {loading && <p className="text-muted-syn mb-0">Loading…</p>}
              {!loading && reports.length === 0 && (
                <p className="text-muted-syn mb-0">No reports generated yet.</p>
              )}
              <div className="d-grid gap-2">
                {reports.map((report) => (
                  <button
                    key={report.id}
                    type="button"
                    className={`btn text-start ${selectedReport?.id === report.id ? 'btn-syn' : 'btn-ghost-syn'}`}
                    onClick={() => openReport(report.id)}
                  >
                    <span className="d-block text-truncate">{report.title}</span>
                    <small className="opacity-75">
                      {report.type} · {new Date(report.createdAt).toLocaleString()}
                    </small>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card-syn p-3 p-md-4">
              {selectedReport ? (
                <>
                  <div className="d-flex justify-content-end mb-3 no-print">
                    <button type="button" className="btn btn-ghost-syn" onClick={() => window.print()}>
                      <Printer size={16} className="me-2" />Print / Save as PDF
                    </button>
                  </div>
                  <ReportView report={selectedReport} />
                </>
              ) : (
                <div className="text-center py-5">
                  <span className="icon-chip mb-3" style={{ width: 56, height: 56 }}>
                    <FileText size={28} />
                  </span>
                  <p className="text-muted-syn mb-0">
                    Generate a report or open one from history to view, print, or save it as PDF.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
