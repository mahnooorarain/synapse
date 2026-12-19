import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  BrainCircuit,
  Check,
  Eye,
  EyeOff,
  FileUp,
  LineChart,
  LogIn,
  TriangleAlert,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
} from 'recharts';
import Brand from '../components/Brand';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';

// Clearly-labelled SAMPLE series for the decorative preview only.
const samplePreview = [
  { month: 'Jul', revenue: 18400 },
  { month: 'Aug', revenue: 21300 },
  { month: 'Sep', revenue: 19800 },
  { month: 'Oct', revenue: 24700 },
  { month: 'Nov', revenue: 28900 },
  { month: 'Dec', revenue: 32600 },
];

const capabilities = [
  { icon: FileUp, text: 'Upload CSV or Excel — columns mapped and cleaned automatically' },
  { icon: BarChart3, text: 'KPI dashboards computed by the backend from your real data' },
  { icon: BrainCircuit, text: 'AI analyst answers grounded in approved analytics evidence' },
  { icon: LineChart, text: 'Revenue forecasting with confidence ranges' },
  { icon: TriangleAlert, text: 'Anomaly detection ranked by severity' },
];

function AuthVisual() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setInterval(
      () => setActive((current) => (current + 1) % capabilities.length),
      3200,
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <aside className="auth-visual" aria-hidden="true">
      <div className="position-relative" style={{ zIndex: 1 }}>
        <Brand />
        <div className="text-muted-syn mt-5" style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase' }}>
          Business intelligence workspace
        </div>
        <h2 className="fw-bold mt-2 mb-3" style={{ fontSize: 'clamp(1.7rem, 2.6vw, 2.2rem)', lineHeight: 1.15, letterSpacing: '-0.02em' }}>
          Your data, <span className="hero-accent">thinking</span> with you.
        </h2>
        <p className="text-muted-syn" style={{ maxWidth: 440 }}>
          Dashboards, forecasts, anomaly alerts and an AI analyst — every number
          calculated from your uploaded dataset, never invented.
        </p>

        <ul className="list-unstyled mt-4 mb-0 d-grid gap-2">
          {capabilities.map(({ icon: Icon, text }, index) => (
            <li
              key={text}
              className={`auth-capability${index === active ? ' is-active' : ''}`}
            >
              <span className="icon-chip" style={{ width: 34, height: 34, flex: '0 0 auto' }}>
                <Icon size={17} />
              </span>
              <span style={{ fontSize: '0.95rem' }}>{text}</span>
              {index === active && <Check size={16} className="ms-auto" style={{ color: '#F59E0B' }} />}
            </li>
          ))}
        </ul>

        <div className="glass-syn p-3 mt-5" style={{ maxWidth: 460 }}>
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="text-muted-syn d-inline-flex align-items-center gap-2" style={{ fontSize: '0.82rem' }}>
              <span style={{ width: 16, height: 3, borderRadius: 2, background: '#14B8A6', display: 'inline-block' }} />
              Revenue trend
            </span>
            <span className="sample-tag">Sample preview</span>
          </div>
          <div style={{ width: '100%', height: 120 }}>
            <ResponsiveContainer>
              <AreaChart data={samplePreview} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
                <defs>
                  <linearGradient id="auth-login-rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.38} />
                    <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#14B8A6"
                  fill="url(#auth-login-rev)"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </aside>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const update = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  function validate() {
    const next = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (!form.password) next.password = 'Password is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');
    if (!validate()) return;
    setSubmitting(true);
    try {
      const authUser = await login({ email: form.email.trim(), password: form.password });
      const firstName = authUser?.name?.trim().split(/\s+/)[0];
      toast.success(firstName ? `Welcome back, ${firstName}` : 'Welcome back to SYNAPSE');
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, 'Login failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-wrap page-enter" style={{ padding: 0 }}>
      <div className="auth-split">
        <AuthVisual />

        <main className="auth-form-side">
          <div className="auth-form-inner">
            <div className="d-flex align-items-center justify-content-between mb-4">
              <span className="d-lg-none"><Brand /></span>
              <Link to="/" className="link-arrow text-muted-syn ms-auto">
                <ArrowLeft size={16} /> Back to home
              </Link>
            </div>

            <div className="card-syn auth-card">
              <span className="eyebrow">Sign in</span>
              <h1 className="h3 fw-bold mt-2">Welcome back</h1>
              <p className="text-muted-syn">Log in to your SYNAPSE workspace.</p>

              {serverError && <div className="alert-syn-error mb-3" role="alert">{serverError}</div>}

              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-3">
                  <label htmlFor="email" className="form-label">Email</label>
                  <input
                    id="email" name="email" type="email" autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    className={`form-control form-control-syn ${errors.email ? 'is-invalid' : ''}`}
                    placeholder="you@company.com"
                    value={form.email} onChange={update('email')}
                  />
                  {errors.email && <div className="invalid-feedback d-block">{errors.email}</div>}
                </div>

                <div className="mb-4">
                  <label htmlFor="password" className="form-label">Password</label>
                  <div className="position-relative">
                    <input
                      id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password"
                      aria-invalid={Boolean(errors.password)}
                      className={`form-control form-control-syn ${errors.password ? 'is-invalid' : ''}`}
                      placeholder="Your password"
                      value={form.password} onChange={update('password')}
                    />
                    <button
                      type="button" className="password-toggle"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                  {errors.password && <div className="invalid-feedback d-block">{errors.password}</div>}
                </div>

                <button type="submit" className="btn btn-syn w-100" disabled={submitting}>
                  {submitting ? (
                    <><span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />Logging in…</>
                  ) : (
                    <><LogIn size={18} className="me-2" />Log in</>
                  )}
                </button>
              </form>

              <div className="glass-divider my-4" />
              <p className="text-muted-syn text-center mb-0">
                New to SYNAPSE? <Link to="/register">Create an account</Link>
              </p>
            </div>

            <p className="text-muted-syn text-center mt-3 mb-0" style={{ fontSize: '0.85rem' }}>
              Secured with JWT authentication — you only ever see your own data.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
