import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';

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

function PageLoader() {
  return (
    <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh' }}>
      <div className="spinner-border" style={{ color: '#a855f7' }} role="status">
        <span className="visually-hidden">Loading…</span>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/dashboard"
          element={(
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/data"
          element={(
            <ProtectedRoute>
              <DataPage />
            </ProtectedRoute>
          )}
        />
        {[
          ['/ai', AiPage],
          ['/forecast', ForecastPage],
          ['/anomalies', AnomaliesPage],
          ['/recommendations', RecommendationsPage],
          ['/reports', ReportsPage],
        ].map(([path, Page]) => (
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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
