import { Link } from 'react-router-dom';
import { UploadCloud } from 'lucide-react';
import { EmptyState, Skeleton } from '../components/ui';
import { formatNumber } from '../utils/format';

/** Business fields the backend maps columns onto (same list as DataPage). */
export const FIELD_LABELS = [
  ['orderId', 'Order ID'],
  ['orderDate', 'Order date'],
  ['product', 'Product'],
  ['category', 'Category'],
  ['quantity', 'Quantity'],
  ['unitPrice', 'Unit price'],
  ['revenue', 'Revenue'],
  ['cost', 'Cost'],
  ['profit', 'Profit'],
  ['customerId', 'Customer ID'],
  ['region', 'Region'],
  ['paymentStatus', 'Payment status'],
];

export const FIELD_LABEL = Object.fromEntries(FIELD_LABELS);

/** Honest quality score: issues (missing + duplicates + invalid) per row. */
export function qualityScore(quality) {
  if (!quality || !quality.totalRows) return null;
  const issues =
    (quality.missingValues || 0) + (quality.duplicateRows || 0) + (quality.invalidRows || 0);
  return Math.max(0, Math.min(100, Math.round(100 - (issues / quality.totalRows) * 100)));
}

/** One stat card. Label stays on one line and is never truncated. */
export function StatCard({ icon: Icon, label, value, detail, accent }) {
  return (
    <article className="syn-b-stat">
      <div className="syn-b-stat-label" title={label}>
        {Icon && (
          <Icon size={16} aria-hidden="true" style={{ color: accent || '#8B98B8', flexShrink: 0 }} />
        )}
        <span>{label}</span>
      </div>
      <div className="syn-b-stat-value">{value}</div>
      {detail && <div className="syn-b-stat-detail">{detail}</div>}
    </article>
  );
}

export function StatRowSkeleton({ count = 4 }) {
  return (
    <div className="syn-b-stats" aria-label="Loading summary">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="skeleton" style={{ height: 104, borderRadius: 8 }} />
      ))}
    </div>
  );
}

/** Section card with a full, wrapping title and an optional header action. */
export function Section({ title, action, children, ariaLabel }) {
  return (
    <section className="card-syn syn-b-section" aria-label={ariaLabel || title}>
      <div className="syn-b-section-head">
        <h2 className="syn-b-section-title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Reserved-height row skeletons so loaded content does not jump. */
export function RowsSkeleton({ rows = 4, rowHeight = 40, label = 'Loading' }) {
  return (
    <div className="syn-b-rows-skeleton" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="skeleton" style={{ height: rowHeight, borderRadius: 8 }} />
      ))}
    </div>
  );
}

export function SectionError({ message, onRetry }) {
  return (
    <div className="syn-b-error" role="alert" style={{ marginBottom: 0 }}>
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-ghost-syn" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

/** Shown when the account has no dataset yet. Read-only safe for viewers. */
export function NoDatasetState() {
  return (
    <EmptyState
      icon={UploadCloud}
      title="Upload your first dataset"
      description="Sample file: sample-data/sample-sales.csv"
    >
      <Link to="/data" className="btn btn-syn">Go to data</Link>
    </EmptyState>
  );
}

export function datasetSubtitle(selectedDataset) {
  return selectedDataset
    ? `${selectedDataset.originalFileName} · ${formatNumber(selectedDataset.rowCount)} rows`
    : 'Upload a dataset to get started.';
}
