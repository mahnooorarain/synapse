import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowUp,
  BrainCircuit,
  ChevronDown,
  Database,
  FileText,
  History,
  Keyboard,
  LayoutDashboard,
  Lightbulb,
  LineChart,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  TriangleAlert,
} from 'lucide-react';
import Brand from './Brand';
import CommandPalette from './CommandPalette';
import NotificationCenter from './NotificationCenter';
import ShortcutsHelp from './ShortcutsHelp';
import { useAuth } from '../context/AuthContext';
import { fetchHealth } from '../services/authService';
import { selectSidebarCollapsed, toggleSidebar } from '../store/uiSlice';

const NAV_SECTIONS = [
  {
    label: 'Overview',
    links: [
      { icon: LayoutDashboard, label: 'Dashboard', to: '/dashboard' },
      { icon: Database, label: 'Data Management', to: '/data' },
    ],
  },
  {
    label: 'Intelligence',
    links: [
      { icon: BrainCircuit, label: 'AI Data Analyst', to: '/ai' },
      { icon: LineChart, label: 'Forecasting', to: '/forecast' },
      { icon: TriangleAlert, label: 'Anomalies', to: '/anomalies' },
      { icon: Lightbulb, label: 'Recommendations', to: '/recommendations' },
    ],
  },
  {
    label: 'Output',
    links: [{ icon: FileText, label: 'Reports', to: '/reports' }],
  },
  {
    label: 'Account',
    links: [{ icon: Settings, label: 'Settings', to: '/settings' }],
  },
];

// Route -> breadcrumb / recently-visited context, derived from the nav above.
const ROUTE_META = Object.fromEntries(
  NAV_SECTIONS.flatMap((section) =>
    section.links.map((link) => [link.to, { ...link, section: section.label }]),
  ),
);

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

const RECENT_KEY = 'synapse_recent_pages';
const RECENT_STORED = 5; // one extra so 4 remain after excluding the current page
const RECENT_SHOWN = 4;

function loadRecent() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((path) => ROUTE_META[path]))].slice(0, RECENT_STORED);
  } catch {
    return [];
  }
}

function greetingFor(date) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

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

const HEALTH_STYLES = {
  online: { color: '#10B981', borderColor: 'rgba(16, 185, 129, 0.45)', background: 'rgba(16, 185, 129, 0.1)' },
  offline: { color: '#F87171', borderColor: 'rgba(248, 113, 113, 0.45)', background: 'rgba(248, 113, 113, 0.1)' },
  checking: { color: '#F59E0B', borderColor: 'rgba(245, 158, 11, 0.45)', background: 'rgba(245, 158, 11, 0.1)' },
};

/**
 * Authenticated app frame. Props interface is unchanged for existing pages:
 * <AppShell title subtitle>{children}</AppShell>
 *
 * Owns: collapsible sidebar, sticky topbar (one small greeting + clock,
 * breadcrumb, page title), anomaly notifications, command palette,
 * keyboard shortcuts, recently visited pages and back-to-top.
 */
