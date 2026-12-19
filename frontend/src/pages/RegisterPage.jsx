import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  BrainCircuit,
  Check,
  Circle,
  Eye,
  EyeOff,
  FileUp,
  LineChart,
  TriangleAlert,
  UserPlus,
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
          Start with a spreadsheet. <span className="hero-accent">Leave with a strategy.</span>
        </h2>
        <p className="text-muted-syn" style={{ maxWidth: 440 }}>
          Create your workspace, upload a sales file, and SYNAPSE builds the
          dashboard, forecast and recommendations for you.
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
                  <linearGradient id="auth-register-rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.38} />
                    <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#14B8A6"
                  fill="url(#auth-register-rev)"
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

/**
 * Advisory password strength (client-side only — the enforced rule stays
 * "at least 8 characters", exactly as before). Level 0–4 counts how many
 * of length / mixed case / digit / symbol are satisfied.
 */
function passwordChecks(password) {
  return [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'Upper and lower case letters', met: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { label: 'At least one number', met: /\d/.test(password) },
    { label: 'At least one symbol (e.g. ! @ #)', met: /[^A-Za-z0-9]/.test(password) },
  ];
}

const STRENGTH_LABELS = ['', 'Weak', 'Fair', 'Good', 'Strong'];
// Meter colours by level: slate (empty) -> amber -> teal -> emerald.
const STRENGTH_COLORS = ['#475569', '#F59E0B', '#F59E0B', '#14B8A6', '#10B981'];
const STRENGTH_WIDTHS = ['6%', '25%', '50%', '75%', '100%'];

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const checks = passwordChecks(form.password);
  const strengthLevel = checks.filter((check) => check.met).length;

  const update = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  function validate() {
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (form.password.length < 8) next.password = 'Password must be at least 8 characters.';
    if (form.confirmPassword !== form.password) next.confirmPassword = 'Passwords do not match.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');
    if (!validate()) return;
    setSubmitting(true);
    try {
      const authUser = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      const firstName = authUser?.name?.trim().split(/\s+/)[0];
      toast.success(
        firstName
          ? `Account created — welcome to SYNAPSE, ${firstName}`
          : 'Account created — welcome to SYNAPSE',
      );
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, 'Registration failed. Please try again.'));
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
              <span className="eyebrow">Get started</span>
              <h1 className="h3 fw-bold mt-2">Create your account</h1>
              <p className="text-muted-syn">Start turning business data into decisions.</p>

              {serverError && <div className="alert-syn-error mb-3" role="alert">{serverError}</div>}

              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-3">
                  <label htmlFor="name" className="form-label">Full name</label>
                  <input
                    id="name" name="name" type="text" autoComplete="name"
                    aria-invalid={Boolean(errors.name)}
                    className={`form-control form-control-syn ${errors.name ? 'is-invalid' : ''}`}
                    placeholder="Your name"
                    value={form.name} onChange={update('name')}
                  />
                  {errors.name && <div className="invalid-feedback d-block">{errors.name}</div>}
                </div>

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

                <div className="mb-3">
                  <label htmlFor="password" className="form-label">Password</label>
                  <div className="position-relative">
                    <input
                      id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby="password-strength"
                      className={`form-control form-control-syn ${errors.password ? 'is-invalid' : ''}`}
                      placeholder="At least 8 characters"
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

                  <div id="password-strength" className="mt-2">
                    <div
                      className="strength-meter"
                      role="meter"
                      aria-label="Password strength"
                      aria-valuemin={0}
                      aria-valuemax={4}
                      aria-valuenow={strengthLevel}
                      aria-valuetext={STRENGTH_LABELS[strengthLevel] || 'Not entered'}
                    >
                      <div
                        className="strength-fill"
                        data-level={strengthLevel}
                        style={{
                          width: STRENGTH_WIDTHS[strengthLevel],
                          background: STRENGTH_COLORS[strengthLevel],
                        }}
                      />
                    </div>
                    <div className="d-flex justify-content-between align-items-center mt-1">
                      <span className="text-muted-syn" style={{ fontSize: '0.8rem' }}>
                        {form.password
                          ? `Strength: ${STRENGTH_LABELS[strengthLevel]}`
                          : 'Use 8+ characters with mixed case, a number and a symbol.'}
                      </span>
                      <span className="text-muted-syn" style={{ fontSize: '0.8rem' }}>
                        {strengthLevel}/4
                      </span>
                    </div>
                    <ul className="list-unstyled row row-cols-1 row-cols-sm-2 g-1 mt-1 mb-0">
                      {checks.map((check) => (
                        <li
                          key={check.label}
                          className="d-flex align-items-center gap-2"
                          style={{
                            fontSize: '0.82rem',
                            color: check.met ? '#10B981' : undefined,
                            transition: 'color 0.25s ease',
                          }}
                        >
                          {check.met ? <Check size={15} /> : <Circle size={13} className="text-muted-syn" />}
                          <span className={check.met ? '' : 'text-muted-syn'}>{check.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mb-4">
                  <label htmlFor="confirmPassword" className="form-label">Confirm password</label>
                  <input
                    id="confirmPassword" name="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                    aria-invalid={Boolean(errors.confirmPassword)}
                    className={`form-control form-control-syn ${errors.confirmPassword ? 'is-invalid' : ''}`}
                    placeholder="Repeat your password"
                    value={form.confirmPassword} onChange={update('confirmPassword')}
                  />
                  {errors.confirmPassword && (
                    <div className="invalid-feedback d-block">{errors.confirmPassword}</div>
                  )}
                  {!errors.confirmPassword
                    && form.confirmPassword
                    && form.confirmPassword === form.password && (
                      <div className="d-flex align-items-center gap-1 mt-1" style={{ fontSize: '0.82rem', color: '#10B981' }}>
                        <Check size={15} /> Passwords match
                      </div>
                    )}
                </div>

                <button type="submit" className="btn btn-syn w-100" disabled={submitting}>
                  {submitting ? (
                    <><span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />Creating account…</>
                  ) : (
                    <><UserPlus size={18} className="me-2" />Create account</>
                  )}
                </button>
              </form>

              <div className="glass-divider my-4" />
              <p className="text-muted-syn text-center mb-0">
                Already have an account? <Link to="/login">Log in</Link>
              </p>
            </div>

            <p className="text-muted-syn text-center mt-3 mb-0" style={{ fontSize: '0.85rem' }}>
              Passwords are bcrypt-hashed; your datasets stay private to your account.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
