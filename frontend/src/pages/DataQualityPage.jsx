import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, CheckCircle2, Columns3, Copy, Rows3,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import { fetchDatasetPreview } from '../services/dataService';
import { formatNumber } from '../utils/format';
import {
  FIELD_LABEL, FIELD_LABELS, NoDatasetState, RowsSkeleton, Section, SectionError,
  StatCard, StatRowSkeleton, datasetSubtitle, qualityScore,
} from './pageShared';
import '../styles/inner-pages.css';
import '../styles/scope-b.css';

/** Static quality ring in the locked palette. */
function QualityRingLocked({ score, size = 120 }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const stroke = clamped >= 90 ? '#3DD6A5' : clamped >= 70 ? '#F2B24C' : '#EF6B6B';
  return (
    <div
      className="position-relative flex-shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Data quality score: ${Math.round(clamped)} out of 100`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke="#232936" strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div
        className="position-absolute top-50 start-50 translate-middle text-center"
        aria-hidden="true"
      >
        <div style={{ fontSize: '1.6rem', fontWeight: 700, lineHeight: 1.1 }}>
          {Math.round(clamped)}
          <span style={{ fontSize: '0.85rem', color: '#9AA3B2', fontWeight: 600 }}>%</span>
        </div>
        <div style={{ fontSize: '0.72rem', color: '#9AA3B2', fontWeight: 600 }}>
          Quality score
        </div>
      </div>
    </div>
  );
}

