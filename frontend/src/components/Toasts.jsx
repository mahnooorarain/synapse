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
  success: '#3DD6A5',
  error: '#EF6B6B',
  info: '#22C7D6',
  warning: '#F2B24C',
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
        background: '#1A2030',
        borderColor: '#262D3D',
        borderLeft: `3px solid ${color}`,
        color: '#E8EBF2',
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
        style={{ color: '#98A1B3' }}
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
