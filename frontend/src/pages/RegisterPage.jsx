import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Circle,
  Eye,
  EyeOff,
  ShieldCheck,
  UserPlus,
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

const STRENGTH_LABELS = ['', 'Weak', 'Fair', 'Good', 'Strong'];
const STRENGTH_WIDTHS = ['0%', '25%', '50%', '75%', '100%'];
const STRENGTH_COLORS = ['#5B6472', '#EF6B6B', '#F2B24C', '#2DD4BF', '#3DD6A5'];

function passwordChecks(password) {
  return [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'Uppercase and lowercase', met: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { label: 'A number', met: /\d/.test(password) },
    { label: 'A symbol', met: /[^A-Za-z0-9]/.test(password) },
  ];
}

const ROLE_OPTIONS = [
  {
    value: 'admin', label: 'Admin', icon: ShieldCheck,
    description: 'Full access, including user management and the activity log.',
  },
  {
    value: 'analyst', label: 'Analyst', icon: BarChart3,
    description: 'Upload data, ask AI, forecast and export reports.',
  },
  {
    value: 'viewer', label: 'Viewer', icon: Eye,
    description: 'Read-only: view the dashboard, data and reports.',
  },
];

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
  'Upload CSV or Excel, paste rows, or link a Google Sheet',
  'Forecasts and anomalies from your own numbers',
  'Reports you can export and share',
];

function AuthVisual() {
  return (
    <aside className="ln-auth-visual">
      <div className="ln-auth-visual-inner">
        <Brand />
        <p className="ln-auth-visual-title">Start with a spreadsheet. Leave with a strategy.</p>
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
                  <linearGradient id="ln-auth-register-rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FF6A2B" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#FF6A2B" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="ln-auth-register-stroke" x1="0" y1="0" x2="1" y2="0">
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
                  stroke="url(#ln-auth-register-stroke)"
                  fill="url(#ln-auth-register-rev)"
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

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '', role: 'analyst' });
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
        role: form.role,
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
              <h1>Create your account</h1>
              <p className="ln-auth-lead">Create your workspace and bring your first dataset.</p>

              {serverError && <div className="alert-syn-error mb-3" role="alert">{serverError}</div>}

              <OAuthButtons />

              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-3">
                  <label htmlFor="name" className="form-label">Full name</label>
                  <input
                    id="name" name="name" type="text" autoComplete="name"
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? 'name-error' : undefined}
                    className={`form-control form-control-syn ${errors.name ? 'is-invalid' : ''}`}
                    placeholder="Your name"
                    value={form.name} onChange={update('name')}
                  />
                  {errors.name && <div id="name-error" className="invalid-feedback d-block">{errors.name}</div>}
                </div>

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

                <div className="mb-3">
                  <label htmlFor="password" className="form-label">Password</label>
                  <div className="position-relative">
                    <input
                      id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? 'password-error password-strength' : 'password-strength'}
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
                  {errors.password && <div id="password-error" className="invalid-feedback d-block">{errors.password}</div>}

                  <div id="password-strength" className="ln-strength">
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
                    <div className="ln-strength-meta">
                      <span>
                        {form.password
                          ? `Strength: ${STRENGTH_LABELS[strengthLevel]}`
                          : '8+ characters.'}
                      </span>
                      <span>{strengthLevel}/4</span>
                    </div>
                    <ul className="ln-checks">
                      {checks.map((check) => (
                        <li key={check.label} className={check.met ? 'is-met' : ''}>
                          {check.met
                            ? <Check size={15} aria-hidden="true" />
                            : <Circle size={13} aria-hidden="true" />}
                          <span>{check.label}</span>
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
                    aria-describedby={errors.confirmPassword ? 'confirm-password-error' : undefined}
                    className={`form-control form-control-syn ${errors.confirmPassword ? 'is-invalid' : ''}`}
                    placeholder="Repeat your password"
                    value={form.confirmPassword} onChange={update('confirmPassword')}
                  />
                  {errors.confirmPassword && (
                    <div id="confirm-password-error" className="invalid-feedback d-block">{errors.confirmPassword}</div>
                  )}
                  {!errors.confirmPassword
                    && form.confirmPassword
                    && form.confirmPassword === form.password && (
                      <div className="ln-match">
                        <Check size={15} aria-hidden="true" /> Passwords match
                      </div>
                    )}
                </div>

                <fieldset className="mb-4">
                  <legend className="form-label">Role</legend>
                  <div className="ln-roles" role="radiogroup" aria-label="Account role">
                    {ROLE_OPTIONS.map(({ value, label, icon: Icon, description }) => {
                      const selected = form.role === value;
                      return (
                        <label
                          key={value}
                          className={`ln-role${selected ? ' is-selected' : ''}`}
                        >
                          <input
                            type="radio"
                            name="role"
                            value={value}
                            checked={selected}
                            onChange={update('role')}
                          />
                          <span>
                            <span className="ln-role-name">
                              <Icon size={16} aria-hidden="true" />
                              {label}
                            </span>
                            <span className="ln-role-desc">{description}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <button type="submit" className="ln-btn ln-btn-primary ln-btn-lg ln-auth-submit" disabled={submitting}>
                  {submitting ? (
                    <><span className="spinner-border spinner-border-sm" aria-hidden="true" />Creating account…</>
                  ) : (
                    <><UserPlus size={18} />Create account</>
                  )}
                </button>
              </form>

              <div className="ln-auth-divider" />
              <p className="ln-auth-switch">
                Already have an account? <Link to="/login">Log in</Link>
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
