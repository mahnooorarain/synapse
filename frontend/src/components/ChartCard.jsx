import { useEffect, useRef, useState } from 'react';
import { Download, Maximize2, X } from 'lucide-react';
import { downloadChartPng } from '../utils/chartExport';

/**
 * Chart card with real actions: Download PNG (exports the rendered SVG)
 * and Expand (same chart, larger, in a modal; Esc / backdrop closes).
 * `children` may be a node or a render function receiving the chart height.
 * `headerExtra` renders page controls (metric/type toggles) in ONE toolbar
 * row with the PNG/Expand actions — never a second stray actions row.
 * Without `headerExtra`, PNG/Expand sit beside the title instead.
 * `onError(message)` / `onSuccess(message)` surface honest feedback.
 */
export default function ChartCard({
  title, subtitle, fileName = 'synapse-chart.png', headerExtra, children,
  onError, onSuccess, height = 320, className = '',
}) {
  const chartRef = useRef(null);
  const expandRef = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!expanded) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') { setExpanded(false); expandRef.current?.focus(); }
    };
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

  const actions = (
    <div className="chart-actions">
      <button type="button" className="btn btn-ghost-syn btn-sm chart-action-btn"
        onClick={handleDownload} disabled={exporting}
        aria-label={`Download ${title} as PNG`} title="Download PNG">
        <Download size={14} aria-hidden="true" />{exporting ? 'Exporting…' : 'PNG'}
      </button>
      <button type="button" ref={expandRef} className="btn btn-ghost-syn btn-sm chart-action-btn"
        onClick={() => setExpanded(true)} aria-haspopup="dialog"
        aria-label={`Expand ${title}`} title="Expand chart">
        <Maximize2 size={14} aria-hidden="true" />Expand
      </button>
    </div>
  );

  return (
    <section className={`card-syn premium-card chart-card-polish p-3 p-xl-4 h-100 ${className}`}>
      <div className="chart-card-header">
        <div className="chart-card-head">
          <h2 className="h5 fw-bold mb-0 chart-card-title">{title}</h2>
          {subtitle && <p className="text-muted-syn mb-0 chart-card-subtitle">{subtitle}</p>}
        </div>
        {!headerExtra && actions}
      </div>
      {headerExtra && (
        <div className="chart-card-toolbar">
          {headerExtra}
          {actions}
        </div>
      )}
      <div ref={chartRef} className="glow-chart">{renderChart(height)}</div>

      {expanded && (
        <div className="chart-modal-backdrop" role="presentation"
          onClick={() => setExpanded(false)}>
          <div className="chart-modal" role="dialog" aria-modal="true" aria-label={title}
            onClick={(event) => event.stopPropagation()}>
            <div className="chart-modal-head">
              <div className="chart-card-head">
                <h2 className="chart-modal-title">{title}</h2>
                {subtitle && <p className="text-muted-syn mb-0 mt-1" style={{ fontSize: '0.82rem' }}>{subtitle}</p>}
              </div>
              <div className="chart-actions">
                <button type="button" className="btn btn-ghost-syn btn-sm chart-action-btn"
                  onClick={handleDownload} disabled={exporting}>
                  <Download size={14} className="me-1" />Download PNG
                </button>
                <button type="button" className="btn btn-ghost-syn btn-sm chart-action-btn" autoFocus
                  onClick={() => { setExpanded(false); expandRef.current?.focus(); }} aria-label="Close expanded chart">
                  <X size={14} className="me-1" />Close
                </button>
              </div>
            </div>
            <div className="glow-chart">{renderChart(520)}</div>
          </div>
        </div>
      )}
    </section>
  );
}