export default function AppShell({ title, subtitle, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const sidebarCollapsed = useSelector(selectSidebarCollapsed);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [health, setHealth] = useState({ state: 'checking', service: '', timestamp: '' });
  const [scrolled, setScrolled] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [recent, setRecent] = useState(loadRecent);
  const menuRef = useRef(null);
  const menuButtonRef = useRef(null);
  const goPendingRef = useRef(false);
  const goTimerRef = useRef(null);

  const routeMeta = ROUTE_META[location.pathname];

  // Clock + greeting. Minute precision is enough for the topbar.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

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

  // Sticky-topbar state + back-to-top visibility from real page scroll.
  useEffect(() => {
    function onScroll() {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      setScrolled(y > 8);
      setShowBackToTop(y > 480);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Recently visited pages: real route history in localStorage, newest
  // first, de-duplicated, known app routes only.
  useEffect(() => {
    if (!ROUTE_META[location.pathname]) return;
    setRecent((current) => {
      const next = [location.pathname, ...current.filter((path) => path !== location.pathname)]
        .slice(0, RECENT_STORED);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Storage unavailable (private mode) — the in-memory list still works.
      }
      return next;
    });
  }, [location.pathname]);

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
  const firstName = (user?.name || '').trim().split(/\s+/)[0] || 'there';
  const clock = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateLabel = now.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const healthLabel =
    health.state === 'online' ? 'API live' : health.state === 'offline' ? 'API offline' : 'Checking API…';

  // A greeting passed as the page title would duplicate the topbar greeting,
  // so fall back to the route's own name in that case.
  const displayTitle = /^(welcome|good (morning|afternoon|evening))\b/i.test(String(title || ''))
    ? routeMeta?.label || 'Dashboard'
    : title;

  const recentShown = recent
    .filter((path) => path !== location.pathname)
    .slice(0, RECENT_SHOWN);

  return (
    <div className={`dashboard-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
      <aside className="sidebar-syn">
        <div className="sidebar-head d-flex align-items-center justify-content-between gap-2 mb-4">
          <span className="sidebar-brand nav-label">
            <Brand to="/dashboard" />
          </span>
          <button
            type="button"
            className="btn btn-ghost-syn btn-sm sidebar-toggle flex-shrink-0"
            onClick={() => dispatch(toggleSidebar())}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Primary">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label} className="sidebar-section">
              <div className="nav-section-label" aria-hidden="true">{section.label}</div>
              {section.links.map(({ icon: Icon, label, to }) => (
                <NavLink
                  key={to}
                  to={to}
                  title={sidebarCollapsed ? label : undefined}
                  aria-label={label}
                  className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
                >
                  <Icon size={19} className="flex-shrink-0" aria-hidden="true" />
                  <span className="nav-label">{label}</span>
                </NavLink>
              ))}
            </div>
          ))}

          {recentShown.length > 0 && (
            <div className="sidebar-section">
              <div className="nav-section-label d-flex align-items-center gap-1" aria-hidden="true">
                <History size={12} aria-hidden="true" />
                <span className="nav-label">Recently visited</span>
              </div>
              {recentShown.map((path) => {
                const meta = ROUTE_META[path];
                const Icon = meta.icon;
                return (
                  <Link
                    key={path}
                    to={path}
                    title={sidebarCollapsed ? meta.label : undefined}
                    aria-label={`Recently visited: ${meta.label}`}
                    className="sidebar-link"
                    style={{ fontSize: '0.9rem' }}
                  >
                    <Icon size={16} className="flex-shrink-0" aria-hidden="true" style={{ color: '#94A3B8' }} />
                    <span className="nav-label">{meta.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </nav>

        <div className="mt-auto pt-4 sidebar-foot">
          <button
            type="button"
            className="btn btn-ghost-syn w-100 mb-1"
            onClick={() => setShortcutsOpen(true)}
            title={sidebarCollapsed ? 'Keyboard shortcuts' : undefined}
            aria-label="Open keyboard shortcuts help"
          >
            <Keyboard size={17} className="flex-shrink-0" aria-hidden="true" />
            <span className="nav-label ms-2">Shortcuts</span>
            <kbd className="kbd kbd-hint nav-label ms-auto" aria-hidden="true">?</kbd>
          </button>
          <button
            type="button"
            className="btn btn-ghost-syn w-100"
            onClick={handleLogout}
            title={sidebarCollapsed ? 'Log out' : undefined}
            aria-label="Log out"
          >
            <LogOut size={17} className="flex-shrink-0" aria-hidden="true" />
            <span className="nav-label ms-2">Log out</span>
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <div className={`topbar-syn sticky-topbar${scrolled ? ' scrolled' : ''}`}>
          <div className="topbar-heading">
            <nav aria-label="Breadcrumb">
              <ol className="breadcrumb-syn" style={{ marginBottom: '0.35rem', fontSize: '0.78rem' }}>
                <li>
                  <Link to="/dashboard">SYNAPSE</Link>
                </li>
                {routeMeta && (
                  <>
                    <li>{routeMeta.section}</li>
                    <li aria-current="page">{routeMeta.label}</li>
                  </>
                )}
              </ol>
            </nav>
            <h1
              className="mb-1"
              style={{
                fontSize: '1.375rem',
                fontWeight: 700,
                letterSpacing: '-0.02em',
                lineHeight: 1.25,
                color: '#E8EEF4',
              }}
            >
              {displayTitle}
            </h1>
            {subtitle && (
              <p
                className="mb-0"
                style={{ fontSize: '0.9rem', color: '#94A3B8', maxWidth: 640, lineHeight: 1.45 }}
              >
                {subtitle}
              </p>
            )}
          </div>

          <div className="topbar-actions d-flex align-items-center gap-3 flex-wrap">
            <div className="text-end d-none d-lg-block" aria-label={`${greetingFor(now)}, ${firstName}. ${dateLabel}, ${clock}`}>
              <div
                aria-hidden="true"
                style={{ fontSize: '0.85rem', fontWeight: 600, color: '#E8EEF4', lineHeight: 1.3 }}
              >
                {greetingFor(now)}, {firstName}
              </div>
              <div
                aria-hidden="true"
                style={{
                  fontSize: '0.78rem',
                  color: '#94A3B8',
                  lineHeight: 1.3,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {dateLabel} · {clock}
              </div>
            </div>

            <button
              type="button"
              className="search-trigger"
              onClick={() => setPaletteOpen(true)}
              aria-haspopup="dialog"
              aria-label="Open command palette"
            >
              <Search size={16} aria-hidden="true" />
              <span className="search-trigger-label">Search or jump to…</span>
              <kbd className="kbd kbd-hint">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
            </button>

            <NotificationCenter />

            <span
              className={`health-pill health-${health.state}`}
              style={HEALTH_STYLES[health.state]}
              title={
                health.state === 'online'
                  ? `Backend healthy${health.service ? ` · ${health.service}` : ''}${health.timestamp ? ` · ${health.timestamp}` : ''}`
                  : 'Backend health check failing — is the API running?'
              }
              role="status"
            >
              <span
                className={`status-dot ${health.state === 'online' ? 'online' : 'offline'}`}
                aria-hidden="true"
                style={{ background: HEALTH_STYLES[health.state].color }}
              />
              {healthLabel}
            </span>

            <div className="user-menu position-relative" ref={menuRef}>
              <button
                ref={menuButtonRef}
                type="button"
                className="btn btn-ghost-syn d-flex align-items-center gap-2"
                onClick={() => setMenuOpen((current) => !current)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={`Account menu for ${user?.name || 'user'}`}
              >
                <span
                  className="avatar-syn"
                  aria-hidden="true"
                  style={{
                    background: 'rgba(20, 184, 166, 0.16)',
                    color: '#14B8A6',
                    border: '1px solid rgba(20, 184, 166, 0.45)',
                    boxShadow: 'none',
                  }}
                >
                  {initials}
                </span>
                <span className="text-start d-none d-md-block">
                  <span className="d-block fw-semibold lh-sm" style={{ color: '#E8EEF4' }}>
                    {user?.name}
                  </span>
                  <span className="d-block lh-sm" style={{ fontSize: '0.8rem', color: '#94A3B8' }}>
                    {user?.email} · {user?.role}
                  </span>
                </span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  className="dropdown-syn"
                  role="menu"
                  aria-label="Account"
                  style={{
                    background: '#101722',
                    border: '1px solid rgba(148, 163, 184, 0.24)',
                    color: '#E8EEF4',
                  }}
                >
                  <div className="dropdown-syn-head px-3 py-2">
                    <div className="fw-semibold">{user?.name}</div>
                    <div style={{ fontSize: '0.85rem', color: '#94A3B8' }}>
                      {user?.email}
                    </div>
                    {user?.role && <span className="chip text-capitalize mt-1">{user.role}</span>}
                  </div>
                  <div className="glass-divider" aria-hidden="true" />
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
          style={{ color: '#14B8A6' }}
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
