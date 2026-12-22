import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  CalendarDays,
  Database,
  Keyboard,
  LogOut,
  Mail,
  MessageCircle,
  Palette,
  PanelLeft,
  RotateCcw,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import RoleBadge from '../components/RoleBadge';
import { useAuth } from '../context/AuthContext';
import { useDatasets } from '../context/DatasetContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import { claimAdmin, fetchAdminStatus } from '../services/adminService';
import { CURRENCIES, formatNumber, readDisplayCurrency, saveDisplayCurrency } from '../utils/format';
import {
  clearWhatsAppNumber,
  isValidWhatsAppNumber,
  loadWhatsAppNumber,
  normalizeWhatsAppNumber,
  openWhatsApp,
  saveWhatsAppNumber,
} from '../utils/whatsapp';
import {
  selectAccent,
  selectDensity,
  selectSidebarCollapsed,
  setAccent,
  setDensity,
  setSidebarCollapsed,
} from '../store/uiSlice';
import '../styles/inner-pages.css';

const ACCENT_OPTIONS = [
  { value: 'cyan', label: 'Ember', swatch: '#FF6A2B' },
  { value: 'aqua', label: 'Teal', swatch: '#2DD4BF' },
  { value: 'sky', label: 'Positive', swatch: '#3DD6A5' },
  { value: 'gold', label: 'Amber', swatch: '#F2B24C' },
  { value: 'navy', label: 'Slate', swatch: '#8B98B8' },
];

