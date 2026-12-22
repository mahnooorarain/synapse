import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowUp,
  BrainCircuit,
  ChevronDown,
  ClipboardCheck,
  Database,
  FileText,
  Home,
  Keyboard,
  Lightbulb,
  LineChart,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  TriangleAlert,
  Users,
} from 'lucide-react';
import '../styles/app-polish.css';
import Brand from './Brand';
import CommandPalette from './CommandPalette';
import NotificationCenter from './NotificationCenter';
import RoleBadge from './RoleBadge';
import ShortcutsHelp from './ShortcutsHelp';
import { useAuth } from '../context/AuthContext';
import { useDatasets } from '../context/DatasetContext';
import { fetchHealth } from '../services/authService';
import { fetchAnomalies, fetchRecommendations } from '../services/insightsService';
import { selectSidebarCollapsed, toggleSidebar } from '../store/uiSlice';

// Grouped nav in the approved target order (Mosaic pattern, recreated):
// search lives centered in the top bar, profile at its right end.
// editOnly links are hidden from viewers; adminOnly links from everyone else.
const NAV_LINKS = [
  { icon: Home, label: 'Dashboard', to: '/dashboard' },
  { icon: Users, label: 'Customers', to: '/customers' },
  { icon: ClipboardCheck, label: 'Data quality', to: '/data-quality' },
  { icon: Database, label: 'Data management', to: '/data' },
  { icon: BrainCircuit, label: 'AI data analyst', to: '/ai' },
  { icon: LineChart, label: 'Forecasting', to: '/forecast' },
  { icon: TriangleAlert, label: 'Anomalies', to: '/anomalies', badgeKey: 'anomalies' },
  { icon: Lightbulb, label: 'Decision Studio', to: '/recommendations', badgeKey: 'recommendations' },
  { icon: FileText, label: 'Reports', to: '/reports' },
  { icon: Settings, label: 'Settings', to: '/settings' },
  { icon: ShieldCheck, label: 'Admin', to: '/admin', adminOnly: true },
];

const NAV_GROUPS = [
  { label: 'Overview', links: NAV_LINKS.slice(0, 4) },
  { label: 'Intelligence', links: NAV_LINKS.slice(4, 8) },
  { label: 'Workspace', links: NAV_LINKS.slice(8) },
];

const ROUTE_META = Object.fromEntries(NAV_LINKS.map((link) => [link.to, link]));

// "G then <letter>" navigation. Documented in ShortcutsHelp — keep in step.
const GO_TO_KEYS = {
  d: '/dashboard',
  m: '/data',
  a: '/ai',
  f: '/forecast',
  n: '/anomalies',
  c: '/recommendations',
  r: '/reports',
  s: '/settings',
};

function isTypingTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable ||
    Boolean(target.closest('[contenteditable="true"]'))
  );
}

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || '');

/**
 * Authenticated app frame. Props interface is unchanged for existing pages:
 * <AppShell title subtitle>{children}</AppShell>
 *
 * Collapsible sidebar (grouped, role-aware nav with real count badges) and a slim top bar: page title, centered search
 * opening the command palette, dataset switcher, notification bell, API
 * health pill and a compact profile menu. Owns sidebar collapse, command
 * palette, keyboard shortcuts and back-to-top.
 */
