import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { formatNumber, formatPercent } from '../utils/format';
import WhatsAppShareButton from './WhatsAppShareButton';
import '../styles/inner-pages.css';

/**
 * Smart alert rules (Phase B).
 *
 * Rules are user thresholds persisted in localStorage and evaluated in the
 * browser against real backend data only:
 *   - Revenue drop: overview.revenueGrowthPercent (revenue vs the previous
 *     period, computed by the backend; overview.growthBasis labels it).
 *   - Anomaly severity: anomalies returned by GET /anomalies whose severity
 *     is at or above the chosen minimum.
 * Nothing here invents values: when a rule cannot be evaluated (e.g. no
 * previous-period comparison exists), that is reported as a note instead of
 * silently passing or failing.
 */

export const ALERT_RULES_STORAGE_KEY = 'synapse-alert-rules';

export const SEVERITY_RANK = { low: 1, medium: 2, high: 3, critical: 4 };
export const SEVERITY_OPTIONS = ['low', 'medium', 'high', 'critical'];

export const DEFAULT_ALERT_RULES = {
  revenueDropEnabled: true,
  revenueDropPercent: 10,
  anomalySeverityEnabled: true,
  minSeverity: 'high',
};

function sanitizeRules(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ALERT_RULES };
  const percent = Number(raw.revenueDropPercent);
  return {
    revenueDropEnabled: raw.revenueDropEnabled !== false,
    revenueDropPercent:
      Number.isFinite(percent) && percent > 0 && percent <= 100
        ? percent
        : DEFAULT_ALERT_RULES.revenueDropPercent,
    anomalySeverityEnabled: raw.anomalySeverityEnabled !== false,
    minSeverity: SEVERITY_OPTIONS.includes(raw.minSeverity)
      ? raw.minSeverity
      : DEFAULT_ALERT_RULES.minSeverity,
  };
}

export function loadAlertRules() {
  try {
    const stored = localStorage.getItem(ALERT_RULES_STORAGE_KEY);
    return sanitizeRules(stored ? JSON.parse(stored) : null);
  } catch {
    return { ...DEFAULT_ALERT_RULES };
  }
}

