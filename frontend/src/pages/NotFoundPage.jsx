import { Link } from 'react-router-dom';
import { ArrowLeft, LayoutDashboard } from 'lucide-react';
import Brand from '../components/Brand';
import { useAuth } from '../context/AuthContext';
import '../styles/landing.css';

export default function NotFoundPage() {
  const { user } = useAuth();
  return (
    <div className="ln-404">
      <header className="ln-nav is-scrolled">
        <div className="ln-wrap ln-nav-inner">
          <Brand />
          <div className="ln-nav-actions">
            <Link
              to={user ? '/dashboard' : '/login'}
              className="ln-btn ln-btn-ghost ln-btn-sm"
            >
              {user ? 'Open dashboard' : 'Sign in'}
            </Link>
          </div>
        </div>
      </header>

      <main className="ln-404-main">
        <div className="ln-404-inner">
          <p className="ln-404-code" aria-hidden="true">404</p>
          <h1>This page isn&apos;t in your workspace</h1>
          <p>The link may be outdated, or the page may have moved.</p>
          <div className="ln-404-actions">
            <Link to="/" className="ln-btn ln-btn-ghost ln-btn-lg">
              <ArrowLeft size={18} aria-hidden="true" /> Back to home
            </Link>
            <Link
              to={user ? '/dashboard' : '/login'}
              className="ln-btn ln-btn-primary ln-btn-lg"
            >
              <LayoutDashboard size={18} aria-hidden="true" />
              {user ? 'Open dashboard' : 'Sign in'}
            </Link>
          </div>
        </div>
      </main>

      <footer className="ln-footer">
        <div className="ln-wrap ln-footer-inner">
          <Brand />
          <span className="ln-footer-note">Preview figures are sample data.</span>
        </div>
      </footer>
    </div>
  );
}
