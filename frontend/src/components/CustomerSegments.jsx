import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Users } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Skeleton } from './ui';
import { getErrorMessage } from '../services/api';
import { fetchCustomerSegments } from '../services/productService';
import { formatMoney, formatNumber } from '../utils/format';
import '../styles/inner-pages.css';

/**
 * Customer segments (Phase B) — rule-based RFM segmentation from
 * GET /analytics/customers/segments?datasetId=.
 *
 * Contract: { method, segments: [{ name, count, revenue, avgSpend, ... }], ... }
 * with an honest empty result when the dataset has no customer column or no
 * identifiable customers. This is deterministic rule-based scoring
 * (Recency / Frequency / Monetary), not machine learning, and is labelled
 * as such. Optional per-segment fields (description, avgOrders,
 * avgRecencyDays) are shown only when the backend actually returns them.
 */

// Locked chart palette: ember, teal, slate, amber, grey.
const SEGMENT_COLORS = ['#FF6A2B', '#2DD4BF', '#8B98B8', '#F2B24C', '#5B6472'];

function numberOrNull(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  return Number(value);
}

/** Normalise one segment, tolerating equivalent field names from the API. */
function normalizeSegment(raw, index) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    key: `${raw.name || raw.segment || 'segment'}-${index}`,
    name: raw.name || raw.segment || raw.label || `Segment ${index + 1}`,
    count: numberOrNull(raw.count ?? raw.customerCount ?? raw.customers),
    revenue: numberOrNull(raw.revenue ?? raw.totalRevenue),
    avgSpend: numberOrNull(raw.avgSpend ?? raw.averageSpend ?? raw.avgRevenue),
    avgOrders: numberOrNull(raw.avgOrders ?? raw.averageOrders ?? raw.frequency),
    avgRecencyDays: numberOrNull(
      raw.avgRecencyDays ?? raw.averageRecencyDays ?? raw.recencyDays,
    ),
  };
}

