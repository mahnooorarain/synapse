import { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import AppShell from '../components/AppShell';
import { ROLE_LABELS } from '../components/RoleBadge';
import { EmptyState, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import { fetchActivity, fetchUsers, updateUserRole } from '../services/adminService';
import '../styles/inner-pages.css';

const ROLES = ['admin', 'analyst', 'viewer'];

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
}

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

export default function AdminPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [userRows, activityRows] = await Promise.all([fetchUsers(), fetchActivity(100)]);
      setUsers(userRows);
      setActivity(activityRows);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load admin data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleRoleChange(target, role) {
    if (role === target.role) return;
    setUpdatingId(target.id);
    try {
      const result = await updateUserRole(target.id, role);
      const updated = result?.user || result;
      setUsers((current) => current.map((row) => (
        row.id === target.id ? { ...row, ...(updated?.id ? updated : {}), role } : row
      )));
      toast.success(`${target.name || target.email} is now ${ROLE_LABELS[role]}.`);
      // The role change itself is logged server-side; refresh the log.
      fetchActivity(100).then(setActivity).catch(() => {});
    } catch (err) {
      // e.g. demoting the last admin — server message explains why.
      toast.error(getErrorMessage(err, 'Could not change that role.'));
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <AppShell title="Admin">
      <div className="page-enter syn-inner syn-page-admin">

        {error && (
          <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert">
            <span>{error}</span>
            <button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={load}>
              Retry
            </button>
          </div>
        )}
          <section className="card-syn premium-card p-4 mb-4" aria-labelledby="admin-users">
            <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
              <h2 id="admin-users" className="section-title h5 fw-bold mb-0">
                <Users size={19} className="me-2" style={{ color: '#FF6A2B' }} aria-hidden="true" />
                Users
              </h2>
              <div className="d-flex align-items-center gap-2">
                {!loading && <span className="chip" style={{ fontVariantNumeric: 'tabular-nums' }}>{users.length} users</span>}
                <button
                  type="button"
                  className="btn btn-ghost-syn btn-sm"
                  onClick={load}
                  disabled={loading}
                  aria-label="Refresh admin data"
                >
                  <RefreshCw size={14} className="me-1" aria-hidden="true" />Refresh
                </button>
              </div>
            </div>

            {loading ? (
              <div className="d-grid gap-2" aria-label="Loading users">
                {[0, 1, 2].map((i) => <Skeleton key={i} height={48} />)}
              </div>
            ) : users.length === 0 ? (
              <EmptyState icon={Users} title="No users yet" message="Registered users will appear here." />
            ) : (
              <div className="table-responsive">
                <table className="table-syn w-100">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Email</th>
                      <th scope="col">Role</th>
                      <th scope="col">Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((row) => {
                      const isSelf = row.id === user?.id;
                      return (
                        <tr key={row.id}>
                          <td className="fw-semibold">
                            {row.name || '—'}
                            {isSelf && <span className="text-muted-syn fw-normal"> (you)</span>}
                          </td>
                          <td className="text-muted-syn text-break">{row.email}</td>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <select
                                className="form-select form-control-syn"
                                style={{ width: 'auto', paddingBlock: '0.3rem' }}
                                value={row.role}
                                disabled={isSelf || updatingId === row.id}
                                title={isSelf ? 'You cannot change your own role' : `Change role for ${row.email}`}
                                aria-label={`Role for ${row.email}`}
                                onChange={(event) => handleRoleChange(row, event.target.value)}
                              >
                                {ROLES.map((role) => (
                                  <option key={role} value={role}>{ROLE_LABELS[role]}</option>
                                ))}
                              </select>
                              {updatingId === row.id && (
                                <span className="spinner-border spinner-border-sm" role="status" aria-label="Updating role" />
                              )}
                            </div>
                          </td>
                          <td className="text-muted-syn">{formatDate(row.createdAt)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-muted-syn mt-3 mb-0" style={{ fontSize: '0.86rem' }}>
              <ShieldCheck size={14} className="me-1" aria-hidden="true" />
              Your own role cannot be changed here, and the last admin cannot be demoted.
            </p>
          </section>
        
          <section className="card-syn premium-card p-4" aria-labelledby="admin-activity">
            <h2 id="admin-activity" className="section-title h5 fw-bold mb-3">
              <Activity size={19} className="me-2" style={{ color: '#FF6A2B' }} aria-hidden="true" />
              Activity log
            </h2>
            {loading ? (
              <div className="d-grid gap-2" aria-label="Loading activity">
                {[0, 1, 2].map((i) => <Skeleton key={i} height={48} />)}
              </div>
            ) : activity.length === 0 ? (
              <EmptyState icon={Activity} title="No activity yet" message="Logins, uploads and role changes will appear here." />
            ) : (
              <div className="table-responsive">
                <table className="table-syn w-100">
                  <thead>
                    <tr>
                      <th scope="col">Time</th>
                      <th scope="col">User</th>
                      <th scope="col">Action</th>
                      <th scope="col">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activity.map((entry) => (
                      <tr key={entry.id}>
                        <td className="text-muted-syn text-nowrap">{formatDateTime(entry.createdAt)}</td>
                        <td className="text-break">{entry.userEmail || '—'}</td>
                        <td><span className="chip" style={{ fontSize: '0.75rem' }}>{String(entry.action || '—').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}</span></td>
                        <td className="text-muted-syn text-break">{entry.detail || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        
      </div>
    </AppShell>
  );
}
