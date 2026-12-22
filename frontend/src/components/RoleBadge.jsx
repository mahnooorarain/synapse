const ROLE_STYLES = {
  admin: {
    color: '#8B98B8',
    background: 'rgba(76,141,255,0.14)',
    border: '1px solid rgba(76,141,255,0.45)',
  },
  analyst: {
    color: '#2DD4BF',
    background: 'rgba(34,199,214,0.10)',
    border: '1px solid rgba(34,199,214,0.40)',
  },
  viewer: {
    color: '#9AA3B2',
    background: 'rgba(152,161,179,0.10)',
    border: '1px solid rgba(152,161,179,0.35)',
  },
};

export const ROLE_LABELS = { admin: 'Admin', analyst: 'Analyst', viewer: 'Viewer' };

export default function RoleBadge({ role, className = '' }) {
  const normalized = String(role || '').toLowerCase();
  if (!ROLE_LABELS[normalized]) return null;
  return (
    <span
      className={`chip ${className}`}
      style={{ ...ROLE_STYLES[normalized], fontSize: '0.75rem', padding: '0.12rem 0.55rem' }}
    >
      {ROLE_LABELS[normalized]}
    </span>
  );
}
