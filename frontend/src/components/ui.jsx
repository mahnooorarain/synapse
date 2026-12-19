import { useRef } from 'react';
import useReveal from '../hooks/useReveal.js';
import useCountUp from '../hooks/useCountUp.js';

/**
 * Shared chart colour sequence for the professional graphite / teal theme.
 * Pages can import this so every chart speaks the same palette.
 */
export const CHART_COLORS = ['#14B8A6', '#F59E0B', '#38BDF8', '#10B981', '#94A3B8', '#F97316'];

/** Shared Recharts tooltip styling so every chart matches the design system. */
export const CHART_TOOLTIP_STYLE = {
  background: 'rgba(15, 21, 29, 0.97)',
  border: '1px solid rgba(148, 163, 184, 0.28)',
  borderRadius: 10,
  color: '#E8EEF4',
  boxShadow: '0 6px 20px -8px rgba(0, 0, 0, 0.5)',
  fontSize: '0.88rem',
};

/**
 * Custom Recharts tooltip: <Tooltip content={<ChartTooltip formatter={...} />} />
 * `formatter(value, name)` may return [displayValue, displayName] or a string.
 */
export function ChartTooltip({ active, payload, label, formatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip" role="status">
      {label != null && label !== '' && <div className="chart-tooltip-title">{label}</div>}
      {payload.map((entry) => {
        const formatted = formatter ? formatter(entry.value, entry.name, entry) : null;
        const [value, name] = Array.isArray(formatted)
          ? formatted
          : [formatted ?? entry.value, entry.name];
        return (
          <div className="chart-tooltip-row" key={`${entry.dataKey}-${entry.name}`}>
            <span className="chart-legend-swatch" style={{ background: entry.color || entry.fill || '#14B8A6' }} aria-hidden="true" />
            <span>{name}</span>
            <span className="chart-tooltip-value">{value}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Card with a mouse-tracking spotlight glow. Sets --mx/--my CSS vars
 * (consumed by .spotlight-card::before) on mousemove.
 * Usage: <SpotlightCard className="card-syn p-4">…</SpotlightCard>
 */
export function SpotlightCard({ as: Tag = 'div', className = '', children, onMouseMove, ...props }) {
  const ref = useRef(null);

  const handleMouseMove = (event) => {
    const el = ref.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      el.style.setProperty('--my', `${event.clientY - rect.top}px`);
    }
    onMouseMove?.(event);
  };

  return (
    <Tag ref={ref} className={`spotlight-card ${className}`.trim()} onMouseMove={handleMouseMove} {...props}>
      {children}
    </Tag>
  );
}

/** Shimmering loading placeholder. height/width accept number (px) or string. */
export function Skeleton({ height = 16, width = '100%', variant, className = '', style, ...props }) {
  const variantClass = variant ? `skeleton-${variant}` : '';
  return (
    <div
      className={`skeleton ${variantClass} ${className}`.trim()}
      style={{ height, width, ...style }}
      aria-hidden="true"
      {...props}
    />
  );
}

/**
 * Animated SVG quality ring. value is 0–100. Colour carries meaning:
 * teal/emerald for a healthy score, amber in the middle range, and a
 * restrained red only when quality is genuinely poor.
 */
export function QualityRing({ value, score, size = 120, label, sublabel, strokeWidth = 10 }) {
  const clamped = Math.max(0, Math.min(100, Number(value ?? score) || 0));
  const animated = useCountUp(clamped, 1100);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (animated / 100) * circumference;
  const gradientId = useRef(`ring-grad-${Math.random().toString(36).slice(2, 9)}`).current;
  const [strokeStart, strokeEnd] =
    clamped >= 75
      ? ['#14B8A6', '#10B981']
      : clamped >= 50
        ? ['#F59E0B', '#14B8A6']
        : ['#F87171', '#F59E0B'];

  return (
    <div className="ring-wrap" style={{ width: size, height: size }} role="img"
      aria-label={`${label || 'Score'}: ${Math.round(clamped)} out of 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={strokeStart} />
            <stop offset="100%" stopColor={strokeEnd} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke="rgba(148, 163, 184, 0.18)" strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke={`url(#${gradientId})`} strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ filter: `drop-shadow(0 0 5px ${strokeStart}59)` }}
        />
      </svg>
      <div className="ring-center">
        <span style={{ fontSize: size * 0.24, fontWeight: 800, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums', color: '#E8EEF4' }}>
          {Math.round(animated)}
          <span style={{ fontSize: size * 0.12, color: '#94A3B8', fontWeight: 650 }}>%</span>
        </span>
        {label && (
          <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#94A3B8' }}>
            {label}
          </span>
        )}
        {sublabel && <span style={{ fontSize: '0.78rem', color: '#94A3B8' }}>{sublabel}</span>}
      </div>
    </div>
  );
}

/**
 * Count-up number. `format` receives the current float and returns the
 * display string (defaults to a rounded, locale-grouped integer).
 */
export function AnimatedNumber({ value = 0, format, duration = 1100, className, prefix = '', suffix = '', ...props }) {
  const current = useCountUp(value, duration);
  const text = format ? format(current) : Math.round(current).toLocaleString('en-US');
  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums' }} {...props}>
      {prefix}{text}{suffix}
    </span>
  );
}

/** Reveal-on-scroll wrapper. `delay` is ms, exposed as --reveal-delay. */
export function Reveal({ children, delay = 0, className = '', as: Tag = 'div', style, ...props }) {
  const ref = useReveal();
  return (
    <Tag
      ref={ref}
      className={`reveal ${className}`.trim()}
      style={{ '--reveal-delay': `${delay}ms`, ...style }}
      {...props}
    >
      {children}
    </Tag>
  );
}

/** Dashed empty state with a teal icon. `action` is a node (e.g. a button/link). */
export function EmptyState({ icon: Icon, title, message, description, action, children, variant, className = '' }) {
  const text = message ?? description;
  return (
    <div className={`card-syn ${variant === 'error' ? 'error-state' : 'empty-state'} ${className}`.trim()} role={variant === 'error' ? 'alert' : undefined}>
      {Icon && (
        <div className="empty-icon mb-3">
          <Icon size={32} strokeWidth={1.8} />
        </div>
      )}
      {title && <h4 className="h4 fw-bold">{title}</h4>}
      {text && (
        <p className="mx-auto mb-0 text-muted-syn" style={{ maxWidth: 460 }}>{text}</p>
      )}
      {(action || children) && <div className="mt-4">{action || children}</div>}
    </div>
  );
}

/** Eyebrow + title + optional sub copy, for landing/dashboard sections. */
export function SectionHeading({ eyebrow, title, sub, align = 'center', className = '' }) {
  return (
    <div className={`${align === 'center' ? 'text-center' : ''} ${className}`.trim()}>
      {eyebrow && (
        <span className="eyebrow">
          {eyebrow}
        </span>
      )}
      {title && <h2 className="section-title mt-2">{title}</h2>}
      {sub && (
        <p className={`lead mt-2 ${align === 'center' ? 'mx-auto' : ''}`}
          style={align === 'center' ? { maxWidth: 640 } : undefined}>
          {sub}
        </p>
      )}
    </div>
  );
}

export default SpotlightCard;