function formatMemberSince(createdAt) {
  if (!createdAt) return '—';
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function SettingsPage() {
  const { user, logout, isAdmin, isViewer, refreshUser } = useAuth();
  const { datasets, selectedDatasetId, selectDataset } = useDatasets();
  const dispatch = useDispatch();
  const toast = useToast();
  const navigate = useNavigate();
  const accent = useSelector(selectAccent);
  const density = useSelector(selectDensity);
  const sidebarCollapsed = useSelector(selectSidebarCollapsed);

  // Claim-admin card shows only while no admin exists yet.
  const [adminStatus, setAdminStatus] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const [currency, setCurrency] = useState(() => readDisplayCurrency());

  // WhatsApp number is stored per user on this device only (localStorage).
  const [whatsappInput, setWhatsappInput] = useState('');
  const [whatsappSaved, setWhatsappSaved] = useState('');
  const [whatsappError, setWhatsappError] = useState('');

  useEffect(() => {
    const saved = loadWhatsAppNumber(user);
    setWhatsappSaved(saved);
    setWhatsappInput(saved);
    setWhatsappError('');
    // Reload when the signed-in account changes, not on every user object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.email]);

  useEffect(() => {
    if (isAdmin) return undefined;
    let cancelled = false;
    fetchAdminStatus()
      .then((status) => { if (!cancelled) setAdminStatus(status); })
      .catch(() => { if (!cancelled) setAdminStatus(null); });
    return () => { cancelled = true; };
  }, [isAdmin]);

  async function handleClaimAdmin() {
    setClaiming(true);
    try {
      await claimAdmin();
      await refreshUser();
      setAdminStatus({ hasAdmin: true, myRole: 'admin' });
      toast.success('You are now the admin of this workspace.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not claim admin.'));
    } finally {
      setClaiming(false);
    }
  }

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
    toast.success(`Accent: ${label}.`);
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
    dispatch(setAccent('cyan'));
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

  const WHATSAPP_INVALID_MESSAGE =
    'Enter a valid number with country code, digits only — for example 923001234567.';

  function handleSaveWhatsApp() {
    if (isViewer) return;
    if (!isValidWhatsAppNumber(whatsappInput)) {
      setWhatsappError(WHATSAPP_INVALID_MESSAGE);
      toast.error(WHATSAPP_INVALID_MESSAGE);
      return;
    }
    const saved = saveWhatsAppNumber(user, whatsappInput);
    setWhatsappSaved(saved);
    setWhatsappInput(saved);
    setWhatsappError('');
    toast.success('WhatsApp number saved on this device.');
  }

  function handleRemoveWhatsApp() {
    if (isViewer) return;
    if (!whatsappSaved && !whatsappInput) {
      toast.info('No WhatsApp number is saved.');
      return;
    }
    clearWhatsAppNumber(user);
    setWhatsappSaved('');
    setWhatsappInput('');
    setWhatsappError('');
    toast.success('WhatsApp number removed from this device.');
  }

  function handleTestWhatsApp() {
    // Test the number currently typed (so it can be checked before saving),
    // falling back to the saved number, then to WhatsApp's contact picker.
    // Viewers may use this too: it only opens WhatsApp, it changes nothing.
    const candidate = whatsappInput.trim();
    if (candidate && !isValidWhatsAppNumber(candidate)) {
      setWhatsappError(WHATSAPP_INVALID_MESSAGE);
      toast.error(WHATSAPP_INVALID_MESSAGE);
      return;
    }
    setWhatsappError('');
    openWhatsApp({
      number: normalizeWhatsAppNumber(candidate) || whatsappSaved,
      text: 'SYNAPSE test message. WhatsApp alerts from SYNAPSE open here with the message prefilled — press send to deliver it.',
    });
    toast.info('WhatsApp opened with a prefilled test message. Press send in WhatsApp to deliver it.');
  }

  function handleLogout() {
    logout();
    navigate('/', { replace: true });
  }

  return (
    <AppShell title="Settings">
      <div className="page-enter syn-inner syn-page-settings row g-4">
        {((!isAdmin && adminStatus && !adminStatus.hasAdmin) || isViewer) && (
        <div className="col-12 d-flex flex-column gap-4">
          {!isAdmin && adminStatus && !adminStatus.hasAdmin && (
            <section className="card-syn premium-card p-4" aria-labelledby="settings-claim-admin">
              <h2 id="settings-claim-admin" className="section-title h5 fw-bold mb-2">
                <ShieldCheck size={18} className="me-2" style={{ color: '#FF6A2B' }} aria-hidden="true" />
                Claim admin
              </h2>
              <p className="text-muted-syn">
                This workspace has no admin yet. Claim the admin role to manage
                users and view the activity log.
              </p>
              <button
                type="button"
                className="btn btn-syn"
                onClick={handleClaimAdmin}
                disabled={claiming}
              >
                {claiming
                  ? <><span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />Claiming…</>
                  : 'Claim admin'}
              </button>
            </section>
          )}

          {isViewer && (
            <div className="alert-syn-info" role="note">
              Viewer role is read-only — settings cannot be changed with this account.
            </div>
          )}
        </div>
        )}
        {/* Profile */}
        <div className="col-12 col-lg-6">
          <section className="card-syn premium-card p-4 h-100" aria-labelledby="settings-profile">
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
                <div className="fw-bold text-break" style={{ fontSize: '1.0625rem' }}>{user?.name}</div>
                <div className="text-muted-syn text-break">{user?.email}</div>
                <RoleBadge role={user?.role} className="mt-1 syn-role-badge" />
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

        <div className="col-12 col-lg-6">
          {/* Appearance */}
          <section className="card-syn premium-card p-4 h-100" aria-labelledby="settings-appearance">
            <h2 id="settings-appearance" className="section-title h5 fw-bold mb-4">
              <Palette size={18} className="me-2" aria-hidden="true" />
              Appearance
            </h2>

            <div className="settings-row">
              <div className="fw-semibold">Theme</div>
              <span className="status-pill ok">Dark</span>
            </div>

            <div className="settings-row align-items-start">
              <div className="fw-semibold">
                Accent
                <div className="text-muted-syn fw-normal" style={{ fontSize: '0.82rem' }}>
                  {ACCENT_OPTIONS.find((option) => option.value === accent)?.label || 'Ember'}
                </div>
              </div>
              <div className="d-flex gap-2 flex-wrap justify-content-end" role="group" aria-label="Accent">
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
                    disabled={isViewer}
                    onClick={() => handleAccent(value, label)}
                  >
                    <span className="visually-hidden">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-row align-items-start">
              <div className="fw-semibold">
                Currency
                <div className="text-muted-syn fw-normal" style={{ fontSize: '0.82rem' }}>
                  Symbol only — amounts are not converted. Default Rs.
                </div>
              </div>
              <div className="seg-control" role="group" aria-label="Display currency">
                {CURRENCIES.map((symbol) => (
                  <button
                    key={symbol}
                    type="button"
                    className={`seg-btn${currency === symbol ? ' active' : ''}`}
                    aria-pressed={currency === symbol}
                    onClick={() => {
                      setCurrency(saveDisplayCurrency(symbol));
                      toast.success(`Currency: ${symbol}.`);
                    }}
                  >
                    {symbol}
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-row">
              <div className="fw-semibold">Density</div>
              <div className="seg-control" role="group" aria-label="Density">
                {['comfortable', 'compact'].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`seg-btn text-capitalize${density === value ? ' active' : ''}`}
                    aria-pressed={density === value}
                    disabled={isViewer}
                    onClick={() => handleDensity(value)}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-row">
              <div className="fw-semibold d-inline-flex align-items-center gap-2">
                <PanelLeft size={15} aria-hidden="true" /> Collapse sidebar
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={sidebarCollapsed}
                aria-label="Collapse sidebar"
                className={`toggle-syn${sidebarCollapsed ? ' active on' : ''}`}
                disabled={isViewer}
                onClick={handleSidebarToggle}
              >
                <span className="toggle-knob" aria-hidden="true" />
              </button>
            </div>

            <div className="settings-row">
              <div className="fw-semibold d-inline-flex align-items-center gap-2">
                <Keyboard size={15} aria-hidden="true" /> Search
              </div>
              <span>
                <kbd className="kbd kbd-hint">Ctrl</kbd> + <kbd className="kbd kbd-hint">K</kbd>
              </span>
            </div>

            <button type="button" className="btn btn-ghost-syn mt-3" onClick={handleResetAppearance} disabled={isViewer}>
              <RotateCcw size={15} className="me-2" aria-hidden="true" />
              Reset
            </button>
          </section>

        </div>
        <div className="col-12 col-lg-6">
          {/* Data */}
          <section className="card-syn premium-card p-4 h-100" aria-labelledby="settings-data">
            <h2 id="settings-data" className="section-title h5 fw-bold mb-3">Default dataset</h2>
            {datasets.length > 0 ? (
              <>
                <label className="form-label" htmlFor="settings-dataset-select">
                  Dataset
                </label>
                <select
                  id="settings-dataset-select"
                  className="form-select form-control-syn"
                  value={selectedDatasetId || ''}
                  disabled={isViewer}
                  onChange={handleDatasetChange}
                >
                  {datasets.map((dataset) => (
                    <option key={dataset.id} value={dataset.id}>
                      {dataset.originalFileName} ({formatNumber(dataset.rowCount)} rows)
                    </option>
                  ))}
                </select>
                <p className="mt-2 mb-0">
                  <Link to="/data">Manage data</Link>
                </p>
              </>
            ) : (
              <div className="text-center py-3">
                <span className="empty-icon icon-chip mb-3" aria-hidden="true">
                  <UploadCloud size={26} />
                </span>
                <p className="text-muted-syn">No datasets yet.</p>
                {!isViewer && <Link to="/data" className="btn btn-syn">Upload a dataset</Link>}
              </div>
            )}
          </section>

        </div>
        <div className="col-12 col-lg-6">
          {/* WhatsApp */}
          <section className="card-syn premium-card p-4 h-100" aria-labelledby="settings-whatsapp">
            <h2 id="settings-whatsapp" className="section-title h5 fw-bold mb-3">
              <MessageCircle size={18} className="me-2" aria-hidden="true" />
              WhatsApp alerts
            </h2>
            <p className="text-muted-syn">
              Alert buttons open WhatsApp with the message written. You review
              it and press send there. The number stays on this device.
            </p>
            <label className="form-label" htmlFor="settings-whatsapp-number">
              WhatsApp number with country code
            </label>
            <input
              id="settings-whatsapp-number"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              className={`form-control form-control-syn${whatsappError ? ' is-invalid' : ''}`}
              placeholder="923001234567"
              value={whatsappInput}
              disabled={isViewer}
              aria-invalid={whatsappError ? 'true' : undefined}
              aria-describedby={whatsappError ? 'settings-whatsapp-error' : 'settings-whatsapp-hint'}
              onChange={(event) => {
                setWhatsappInput(event.target.value);
                if (whatsappError) setWhatsappError('');
              }}
            />
            {whatsappError ? (
              <div id="settings-whatsapp-error" className="invalid-feedback d-block" role="alert">
                {whatsappError}
              </div>
            ) : (
              <div id="settings-whatsapp-hint" className="text-muted-syn mt-2" style={{ fontSize: '0.82rem' }}>
                {whatsappSaved
                  ? `Saved: ${whatsappSaved}. Alert buttons open a chat with this number.`
                  : 'No number saved — alert buttons open WhatsApp so you can choose the contact.'}
                {isViewer ? ' Viewer role is read-only, so the number cannot be changed.' : ''}
              </div>
            )}
            <div className="d-flex flex-wrap gap-2 mt-3">
              <button type="button" className="btn btn-syn" onClick={handleSaveWhatsApp} disabled={isViewer}>
                Save number
              </button>
              <button type="button" className="btn btn-ghost-syn" onClick={handleRemoveWhatsApp} disabled={isViewer}>
                Remove
              </button>
              <button
                type="button"
                className="btn btn-ghost-syn d-inline-flex align-items-center gap-2"
                onClick={handleTestWhatsApp}
                title="Opens WhatsApp with a prefilled test message. Press send in WhatsApp to deliver it."
              >
                <MessageCircle size={15} aria-hidden="true" />
                Send test message
              </button>
            </div>
          </section>

        </div>
        <div className="col-12">
          {/* Session */}
          <section className="card-syn premium-card p-4" aria-labelledby="settings-session">
            <h2 id="settings-session" className="section-title h5 fw-bold mb-3">Sign out</h2>
            <p className="text-muted-syn">
              Signed in as <strong>{user?.name}</strong> ({user?.email})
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
