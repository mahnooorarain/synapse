import { lazy, Suspense } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Activity } from 'lucide-react';
import ProtectedRoute from './components/ProtectedRoute';
import Toasts from './components/Toasts';

// Route-level code splitting keeps the first load fast (charts load with the landing page).
const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const AuthCallbackPage = lazy(() => import('./pages/AuthCallbackPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const DataQualityPage = lazy(() => import('./pages/DataQualityPage'));
const DataPage = lazy(() => import('./pages/DataPage'));
const AiPage = lazy(() => import('./pages/AiPage'));
const ForecastPage = lazy(() => import('./pages/ForecastPage'));
const AnomaliesPage = lazy(() => import('./pages/AnomaliesPage'));
const RecommendationsPage = lazy(() => import('./pages/RecommendationsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function PageLoader() {
  return (
    <div
      className="page-loader d-flex flex-column justify-content-center align-items-center gap-3"
      style={{ minHeight: '100vh', background: '#0A0C10' }}
      role="status"
      aria-label="Loading SYNAPSE"
    >
      <span
        className="icon-chip brand-pulse"
        style={{
          width: 56,
          height: 56,
          borderRadius: 16,
          background: 'rgba(255, 106, 43, 0.12)',
          color: '#FF6A2B',
          border: '1px solid rgba(255, 106, 43, 0.35)',
          boxShadow: 'none',
        }}
      >
        <Activity size={28} aria-hidden="true" />
      </span>
      <div className="fw-bold" style={{ letterSpacing: '0.18em', color: '#ECEEF2' }}>
        SYNAPSE
      </div>
      <div className="spinner-border spinner-border-sm" style={{ color: '#FF6A2B' }} aria-hidden="true" />
      <span className="visually-hidden">Loading…</span>
    </div>
  );
}

// Third element = role requirement: 'edit' (admin/analyst) or 'admin'.
// Viewers keep every read page (Dashboard, Customers, Data quality, Data,
// Reports (view) and Settings. Customers and Data quality are read-only
// pages, so they need no role requirement.
const PROTECTED_ROUTES = [
  ['/dashboard', DashboardPage],
  ['/customers', CustomersPage],
  ['/data-quality', DataQualityPage],
  ['/data', DataPage],
  ['/ai', AiPage],
  ['/forecast', ForecastPage],
  ['/anomalies', AnomaliesPage],
  ['/recommendations', RecommendationsPage],
  ['/reports', ReportsPage],
  ['/settings', SettingsPage],
  ['/admin', AdminPage, 'admin'],
];

export default function App() {
  const location = useLocation();
  return (
    <>
      <Suspense fallback={<PageLoader />}>
        {/* Keyed by pathname so each route change replays the page-enter
            transition (150ms opacity fade only, see tokens.css).
            Toasts stay outside so they never remount on navigation. */}
        <div key={location.pathname} className="page-transition">
        <Routes location={location}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          {PROTECTED_ROUTES.map(([path, Page, requirement]) => (
            <Route
              key={path}
              path={path}
              element={(
                <ProtectedRoute requireAdmin={requirement === 'admin'} requireEdit={requirement === 'edit'}>
                  <Page />
                </ProtectedRoute>
              )}
            />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </div>
      </Suspense>
      {/* Global toast stack (Redux ui slice) — available on every route. */}
      <Toasts />
    </>
  );
}
