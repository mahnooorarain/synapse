import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  CalendarDays,
  Database,
  Keyboard,
  LogOut,
  Mail,
  Palette,
  PanelLeft,
  RotateCcw,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { useDatasets } from '../context/DatasetContext';
import { useToast } from '../hooks/useToast';
import { formatNumber } from '../utils/format';
import {
  selectAccent,
  selectDensity,
  selectSidebarCollapsed,
  setAccent,
  setDensity,
  setSidebarCollapsed,
} from '../store/uiSlice';

const ACCENT_OPTIONS = [
  { value: 'teal', label: 'Teal', swatch: 'linear-gradient(135deg, #14b8a6, #10b981)' },
  { value: 'emerald', label: 'Emerald', swatch: 'linear-gradient(135deg, #10b981, #059669)' },
  { value: 'blue', label: 'Corporate Blue', swatch: 'linear-gradient(135deg, #2563eb, #38bdf8)' },
  { value: 'amber', label: 'Amber', swatch: 'linear-gradient(135deg, #f59e0b, #d97706)' },
  { value: 'graphite', label: 'Graphite', swatch: 'linear-gradient(135deg, #94a3b8, #475569)' },
];

function formatMemberSince(createdAt) {
  if (!createdAt) return '—';
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const { datasets, selectedDataset, selectedDatasetId, selectDataset } = useDatasets();
  const dispatch = useDispatch();
  const toast = useToast();
  const navigate = useNavigate();
  const accent = useSelector(selectAccent);
  const density = useSelector(selectDensity);
  const sidebarCollapsed = useSelector(selectSidebarCollapsed);

  const initials = (user?.name || 'S')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  function handleAccent(value, label) {
    if (value === accent) return;
    dispatch(setAccent(value));
    toast.success(`Accent theme set to ${label}.`);
  }

  function handleDensity(value) {
    if (value === density) return;
    dispatch(setDensity(value));
    toast.success(`Density set to ${value}.`);
  }

  function handleSidebarToggle() {
    const next = !sidebarCollapsed;
    dispatch(setSidebarCollapsed(next));
    toast.info(next ? 'Sidebar collapsed.' : 'Sidebar expanded.');
  }

  function handleResetAppearance() {
    dispatch(setAccent('teal'));
    dispatch(setDensity('comfortable'));
    dispatch(setSidebarCollapsed(false));
    toast.success('Appearance reset to defaults.');
  }

  function handleDatasetChange(event) {
    const id = event.target.value;
    selectDataset(id || null);
    const dataset = datasets.find((item) => item.id === id);
    if (dataset) toast.success(`Default dataset: ${dataset.originalFileName}`);
  }

  function handleLogout() {
    logout();
    navigate('/', { replace: true });
  }

  return (
    <AppShell
      title="Settings"
      subtitle="Your profile, appearance preferences, default dataset and session — every control here takes effect immediately."
    >
      <div className="page-enter row g-4">
        {/* Profile */}
        <div className="col-12 col-lg-5">
          <section className="card-syn spotlight-card p-4 h-100" aria-labelledby="settings-profile">
            <p className="eyebrow mb-1">Account</p>
            <h2 id="settings-profile" className="section-title h5 fw-bold mb-4">Profile</h2>
            <div className="d-flex align-items-center gap-3 mb-4">
              <span
                className="avatar-syn"
                style={{ width: 64, height: 64, fontSize: '1.35rem' }}
                aria-hidden="true"
              >
                {initials}
              </span>
              <div className="min-w-0">
                <div className="fw-bold fs-5 text-truncate">{user?.name}</div>
                <div className="text-muted-syn text-truncate">{user?.email}</div>
                {user?.role && <span className="chip text-capitalize mt-1">{user.role}</span>}
              </div>
            </div>
            <div className="settings-row">
              <span className="text-muted-syn d-inline-flex align-items-center gap-2">
                <Mail size={15} aria-hidden="true" /> Email
              </span>
              <span className="fw-semibold text-break text-end">{user?.email || '—'}</span>
            </div>
            <div className="settings-row">
              <span className="text-muted-syn d-inline-flex align-items-center gap-2">
                <ShieldCheck size={15} aria-hidden="true" /> Role
              </span>
              <span className="fw-semibold text-capitalize">{user?.role || '—'}</span>
            </div>
            <div className="settings-row">
              <span className="text-muted-syn d-inline-flex align-items-center gap-2">
                <CalendarDays size={15} aria-hidden="true" /> Member since
              </span>
              <span className="fw-semibold">{formatMemberSince(user?.createdAt)}</span>
            </div>
            <div className="settings-row">
              <span className="text-muted-syn d-inline-flex align-items-center gap-2">
                <Database size={15} aria-hidden="true" /> Datasets
              </span>
              <span className="fw-semibold">
                {formatNumber(datasets.length)} uploaded
              </span>
            </div>
          </section>
        </div>

        <div className="col-12 col-lg-7 d-flex flex-column gap-4">
          {/* Appearance */}
          <section className="card-syn spotlight-card p-4" aria-labelledby="settings-appearance">
            <p className="eyebrow mb-1">Appearance</p>
            <h2 id="settings-appearance" className="section-title h5 fw-bold mb-4">
              <Palette size={18} className="me-2" aria-hidden="true" />
              Theme &amp; layout
            </h2>

            <div className="settings-row align-items-start">
              <div>
                <div className="fw-semibold">Accent theme</div>
                <p className="text-muted-syn mb-0" style={{ fontSize: '0.88rem' }}>
                  Recolours highlights and charts across SYNAPSE. Teal is the default.
                </p>
              </div>
              <div className="d-flex gap-2 flex-wrap justify-content-end" role="group" aria-label="Accent theme">
                {ACCENT_OPTIONS.map(({ value, label, swatch }) => (
                  <button
                    key={value}
                    type="button"
                    data-accent={value}
                    className={`accent-swatch${accent === value ? ' active' : ''}`}
                    style={{ background: swatch }}
                    aria-label={`${label} accent`}
                    aria-pressed={accent === value}
                    title={label}
                    onClick={() => handleAccent(value, label)}
                  >
                    <span className="visually-hidden">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-row">
              <div>
                <div className="fw-semibold">Density</div>
                <p className="text-muted-syn mb-0" style={{ fontSize: '0.88rem' }}>
                  Compact tightens spacing for data-heavy screens.
                </p>
              </div>
              <div className="seg-control" role="group" aria-label="Density">
                {['comfortable', 'compact'].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`seg-btn text-capitalize${density === value ? ' active' : ''}`}
                    aria-pressed={density === value}
                    onClick={() => handleDensity(value)}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-row">
              <div>
                <div className="fw-semibold d-inline-flex align-items-center gap-2">
                  <PanelLeft size={15} aria-hidden="true" /> Collapse sidebar
                </div>
                <p className="text-muted-syn mb-0" style={{ fontSize: '0.88rem' }}>
                  Icon-only navigation for more chart space.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={sidebarCollapsed}
                aria-label="Collapse sidebar"
                className={`toggle-syn${sidebarCollapsed ? ' active on' : ''}`}
                onClick={handleSidebarToggle}
              >
                <span className="toggle-knob" aria-hidden="true" />
              </button>
            </div>

            <div className="settings-row">
              <div>
                <div className="fw-semibold d-inline-flex align-items-center gap-2">
                  <Keyboard size={15} aria-hidden="true" /> Command palette
                </div>
                <p className="text-muted-syn mb-0" style={{ fontSize: '0.88rem' }}>
                  Jump anywhere or run an action from the keyboard.
                </p>
              </div>
              <span>
                <kbd className="kbd kbd-hint">Ctrl</kbd> + <kbd className="kbd kbd-hint">K</kbd>
              </span>
            </div>

            <button type="button" className="btn btn-ghost-syn mt-3" onClick={handleResetAppearance}>
              <RotateCcw size={15} className="me-2" aria-hidden="true" />
              Reset appearance
            </button>
          </section>

          {/* Data */}
          <section className="card-syn spotlight-card p-4" aria-labelledby="settings-data">
            <p className="eyebrow mb-1">Data</p>
            <h2 id="settings-data" className="section-title h5 fw-bold mb-3">Default dataset</h2>
            {datasets.length > 0 ? (
              <>
                <label className="form-label" htmlFor="settings-dataset-select">
                  Used by Dashboard, AI Analyst, Forecasting and Reports
                </label>
                <select
                  id="settings-dataset-select"
                  className="form-select form-control-syn"
                  value={selectedDatasetId || ''}
                  onChange={handleDatasetChange}
                >
                  {datasets.map((dataset) => (
                    <option key={dataset.id} value={dataset.id}>
                      {dataset.originalFileName} ({formatNumber(dataset.rowCount)} rows)
                    </option>
                  ))}
                </select>
                <p className="text-muted-syn mt-2 mb-0" style={{ fontSize: '0.88rem' }}>
                  {formatNumber(datasets.length)} dataset{datasets.length === 1 ? '' : 's'} in your
                  workspace
                  {selectedDataset ? ` · active: ${selectedDataset.originalFileName}` : ''}. Manage
                  uploads in <Link to="/data">Data Management</Link>.
                </p>
              </>
            ) : (
              <div className="text-center py-3">
                <span className="empty-icon icon-chip mb-3" aria-hidden="true">
                  <UploadCloud size={26} />
                </span>
                <p className="text-muted-syn">
                  No datasets yet — upload a CSV or Excel file and it becomes your default here.
                </p>
                <Link to="/data" className="btn btn-syn">Upload a dataset</Link>
              </div>
            )}
          </section>

          {/* Session */}
          <section className="card-syn spotlight-card p-4" aria-labelledby="settings-session">
            <p className="eyebrow mb-1">Session</p>
            <h2 id="settings-session" className="section-title h5 fw-bold mb-3">Sign out</h2>
            <p className="text-muted-syn">
              Signed in as <strong>{user?.name}</strong> ({user?.email}). Your datasets and
              appearance preferences stay saved for next time.
            </p>
            <button type="button" className="btn btn-ghost-syn" onClick={handleLogout}>
              <LogOut size={16} className="me-2" aria-hidden="true" />
              Log out
            </button>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
