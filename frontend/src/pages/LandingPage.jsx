import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  ChevronDown,
  Compass,
  FileText,
  FileUp,
  LayoutDashboard,
  ScanSearch,
  TriangleAlert,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Brand from '../components/Brand';
import { AnimatedNumber, Reveal } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import '../styles/landing.css';

// Sample data for the marketing preview only.
// Real dashboard numbers always come from the backend analytics engine.
const samplePreview = [
  { month: 'Jul', revenue: 18400, profit: 5200 },
  { month: 'Aug', revenue: 21300, profit: 6400 },
  { month: 'Sep', revenue: 19800, profit: 5600 },
  { month: 'Oct', revenue: 24700, profit: 7900 },
  { month: 'Nov', revenue: 28900, profit: 9400 },
  { month: 'Dec', revenue: 32600, profit: 10800 },
];

const sampleKpis = [
  { label: 'Revenue', value: 32600, prefix: '$', suffix: '', delta: '+12.8%' },
  { label: 'Profit', value: 10800, prefix: '$', suffix: '', delta: '+14.9%' },
  { label: 'Orders', value: 1284, prefix: '', suffix: '', delta: '+8.4%' },
  { label: 'Growth', value: 12, prefix: '+', suffix: '%', delta: '' },
];

const consoleNav = [
  { icon: LayoutDashboard, label: 'Dashboard', active: true },
  { icon: FileUp, label: 'Data' },
  { icon: BrainCircuit, label: 'Ask AI' },
  { icon: TrendingUp, label: 'Forecast' },
  { icon: TriangleAlert, label: 'Anomalies' },
  { icon: FileText, label: 'Reports' },
];

const sampleAnomalies = [
  { name: 'Returns spike, North region', severity: 'High', tone: 'is-high' },
  { name: 'Discount depth above trend', severity: 'Medium', tone: 'is-med' },
  { name: 'Weekend order dip', severity: 'Medium', tone: 'is-med' },
];

const features = [
  { icon: BarChart3, title: 'Executive dashboard', text: 'Revenue, profit, orders and growth, calculated from your rows.' },
  { icon: ScanSearch, title: 'Data profiling', text: 'Columns are mapped and quality issues flagged before analysis.' },
  { icon: BrainCircuit, title: 'AI analyst', text: 'Ask in plain words. Every answer shows the numbers behind it.' },
  { icon: TrendingUp, title: 'Forecasting', text: 'A forward revenue outlook, kept separate from actuals.' },
  { icon: TriangleAlert, title: 'Anomaly detection', text: 'Unusual spikes and dips ranked by severity.' },
  { icon: Compass, title: 'Decision studio', text: 'Prioritised recommendations tied to your data.' },
];

const steps = [
  { title: 'Import', text: 'Upload CSV or Excel, paste rows, or link a Google Sheet.' },
  { title: 'Review', text: 'Check the column mapping and data quality summary.' },
  { title: 'Analyze', text: 'Explore KPIs, forecasts, anomalies and ask the AI analyst.' },
  { title: 'Export', text: 'Download reports and spreadsheets, or print to PDF.' },
];

const faqs = [
  {
    q: 'What data can I use?',
    a: 'Sales-style tables. Upload CSV or Excel, paste rows, import a shared Google Sheet, load the sample dataset, or enter records manually.',
  },
  {
    q: 'Are the numbers on this page real?',
    a: 'No. Every figure in the previews here is sample data. Inside your workspace, all figures are calculated from the dataset you upload.',
  },
  {
    q: 'How does the AI analyst work?',
    a: 'The backend calculates the numbers first. The AI then explains those results in plain language and shows its evidence.',
  },
  {
    q: 'Is my workspace private?',
    a: 'Yes. Each account has its own workspace, and the API is protected with JWT authentication.',
  },
];

const chartTooltipStyle = {
  background: '#12161F',
  border: '1px solid #262D3D',
  borderRadius: 10,
  color: '#E8EBF2',
  fontSize: 13,
};

