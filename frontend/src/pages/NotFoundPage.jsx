import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, LayoutDashboard } from 'lucide-react';
import Brand from '../components/Brand';
import { useAuth } from '../context/AuthContext';

export default function NotFoundPage() {
  const { user } = useAuth();
  return (
    <div className="page-enter d-flex flex-column" style={{ minHeight: '100vh' }}>
      <header className="navbar-syn">
        <div className="container py-3">
          <Brand />
        </div>
      </header>
      <main className="container flex-grow-1 d-flex align-items-center justify-content-center py-5">
        <div className="text-center" style={{ maxWidth: 560 }}>
          <span className="empty-icon mb-4" style={{ color: '#14B8A6' }}>
            <Compass size={34} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="eyebrow mb-3">Error 404</div>
          <h1
            className="hero-title mb-3"
            style={{ fontSize: 'clamp(1.9rem, 4vw, 2.6rem)', lineHeight: 1.12, letterSpacing: '-0.02em', fontWeight: 750 }}
          >
            This page isn&apos;t in <span style={{ color: '#14B8A6' }}>your workspace</span>
          </h1>
          <p className="text-muted-syn lead mb-4" style={{ fontSize: '1.05rem', lineHeight: 1.65 }}>
            The link may be outdated, or the page may have moved. Your datasets,
            dashboards and reports are exactly where you left them.
          </p>
          <div className="d-flex gap-3 justify-content-center flex-wrap">
            <Link to="/" className="btn btn-ghost-syn d-inline-flex align-items-center gap-2">
              <ArrowLeft size={17} aria-hidden="true" /> Back to home
            </Link>
            <Link
              to={user ? '/dashboard' : '/login'}
              className="btn btn-syn d-inline-flex align-items-center gap-2"
            >
              <LayoutDashboard size={17} aria-hidden="true" />
              {user ? 'Open dashboard' : 'Sign in'}
            </Link>
          </div>
        </div>
      </main>
      <footer className="footer-syn">
        <div className="container py-4 text-muted-syn small">
          SYNAPSE — AI-powered business intelligence, predictive analytics and decision support.
        </div>
      </footer>
    </div>
  );
}
