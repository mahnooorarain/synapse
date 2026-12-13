import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area, CartesianGrid, ComposedChart, Legend, Line,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Info, RefreshCw, TriangleAlert } from 'lucide-react';
import AppShell from '../components/AppShell';
import { chartTooltipStyle, DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import { fetchLatestForecast, generateForecast } from '../services/insightsService';
import { formatMoney } from '../utils/format';

export default function ForecastPage() {
  const { datasets, selectedDatasetId } = useDatasets();
  const [horizon, setHorizon] = useState(3);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadLatest = useCallback(async () => {
    if (!selectedDatasetId) return;
    setError('');
    try {
      const data = await fetchLatestForecast(selectedDatasetId);
      setResult(data && data.id ? data : null);
      if (data?.horizonMonths) setHorizon(data.horizonMonths);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load the latest forecast.'));
    }
  }, [selectedDatasetId]);

  useEffect(() => { loadLatest(); }, [loadLatest]);

  async function generate() {
    if (!selectedDatasetId) return;
    setLoading(true);
    setError('');
    try {
      setResult(await generateForecast(selectedDatasetId, horizon));
    } catch (err) {
      setError(getErrorMessage(err, 'Could not generate a forecast.'));
    } finally {
      setLoading(false);
    }
  }

  const chartData = useMemo(() => {
    if (!result) return [];
    const historical = result.historical || [];
    const forecast = result.forecast || [];
    const bridge = historical.length && forecast.length
      ? [{ period: historical[historical.length - 1].period, forecast: historical[historical.length - 1].revenue, band: [historical[historical.length - 1].revenue, historical[historical.length - 1].revenue] }]
      : [];
    return [
      ...historical.map((point) => ({ period: point.period, actual: point.revenue })),
      ...bridge,
      ...forecast.map((point) => ({
        period: point.period,
        forecast: point.predictedRevenue,
        band: [point.lowerBound, point.upperBound],
      })),
    ];
  }, [result]);

  return (
    <AppShell
      title="Predictive Analytics"
      subtitle="Monthly revenue forecast from your real history. Forecast values are statistical estimates — clearly separated from actual results."
    >
      <DatasetPicker />
      <NoDatasetEmptyState />
      {error && <div className="alert-syn-error mb-4" role="alert">{error}</div>}

      {datasets.length > 0 && (
        <>
          <div className="card-syn p-3 mb-4 no-print">
            <div className="row g-3 align-items-end">
              <div className="col-md-4">
                <label className="form-label" htmlFor="horizon-select">Forecast horizon</label>
                <select
                  id="horizon-select"
                  className="form-select form-control-syn"
                  value={horizon}
                  onChange={(event) => setHorizon(Number(event.target.value))}
                >
                  {[1, 2, 3, 6, 12].map((months) => (
                    <option key={months} value={months}>
                      Next {months} month{months > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-4">
                <button type="button" className="btn btn-syn" onClick={generate} disabled={loading}>
                  {loading
                    ? <span className="spinner-border spinner-border-sm me-2" role="status" />
                    : <RefreshCw size={16} className="me-2" />}
                  {result ? 'Regenerate forecast' : 'Generate forecast'}
                </button>
              </div>
            </div>
          </div>

          {!result && !loading && (
            <div className="card-syn empty-state">
              <h2 className="h4 fw-bold">No forecast yet</h2>
              <p className="text-muted-syn">
                Choose a horizon and generate a forecast from this dataset&apos;s monthly revenue.
              </p>
            </div>
          )}

          {result?.warning && (
            <div className="alert-syn-error mb-4 d-flex gap-2" role="alert">
              <TriangleAlert size={19} className="flex-shrink-0" />
              <span>{result.warning}</span>
            </div>
          )}

          {result && (
            <>
              <div className="card-syn p-3 p-md-4 mb-4">
                <h2 className="h5 fw-bold">Historical vs forecast revenue</h2>
                <p className="text-muted-syn">
                  Solid line = actual monthly revenue. Dashed line = forecast estimate.
                  Shaded area = confidence range.
                </p>
                <div style={{ height: 360 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData}>
                      <CartesianGrid stroke="rgba(129,140,248,0.15)" />
                      <XAxis dataKey="period" tick={{ fill: '#9aa6c7', fontSize: 12 }} />
                      <YAxis tick={{ fill: '#9aa6c7', fontSize: 12 }} tickFormatter={(value) => `$${Math.round(value / 1000)}k`} />
                      <Tooltip
                        contentStyle={chartTooltipStyle}
                        formatter={(value, name) => [
                          Array.isArray(value)
                            ? `${formatMoney(value[0])} – ${formatMoney(value[1])}`
                            : formatMoney(value),
                          name,
                        ]}
                      />
                      <Legend />
                      <Area dataKey="band" name="Confidence range" stroke="none" fill="#38bdf8" fillOpacity={0.18} />
                      <Line type="monotone" dataKey="actual" name="Actual revenue" stroke="#a855f7" strokeWidth={3} dot={{ r: 3 }} connectNulls />
                      <Line type="monotone" dataKey="forecast" name="Forecast (estimate)" stroke="#38bdf8" strokeWidth={3} strokeDasharray="7 5" dot={{ r: 3 }} connectNulls />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="row g-4">
                <div className="col-lg-7">
                  <div className="card-syn p-3 p-md-4 h-100">
                    <h2 className="h5 fw-bold">Forecast values</h2>
                    {result.forecast?.length ? (
                      <div className="table-responsive">
                        <table className="table table-syn align-middle mb-0">
                          <thead>
                            <tr><th>Month</th><th>Predicted revenue</th><th>Confidence range</th></tr>
                          </thead>
                          <tbody>
                            {result.forecast.map((point) => (
                              <tr key={point.period}>
                                <td>{point.period}</td>
                                <td className="fw-semibold">{formatMoney(point.predictedRevenue)}</td>
                                <td>{formatMoney(point.lowerBound)} – {formatMoney(point.upperBound)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-muted-syn mb-0">
                        No forecast values — see the insufficient-data warning above.
                      </p>
                    )}
                  </div>
                </div>
                <div className="col-lg-5">
                  <div className="card-syn p-3 p-md-4 h-100">
                    <h2 className="h5 fw-bold d-flex align-items-center gap-2">
                      <Info size={18} /> Model information
                    </h2>
                    <ul className="text-muted-syn mb-0 ps-3">
                      <li><strong className="text-white">Model:</strong> {result.model?.name}</li>
                      <li><strong className="text-white">Methods:</strong> {(result.model?.methods || []).join('; ')}</li>
                      <li><strong className="text-white">Historical months:</strong> {result.model?.historicalMonths}</li>
                      <li>
                        <strong className="text-white">Backtest MAPE:</strong>{' '}
                        {result.model?.backtestMapePercent !== null && result.model?.backtestMapePercent !== undefined
                          ? `${result.model.backtestMapePercent}%`
                          : 'unavailable'}
                      </li>
                      <li>{result.model?.backtestNote}</li>
                      <li>
                        Generated {result.createdAt ? new Date(result.createdAt).toLocaleString() : ''}.
                        Forecasts are estimates based on past patterns, not guarantees.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </AppShell>
  );
}