function IssueBar({ label, value, totalRows, color }) {
  const percent = totalRows > 0 ? Math.min(100, ((value || 0) / totalRows) * 100) : 0;
  return (
    <div className="syn-b-issue">
      <div className="syn-b-issue-row">
        <span style={{ fontSize: '0.9rem' }}>{label}</span>
        <span className="fw-semibold">
          {formatNumber(value)}
          <span className="text-muted-syn fw-normal" style={{ marginLeft: 8, fontSize: '0.84rem' }}>
            {percent.toFixed(1)}% of rows
          </span>
        </span>
      </div>
      <div
        className="syn-b-bar"
        role="progressbar"
        aria-valuenow={Math.round(percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label}: ${formatNumber(value)}`}
      >
        <div className="syn-b-bar-fill" style={{ width: `${percent}%`, background: color }} />
      </div>
    </div>
  );
}

/**
 * Data quality: profiling summary, missing / duplicate / invalid breakdown
 * and the column mapping summary, all from GET /datasets/:id/preview.
 * Read-only page; fixing the mapping stays in data management (editors).
 */
export default function DataQualityPage() {
  const { canEdit } = useAuth();
  const { datasets, selectedDataset, selectedDatasetId, loading: datasetsLoading } = useDatasets();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!selectedDatasetId) return;
    setLoading(true);
    setError('');
    try {
      // Small preview limit: this page needs quality + mapping, not rows.
      setDetail(await fetchDatasetPreview(selectedDatasetId, 1));
    } catch (err) {
      setDetail(null);
      setError(getErrorMessage(err, 'Could not load data quality for this dataset.'));
    } finally {
      setLoading(false);
    }
  }, [selectedDatasetId]);

  useEffect(() => {
    setDetail(null);
    load();
  }, [load]);

  const quality = detail?.qualitySummary || selectedDataset?.qualitySummary || null;
  const mapping = detail?.mapping || {};
  const columns = detail?.columns || quality?.columns || [];
  const score = qualityScore(quality);
  const mappedCount = FIELD_LABELS.filter(([field]) => mapping[field]).length;
  const unmappedColumns = quality?.unmappedColumns
    || columns.filter((column) => !Object.values(mapping).includes(column));
  const totalIssues = quality
    ? (quality.missingValues || 0) + (quality.duplicateRows || 0) + (quality.invalidRows || 0)
    : null;

  const missingByField = useMemo(() => {
    const entries = Object.entries(quality?.missingByField || {})
      .filter(([, value]) => typeof value === 'number')
      .sort((a, b) => b[1] - a[1]);
    return entries;
  }, [quality]);

  const invalidDetail = quality ? [
    ['Invalid numeric values', quality.invalidNumericValues],
    ['Invalid dates', quality.invalidDates],
    ['Negative quantities', quality.negativeQuantities],
  ].filter(([, value]) => typeof value === 'number') : [];

  return (
    <AppShell title="Data quality" subtitle={datasetSubtitle(selectedDataset)}>
      <div className="page-enter syn-inner syn-b syn-page-data-quality">
        {!datasetsLoading && datasets.length === 0 && <NoDatasetState />}

        {datasets.length > 0 && (
          <>
            {loading && !detail ? (
              <StatRowSkeleton />
            ) : (
              <div className="syn-b-stats">
                <StatCard
                  icon={CheckCircle2}
                  label="Quality score"
                  accent="#3DD6A5"
                  value={score === null ? '—' : `${score}%`}
                  detail={score === null
                    ? 'This dataset has not been profiled yet'
                    : score >= 90
                      ? <span className="up">Clean dataset</span>
                      : score >= 70
                        ? <span className="warn">Some issues to review</span>
                        : <span className="down">Needs cleaning</span>}
                />
                <StatCard
                  icon={Rows3}
                  label="Rows processed"
                  accent="#8B98B8"
                  value={formatNumber(quality?.totalRows ?? selectedDataset?.rowCount)}
                  detail={columns.length > 0 ? `${formatNumber(columns.length)} columns` : undefined}
                />
                <StatCard
                  icon={AlertTriangle}
                  label="Total issues"
                  accent="#F2B24C"
                  value={formatNumber(totalIssues)}
                  detail={quality
                    ? `${formatNumber(quality.missingValues)} missing · ${formatNumber(quality.duplicateRows)} duplicates · ${formatNumber(quality.invalidRows)} invalid`
                    : undefined}
                />
                <StatCard
                  icon={Columns3}
                  label="Mapped fields"
                  accent="#2DD4BF"
                  value={`${mappedCount} / ${FIELD_LABELS.length}`}
                  detail={error && !detail
                    ? 'Unavailable right now'
                    : unmappedColumns.length > 0
                    ? `${formatNumber(unmappedColumns.length)} unmapped columns`
                    : 'Every column is mapped'}
                />
              </div>
            )}

            {error && (
              <div className="syn-b-error" role="alert">
                <span>{error}</span>
                <button type="button" className="btn btn-sm btn-ghost-syn" onClick={load}>
                  Retry
                </button>
              </div>
            )}

            <div className="row g-3" style={{ marginBottom: 0 }}>
              <div className="col-lg-5">
                <Section title="Quality summary">
                  {loading && !detail && (
                    <div className="d-flex align-items-center gap-3" aria-label="Loading quality summary">
                      <Skeleton className="skeleton" style={{ height: 120, width: 120, borderRadius: '50%' }} />
                      <div className="flex-grow-1">
                        <RowsSkeleton rows={3} rowHeight={24} label="Loading quality summary" />
                      </div>
                    </div>
                  )}
                  {!loading && !quality && !error && (
                    <p className="syn-b-empty">This dataset has not been profiled yet.</p>
                  )}
                  {quality && (
                    <div className="d-flex align-items-center gap-3 flex-wrap">
                      {score !== null && <QualityRingLocked score={score} />}
                      <div style={{ minWidth: 200, flex: 1 }}>
                        <div className="fw-bold" style={{ marginBottom: 8 }}>
                          {formatNumber(quality.totalRows)} rows profiled
                        </div>
                        <p className="syn-b-note">
                          {formatNumber(quality.missingValues)} missing values,{' '}
                          {formatNumber(quality.duplicateRows)} duplicate rows and{' '}
                          {formatNumber(quality.invalidRows)} invalid rows were found
                          during import.
                        </p>
                        {(quality.derivedRevenueRows > 0 || quality.derivedProfitRows > 0) && (
                          <p className="syn-b-note" style={{ marginTop: 8 }}>
                            Derived during import: revenue on{' '}
                            {formatNumber(quality.derivedRevenueRows)} rows, profit on{' '}
                            {formatNumber(quality.derivedProfitRows)} rows.
                          </p>
                        )}
                        <div style={{ marginTop: 16 }}>
                          {canEdit ? (
                            <Link to="/data">
                              Fix mapping in data management <ArrowRight size={13} aria-hidden="true" />
                            </Link>
                          ) : (
                            <span className="syn-b-note">
                              Viewer role is read-only — mapping changes need an Analyst or Admin account.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </Section>
              </div>

              <div className="col-lg-7">
                <Section title="Missing, duplicate and invalid rows">
                  {loading && !detail && (
                    <RowsSkeleton rows={3} rowHeight={52} label="Loading issue breakdown" />
                  )}
                  {!loading && !quality && !error && (
                    <p className="syn-b-empty">No profiling data for this dataset.</p>
                  )}
                  {quality && (
                    <>
                      <IssueBar
                        label="Missing values"
                        value={quality.missingValues}
                        totalRows={quality.totalRows}
                        color="#F2B24C"
                      />
                      <IssueBar
                        label="Duplicate rows"
                        value={quality.duplicateRows}
                        totalRows={quality.totalRows}
                        color="#8B98B8"
                      />
                      <IssueBar
                        label="Invalid rows"
                        value={quality.invalidRows}
                        totalRows={quality.totalRows}
                        color="#EF6B6B"
                      />
                      {invalidDetail.length > 0 && (
                        <div className="syn-b-chip-row" style={{ marginTop: 16 }}>
                          {invalidDetail.map(([label, value]) => (
                            <span key={label} className={`syn-b-pill ${value > 0 ? 'bad' : 'ok'}`}>
                              {label}: {formatNumber(value)}
                            </span>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </Section>
              </div>
            </div>

            <Section title="Missing values by field">
              {loading && !detail && (
                <RowsSkeleton rows={4} rowHeight={40} label="Loading missing values by field" />
              )}
              {!loading && !quality && !error && (
                <p className="syn-b-empty">No profiling data for this dataset.</p>
              )}
              {quality && missingByField.length === 0 && (
                <p className="syn-b-empty">No missing values were recorded by field.</p>
              )}
              {quality && missingByField.length > 0 && (
                <div className="syn-b-table-wrap">
                  <table className="table syn-b-table" aria-label="Missing values by field">
                    <thead>
                      <tr>
                        <th scope="col">Field</th>
                        <th scope="col">Source column</th>
                        <th scope="col" className="syn-b-num">Missing values</th>
                        <th scope="col" className="syn-b-num">Share of rows</th>
                      </tr>
                    </thead>
                    <tbody>
                      {missingByField.map(([field, value]) => (
                        <tr key={field}>
                          <td className="syn-b-name">{FIELD_LABEL[field] || field}</td>
                          <td>{mapping[field] || <span className="text-muted-syn">Not mapped</span>}</td>
                          <td className="syn-b-num fw-semibold">{formatNumber(value)}</td>
                          <td className="syn-b-num">
                            <span className={`syn-b-pill ${value === 0 ? 'ok' : 'warn'}`}>
                              {quality.totalRows > 0
                                ? `${((value / quality.totalRows) * 100).toFixed(1)}%`
                                : '—'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>

            <Section
              title="Column mapping summary"
              action={(
                <span className="syn-b-pill">
                  <Copy size={13} aria-hidden="true" />
                  {mappedCount} of {FIELD_LABELS.length} fields mapped
                </span>
              )}
            >
              {loading && !detail && (
                <RowsSkeleton rows={6} rowHeight={40} label="Loading column mapping" />
              )}
              {!loading && error && (
                <SectionError message="Column mapping unavailable right now." onRetry={load} />
              )}
              {detail && (
                <>
                  <div className="syn-b-table-wrap">
                    <table className="table syn-b-table" aria-label="Column mapping summary">
                      <thead>
                        <tr>
                          <th scope="col">Field</th>
                          <th scope="col">Source column</th>
                          <th scope="col">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {FIELD_LABELS.map(([field, label]) => (
                          <tr key={field}>
                            <td className="syn-b-name">{label}</td>
                            <td>
                              {mapping[field]
                                || <span className="text-muted-syn">No column selected</span>}
                            </td>
                            <td>
                              <span className={`syn-b-pill ${mapping[field] ? 'ok' : 'warn'}`}>
                                {mapping[field] ? 'Mapped' : 'Not mapped'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {unmappedColumns.length > 0 && (
                    <div style={{ marginTop: 16 }}>
                      <div className="syn-b-note" style={{ marginBottom: 8 }}>
                        Unmapped columns in the source file:
                      </div>
                      <div className="syn-b-chip-row">
                        {unmappedColumns.map((column) => (
                          <span key={column} className="syn-b-pill">{column}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </Section>
          </>
        )}
      </div>
    </AppShell>
  );
}
