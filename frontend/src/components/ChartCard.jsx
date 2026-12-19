import { useEffect, useRef, useState } from 'react';
import { Download, Maximize2, X } from 'lucide-react';
import { downloadChartPng } from '../utils/chartExport';

/**
 * Chart card with real actions: Download PNG (exports the rendered SVG)
 * and Expand (same chart, larger, in a modal; Esc / backdrop closes).
 * `children` may be a node or a render function receiving the chart height.
 * `headerExtra` renders page controls (metric/type toggles) beside actions.
 * `onError(message)` / `onSuccess(message)` surface honest feedback.
 */
export default function ChartCard({
  title, subtitle, fileName = 'synapse-chart.png', headerExtra, children,
  onError, onSuccess, height = 320, className = '',
}) {
  const chartRef = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!expanded) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setExpanded(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [expanded]);

  async function handleDownload() {
    setExporting(true);
    try {
      const name = await downloadChartPng(chartRef.current, fileName);
      onSuccess?.(`Downloaded ${name}.`);
    } catch (err) {
      onError?.(err?.message || 'Chart PNG export failed.');
    } finally {
      setExporting(false);
    }
  }

  const renderChart = (chartHeight) =>
    (typeof children === 'function' ? children(chartHeight) : children);

  return (
    <section className={`card-syn p-4 h-100 ${className}`}>
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
        <div className="chart-card-head">
          <h2 className="h5 fw-bold mb-0 chart-card-title">{title}</h2>
          {subtitle && <p className="text-muted-syn mb-0 mt-1" style={{ fontSize: '0.86rem' }}>{subtitle}</p>}
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          {headerExtra}
          <div className="chart-actions">
            <button type="button" className="btn btn-ghost-syn btn-sm"
              onClick={handleDownload} disabled={exporting}
              aria-label={`Download ${title} as PNG`} title="Download PNG">
              <Download size={14} className="me-1" />{exporting ? 'Exporting…' : 'PNG'}
            </button>
            <button type="button" className="btn btn-ghost-syn btn-sm"
              onClick={() => setExpanded(true)}
              aria-label={`Expand ${title}`} title="Expand chart">
              <Maximize2 size={14} className="me-1" />Expand
            </button>
          </div>
        </div>
      </div>
      <div ref={chartRef}>{renderChart(height)}</div>

      {expanded && (
        <div className="chart-modal-backdrop" role="presentation"
          onClick={() => setExpanded(false)}>
          <div className="chart-modal" role="dialog" aria-modal="true" aria-label={title}
            onClick={(event) => event.stopPropagation()}>
            <div className="chart-modal-head">
              <div className="chart-card-head">
                <h2 className="chart-modal-title">{title}</h2>
                {subtitle && <p className="text-muted-syn mb-0 mt-1" style={{ fontSize: '0.86rem' }}>{subtitle}</p>}
              </div>
              <div className="chart-actions">
                <button type="button" className="btn btn-ghost-syn btn-sm"
                  onClick={handleDownload} disabled={exporting}>
                  <Download size={14} className="me-1" />Download PNG
                </button>
                <button type="button" className="btn btn-ghost-syn btn-sm" autoFocus
                  onClick={() => setExpanded(false)} aria-label="Close expanded chart">
                  <X size={14} className="me-1" />Close
                </button>
              </div>
            </div>
            {renderChart(520)}
          </div>
        </div>
      )}
    </section>
  );
}
