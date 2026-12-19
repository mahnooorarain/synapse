import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { dismissToast, selectToasts } from '../store/uiSlice';

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
  warning: TriangleAlert,
};

const TYPE_COLORS = {
  success: '#10B981',
  error: '#F87171',
  info: '#38BDF8',
  warning: '#F59E0B',
};

const AUTO_DISMISS_MS = 4500;

function ToastItem({ toast }) {
  const dispatch = useDispatch();
  const type = TYPE_COLORS[toast.type] ? toast.type : 'info';
  const Icon = ICONS[type];
  const color = TYPE_COLORS[type];

  useEffect(() => {
    const timer = setTimeout(() => dispatch(dismissToast(toast.id)), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [dispatch, toast.id]);

  return (
    <div
      className={`toast-item toast-${type} ${type}`}
      role="status"
      style={{
        background: 'rgba(10, 14, 19, 0.96)',
        borderColor: 'rgba(148, 163, 184, 0.28)',
        borderLeft: `3px solid ${color}`,
        color: '#E8EEF4',
      }}
    >
      <Icon
        size={18}
        className="toast-icon flex-shrink-0"
        aria-hidden="true"
        style={{ color }}
      />
      <span className="toast-message">{toast.message}</span>
      <button
        type="button"
        className="toast-close btn btn-sm p-0 ms-auto"
        aria-label="Dismiss notification"
        onClick={() => dispatch(dismissToast(toast.id))}
        style={{ color: '#94A3B8' }}
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Global toast stack — mounted once in App.jsx, fed by the Redux ui slice. */
export default function Toasts() {
  const toasts = useSelector(selectToasts);
  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
