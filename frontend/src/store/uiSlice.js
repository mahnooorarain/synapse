import { createSlice } from '@reduxjs/toolkit';

/**
 * UI preferences + toast queue (Redux Toolkit — Lab 14).
 * Accent / density / sidebar state persist to localStorage and are mirrored
 * onto <html data-theme data-accent data-density> by the store subscriber
 * (store/index.js), which the design system in index.css keys off.
 * SYNAPSE is Slate dark-only: theme is always 'dark'. Persisted
 * legacy prefs (a light theme or a retired accent name) migrate to
 * ocean dark / cyan on load and the stored prefs are rewritten.
 */

export const ACCENTS = ['cyan', 'aqua', 'sky', 'gold', 'navy'];
// Retired accent names from earlier themes — all migrate to cyan.
const LEGACY_ACCENT_MIGRATION = {
  emerald: 'cyan',
  'sea-glass': 'cyan',
  champagne: 'cyan',
  forest: 'cyan',
  ivory: 'cyan',
};
export const DENSITIES = ['comfortable', 'compact'];
export const UI_PREFS_KEY = 'synapse_ui_prefs';

const DEFAULT_PREFS = { theme: 'dark', accent: 'cyan', density: 'comfortable', sidebarCollapsed: false };

function loadPrefs() {
  try {
    const raw = localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    const prefs = {
      theme: 'dark', // dark-only: any persisted legacy theme migrates to dark
      accent: ACCENTS.includes(parsed?.accent)
        ? parsed.accent
        : LEGACY_ACCENT_MIGRATION[parsed?.accent] || DEFAULT_PREFS.accent,
      density: DENSITIES.includes(parsed?.density) ? parsed.density : DEFAULT_PREFS.density,
      sidebarCollapsed: Boolean(parsed?.sidebarCollapsed),
    };
    if (parsed?.theme !== 'dark' || parsed?.accent !== prefs.accent) {
      try {
        localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
      } catch {
        // Storage unavailable — the in-memory dark theme still applies.
      }
    }
    return prefs;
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
    setTheme(state) {
      state.theme = 'dark';
    },
    setAccent(state, action) {
      if (ACCENTS.includes(action.payload)) state.accent = action.payload;
      else if (LEGACY_ACCENT_MIGRATION[action.payload]) {
        state.accent = LEGACY_ACCENT_MIGRATION[action.payload];
      }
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
  setTheme,
  setAccent,
  setDensity,
  toggleSidebar,
  setSidebarCollapsed,
  pushToast,
  dismissToast,
} = uiSlice.actions;

export const selectTheme = (state) => state.ui.theme;
export const selectAccent = (state) => state.ui.accent;
export const selectDensity = (state) => state.ui.density;
export const selectSidebarCollapsed = (state) => state.ui.sidebarCollapsed;
export const selectToasts = (state) => state.ui.toasts;

export default uiSlice.reducer;