export default function CustomerSegments({ datasetId, fmtMoney = formatMoney }) {
  const [status, setStatus] = useState('idle'); // idle | loading | ready | error
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!datasetId) {
      setStatus('idle');
      setPayload(null);
      return;
    }
    setStatus((current) => (current === 'ready' ? current : 'loading'));
    setError('');
    try {
      const data = await fetchCustomerSegments(datasetId);
      setPayload(data);
      setStatus('ready');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load customer segments.'));
      setStatus('error');
    }
  }, [datasetId]);

  useEffect(() => { load(); }, [load]);

  if (!datasetId) return null;

  const segments = (Array.isArray(payload?.segments) ? payload.segments : [])
    .map(normalizeSegment)
    .filter(Boolean);
  const totalCustomers = numberOrNull(payload?.totalCustomers)
    ?? (segments.some((s) => s.count !== null)
      ? segments.reduce((sum, s) => sum + (s.count || 0), 0)
      : null);
  const maxRevenue = Math.max(0, ...segments.map((s) => Math.abs(s.revenue || 0)));
  const donutByCount = segments.some((seg) => seg.count !== null && seg.count > 0);
  const donutData = segments
    .map((seg) => ({ name: seg.name, value: donutByCount ? (seg.count || 0) : Math.abs(seg.revenue || 0) }))
    .filter((row) => row.value > 0);
  const donutTotal = donutData.reduce((sum, row) => sum + row.value, 0);
  // The backend method string is a full explanation sentence; show only the
  // short label on screen and keep the explanation in the chip tooltip.
  const methodDetail = typeof payload?.method === 'string' && payload.method.trim()
    ? payload.method
    : 'Rule-based recency / frequency / monetary scoring';
  const methodLabel = 'Rule-based RFM';

  return (
    <section className="card-syn segments-card p-3" style={{ marginBottom: 16 }} aria-label="Customer segments">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
        <h2 className="h5 fw-bold mb-0 d-flex align-items-center gap-2">
          <Users size={18} aria-hidden="true" style={{ color: '#8B98B8' }} />
          Customer segments
        </h2>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <span className="chip" title={methodDetail}>
            {methodLabel}
          </span>
          {totalCustomers !== null && totalCustomers > 0 && (
            <span className="chip" style={{ fontVariantNumeric: 'tabular-nums' }}>{formatNumber(totalCustomers)} customers</span>
          )}
          <button
            type="button"
            className="btn btn-ghost-syn btn-sm"
            onClick={load}
            disabled={status === 'loading'}
          >
            <RefreshCw size={14} className="me-1" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {status === 'loading' && (
        <div className="row g-2" aria-label="Loading customer segments">
          {[0, 1, 2].map((i) => (
            <div className="col-md-4" key={i}>
              <Skeleton className="skeleton" style={{ height: 220, borderRadius: 8 }} />
            </div>
          ))}
        </div>
      )}

      {status === 'error' && (
        <div className="alert-syn-error d-flex align-items-center flex-wrap gap-2" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={load}>
            Retry
          </button>
        </div>
      )}

      {status === 'ready' && segments.length === 0 && (
        <div className="segments-empty" role="status">
          <p className="text-muted-syn mb-0">
            {'No customer segments for this dataset.'}
          </p>
        </div>
      )}

      {status === 'ready' && segments.length > 0 && (
        <div className="row g-2">
          {donutData.length > 0 && (
            <div className="col-lg-4">
              <div className="position-relative h-100 d-flex flex-column justify-content-center">
                <div className="position-relative">
                  <ResponsiveContainer width="100%" height={180}>
                    <PieChart>
                      <Tooltip
                        contentStyle={{
                          background: '#181C25', border: '1px solid #232936',
                          borderRadius: 8, color: '#ECEEF2',
                        }}
                        formatter={(value, name) => [
                          donutByCount ? `${formatNumber(value)} customers` : fmtMoney(value), name,
                        ]} />
                      <Pie data={donutData} dataKey="value" nameKey="name"
                        innerRadius="62%" outerRadius="88%" paddingAngle={2}
                        stroke="#0A0C10" strokeWidth={2}
                        isAnimationActive={false}>
                        {donutData.map((row, index) => (
                          <Cell key={row.name}
                            fill={SEGMENT_COLORS[segments.findIndex((seg) => seg.name === row.name) % SEGMENT_COLORS.length]} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="position-absolute top-50 start-50 translate-middle text-center" aria-hidden="true">
                    <div className="fw-bold" style={{ fontSize: '1.15rem', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
                      {donutByCount ? formatNumber(donutTotal) : fmtMoney(donutTotal)}
                    </div>
                    <div className="text-muted-syn" style={{ fontSize: '0.7rem', }}>
                      {donutByCount ? 'Customers' : 'Revenue'}
                    </div>
                  </div>
                </div>
                <div className="d-flex flex-column gap-1 mt-1">
                  {segments.map((segment, index) => {
                    const share = totalCustomers > 0 && segment.count !== null
                      ? (segment.count / totalCustomers) * 100 : null;
                    return (
                      <div key={segment.key} className="segment-legend-row d-flex align-items-center gap-2"
                        style={{ fontSize: '0.86rem', fontVariantNumeric: 'tabular-nums' }}>
                        <span aria-hidden="true" style={{
                          width: 9, height: 9, borderRadius: '50%', flexShrink: 0,
                          background: SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                        }} />
                        <span className="flex-grow-1" style={{ overflowWrap: 'anywhere' }}>{segment.name}</span>
                        <span className="fw-semibold">
                          {segment.count !== null ? formatNumber(segment.count) : '—'}
                        </span>
                        <span className="status-pill ok">
                          {share !== null ? `${share.toFixed(1)}%` : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          <div className={donutData.length > 0 ? 'col-lg-8' : 'col-12'}>
          <div className="row g-2">
            {segments.map((segment, index) => {
              const color = SEGMENT_COLORS[index % SEGMENT_COLORS.length];
              const share = totalCustomers > 0 && segment.count !== null
                ? (segment.count / totalCustomers) * 100
                : null;
              const barWidth = maxRevenue > 0 && segment.revenue !== null
                ? (Math.abs(segment.revenue) / maxRevenue) * 100
                : 0;
              return (
                <div className="col-md-6" key={segment.key}>
                  <div className="segment-card h-100" style={{ border: '1px solid #232936', borderRadius: 8, background: '#181C25', padding: '0.65rem 0.75rem', fontVariantNumeric: 'tabular-nums' }}>
                    <div className="d-flex justify-content-between align-items-baseline gap-2 flex-wrap">
                      <span className="fw-bold">
                        <span
                          aria-hidden="true"
                          style={{
                            display: 'inline-block', width: 9, height: 9, borderRadius: '50%',
                            background: color, marginRight: 7,
                          }}
                        />
                        {segment.name}
                      </span>
                      <span className="fw-bold">
                        {segment.count !== null ? formatNumber(segment.count) : '—'}
                        <span className="text-muted-syn fw-normal" style={{ fontSize: '0.82rem' }}>
                          {' '}customers
                          {share !== null ? ` · ${share.toFixed(1)}%` : ''}
                        </span>
                      </span>
                    </div>

                    <div
                      className="progress-track mt-1"
                      role="progressbar"
                      aria-valuenow={Math.round(barWidth)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${segment.name} revenue relative to the highest-revenue segment`}
                    >
                      <div
                        className="progress-fill"
                        style={{ width: `${barWidth}%`, background: color }}
                      />
                    </div>

                    <div className="d-flex flex-wrap gap-2 mt-1" style={{ fontSize: '0.82rem', fontVariantNumeric: 'tabular-nums' }}>
                      <span>
                        <span className="text-muted-syn">Revenue </span>
                        <strong>{segment.revenue !== null ? fmtMoney(segment.revenue) : '—'}</strong>
                      </span>
                      <span>
                        <span className="text-muted-syn">Avg spend </span>
                        <strong>{segment.avgSpend !== null ? fmtMoney(segment.avgSpend) : '—'}</strong>
                      </span>
                      {segment.avgOrders !== null && (
                        <span>
                          <span className="text-muted-syn">Avg orders </span>
                          <strong>{segment.avgOrders.toFixed(1)}</strong>
                        </span>
                      )}
                      {segment.avgRecencyDays !== null && (
                        <span>
                          <span className="text-muted-syn">Last order ~</span>
                          <strong>{Math.round(segment.avgRecencyDays)}d ago</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          </div>
        </div>
      )}
    </section>
  );
}
