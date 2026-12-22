import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import Brand from '../components/Brand';
import { useAuth } from '../context/AuthContext';
import { TOKEN_KEY } from '../services/api';
import '../styles/landing.css';

/**
 * Landing spot after Google/GitHub OAuth: the backend redirects here with
 * ?token=<JWT> (same token as email login) or ?error=<message>.
 */
export default function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = params.get('token');
    const providerError = params.get('error');
    if (providerError || !token) {
      setError(providerError || 'Sign-in did not complete. Please try again.');
      return;
    }
    localStorage.setItem(TOKEN_KEY, token);
    // Clean the token out of the address bar/history immediately.
    window.history.replaceState({}, '', '/auth/callback');
    refreshUser()
      .then(() => navigate('/dashboard', { replace: true }))
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setError('Sign-in could not be verified. Please log in again.');
      });
  }, [params, navigate, refreshUser]);

  return (
    <div className="ln-auth">
      <main className="ln-auth-form-side" style={{ margin: '0 auto', maxWidth: 520 }}>
        <div className="ln-auth-form-inner">
          <Brand />
          <div className="ln-auth-card" style={{ marginTop: 24 }}>
            {error ? (
              <>
                <h1>Sign-in problem</h1>
                <p className="ln-auth-lead">{error}</p>
                <p className="ln-auth-switch">
                  <Link to="/login">Back to sign in</Link>
                </p>
              </>
            ) : (
              <>
                <h1>Signing you in</h1>
                <p className="ln-auth-lead">
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-label="Loading" />
                  Verifying your account…
                </p>
              </>
            )}
          </div>
          <p className="ln-auth-note">
            <ShieldCheck size={16} aria-hidden="true" /> Your datasets stay in your private workspace.
          </p>
        </div>
      </main>
    </div>
  );
}