function ConsolePreview() {
  return (
    <div
      className="ln-console"
      role="img"
      aria-label="Sample preview of the SYNAPSE dashboard showing revenue, profit, orders and growth"
    >
      <div className="ln-console-bar" aria-hidden="true">
        <span className="ln-console-dots"><span /><span /><span /></span>
        <span className="ln-console-url">synapse / dashboard</span>
        <span className="ln-sample-tag">Sample preview</span>
      </div>
      <div className="ln-console-body">
        <div className="ln-console-side" aria-hidden="true">
          {consoleNav.map(({ icon: Icon, label, active }) => (
            <span key={label} className={`ln-side-item${active ? ' is-active' : ''}`}>
              <Icon size={16} /> {label}
            </span>
          ))}
        </div>
        <div className="ln-console-main">
          <div className="ln-kpi-row">
            {sampleKpis.map((kpi) => (
              <div key={kpi.label} className="ln-kpi">
                <div className="ln-kpi-label">{kpi.label}</div>
                <div className="ln-kpi-value">
                  <AnimatedNumber value={kpi.value} prefix={kpi.prefix} suffix={kpi.suffix} />
                  {kpi.delta && <span className="ln-kpi-delta">{kpi.delta}</span>}
                </div>
              </div>
            ))}
          </div>
          <div className="ln-console-grid">
            <div className="ln-panel">
              <div className="ln-panel-head">
                <p className="ln-panel-title">Revenue and profit</p>
                <div className="ln-legend" aria-hidden="true">
                  <span className="is-revenue"><i />Revenue</span>
                  <span className="is-profit"><i />Profit</span>
                </div>
              </div>
              <div className="ln-chart" aria-hidden="true">
                <ResponsiveContainer>
                  <AreaChart data={samplePreview} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
                    <defs>
                      <linearGradient id="ln-rev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#4C8DFF" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="#22C7D6" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="ln-rev-stroke" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#4C8DFF" />
                        <stop offset="100%" stopColor="#22C7D6" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(38,45,61,0.9)" vertical={false} />
                    <XAxis dataKey="month" stroke="rgba(232,235,242,0.5)" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
                    <YAxis
                      stroke="rgba(232,235,242,0.5)"
                      tickLine={false}
                      axisLine={false}
                      width={40}
                      tick={{ fontSize: 12 }}
                      tickFormatter={(value) => `$${Math.round(value / 1000)}k`}
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      formatter={(value, name) => [`$${Number(value).toLocaleString()}`, name]}
                    />
                    <Area type="monotone" dataKey="revenue" name="Revenue" stroke="url(#ln-rev-stroke)" fill="url(#ln-rev)" strokeWidth={2} />
                    <Area type="monotone" dataKey="profit" name="Profit" stroke="#3DD6A5" fill="transparent" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="ln-panel">
              <p className="ln-panel-title">Anomalies</p>
              {sampleAnomalies.map((item) => (
                <div key={item.name} className="ln-anomaly-row">
                  <span className="ln-anomaly-name">{item.name}</span>
                  <span className={`ln-sev ${item.tone}`}>{item.severity}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FaqItem({ item, open, onToggle }) {
  const panelId = useId();
  return (
    <div className={`ln-faq-item${open ? ' is-open' : ''}`}>
      <h3 className="ln-faq-heading">
        <button
          type="button"
          className="ln-faq-q"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
        >
          <span>{item.q}</span>
          <ChevronDown size={18} className="ln-faq-chevron" aria-hidden="true" />
        </button>
      </h3>
      <div className="ln-faq-panel" id={panelId} role="region" aria-hidden={!open}>
        <div className="ln-faq-panel-inner">
          <p className="ln-faq-body">{item.a}</p>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { user } = useAuth();
  const [navScrolled, setNavScrolled] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const previewRef = useRef(null);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const onScroll = () => {
      setNavScrolled(window.scrollY > 24);
      if (reduced || !previewRef.current) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!previewRef.current) return;
        const shift = Math.max(-20, Math.min(0, -window.scrollY * 0.035));
        previewRef.current.style.transform = `translateY(${shift}px)`;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  const primaryTo = user ? '/dashboard' : '/register';
  const primaryLabel = user ? 'Open dashboard' : 'Get started';

  return (
    <div className="ln-root">
      <a className="ln-skip" href="#main">Skip to content</a>
      <nav className={`ln-nav${navScrolled ? ' is-scrolled' : ''}`} aria-label="Main">
        <div className="ln-wrap ln-nav-inner">
          <Brand />
          <div className="ln-nav-links">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
            <a href="#faq">FAQ</a>
          </div>
          <div className="ln-nav-actions">
            {user ? (
              <Link to="/dashboard" className="ln-btn ln-btn-primary ln-btn-sm">Open dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="ln-btn ln-btn-ghost ln-btn-sm">Sign in</Link>
                <Link to="/register" className="ln-btn ln-btn-primary ln-btn-sm">Get started</Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <main id="main">
      <header className="ln-hero">
        <div className="ln-wrap">
          <h1 className="ln-rise ln-rise-1">
            Turn sales data into <span className="ln-grad">decisions you can defend.</span>
          </h1>
          <p className="ln-hero-sub ln-rise ln-rise-2">
            Upload a sales file. SYNAPSE calculates your KPIs, flags anomalies,
            forecasts revenue and answers questions with the evidence shown.
          </p>
          <div className="ln-hero-ctas ln-rise ln-rise-3">
            <Link to={primaryTo} className="ln-btn ln-btn-primary ln-btn-lg">
              {primaryLabel} <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <a href="#how-it-works" className="ln-btn ln-btn-ghost ln-btn-lg">How it works</a>
          </div>
          <div className="ln-preview-stage ln-preview-enter">
            <div className="ln-preview-parallax" ref={previewRef}>
              <ConsolePreview />
            </div>
          </div>
        </div>
      </header>

      <section className="ln-section" id="features">
        <div className="ln-wrap">
          <Reveal>
            <div className="ln-section-head">
              <h2>One workspace, from spreadsheet to strategy</h2>
              <p>Every figure is calculated from the dataset you upload, not typed in by hand.</p>
            </div>
          </Reveal>
          <div className="ln-features">
            {features.map(({ icon: Icon, title, text }, index) => (
              <Reveal as="article" key={title} className="ln-feature" delay={index * 60}>
                <span className="ln-feature-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="ln-section" id="how-it-works">
        <div className="ln-wrap">
          <Reveal>
            <div className="ln-section-head">
              <h2>How it works</h2>
              <p>Four steps from a raw sales file to a report you can share.</p>
            </div>
          </Reveal>
          <ol className="ln-steps">
            {steps.map(({ title, text }, index) => (
              <Reveal as="li" key={title} className="ln-step" delay={index * 60}>
                <span className="ln-step-num">{index + 1}</span>
                <h3>{title}</h3>
                <p>{text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <section className="ln-section" id="faq">
        <div className="ln-wrap ln-faq-wrap">
          <Reveal>
            <div className="ln-section-head">
              <h2>Questions</h2>
            </div>
          </Reveal>
          <div className="ln-faq">
            {faqs.map((item, index) => (
              <FaqItem
                key={item.q}
                item={item}
                open={openFaq === index}
                onToggle={() => setOpenFaq(openFaq === index ? -1 : index)}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="ln-section" aria-label="Get started with SYNAPSE">
        <div className="ln-wrap">
          <Reveal>
            <div className="ln-cta">
              <div>
                <h2>Start with your own data</h2>
                <p>Bring a CSV or Excel file, or load the sample dataset to see the workspace first.</p>
              </div>
              <div className="ln-hero-ctas">
                <Link to={primaryTo} className="ln-btn ln-btn-primary ln-btn-lg">
                  {primaryLabel} <ArrowRight size={18} aria-hidden="true" />
                </Link>
                {!user && <Link to="/login" className="ln-btn ln-btn-ghost ln-btn-lg">Sign in</Link>}
              </div>
            </div>
          </Reveal>
        </div>
      </section>
      </main>

      <footer className="ln-footer">
        <div className="ln-wrap ln-footer-inner">
          <Brand />
          <div className="ln-footer-links">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
            <a href="#faq">FAQ</a>
            {user ? (
              <Link to="/dashboard">Dashboard</Link>
            ) : (
              <Link to="/login">Sign in</Link>
            )}
          </div>
          <span className="ln-footer-note">Preview figures are sample data.</span>
        </div>
      </footer>
    </div>
  );
}
