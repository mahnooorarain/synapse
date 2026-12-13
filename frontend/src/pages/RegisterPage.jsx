import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, UserPlus } from 'lucide-react';
import Brand from '../components/Brand';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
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
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, 'Registration failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-md-8 col-lg-5">
            <div className="text-center mb-4"><Brand /></div>
            <div className="card-syn auth-card">
              <h1 className="h3 fw-bold">Create your account</h1>
              <p className="text-muted-syn">Start turning business data into decisions.</p>

              {serverError && <div className="alert-syn-error mb-3" role="alert">{serverError}</div>}

              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-3">
                  <label htmlFor="name" className="form-label">Full name</label>
                  <input
                    id="name" type="text" autoComplete="name"
                    className={`form-control form-control-syn ${errors.name ? 'is-invalid' : ''}`}
                    placeholder="Your name"
                    value={form.name} onChange={update('name')}
                  />
                  {errors.name && <div className="invalid-feedback d-block">{errors.name}</div>}
                </div>

                <div className="mb-3">
                  <label htmlFor="email" className="form-label">Email</label>
                  <input
                    id="email" type="email" autoComplete="email"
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
                      id="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                      className={`form-control form-control-syn ${errors.password ? 'is-invalid' : ''}`}
                      placeholder="At least 8 characters"
                      value={form.password} onChange={update('password')}
                    />
                    <button
                      type="button" className="password-toggle"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                  {errors.password && <div className="invalid-feedback d-block">{errors.password}</div>}
                </div>

                <div className="mb-4">
                  <label htmlFor="confirmPassword" className="form-label">Confirm password</label>
                  <input
                    id="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                    className={`form-control form-control-syn ${errors.confirmPassword ? 'is-invalid' : ''}`}
                    placeholder="Repeat your password"
                    value={form.confirmPassword} onChange={update('confirmPassword')}
                  />
                  {errors.confirmPassword && (
                    <div className="invalid-feedback d-block">{errors.confirmPassword}</div>
                  )}
                </div>

                <button type="submit" className="btn btn-syn w-100" disabled={submitting}>
                  {submitting ? (
                    <><span className="spinner-border spinner-border-sm me-2" />Creating account…</>
                  ) : (
                    <><UserPlus size={18} className="me-2" />Create account</>
                  )}
                </button>
              </form>

              <p className="text-muted-syn text-center mt-4 mb-0">
                Already have an account? <Link to="/login">Log in</Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
