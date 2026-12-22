import { useEffect, useRef } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';

/**
 * Auth guard with optional role requirements:
 *   <ProtectedRoute>                       any signed-in user
 *   <ProtectedRoute requireEdit>           admin/analyst (viewers redirected)
 *   <ProtectedRoute requireAdmin>          admin only
 * A role failure redirects to the dashboard with an explanatory toast.
 */
export default function ProtectedRoute({ children, requireAdmin = false, requireEdit = false }) {
  const { user, loading, isAdmin, canEdit } = useAuth();
  const toast = useToast();
  const toastedRef = useRef(false);

  const forbidden = Boolean(user) && ((requireAdmin && !isAdmin) || (requireEdit && !canEdit));

  useEffect(() => {
    if (forbidden && !toastedRef.current) {
      toastedRef.current = true;
      toast.error(
        requireAdmin
          ? 'Admin access required — that page is for admins only.'
          : 'Viewer role is read-only — that page needs an Analyst or Admin account.',
      );
    }
  }, [forbidden, requireAdmin, toast]);

  if (loading) {
    return (
      <div
        className="page-loader d-flex justify-content-center align-items-center"
        style={{ minHeight: '100vh', background: '#0A0C10' }}
      >
        <div className="spinner-border" style={{ color: '#2DD4BF' }} role="status">
          <span className="visually-hidden">Loading…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (forbidden) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
