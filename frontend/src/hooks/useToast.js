import { useCallback, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { pushToast } from '../store/uiSlice';

/**
 * Toast helper for any page/component inside the Redux <Provider>:
 *
 *   const toast = useToast();
 *   toast.success('Dataset uploaded');
 *   toast.error('Upload failed');
 *   toast.info('Forecast regenerated');
 *
 * Toasts render in <Toasts /> (mounted globally in App.jsx) and auto-dismiss.
 */
export function useToast() {
  const dispatch = useDispatch();

  const success = useCallback(
    (message) => dispatch(pushToast({ type: 'success', message })),
    [dispatch],
  );
  const error = useCallback(
    (message) => dispatch(pushToast({ type: 'error', message })),
    [dispatch],
  );
  const info = useCallback(
    (message) => dispatch(pushToast({ type: 'info', message })),
    [dispatch],
  );

  return useMemo(() => ({ success, error, info }), [success, error, info]);
}

export default useToast;
