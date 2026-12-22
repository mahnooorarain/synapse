import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, CheckCircle2, RefreshCw, Settings2, TriangleAlert, UploadCloud } from 'lucide-react';
import { useDatasets } from '../context/DatasetContext';
import { fetchAnomalies } from '../services/insightsService';
import { fetchOverview } from '../services/dataService';
import {
  AlertRulesSettings, TriggeredAlerts, evaluateAlertRules, loadAlertRules,
} from './AlertRules';
import { getErrorMessage } from '../services/api';
import { clampRangeLow, cleanRangeText, formatNumber } from '../utils/format';
import WhatsAppShareButton from './WhatsAppShareButton';

const SEVERITY_COLORS = {
  critical: '#EF6B6B',
  high: '#F2B24C',
  medium: '#8B98B8',
  low: '#9AA3B2',
};

// Re-opening the popover inside this window reuses the last real response
// instead of hitting the API again.
const REFRESH_AFTER_MS = 30000;
const MAX_SHOWN = 5;

function prettyMetric(metric) {
  return String(metric || 'Metric')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/**
 * Topbar notification center backed by the real anomalies + overview APIs
 * for the currently selected dataset. Smart alert rules (user thresholds in
 * localStorage, see AlertRules.jsx) are evaluated against that real data:
 * revenue drop vs previous period and minimum anomaly severity. Fetches on
 * mount / dataset change, and again when the popover is opened if the last
 * response is stale. No dataset, loading, error and empty states are all
 * shown honestly. The bell badge counts triggered smart alerts.
 */
export default function NotificationCenter() {
  const navigate = useNavigate();
  const { selectedDataset, selectedDatasetId, datasets, loading: datasetsLoading } = useDatasets();

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('idle'); // idle | loading | ready | error
  const [anomalies, setAnomalies] = useState([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [anomalyError, setAnomalyError] = useState('');
  const [overview, setOverview] = useState(null);
  const [rules, setRules] = useState(loadAlertRules);
  const [showRules, setShowRules] = useState(false);

  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const requestRef = useRef(0);
  const lastFetchRef = useRef({ datasetId: null, at: 0 });

  const load = useCallback(async (datasetId) => {
    if (!datasetId) {
      setStatus('idle');
      setAnomalies([]);
      setTotal(0);
      setError('');
      setAnomalyError('');
      setOverview(null);
      return;
    }
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setStatus((current) => (current === 'ready' ? current : 'loading'));
    // Anomalies feed the list + severity rule; overview feeds the
    // revenue-drop rule (revenueGrowthPercent vs previous period).
    const [anomalyResult, overviewResult] = await Promise.allSettled([
      fetchAnomalies(datasetId),
      fetchOverview(datasetId),
    ]);
    if (requestRef.current !== requestId) return; // superseded by a newer fetch
    if (anomalyResult.status === 'fulfilled') {
      const data = anomalyResult.value;
      const list = Array.isArray(data?.anomalies) ? data.anomalies : [];
      setAnomalies(list);
      setTotal(typeof data?.total === 'number' ? data.total : list.length);
      setAnomalyError('');
    } else {
      setAnomalies([]);
      setTotal(0);
      setAnomalyError(getErrorMessage(anomalyResult.reason, 'Could not load anomaly alerts.'));
    }
    setOverview(overviewResult.status === 'fulfilled' ? overviewResult.value : null);
    if (anomalyResult.status === 'rejected' && overviewResult.status === 'rejected') {
      setError(getErrorMessage(anomalyResult.reason, 'Could not load alerts.'));
      setStatus('error');
      return;
    }
    setError('');
    setStatus('ready');
    lastFetchRef.current = { datasetId, at: Date.now() };
  }, []);

  // Fetch on mount and whenever the selected dataset changes.
  useEffect(() => {
    load(selectedDatasetId);
  }, [load, selectedDatasetId]);

  // Close on outside click / Escape, returning focus to the bell.
  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function toggleOpen() {
    const next = !open;
    setOpen(next);
    if (!next || !selectedDatasetId) return;
    const last = lastFetchRef.current;
    const stale = last.datasetId !== selectedDatasetId || Date.now() - last.at > REFRESH_AFTER_MS;
    if (stale || status === 'error') load(selectedDatasetId);
  }

  function goToAnomalies() {
    setOpen(false);
    navigate('/anomalies');
  }

  const hasDataset = Boolean(selectedDatasetId);
  const shown = anomalies.slice(0, MAX_SHOWN);

  // Smart alerts: user threshold rules evaluated against the real overview
  // and anomalies just loaded. Re-evaluates instantly when rules change.
  const evaluation = useMemo(() => {
    if (status !== 'ready' || !hasDataset) return { alerts: [], notes: [] };
    return evaluateAlertRules({
      rules,
      overview,
      anomalies: anomalyError ? null : anomalies,
      anomalyTotal: total,
    });
  }, [status, hasDataset, rules, overview, anomalies, anomalyError, total]);
  const badgeCount = evaluation.alerts.length;
  const topAnomaly = shown[0];
  const topAnomalyText = topAnomaly ? [
    'SYNAPSE anomaly alert',
    selectedDataset?.originalFileName ? `Dataset: ${selectedDataset.originalFileName}` : null,
    `Metric: ${prettyMetric(topAnomaly.metric)}`,
    topAnomaly.severity ? `Severity: ${String(topAnomaly.severity).toLowerCase()}` : null,
    topAnomaly.period ? `Period: ${topAnomaly.period}` : null,
    topAnomaly.observedValue !== undefined && topAnomaly.observedValue !== null
      ? `Observed: ${formatNumber(topAnomaly.observedValue)}` : null,
    topAnomaly.expectedLow !== undefined && topAnomaly.expectedLow !== null
      && topAnomaly.expectedHigh !== undefined && topAnomaly.expectedHigh !== null
      ? `Expected: ${formatNumber(clampRangeLow(topAnomaly.expectedLow))} to ${formatNumber(topAnomaly.expectedHigh)}`
      : null,
  ].filter(Boolean).join('\n') : '';

  return (
    <div className="notif-center syn-notif position-relative" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-ghost-syn position-relative"
        onClick={toggleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          badgeCount > 0
            ? `Notifications: ${badgeCount} smart ${badgeCount === 1 ? 'alert' : 'alerts'} triggered for the selected dataset`
            : 'Notifications'
        }
        title="Alerts"
        style={{ color: '#ECEEF2' }}
      >
        <Bell size={18} aria-hidden="true" />
        {badgeCount > 0 && (
          <span className="notif-badge" aria-hidden="true">
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-popover premium-card insights-panel" role="dialog" aria-label="Smart alerts and anomaly notifications">
          <div className="notif-head">
            <div className="min-w-0">
              <p className="notif-title">Alerts</p>
              <div
                className="text-truncate"
                style={{ fontSize: '0.82rem', color: '#9AA3B2', marginTop: 2 }}
                title={selectedDataset?.originalFileName || undefined}
              >
                {hasDataset
                  ? selectedDataset?.originalFileName || 'Selected dataset'
                  : 'No dataset selected'}
              </div>
            </div>
            {status === 'ready' && hasDataset && (
              <span
                className="flex-shrink-0"
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: total > 0 ? '#F2B24C' : '#3DD6A5',
                  border: `1px solid ${total > 0 ? 'rgba(242, 178, 76, 0.45)' : 'rgba(139, 152, 184, 0.45)'}`,
                  borderRadius: 999,
                  padding: '0.18rem 0.55rem',
                }}
              >
                {total} found
              </span>
            )}
          </div>

          <div>
            {!hasDataset && (
              <div className="notif-empty">
                <UploadCloud size={26} aria-hidden="true" style={{ color: '#2DD4BF' }} />
                <p className="mb-1 mt-2 fw-semibold" style={{ fontSize: '0.9rem' }}>
                  {datasetsLoading
                    ? 'Loading your datasets…'
                    : datasets.length === 0
                      ? 'No dataset yet'
                      : 'No dataset selected'}
                </p>
                <p className="mb-3" style={{ fontSize: '0.85rem', color: '#9AA3B2' }}>
                  Select a dataset to see alerts.
                </p>
                <Link
                  to="/data"
                  className="btn btn-sm"
                  onClick={() => setOpen(false)}
                  style={{ background: '#FF6A2B', color: '#0A0C10', fontWeight: 700, border: 'none' }}
                >
                  Go to Data
                </Link>
              </div>
            )}

            {hasDataset && status === 'loading' && (
              <div className="notif-empty" role="status">
                <div
                  className="spinner-border spinner-border-sm"
                  style={{ color: '#2DD4BF' }}
                  aria-hidden="true"
                />
                <p className="mb-0 mt-2" style={{ fontSize: '0.88rem', color: '#9AA3B2' }}>
                  Checking alerts…
                </p>
              </div>
            )}

            {hasDataset && status === 'ready' && (
              <div className="px-2 pt-1 pb-2" style={{ borderBottom: '1px solid #232936', marginBottom: 4 }}>
                <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                  <span className="fw-bold" style={{ fontSize: '0.88rem' }}>Smart alerts</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost-syn"
                    aria-expanded={showRules}
                    onClick={() => setShowRules((current) => !current)}
                  >
                    <Settings2 size={14} aria-hidden="true" className="me-1" />
                    Alert rules
                  </button>
                </div>
                <TriggeredAlerts
                  alerts={evaluation.alerts}
                  notes={evaluation.notes}
                  ready
                  datasetName={selectedDataset?.originalFileName}
                />
                {showRules && (
                  <div className="mt-2 p-2" style={{ border: '1px solid #232936', borderRadius: 10 }}>
                    <AlertRulesSettings rules={rules} onChange={setRules} />
                  </div>
                )}
              </div>
            )}

            {hasDataset && (status === 'error' || (status === 'ready' && anomalyError)) && (
              <div className="notif-empty" role="alert">
                <TriangleAlert size={24} aria-hidden="true" style={{ color: '#EF6B6B' }} />
                <p className="mb-3 mt-2" style={{ fontSize: '0.88rem', color: '#9AA3B2' }}>
                  {anomalyError || error || 'Could not load anomaly alerts.'}
                </p>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost-syn"
                  onClick={() => load(selectedDatasetId)}
                >
                  <RefreshCw size={14} aria-hidden="true" className="me-1" />
                  Retry
                </button>
              </div>
            )}

            {hasDataset && status === 'ready' && !anomalyError && total === 0 && (
              <div className="notif-empty">
                <CheckCircle2 size={26} aria-hidden="true" style={{ color: '#3DD6A5' }} />
                <p className="mb-0 mt-2" style={{ fontSize: '0.9rem', color: '#9AA3B2' }}>
                  No anomalies.
                </p>
              </div>
            )}

            {hasDataset && status === 'ready' && !anomalyError && shown.length > 0 && (
              <>
              <ul className="list-unstyled mb-0">
                {shown.map((anomaly, index) => {
                  const severity = String(anomaly.severity || 'low').toLowerCase();
                  const color = SEVERITY_COLORS[severity] || SEVERITY_COLORS.low;
                  return (
                    <li key={anomaly.id || `${anomaly.metric}-${anomaly.period}-${index}`}>
                      <button
                        type="button"
                        className="notif-item insight-card"
                        onClick={goToAnomalies}
                        aria-label={`${severity} severity ${prettyMetric(anomaly.metric)} anomaly${anomaly.period ? ` in ${anomaly.period}` : ''}. Open Anomaly Detection.`}
                      >
                        <span className="d-block w-100 min-w-0">
                        <span className="d-flex align-items-center gap-2 flex-wrap">
                          <span
                            className="text-capitalize"
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              color,
                              border: `1px solid ${color}`,
                              borderRadius: 999,
                              padding: '0.08rem 0.5rem',
                            }}
                          >
                            {severity}
                          </span>
                          <span className="fw-semibold" style={{ fontSize: '0.9rem' }}>
                            {prettyMetric(anomaly.metric)}
                          </span>
                          {anomaly.period && (
                            <span style={{ fontSize: '0.8rem', color: '#9AA3B2' }}>
                              {anomaly.period}
                            </span>
                          )}
                          {anomaly.product && (
                            <span
                              className="text-truncate"
                              style={{ fontSize: '0.8rem', color: '#9AA3B2', maxWidth: 140 }}
                            >
                              · {anomaly.product}
                            </span>
                          )}
                        </span>
                        {anomaly.explanation && (
                          <span
                            className="d-block mt-1"
                            style={{
                              fontSize: '0.83rem',
                              color: '#9AA3B2',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {cleanRangeText(anomaly.explanation)}
                          </span>
                        )}
                        {(anomaly.observedValue !== undefined && anomaly.observedValue !== null) && (
                          <span className="d-block mt-1" style={{ fontSize: '0.8rem', color: '#9AA3B2' }}>
                            Observed{' '}
                            <strong style={{ color: '#ECEEF2' }}>
                              {formatNumber(anomaly.observedValue)}
                            </strong>
                            {anomaly.expectedLow !== undefined && anomaly.expectedHigh !== undefined
                              ? ` · expected ${formatNumber(clampRangeLow(anomaly.expectedLow))} to ${formatNumber(anomaly.expectedHigh)}`
                              : ''}
                          </span>
                        )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="d-flex align-items-center justify-content-between gap-2 px-2 py-2">
                <span style={{ fontSize: '0.8rem', color: '#9AA3B2' }}>Share top anomaly</span>
                <WhatsAppShareButton text={topAnomalyText} className="btn btn-sm btn-ghost-syn d-inline-flex align-items-center gap-2" />
              </div>
              </>
            )}
          </div>

          {hasDataset && status !== 'loading' && (
            <button
              type="button"
              className="w-100 border-0 bg-transparent px-3 py-2 d-flex align-items-center justify-content-center gap-1 fw-semibold"
              onClick={goToAnomalies}
              style={{
                color: '#8B98B8',
                fontSize: '0.88rem',
                borderTop: '1px solid rgba(139, 152, 184, 0.16)', marginTop: 4,
              }}
            >
              View all <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
