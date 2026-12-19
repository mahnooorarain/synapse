import { useEffect, useRef } from 'react';
import { Keyboard, X } from 'lucide-react';

/**
 * Keyboard shortcuts help. Lists only shortcuts AppShell actually implements.
 * Keep this in step with the key handler in AppShell.jsx.
 */
export const SHORTCUT_GROUPS = [
  {
    label: 'General',
    rows: [
      { keys: ['Ctrl', 'K'], joiner: '+', action: 'Open / close the command palette' },
      { keys: ['?'], action: 'Open this shortcuts help' },
      { keys: ['Esc'], action: 'Close the palette, menus and dialogs' },
    ],
  },
  {
    label: 'Go to — press G, then a letter',
    rows: [
      { keys: ['G', 'D'], action: 'Dashboard' },
      { keys: ['G', 'M'], action: 'Data Management' },
      { keys: ['G', 'A'], action: 'AI Data Analyst' },
      { keys: ['G', 'F'], action: 'Forecasting' },
      { keys: ['G', 'N'], action: 'Anomalies' },
      { keys: ['G', 'C'], action: 'Recommendations' },
      { keys: ['G', 'R'], action: 'Reports' },
      { keys: ['G', 'S'], action: 'Settings' },
    ],
  },
];

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || '');

function KeyCap({ children }) {
  return <kbd className="kbd">{children}</kbd>;
}

export default function ShortcutsHelp({ open, onClose }) {
  const closeRef = useRef(null);
  const previouslyFocused = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    previouslyFocused.current = document.activeElement;
    const raf = requestAnimationFrame(() => closeRef.current?.focus());
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused.current instanceof HTMLElement) {
        previouslyFocused.current.focus();
        previouslyFocused.current = null;
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="shortcut-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="shortcut-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
      >
        <div className="d-flex align-items-start justify-content-between gap-3 mb-1">
          <h2 className="h5 fw-bold mb-0 d-flex align-items-center gap-2">
            <Keyboard size={20} aria-hidden="true" style={{ color: '#14B8A6' }} />
            Keyboard shortcuts
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="btn btn-ghost-syn btn-sm"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>
        <p className="mb-3" style={{ fontSize: '0.87rem', color: '#94A3B8' }}>
          Single-key shortcuts pause while you are typing in a field. Press{' '}
          <strong style={{ color: '#E8EEF4' }}>G</strong> then a letter within a second to jump
          between pages.
        </p>

        {SHORTCUT_GROUPS.map((group) => (
          <div key={group.label} className="mb-3">
            <div
              className="nav-section-label"
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: '#94A3B8',
                marginBottom: '0.45rem',
              }}
            >
              {group.label}
            </div>
            <ul className="list-unstyled mb-0">
              {group.rows.map((row) => (
                <li key={row.action} className="shortcut-row">
                  <span style={{ fontSize: '0.92rem' }}>{row.action}</span>
                  <span className="shortcut-keys">
                    {row.keys.map((key, index) => (
                      <span key={`${row.action}-${key}`} className="d-inline-flex align-items-center gap-1">
                        {index > 0 && (
                          <span aria-hidden="true" style={{ color: '#94A3B8', fontSize: '0.78rem' }}>
                            {row.joiner || 'then'}
                          </span>
                        )}
                        <KeyCap>{key === 'Ctrl' && isMac ? '⌘' : key}</KeyCap>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
