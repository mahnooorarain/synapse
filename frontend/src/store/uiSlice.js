import { createSlice } from '@reduxjs/toolkit';

/**
 * UI preferences + toast queue (Redux Toolkit — Lab 14).
 * Accent / density / sidebar state persist to localStorage and are mirrored
 * onto <html data-accent data-density> by the store subscriber (store/index.js),
 * Legacy persisted accent values are not in ACCENTS, so loadPrefs() migrates
 * them to the teal default automatically.
 * which the design system in index.css keys off.
 */

export const ACCENTS = ['teal', 'emerald', 'blue', 'amber', 'graphite'];
export const DENSITIES = ['comfortable', 'compact'];
export const UI_PREFS_KEY = 'synapse_ui_prefs';

const DEFAULT_PREFS = { accent: 'teal', density: 'comfortable', sidebarCollapsed: false };

function loadPrefs() {
  try {
    const raw = localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      accent: ACCENTS.includes(parsed?.accent) ? parsed.accent : DEFAULT_PREFS.accent,
      density: DENSITIES.includes(parsed?.density) ? parsed.density : DEFAULT_PREFS.density,
      sidebarCollapsed: Boolean(parsed?.sidebarCollapsed),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

let toastCounter = 0;

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    ...loadPrefs(),
    toasts: [], // [{ id, type: 'success'|'error'|'info'|'warning', message }]
  },
  reducers: {
    setAccent(state, action) {
      if (ACCENTS.includes(action.payload)) state.accent = action.payload;
    },
    setDensity(state, action) {
      if (DENSITIES.includes(action.payload)) state.density = action.payload;
    },
    toggleSidebar(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    setSidebarCollapsed(state, action) {
      state.sidebarCollapsed = Boolean(action.payload);
    },
    pushToast: {
      prepare({ type = 'info', message } = {}) {
        toastCounter += 1;
        return {
          payload: {
            id: `toast-${Date.now()}-${toastCounter}`,
            type: ['success', 'error', 'info', 'warning'].includes(type) ? type : 'info',
            message: String(message ?? ''),
          },
        };
      },
      reducer(state, action) {
        if (!action.payload.message) return;
        state.toasts.push(action.payload);
        // Keep the stack readable — drop the oldest beyond five.
        if (state.toasts.length > 5) state.toasts.splice(0, state.toasts.length - 5);
      },
    },
    dismissToast(state, action) {
      state.toasts = state.toasts.filter((toast) => toast.id !== action.payload);
    },
  },
});

export const {
  setAccent,
  setDensity,
  toggleSidebar,
  setSidebarCollapsed,
  pushToast,
  dismissToast,
} = uiSlice.actions;

export const selectAccent = (state) => state.ui.accent;
export const selectDensity = (state) => state.ui.density;
export const selectSidebarCollapsed = (state) => state.ui.sidebarCollapsed;
export const selectToasts = (state) => state.ui.toasts;

export default uiSlice.reducer;
