import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Activity } from 'lucide-react';
import ProtectedRoute from './components/ProtectedRoute';
import Toasts from './components/Toasts';

// Route-level code splitting keeps the first load fast (charts load with the landing page).
const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const DataPage = lazy(() => import('./pages/DataPage'));
const AiPage = lazy(() => import('./pages/AiPage'));
const ForecastPage = lazy(() => import('./pages/ForecastPage'));
const AnomaliesPage = lazy(() => import('./pages/AnomaliesPage'));
const RecommendationsPage = lazy(() => import('./pages/RecommendationsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function PageLoader() {
  return (
    <div
      className="page-loader d-flex flex-column justify-content-center align-items-center gap-3"
      style={{ minHeight: '100vh', background: '#0A0E13' }}
      role="status"
      aria-label="Loading SYNAPSE"
    >
      <span
        className="icon-chip brand-pulse"
        style={{
          width: 56,
          height: 56,
          borderRadius: 16,
          background: 'rgba(20, 184, 166, 0.12)',
          color: '#14B8A6',
          border: '1px solid rgba(20, 184, 166, 0.4)',
          boxShadow: 'none',
        }}
      >
        <Activity size={28} aria-hidden="true" />
      </span>
      <div className="fw-bold" style={{ letterSpacing: '0.18em', color: '#E8EEF4' }}>
        SYNAPSE<span style={{ color: '#14B8A6' }}>.</span>
      </div>
      <div className="spinner-border spinner-border-sm" style={{ color: '#14B8A6' }} aria-hidden="true" />
      <span className="visually-hidden">Loading…</span>
    </div>
  );
}

const PROTECTED_ROUTES = [
  ['/dashboard', DashboardPage],
  ['/data', DataPage],
  ['/ai', AiPage],
  ['/forecast', ForecastPage],
  ['/anomalies', AnomaliesPage],
  ['/recommendations', RecommendationsPage],
  ['/reports', ReportsPage],
  ['/settings', SettingsPage],
];

export default function App() {
  return (
    <>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          {PROTECTED_ROUTES.map(([path, Page]) => (
            <Route
              key={path}
              path={path}
              element={(
                <ProtectedRoute>
                  <Page />
                </ProtectedRoute>
              )}
            />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      {/* Global toast stack (Redux ui slice) — available on every route. */}
      <Toasts />
    </>
  );
}