export default function AppShell({ title, subtitle, children }) {
  const { user, logout, isAdmin, canEdit } = useAuth();
  const { datasets, selectedDatasetId, selectDataset } = useDatasets();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const sidebarCollapsed = useSelector(selectSidebarCollapsed);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [health, setHealth] = useState({ state: 'checking', service: '', timestamp: '' });
  const [showBackToTop, setShowBackToTop] = useState(false);
  const backToTopRef = useRef(false);
  // Real nav counts for the selected dataset; null = unknown/none -> hidden.
  const [navCounts, setNavCounts] = useState({ anomalies: null, recommendations: null });
  const menuRef = useRef(null);
  const menuButtonRef = useRef(null);
  const goPendingRef = useRef(false);
  const goTimerRef = useRef(null);

  const routeMeta = ROUTE_META[location.pathname];
  const isDashboard = location.pathname === '/dashboard';

  // Real backend health: on mount, then every 30 seconds.
  useEffect(() => {
    let cancelled = false;
    async function checkHealth() {
      try {
        const data = await fetchHealth();
        if (cancelled) return;
        const ok = !data?.status || ['ok', 'healthy', 'up'].includes(String(data.status).toLowerCase());
        setHealth({
          state: ok ? 'online' : 'offline',
          service: data?.service || '',
          timestamp: data?.timestamp || '',
        });
      } catch {
        if (!cancelled) setHealth({ state: 'offline', service: '', timestamp: '' });
      }
    }
    checkHealth();
    const timer = setInterval(checkHealth, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // Nav badges: real anomaly / recommendation counts for the selected
  // dataset (same services + response shapes the pages use). Any failure
  // or empty result hides that badge — never a fabricated number.
  useEffect(() => {
    if (!selectedDatasetId) {
      setNavCounts({ anomalies: null, recommendations: null });
      return undefined;
    }
    let cancelled = false;
    Promise.allSettled([
      fetchAnomalies(selectedDatasetId),
      fetchRecommendations(selectedDatasetId),
    ]).then(([anomalyResult, recommendationResult]) => {
      if (cancelled) return;
      const anomalyData = anomalyResult.status === 'fulfilled' ? anomalyResult.value : null;
      const recommendationData =
        recommendationResult.status === 'fulfilled' ? recommendationResult.value : null;
      setNavCounts({
        anomalies: anomalyData
          ? (anomalyData.total ?? anomalyData.anomalies?.length ?? null)
          : null,
        recommendations: recommendationData
          ? (recommendationData.recommendations?.length
            ?? recommendationData.total
            ?? (Array.isArray(recommendationData) ? recommendationData.length : null))
          : null,
      });
    });
    return () => { cancelled = true; };
  }, [selectedDatasetId]);

  // Back-to-top visibility from real page scroll. The sticky topbar is
  // always opaque (tokens.css), so it needs no scroll state; only update
  // React state when the boolean actually flips, never per scroll event
  // (per-event re-render of the shell was a scroll-ghosting contributor).
  useEffect(() => {
    function onScroll() {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const show = y > 480;
      if (show !== backToTopRef.current) {
        backToTopRef.current = show;
        setShowBackToTop(show);
      }
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const closeShortcuts = useCallback(() => setShortcutsOpen(false), []);

  // Global keyboard shortcuts. Single-key shortcuts never fire while typing,
  // with a modifier held, or while the palette / shortcuts dialog is open.
  useEffect(() => {
    function clearGoPending() {
      goPendingRef.current = false;
      if (goTimerRef.current) {
        clearTimeout(goTimerRef.current);
        goTimerRef.current = null;
      }
    }

    function onKeyDown(event) {
      const key = event.key.toLowerCase();

      if ((event.ctrlKey || event.metaKey) && key === 'k') {
        event.preventDefault();
        clearGoPending();
        setShortcutsOpen(false);
        setPaletteOpen((current) => !current);
        return;
      }

      if (event.key === 'Escape') {
        clearGoPending();
        setPaletteOpen(false);
        setShortcutsOpen(false);
        setMenuOpen(false);
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (paletteOpen || shortcutsOpen) return;
      if (isTypingTarget(event.target)) return;

      if (event.key === '?') {
        event.preventDefault();
        clearGoPending();
        setMenuOpen(false);
        setShortcutsOpen(true);
        return;
      }

      if (goPendingRef.current) {
        clearGoPending();
        const destination = GO_TO_KEYS[key];
        if (destination) {
          event.preventDefault();
          setMenuOpen(false);
          navigate(destination);
        }
        return;
      }

      if (key === 'g') {
        goPendingRef.current = true;
        goTimerRef.current = setTimeout(clearGoPending, 1000);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearGoPending();
    };
  }, [navigate, paletteOpen, shortcutsOpen]);

  // User menu: close on outside click (Escape is handled globally above).
  useEffect(() => {
    if (!menuOpen) return undefined;
    function onPointerDown(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [menuOpen]);

  function handleLogout() {
    setMenuOpen(false);
    logout();
    navigate('/', { replace: true });
  }

  const initials = (user?.name || 'S')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const firstName = (user?.name || '').trim().split(' ')[0] || 'Account';
  const healthLabel =
    health.state === 'online' ? 'API live' : health.state === 'offline' ? 'API offline' : 'Checking API…';

  // Pages that pass a greeting as their title get the route's own name
  // instead — the top bar shows one short, clear page title.
  const displayTitle = /^(welcome|good (morning|afternoon|evening))\b/i.test(String(title || ''))
    ? routeMeta?.label || 'Dashboard'
    : title;

  return (
    <div className={`dashboard-shell vintra-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="sidebar-syn sidebar-slim vintra-rail" aria-label="Primary navigation rail">
        <div className="sidebar-head">
          <span className="sidebar-brand">
            <Brand to="/dashboard" />
          </span>
          <button
            type="button"
            className="btn btn-ghost-syn btn-sm sidebar-toggle sidebar-toggle-compact flex-shrink-0"
            onClick={() => dispatch(toggleSidebar())}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        <nav className="sidebar-nav sidebar-nav-flat sidebar-nav-grouped" aria-label="Primary">
          {NAV_GROUPS
            .map((group) => ({
              ...group,
              links: group.links.filter((link) => (
                (!link.adminOnly || isAdmin) && (!link.editOnly || canEdit)
              )),
            }))
            .filter((group) => group.links.length > 0)
            .map((group) => (
            <div className="sidebar-group" key={group.label} role="group" aria-label={group.label}>
              <span className="sidebar-group-label" aria-hidden="true">{group.label}</span>
              {group.links.map(({ icon: Icon, label, to, badgeKey }) => {
                const count = badgeKey ? navCounts[badgeKey] : null;
                const showBadge = typeof count === 'number' && count > 0;
                return (
                  <NavLink
                    key={to}
                    to={to}
                    title={sidebarCollapsed ? label : undefined}
                    aria-label={showBadge ? `${label}, ${count}` : label}
                    className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
                  >
                    <span className="sidebar-icon" aria-hidden="true">
                      <Icon size={17} />
                    </span>
                    <span className="nav-label">{label}</span>
                    {showBadge && (
                      <span
                        className={`nav-badge${badgeKey === 'recommendations' ? ' ember' : ''}`}
                        aria-hidden="true"
                      >
                        {count > 99 ? '99+' : count}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

      </aside>

      <main className="dashboard-main" id="main-content" tabIndex={-1}>
        <div
          className={`topbar-syn sticky-topbar topbar-slim${isDashboard ? ' topbar-slim-dashboard' : ''}`}
        >
          <div className="topbar-heading topbar-heading-compact vintra-topbrand">
            <span className="vintra-brand-slot"><Brand to="/dashboard" /></span>
            <h1 className="page-title topbar-title-compact">{displayTitle}</h1>
            {subtitle && <p className="page-subtitle visually-hidden">{subtitle}</p>}
          </div>

          <button
            type="button"
            className="search-trigger search-trigger-centered"
            onClick={() => setPaletteOpen(true)}
            aria-haspopup="dialog"
            aria-label="Search anything — open command palette"
          >
            <Search size={16} className="search-trigger-icon" aria-hidden="true" />
            <span className="search-trigger-label">Search</span>
            <kbd className="kbd kbd-hint" aria-hidden="true">{isMac ? '⌘K' : 'Ctrl+K'}</kbd>
          </button>

          <div className="topbar-actions topbar-actions-compact">
            {datasets.length > 0 && (
              <span className="topbar-dataset">
                <label className="visually-hidden" htmlFor="topbar-dataset-select">Dataset</label>
                <select
                  id="topbar-dataset-select"
                  className="form-select"
                  value={selectedDatasetId || ''}
                  onChange={(event) => selectDataset(event.target.value)}
                  aria-label="Switch dataset"
                >
                  {datasets.map((dataset) => (
                    <option key={dataset.id} value={dataset.id}>
                      {dataset.originalFileName}
                    </option>
                  ))}
                </select>
              </span>
            )}

            <NotificationCenter />

            <span
              className={`health-pill health-pill-compact health-${health.state}`}
              title={
                health.state === 'online'
                  ? `Backend healthy${health.service ? ` · ${health.service}` : ''}${health.timestamp ? ` · ${health.timestamp}` : ''}`
                  : 'Backend health check failing — is the API running?'
              }
              role="status"
            >
              <span
                className={`status-dot ${health.state === 'online' ? 'online' : health.state === 'offline' ? 'offline' : ''}`}
                aria-hidden="true"
              />
              <span className="health-label">{healthLabel}</span>
            </span>

            <div className="user-menu position-relative" ref={menuRef}>
              <button
                ref={menuButtonRef}
                type="button"
                className="btn btn-ghost-syn topbar-profile-btn d-flex align-items-center gap-2"
                onClick={() => setMenuOpen((current) => !current)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={`Account menu for ${user?.name || 'user'}`}
              >
                <span className="avatar-syn avatar-syn-compact" aria-hidden="true">
                  {initials}
                </span>
                <span className="topbar-profile-name">{firstName}</span>
                <RoleBadge role={user?.role} />
                <ChevronDown size={15} className="topbar-profile-chevron" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div className="dropdown-syn" role="menu" aria-label="Account">
                  <div className="dropdown-syn-head px-3 py-2">
                    <div className="fw-semibold">{user?.name}</div>
                    <div className="text-muted-syn" style={{ fontSize: '0.85rem' }}>
                      {user?.email}
                    </div>
                    <RoleBadge role={user?.role} className="mt-1" />
                  </div>
                  <div className="glass-divider" aria-hidden="true" />
                  {isAdmin && (
                    <Link
                      to="/admin"
                      role="menuitem"
                      className="dropdown-syn-item"
                      onClick={() => setMenuOpen(false)}
                    >
                      <ShieldCheck size={16} aria-hidden="true" /> Admin
                    </Link>
                  )}
                  <Link
                    to="/settings"
                    role="menuitem"
                    className="dropdown-syn-item"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Settings size={16} aria-hidden="true" /> Settings
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    className="dropdown-syn-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setShortcutsOpen(true);
                    }}
                  >
                    <Keyboard size={16} aria-hidden="true" /> Keyboard shortcuts
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="dropdown-syn-item"
                    onClick={handleLogout}
                  >
                    <LogOut size={16} aria-hidden="true" /> Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        {children}
      </main>

      {showBackToTop && (
        <button
          type="button"
          className="back-to-top visible"
          onClick={() => window.scrollTo({ top: 0, behavior: 'auto' })}
          aria-label="Back to top"
        >
          <ArrowUp size={19} aria-hidden="true" />
        </button>
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenShortcuts={() => {
          setPaletteOpen(false);
          setShortcutsOpen(true);
        }}
      />
      <ShortcutsHelp open={shortcutsOpen} onClose={closeShortcuts} />
    </div>
  );
}
