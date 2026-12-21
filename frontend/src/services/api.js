import axios from 'axios';
import { store } from '../store';
import { pushToast } from '../store/uiSlice';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
export const TOKEN_KEY = 'synapse_token';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

// Attach the JWT (if present) to every request.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Role guard failures (403) always surface as a toast with the server's
// message, whichever page triggered the request. Identical messages are
// de-duplicated for a few seconds so parallel calls don't stack toasts.
let lastForbidden = { message: '', at: 0 };
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 403) {
      const message = getErrorMessage(error, 'You do not have permission to do that.');
      const now = Date.now();
      if (message !== lastForbidden.message || now - lastForbidden.at > 4000) {
        lastForbidden = { message, at: now };
        store.dispatch(pushToast({ type: 'error', message }));
      }
    }
    return Promise.reject(error);
  },
);

/** Turn any API/network error into one readable message for the UI. */
export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.response?.data?.message) {
    const message = error.response.data.message;
    return Array.isArray(message) ? message.join(' ') : message;
  }
  if (error?.code === 'ECONNABORTED') {
    return 'The server took too long to respond. Please try again.';
  }
  if (!error?.response) {
    return 'Cannot reach the SYNAPSE backend. Is it running on http://localhost:3000?';
  }
  return fallback;
}

export default api;
