import { Link } from 'react-router-dom';

/**
 * SYNAPSE brand lockup: a neural-node mark (connected synapses forming an
 * upward signal) on a graphite tile — teal nodes with a single amber peak.
 * Props interface unchanged: `to` defaults to the landing page.
 */
export default function Brand({ to = '/', className = '' }) {
  return (
    <Link
      to={to}
      className={`brand-syn d-inline-flex align-items-center gap-2 ${className}`.trim()}
      aria-label="SYNAPSE home"
    >
      <span
        aria-hidden="true"
        className="brand-mark"
        style={{
          display: 'inline-flex',
          width: 38,
          height: 38,
          flex: '0 0 auto',
          filter: 'drop-shadow(0 6px 14px rgba(20, 184, 166, 0.28))',
        }}
      >
        <svg viewBox="0 0 40 40" width="38" height="38" role="presentation" focusable="false">
          <rect x="1" y="1" width="38" height="38" rx="11" fill="#0A0E13" />
          <rect
            x="1.5"
            y="1.5"
            width="37"
            height="37"
            rx="10.5"
            fill="none"
            stroke="rgba(20, 184, 166, 0.55)"
            strokeWidth="1"
          />
          {/* Synaptic connections */}
          <g stroke="rgba(20, 184, 166, 0.65)" strokeWidth="1.6" strokeLinecap="round">
            <line x1="12" y1="27" x2="19" y2="19" />
            <line x1="19" y1="19" x2="28" y2="12" />
            <line x1="12" y1="27" x2="20" y2="29" />
            <line x1="20" y1="29" x2="28" y2="12" />
            <line x1="19" y1="19" x2="20" y2="29" />
          </g>
          {/* Nodes */}
          <circle cx="12" cy="27" r="3.4" fill="#14B8A6" />
          <circle cx="19" cy="19" r="2.7" fill="#10B981" />
          <circle cx="20" cy="29" r="2.2" fill="#E8EEF4" />
          <circle cx="28" cy="12" r="3.8" fill="#F59E0B" />
          <circle cx="28" cy="12" r="1.6" fill="#0A0E13" />
        </svg>
      </span>
      <span>
        SYNAPSE<span className="brand-dot">.</span>
      </span>
    </Link>
  );
}
