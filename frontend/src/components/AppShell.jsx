import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BrainCircuit,
  Database,
  FileText,
  LayoutDashboard,
  Lightbulb,
  LineChart,
  LogOut,
  TriangleAlert,
} from 'lucide-react';
import Brand from './Brand';
import { useAuth } from '../context/AuthContext';

const insightModules = [
  { icon: BrainCircuit, label: 'AI Data Analyst', to: '/ai' },
  { icon: LineChart, label: 'Forecasting', to: '/forecast' },
  { icon: TriangleAlert, label: 'Anomalies', to: '/anomalies' },
  { icon: Lightbulb, label: 'Recommendations', to: '/recommendations' },
  { icon: FileText, label: 'Reports', to: '/reports' },
];

export default function AppShell({ title, subtitle, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/', { replace: true });
  }

  const initials = (user?.name || 'S')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="dashboard-shell">
      <aside className="sidebar-syn">
        <div className="mb-4"><Brand to="/dashboard" /></div>
        <NavLink
          to="/dashboard"
          className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
        >
          <LayoutDashboard size={19} /> Dashboard
        </NavLink>
        <NavLink
          to="/data"
          className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
        >
          <Database size={19} /> Data Management
        </NavLink>
        {insightModules.map(({ icon: Icon, label, to }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
          >
            <Icon size={19} /> {label}
          </NavLink>
        ))}
        <div className="mt-auto pt-4">
          <button type="button" className="btn btn-ghost-syn w-100" onClick={handleLogout}>
            <LogOut size={17} className="me-2" />Log out
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <div className="topbar-syn">
          <div>
            <h1 className="h3 fw-bold mb-1">{title}</h1>
            {subtitle && <p className="text-muted-syn mb-0">{subtitle}</p>}
          </div>
          <div className="d-flex align-items-center gap-3">
            <div className="text-end">
              <div className="fw-semibold">{user?.name}</div>
              <div className="text-muted-syn" style={{ fontSize: '0.85rem' }}>
                {user?.email} · {user?.role}
              </div>
            </div>
            <span className="avatar-syn" aria-hidden="true">{initials}</span>
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}
