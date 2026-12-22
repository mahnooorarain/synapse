import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
} from 'recharts';
import Brand from '../components/Brand';
import OAuthButtons from '../components/OAuthButtons';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';
import '../styles/landing.css';

// Clearly-labelled SAMPLE series for the decorative preview only.
const samplePreview = [
  { month: 'Jul', revenue: 18400 },
  { month: 'Aug', revenue: 21300 },
  { month: 'Sep', revenue: 19800 },
  { month: 'Oct', revenue: 24700 },
  { month: 'Nov', revenue: 28900 },
  { month: 'Dec', revenue: 32600 },
];

const authPoints = [
  'KPIs calculated from your own dataset',
  'AI answers with the evidence shown',
  'Admin, Analyst and Viewer roles',
];

function AuthVisual() {
  return (
    <aside className="ln-auth-visual">
      <div className="ln-auth-visual-inner">
        <Brand />
        <p className="ln-auth-visual-title">Your sales data, explained with evidence.</p>
        <div className="ln-auth-preview">
          <div className="ln-mini-head">
            <span>Revenue</span>
            <span className="ln-sample-tag">Sample preview</span>
          </div>
          <div className="ln-auth-kpis" aria-hidden="true">
            <div>
              <div className="ln-auth-kpi-label">Revenue</div>
              <div className="ln-auth-kpi-value">
                Rs 32,600<span className="ln-kpi-delta">+12.8%</span>
              </div>
            </div>
            <div>
              <div className="ln-auth-kpi-label">Orders</div>
              <div className="ln-auth-kpi-value">
                1,284<span className="ln-kpi-delta">+8.4%</span>
              </div>
            </div>
          </div>
          <div className="ln-auth-chart" aria-hidden="true">
            <ResponsiveContainer>
              <AreaChart data={samplePreview} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
                <defs>
                  <linearGradient id="ln-auth-login-rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FF6A2B" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#FF6A2B" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="ln-auth-login-stroke" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#FF6A2B" />
                    <stop offset="100%" stopColor="#FF6A2B" />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(35,41,54,0.9)" vertical={false} />
                <XAxis
                  dataKey="month"
                  stroke="#9AA3B2"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="url(#ln-auth-login-stroke)"
                  fill="url(#ln-auth-login-rev)"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <ul className="ln-auth-points">
          {authPoints.map((point) => (
            <li key={point}>
              <Check size={16} aria-hidden="true" /> {point}
            </li>
          ))}
        </ul>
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
      await login({ email: form.email.trim(), password: form.password });
      toast.success('Signed in');
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, 'Login failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="ln-auth">
      <div className="ln-auth-split">
        <AuthVisual />

        <main className="ln-auth-form-side">
          <div className="ln-auth-form-inner">
            <div className="ln-auth-topbar">
              <span className="d-lg-none"><Brand /></span>
              <Link to="/" className="ln-auth-back">
                <ArrowLeft size={16} aria-hidden="true" /> Back to home
              </Link>
            </div>

            <div className="ln-auth-card">
              <h1>Sign in</h1>
              <p className="ln-auth-lead">Use your workspace email and password.</p>

              {serverError && <div className="alert-syn-error mb-3" role="alert">{serverError}</div>}

              <OAuthButtons />

              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-3">
                  <label htmlFor="email" className="form-label">Email</label>
                  <input
                    id="email" name="email" type="email" autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                    className={`form-control form-control-syn ${errors.email ? 'is-invalid' : ''}`}
                    placeholder="you@company.com"
                    value={form.email} onChange={update('email')}
                  />
                  {errors.email && <div id="email-error" className="invalid-feedback d-block">{errors.email}</div>}
                </div>

                <div className="mb-4">
                  <label htmlFor="password" className="form-label">Password</label>
                  <div className="position-relative">
                    <input
                      id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? 'password-error' : undefined}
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
                  {errors.password && <div id="password-error" className="invalid-feedback d-block">{errors.password}</div>}
                </div>

                <button type="submit" className="ln-btn ln-btn-primary ln-btn-lg ln-auth-submit" disabled={submitting}>
                  {submitting ? (
                    <><span className="spinner-border spinner-border-sm" aria-hidden="true" />Logging in…</>
                  ) : (
                    <><LogIn size={18} />Log in</>
                  )}
                </button>
              </form>

              <div className="ln-auth-divider" />
              <p className="ln-auth-switch">
                New to SYNAPSE? <Link to="/register">Create an account</Link>
              </p>
            </div>

            <p className="ln-auth-note">
              <ShieldCheck size={16} aria-hidden="true" /> Your datasets stay in your private workspace.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
