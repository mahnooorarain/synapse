import { Link } from 'react-router-dom';

/**
 * SYNAPSE brand lockup: connected synapse nodes (blue to cyan) on a flat
 * surface tile. Props interface unchanged: `to` defaults to the landing
 * page; optional `subtitle` stacks a small line under the wordmark.
 */
export default function Brand({ to = '/', className = '', subtitle = '' }) {
  return (
    <Link
      to={to}
      className={`brand-syn d-inline-flex align-items-center gap-2 ${className}`.trim()}
      aria-label="SYNAPSE home"
    >
      <span
        aria-hidden="true"
        className="brand-mark"
        style={{ display: 'inline-flex', width: 34, height: 34, flex: '0 0 auto' }}
      >
        <svg viewBox="0 0 40 40" width="34" height="34" role="presentation" focusable="false">
          <rect x="1" y="1" width="38" height="38" rx="10" fill="#12161F" />
          <rect
            x="1.5"
            y="1.5"
            width="37"
            height="37"
            rx="9.5"
            fill="none"
            stroke="#262D3D"
            strokeWidth="1"
          />
          {/* Synaptic connections */}
          <g stroke="rgba(76, 141, 255, 0.65)" strokeWidth="1.6" strokeLinecap="round">
            <line x1="12" y1="27" x2="19" y2="19" />
            <line x1="19" y1="19" x2="28" y2="12" />
            <line x1="12" y1="27" x2="20" y2="29" />
            <line x1="20" y1="29" x2="28" y2="12" />
            <line x1="19" y1="19" x2="20" y2="29" />
          </g>
          {/* Nodes */}
          <circle cx="12" cy="27" r="3.4" fill="#4C8DFF" />
          <circle cx="19" cy="19" r="2.7" fill="#22C7D6" />
          <circle cx="20" cy="29" r="2.2" fill="#7FB0FF" />
          <circle cx="28" cy="12" r="3.8" fill="#22C7D6" />
          <circle cx="28" cy="12" r="1.6" fill="#12161F" />
        </svg>
      </span>
      <span className="brand-text-wrap" style={{ color: '#E8EBF2' }}>
        <span className="brand-text" style={{ color: '#E8EBF2' }}>
          SYNAPSE
        </span>
        {subtitle && <span className="brand-subtitle">{subtitle}</span>}
      </span>
    </Link>
  );
}
