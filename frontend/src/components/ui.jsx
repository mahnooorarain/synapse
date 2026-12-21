import { useId } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

/**
 * Shared chart colour sequence: one blue/cyan accent family plus greys.
 * Semantic status colours (positive/warning/danger) are used separately.
 * Pages can import this so every chart speaks the same palette.
 */
export const CHART_COLORS = ['#4C8DFF', '#22C7D6', '#7FB0FF', '#2E6BE6', '#98A1B3', '#5B6B82'];

/** Shared Recharts tooltip styling so every chart matches the design system. */
export const CHART_TOOLTIP_STYLE = {
  background: '#1A2030',
  border: '1px solid #262D3D',
  borderRadius: 12,
  color: '#E8EBF2',
  boxShadow: '0 16px 40px -24px rgba(0, 0, 0, 0.7)',
  fontSize: '0.875rem',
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
            <span className="chart-legend-swatch" style={{ background: entry.color || entry.fill || '#4C8DFF' }} aria-hidden="true" />
            <span>{name}</span>
            <span className="chart-tooltip-value">{value}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Flat card wrapper (name kept for existing callers). The mouse-tracking
 * spotlight glow layer was removed: no absolutely-positioned duplicate
 * layers over content.
 */
export function SpotlightCard({ as: Tag = 'div', className = '', children, ...props }) {
  return <Tag className={className} {...props}>{children}</Tag>;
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
 * Static SVG quality ring. value is 0–100. Colour carries meaning:
 * cyan/aqua for a healthy score, gold in the middle range,
 * and a restrained muted red only when quality is genuinely poor.
 */
export function QualityRing({ value, score, size = 120, label, sublabel, strokeWidth = 10 }) {
  const clamped = Math.max(0, Math.min(100, Number(value ?? score) || 0));
  const animated = clamped;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (animated / 100) * circumference;
  const stroke = clamped >= 75 ? '#4C8DFF' : clamped >= 50 ? '#F2B24C' : '#EF6B6B';

  return (
    <div className="ring-wrap" style={{ width: size, height: size }} role="img"
      aria-label={`${label || 'Score'}: ${Math.round(clamped)} out of 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke="#262D3D" strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke={stroke} strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="ring-center">
        <span style={{ fontSize: size * 0.24, fontWeight: 800, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums', color: '#E8EBF2' }}>
          {Math.round(animated)}
          <span style={{ fontSize: size * 0.12, color: '#98A1B3', fontWeight: 650 }}>%</span>
        </span>
        {label && (
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#98A1B3' }}>
            {label}
          </span>
        )}
        {sublabel && <span style={{ fontSize: '0.78rem', color: '#98A1B3' }}>{sublabel}</span>}
      </div>
    </div>
  );
}

/**
 * Static number (name kept for existing callers; count-up removed to stop
 * ghosted digits). `format` receives the value and returns the display
 * string (defaults to a rounded, locale-grouped integer).
 */
export function AnimatedNumber({ value = 0, format, className, prefix = '', suffix = '', ...props }) {
  const numeric = Number.isFinite(Number(value)) ? Number(value) : 0;
  const text = format ? format(numeric) : Math.round(numeric).toLocaleString('en-US');
  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums' }} {...props}>
      {prefix}{text}{suffix}
    </span>
  );
}

/** Plain wrapper (name kept for existing callers; reveal/stagger removed). */
export function Reveal({ children, className = '', as: Tag = 'div', style, ...props }) {
  const { delay, ...rest } = props;
  void delay;
  return <Tag className={className} style={style} {...rest}>{children}</Tag>;
}

/** Dashed empty state with a cyan icon. `action` is a node (e.g. a button/link). */
export function EmptyState({ icon: Icon, title, message, description, action, children, variant, className = '' }) {
  const text = message ?? description;
  return (
    <div className={`card-syn premium-card ${variant === 'error' ? 'error-state' : 'empty-state'} ${className}`.trim()} role={variant === 'error' ? 'alert' : undefined}>
      {Icon && (
        <div className="empty-icon mb-3" aria-hidden="true">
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

/** Delta chip: direction from sign of `value` (or explicit `direction`). */
export function DeltaChip({ value, direction, children, className = '' }) {
  const dir = direction || (Number(value) < 0 ? 'down' : Number(value) > 0 ? 'up' : 'neutral');
  const text = children ?? (value == null ? '' : `${Number(value) > 0 ? '+' : ''}${value}%`);
  return (
    <span className={`delta-chip ${dir} ${className}`.trim()}>
      {dir === 'up' && <ArrowUpRight size={14} aria-hidden="true" />}
      {dir === 'down' && <ArrowDownRight size={14} aria-hidden="true" />}
      {text}
    </span>
  );
}

/** Status pill: tone ok | warn | bad. */
export function StatusPill({ tone = 'ok', children, className = '', ...props }) {
  return <span className={`status-pill ${tone} ${className}`.trim()} {...props}>{children}</span>;
}

/**
 * KPI card. Backward-compatible superset of the page-local KPI
 * markup: label + large static value, optional icon, delta chip
 * (`delta` percent number or node), detail line, and a sparkline slot
 * (`sparkline` / `spark` node, or `sparkData` number[] for a built-in
 * cyan sparkline).
 */
export function KpiCard({
  icon: Icon, label, value, format, prefix, suffix, detail, delta, deltaLabel,
  sparkline, spark, sparkData, accent = '#4C8DFF', className = '', children, ...props
}) {
  const sparkId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  let sparkNode = sparkline ?? spark ?? null;
  if (!sparkNode && Array.isArray(sparkData) && sparkData.length > 1) {
    const nums = sparkData.map(Number).filter(Number.isFinite);
    if (nums.length > 1) {
      const min = Math.min(...nums); const max = Math.max(...nums);
      const span = max - min || 1;
      const points = nums.map((n, i) =>
        `${(i / (nums.length - 1)) * 100},${28 - ((n - min) / span) * 24}`).join(' ');
      void sparkId;
      sparkNode = (
        <svg viewBox="0 0 100 32" preserveAspectRatio="none" width="100%" height="32" aria-hidden="true">
            <polygon points={`0,32 ${points} 100,32`} fill={accent} fillOpacity="0.14" />
          <polyline points={points} fill="none" stroke={accent} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
      );
    }
  }
  return (
    <SpotlightCard className={`kpi-card kpi-card-premium premium-card dash-kpi p-3 h-100 ${className}`.trim()}
      style={{ '--kpi-accent': accent }} {...props}>
      <div className="d-flex align-items-center justify-content-between gap-2">
        <span className="micro-label ui-kpi-label" title={typeof label === 'string' ? label : undefined}>
          {Icon && <Icon size={15} className="me-1" style={{ color: accent }} aria-hidden="true" />}
          {label}
        </span>
        {delta != null && (typeof delta === 'object'
          ? delta
          : <DeltaChip value={delta}>{deltaLabel}</DeltaChip>)}
      </div>
      <div className="h3 fw-bold mb-0 mt-1 ui-kpi-value" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {typeof value === 'number'
          ? <AnimatedNumber value={value} format={format} prefix={prefix} suffix={suffix} />
          : value}
      </div>
      {detail && <div className="text-muted-syn mt-1" style={{ fontSize: '0.84rem' }}>{detail}</div>}
      {sparkNode && <div className="sparkline-wrap mt-2">{sparkNode}</div>}
      {children}
    </SpotlightCard>
  );
}

export default SpotlightCard;