export function saveAlertRules(rules) {
  const clean = sanitizeRules(rules);
  try {
    localStorage.setItem(ALERT_RULES_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    /* private mode — rules still apply for this session */
  }
  return clean;
}

/**
 * Evaluate rules against real data.
 * @returns {{ alerts: Array, notes: string[] }} triggered alerts plus honest
 *          notes for rules that could not be evaluated with the data given.
 */
export function evaluateAlertRules({ rules, overview, anomalies, anomalyTotal }) {
  const alerts = [];
  const notes = [];
  const clean = sanitizeRules(rules);

  if (clean.revenueDropEnabled) {
    const growth = overview?.revenueGrowthPercent;
    if (growth === null || growth === undefined || Number.isNaN(Number(growth))) {
      notes.push(
        'Revenue-drop rule: no previous period to compare.',
      );
    } else if (Number(growth) <= -clean.revenueDropPercent) {
      alerts.push({
        id: 'revenue-drop',
        kind: 'revenue-drop',
        severity: Number(growth) <= -25 ? 'critical' : 'high',
        title: `Revenue dropped ${formatPercent(growth)} vs previous period`,
        detail:
          `Rule: drop of ${clean.revenueDropPercent}% or more`
          + (overview?.growthBasis ? ` (${overview.growthBasis}).` : '.'),
      });
    }
  }

  if (clean.anomalySeverityEnabled) {
    if (!Array.isArray(anomalies)) {
      notes.push('Anomaly rule: alerts could not load.');
    } else {
      const minRank = SEVERITY_RANK[clean.minSeverity];
      const matching = anomalies.filter(
        (anomaly) => (SEVERITY_RANK[String(anomaly?.severity || '').toLowerCase()] || 0) >= minRank,
      );
      if (matching.length > 0) {
        const worst = matching.reduce((top, anomaly) => (
          (SEVERITY_RANK[String(anomaly.severity).toLowerCase()] || 0)
            > (SEVERITY_RANK[top] || 0)
            ? String(anomaly.severity).toLowerCase()
            : top
        ), clean.minSeverity);
        const totalNote = typeof anomalyTotal === 'number' && anomalyTotal > anomalies.length
          ? ` (checked the ${formatNumber(anomalies.length)} anomalies returned by the API `
            + `out of ${formatNumber(anomalyTotal)} total)`
          : '';
        alerts.push({
          id: 'anomaly-severity',
          kind: 'anomaly-severity',
          severity: worst,
          title:
            `${formatNumber(matching.length)} ${matching.length === 1 ? 'anomaly' : 'anomalies'} `
            + `at ${clean.minSeverity} severity or above`,
          detail: `Highest severity found: ${worst}.${totalNote}`,
        });
      }
    }
  }

  if (!clean.revenueDropEnabled && !clean.anomalySeverityEnabled) {
    notes.push('Both rules are off.');
  }

  return { alerts, notes };
}

const ALERT_COLORS = {
  critical: '#EF6B6B',
  high: '#F2B24C',
  medium: '#2DD4BF',
  low: '#9AA3B2',
};

/** Triggered-alerts list with honest empty state and evaluation notes. */
export function TriggeredAlerts({ alerts, notes, ready, datasetName }) {
  if (!ready) return null;
  const today = new Date().toLocaleDateString();
  return (
    <div>
      {alerts.length === 0 ? (
        <p
          className="d-flex align-items-center gap-2 mb-2"
          style={{ fontSize: '0.87rem', color: 'var(--muted)' }}
        >
          <CheckCircle2 size={16} aria-hidden="true" style={{ color: '#3DD6A5', flexShrink: 0 }} />
          No alerts triggered.
        </p>
      ) : (
        <ul className="list-unstyled d-grid gap-2 mb-2">
          {alerts.map((alert) => {
            const color = ALERT_COLORS[alert.severity] || ALERT_COLORS.high;
            return (
              <li
                key={alert.id}
                className="p-3"
                style={{
                  border: `1px solid ${color}66`,
                  background: `${color}14`,
                  borderRadius: 12,
                }}
              >
                <div className="d-flex align-items-start gap-2">
                  <AlertTriangle
                    size={16}
                    aria-hidden="true"
                    style={{ color, flexShrink: 0, marginTop: 2 }}
                  />
                  <div className="min-w-0">
                    <div className="fw-semibold" style={{ fontSize: '0.88rem' }}>{alert.title}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{alert.detail}</div>
                    <div className="mt-2">
                      <WhatsAppShareButton
                        className="btn btn-sm btn-ghost-syn d-inline-flex align-items-center gap-2"
                        text={[
                          `SYNAPSE alert (${today})`,
                          datasetName ? `Dataset: ${datasetName}` : null,
                          alert.title,
                          alert.detail,
                          alert.severity ? `Severity: ${alert.severity}` : null,
                        ].filter(Boolean).join('\n')}
                      />
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {notes.map((note) => (
        <p
          key={note}
          className="d-flex align-items-start gap-2 mb-1"
          style={{ fontSize: '0.8rem', color: 'var(--muted)' }}
        >
          <Info size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{note}</span>
        </p>
      ))}
    </div>
  );
}

/** Settings form for the two threshold rules; persists via onChange. */
export function AlertRulesSettings({ rules, onChange }) {
  const clean = sanitizeRules(rules);

  function update(patch) {
    onChange(saveAlertRules({ ...clean, ...patch }));
  }

  return (
    <div className="d-grid gap-3 syn-alert-rules">
      <div>
        <div className="form-check form-switch mb-1">
          <input
            id="alert-rule-revenue-drop"
            type="checkbox"
            className="form-check-input"
            checked={clean.revenueDropEnabled}
            onChange={(event) => update({ revenueDropEnabled: event.target.checked })}
          />
          <label className="form-check-label fw-semibold" htmlFor="alert-rule-revenue-drop"
            style={{ fontSize: '0.88rem' }}>
            Revenue drop alert
          </label>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <label htmlFor="alert-rule-revenue-percent" style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
            Revenue falls by
          </label>
          <input
            id="alert-rule-revenue-percent"
            type="number"
            min="1"
            max="100"
            step="1"
            className="form-control form-control-syn"
            style={{ width: 84 }}
            value={clean.revenueDropPercent}
            disabled={!clean.revenueDropEnabled}
            onChange={(event) => update({ revenueDropPercent: Number(event.target.value) })}
          />
          <span style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>%</span>
        </div>
      </div>

      <div>
        <div className="form-check form-switch mb-1">
          <input
            id="alert-rule-anomaly-severity"
            type="checkbox"
            className="form-check-input"
            checked={clean.anomalySeverityEnabled}
            onChange={(event) => update({ anomalySeverityEnabled: event.target.checked })}
          />
          <label className="form-check-label fw-semibold" htmlFor="alert-rule-anomaly-severity"
            style={{ fontSize: '0.88rem' }}>
            Anomaly severity alert
          </label>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <label htmlFor="alert-rule-min-severity" style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
            Severity at least
          </label>
          <select
            id="alert-rule-min-severity"
            className="form-select form-control-syn"
            style={{ width: 140 }}
            value={clean.minSeverity}
            disabled={!clean.anomalySeverityEnabled}
            onChange={(event) => update({ minSeverity: event.target.value })}
          >
            {SEVERITY_OPTIONS.map((severity) => (
              <option key={severity} value={severity}>
                {severity[0].toUpperCase() + severity.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

    </div>
  );
}
