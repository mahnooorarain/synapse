import { configureStore } from '@reduxjs/toolkit';
import uiReducer, { UI_PREFS_KEY } from './uiSlice';

/**
 * Redux store (Lab 14). Only UI state lives here — auth and datasets stay in
 * their existing contexts. The subscriber persists appearance preferences and
 * mirrors them onto <html> so index.css can theme via
 * [data-theme="dark"] / [data-accent="…"] / [data-density="…"] selectors.
 */

function applyPrefsToDocument({ accent, density }) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = 'dark';
  document.documentElement.dataset.accent = accent;
  document.documentElement.dataset.density = density;
}

export const store = configureStore({
  reducer: { ui: uiReducer },
});

// Apply persisted prefs synchronously at startup (before first paint, since
// main.jsx imports the store before rendering) to avoid a theme flash.
applyPrefsToDocument(store.getState().ui);

let lastPersisted = '';
store.subscribe(() => {
  const { accent, density, sidebarCollapsed } = store.getState().ui;
  applyPrefsToDocument({ accent, density });
  const serialized = JSON.stringify({ theme: 'dark', accent, density, sidebarCollapsed });
  if (serialized === lastPersisted) return; // toast-only changes don't touch storage
  lastPersisted = serialized;
  try {
    localStorage.setItem(UI_PREFS_KEY, serialized);
  } catch {
    // Storage unavailable (private mode / quota) — prefs just won't persist.
  }
});

export default store;
