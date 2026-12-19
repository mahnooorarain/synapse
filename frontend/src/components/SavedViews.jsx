import { useState } from 'react';
import { Bookmark, Play, Save, Trash2 } from 'lucide-react';

/**
 * Saved dashboard views (Phase B).
 *
 * A view is only a dashboard configuration snapshot — date preset/range,
 * chart type + metric, compare toggle and display currency — stored by name
 * in localStorage. Applying a view restores that configuration; the numbers
 * themselves always come fresh from the backend for the selected dataset.
 * Preset views (Last 30 days etc.) recompute their dates relative to today
 * when applied; custom-range views restore the exact saved dates.
 */

export const SAVED_VIEWS_STORAGE_KEY = 'synapse-dashboard-saved-views';

const PRESET_LABELS = {
  all: 'All time',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  '6m': 'Last 6 months',
  custom: 'Custom range',
};
const METRIC_LABELS = { revenue: 'Revenue', profit: 'Profit', orders: 'Orders' };

function sanitizeConfig(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const preset = Object.hasOwn(PRESET_LABELS, raw.preset) ? raw.preset : 'all';
  const range = raw.range && typeof raw.range === 'object' ? raw.range : {};
  const appliedRange = raw.appliedRange && typeof raw.appliedRange === 'object'
    ? raw.appliedRange
    : {};
  return {
    preset,
    range: {
      startDate: typeof range.startDate === 'string' ? range.startDate : '',
      endDate: typeof range.endDate === 'string' ? range.endDate : '',
    },
    appliedRange: {
      ...(typeof appliedRange.startDate === 'string' && appliedRange.startDate
        ? { startDate: appliedRange.startDate }
        : {}),
      ...(typeof appliedRange.endDate === 'string' && appliedRange.endDate
        ? { endDate: appliedRange.endDate }
        : {}),
    },
    chartType: raw.chartType === 'bar' ? 'bar' : 'area',
    metricKey: Object.hasOwn(METRIC_LABELS, raw.metricKey) ? raw.metricKey : 'revenue',
    compare: raw.compare === true,
    currency: raw.currency === 'Rs' ? 'Rs' : '$',
  };
}

function loadViews() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVED_VIEWS_STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((view) => view && typeof view.name === 'string' && view.name.trim())
      .map((view) => ({
        name: view.name.trim(),
        savedAt: typeof view.savedAt === 'string' ? view.savedAt : null,
        config: sanitizeConfig(view.config),
      }))
      .filter((view) => view.config);
  } catch {
    return [];
  }
}

function persistViews(views) {
  try {
    localStorage.setItem(SAVED_VIEWS_STORAGE_KEY, JSON.stringify(views));
  } catch {
    /* private mode — views still work for this session */
  }
}

function describeConfig(config) {
  const parts = [];
  if (config.preset === 'custom') {
    const { startDate, endDate } = config.appliedRange;
    parts.push(startDate || endDate
      ? `${startDate || '…'} to ${endDate || 'today'}`
      : 'Custom range (all dates)');
  } else {
    parts.push(PRESET_LABELS[config.preset]);
  }
  parts.push(`${METRIC_LABELS[config.metricKey]} ${config.chartType} chart`);
  if (config.compare) parts.push('compare on');
  parts.push(`currency ${config.currency}`);
  return parts.join(' · ');
}

/**
 * @param {object} props
 * @param {object} props.currentConfig  live dashboard config to snapshot
 * @param {(config: object) => void} props.onApply
 * @param {(message: string) => void} [props.onSaved]  toast-style feedback
 */
export default function SavedViews({ currentConfig, onApply, onSaved }) {
  const [views, setViews] = useState(loadViews);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  function saveView() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Give the view a name first.');
      return;
    }
    const config = sanitizeConfig(currentConfig);
    if (!config) {
      setError('The current dashboard configuration could not be saved.');
      return;
    }
    const existing = views.find(
      (view) => view.name.toLowerCase() === trimmed.toLowerCase(),
    );
    const next = [
      { name: trimmed, savedAt: new Date().toISOString(), config },
      ...views.filter((view) => view.name.toLowerCase() !== trimmed.toLowerCase()),
    ];
    setViews(next);
    persistViews(next);
    setName('');
    setError('');
    onSaved?.(existing ? `Updated saved view “${trimmed}”.` : `Saved view “${trimmed}”.`);
  }

  function deleteView(viewName) {
    const next = views.filter((view) => view.name !== viewName);
    setViews(next);
    persistViews(next);
    onSaved?.(`Deleted saved view “${viewName}”.`);
  }

  return (
    <section className="card-syn p-3 mb-4" aria-label="Saved dashboard views">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
        <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
          <Bookmark size={16} aria-hidden="true" style={{ color: '#14B8A6' }} />
          Saved views
        </h2>
        <span className="text-muted-syn" style={{ fontSize: '0.82rem' }}>
          Stored in this browser; data always reloads from the backend.
        </span>
      </div>

      <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
        <label className="visually-hidden" htmlFor="saved-view-name">View name</label>
        <input
          id="saved-view-name"
          type="text"
          className="form-control form-control-syn"
          style={{ maxWidth: 280 }}
          placeholder="Name this view (e.g. Last 30 days, profit)"
          value={name}
          maxLength={60}
          onChange={(event) => { setName(event.target.value); setError(''); }}
          onKeyDown={(event) => { if (event.key === 'Enter') saveView(); }}
        />
        <button type="button" className="btn btn-ghost-syn btn-sm text-nowrap" onClick={saveView}>
          <Save size={14} className="me-1" aria-hidden="true" />
          Save current view
        </button>
        <span className="text-muted-syn" style={{ fontSize: '0.82rem' }}>
          Saves date range, chart type/metric, compare and display currency.
          Saving with an existing name replaces that view.
        </span>
      </div>
      {error && (
        <p className="mb-2" role="alert" style={{ fontSize: '0.85rem', color: '#F87171' }}>{error}</p>
      )}

      {views.length === 0 ? (
        <p className="text-muted-syn mb-0" style={{ fontSize: '0.88rem' }}>
          No saved views yet. Set up the dashboard the way you like it, name it
          above, and save it to reapply in one click.
        </p>
      ) : (
        <ul className="list-unstyled d-grid gap-2 mb-0">
          {views.map((view) => (
            <li
              key={view.name}
              className="d-flex align-items-center flex-wrap gap-2 p-2"
              style={{
                border: '1px solid rgba(148, 163, 184, 0.18)',
                borderRadius: 10,
                background: 'rgba(148, 163, 184, 0.05)',
              }}
            >
              <div className="min-w-0 flex-grow-1">
                <div className="fw-semibold text-truncate" style={{ fontSize: '0.9rem' }}>
                  {view.name}
                </div>
                <div className="text-muted-syn" style={{ fontSize: '0.8rem' }}>
                  {describeConfig(view.config)}
                  {view.savedAt
                    ? ` · saved ${new Date(view.savedAt).toLocaleDateString()}`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost-syn btn-sm text-nowrap"
                onClick={() => onApply(view.config)}
                aria-label={`Apply saved view ${view.name}`}
              >
                <Play size={14} className="me-1" aria-hidden="true" />
                Apply
              </button>
              <button
                type="button"
                className="btn btn-ghost-syn btn-sm text-nowrap"
                onClick={() => deleteView(view.name)}
                aria-label={`Delete saved view ${view.name}`}
              >
                <Trash2 size={14} className="me-1" aria-hidden="true" />
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
