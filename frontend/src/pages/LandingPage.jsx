import { useId, useState } from 'react';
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
import { useAuth } from '../context/AuthContext';
import '../styles/landing.css';

// Sample data for the marketing preview only, labelled as sample wherever
// it appears. Real dashboard numbers always come from the backend
// analytics engine, calculated from the dataset the user uploads.
const samplePreview = [
  { month: 'Jul', revenue: 18400, profit: 5200 },
  { month: 'Aug', revenue: 21300, profit: 6400 },
  { month: 'Sep', revenue: 19800, profit: 5600 },
  { month: 'Oct', revenue: 24700, profit: 7900 },
  { month: 'Nov', revenue: 28900, profit: 9400 },
  { month: 'Dec', revenue: 32600, profit: 10800 },
];

const sampleKpis = [
  { label: 'Revenue', value: '$32,600', delta: '+12.8%' },
  { label: 'Profit', value: '$10,800', delta: '+14.9%' },
  { label: 'Orders', value: '1,284', delta: '+8.4%' },
  { label: 'Growth', value: '+12%', delta: '' },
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

// Bento mini-UIs: static, decorative, sample-labelled at section level.
function MiniBars() {
  const bars = [38, 52, 44, 63, 78, 92];
  return (
    <div className="ln-mini ln-mini-bars" aria-hidden="true">
      {bars.map((h, i) => (
        <span key={i} className={i === bars.length - 1 ? 'is-key' : ''} style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

function MiniMapping() {
  const rows = [
    ['order_date', 'Date'],
    ['total_amount', 'Revenue'],
    ['qty_sold', 'Quantity'],
  ];
  return (
    <div className="ln-mini ln-mini-rows" aria-hidden="true">
      {rows.map(([from, to]) => (
        <div key={from} className="ln-mini-row">
          <span className="ln-mini-code">{from}</span>
          <ArrowRight size={13} />
          <span>{to}</span>
        </div>
      ))}
    </div>
  );
}

function MiniAsk() {
  return (
    <div className="ln-mini ln-mini-rows" aria-hidden="true">
      <div className="ln-mini-row ln-mini-q">Which region grew fastest?</div>
      <div className="ln-mini-row">
        <span>North, +18.2%</span>
        <span className="ln-mini-evidence">Evidence shown</span>
      </div>
    </div>
  );
}

function MiniForecast() {
  return (
    <svg className="ln-mini ln-mini-line" viewBox="0 0 160 56" aria-hidden="true" focusable="false">
      <polyline points="4,44 34,38 64,41 94,28" fill="none" stroke="#FF6A2B" strokeWidth="2" />
      <polyline
        points="94,28 124,20 154,12"
        fill="none"
        stroke="#FF6A2B"
        strokeWidth="2"
        strokeDasharray="5 4"
      />
      <line x1="94" y1="6" x2="94" y2="50" stroke="#232936" strokeWidth="1" />
    </svg>
  );
}

function MiniAnomaly() {
  return (
    <div className="ln-mini ln-mini-rows" aria-hidden="true">
      <div className="ln-mini-row">
        <span>Returns spike</span>
        <span className="ln-sev is-high">High</span>
      </div>
      <div className="ln-mini-row">
        <span>Weekend dip</span>
        <span className="ln-sev is-med">Medium</span>
      </div>
    </div>
  );
}

function MiniDecision() {
  const rows = [
    ['Restock top seller before it runs out', 'High impact'],
    ['Review discount depth in the North region', 'Medium impact'],
    ['Repeat the weekend promotion that lifted orders', 'Medium impact'],
  ];
  return (
    <div className="ln-mini ln-mini-rows ln-mini-wide" aria-hidden="true">
      {rows.map(([text, impact]) => (
        <div key={text} className="ln-mini-row">
          <span>{text}</span>
          <span className="ln-mini-evidence">{impact}</span>
        </div>
      ))}
    </div>
  );
}

const features = [
  {
    icon: BarChart3,
    title: 'Executive dashboard',
    text: 'Revenue, profit, orders and growth, calculated from your rows.',
    mini: <MiniBars />,
    wide: true,
  },
  {
    icon: ScanSearch,
    title: 'Smart data profiling',
    text: 'Columns are mapped and quality issues flagged before analysis.',
    mini: <MiniMapping />,
  },
  {
    icon: BrainCircuit,
    title: 'Ask AI',
    text: 'Ask in plain words. Every answer shows the numbers behind it.',
    mini: <MiniAsk />,
  },
  {
    icon: TrendingUp,
    title: 'Forecasting',
    text: 'A forward revenue outlook, kept separate from actuals.',
    mini: <MiniForecast />,
  },
  {
    icon: TriangleAlert,
    title: 'Anomaly detection',
    text: 'Unusual spikes and dips ranked by severity.',
    mini: <MiniAnomaly />,
  },
  {
    icon: Compass,
    title: 'Decision Studio',
    text: 'Prioritised recommendations tied to your data, ready to act on.',
    mini: <MiniDecision />,
    wide: true,
  },
];

// The demonstration flow, in order.
const steps = [
  { title: 'Upload sales data', text: 'CSV or Excel upload, paste rows, link a Google Sheet, load the sample, or enter records manually.' },
  { title: 'Smart data profiling', text: 'Column mapping and a data quality summary before anything is calculated.' },
  { title: 'Executive dashboard', text: 'KPIs and charts calculated from your dataset, refreshed live.' },
  { title: 'Ask AI', text: 'Questions in plain words, answered with the evidence shown.' },
  { title: 'Detect anomaly', text: 'Spikes and dips flagged and ranked by severity.' },
  { title: 'Forecast revenue', text: 'A forward outlook with its range, separate from actuals.' },
  { title: 'Decision Studio', text: 'Recommendations prioritised by impact on your numbers.' },
  { title: 'Export report', text: 'Download reports and spreadsheets, print to PDF, or share on WhatsApp.' },
];

const faqs = [
  {
    q: 'What data can I use?',
    a: 'Sales-style tables. Upload CSV or Excel, paste rows, import a shared Google Sheet, load the sample dataset, or enter records manually.',
  },
  {
    q: 'Are the numbers on this page real?',
    a: 'No. Every figure in the previews here is sample data, and labelled as such. Inside your workspace, all figures are calculated from the dataset you upload.',
  },
  {
    q: 'How does the AI analyst work?',
    a: 'The backend calculates the numbers first. The AI then explains those results in plain language and shows its evidence.',
  },
  {
    q: 'Who can see my workspace?',
    a: 'Each account has its own workspace, protected with JWT authentication. Admin, Analyst and Viewer roles control what each person can change.',
  },
  {
    q: 'What can I export?',
    a: 'Executive, sales, revenue, product, forecast and AI insights reports, plus Excel spreadsheets. Reports can also be printed to PDF or shared on WhatsApp.',
  },
];

const chartTooltipStyle = {
  background: '#181C25',
  border: '1px solid #232936',
  borderRadius: 10,
  color: '#ECEEF2',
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
                  {kpi.value}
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
                        <stop offset="0%" stopColor="#FF6A2B" stopOpacity={0.24} />
                        <stop offset="100%" stopColor="#FF6A2B" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(35,41,54,0.9)" vertical={false} />
                    <XAxis dataKey="month" stroke="#9AA3B2" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
                    <YAxis
                      stroke="#9AA3B2"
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
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke="#FF6A2B"
                      fill="url(#ln-rev)"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="profit"
                      name="Profit"
                      stroke="#2DD4BF"
                      fill="transparent"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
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
  const [openFaq, setOpenFaq] = useState(0);
  const primaryTo = user ? '/dashboard' : '/register';
  const primaryLabel = user ? 'Open dashboard' : 'Get started';

  return (
    <div className="ln-root">
      <a className="ln-skip" href="#main">Skip to content</a>
      <nav className="ln-nav" aria-label="Main">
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
            <p className="ln-eyebrow">AI business intelligence</p>
            <h1>
              Turn sales data into <span className="ln-highlight">decisions you can defend.</span>
            </h1>
            <p className="ln-hero-sub">
              Upload a sales file. SYNAPSE calculates your KPIs, flags anomalies,
              forecasts revenue and answers questions with the evidence shown.
            </p>
            <div className="ln-hero-ctas">
              <Link to={primaryTo} className="ln-btn ln-btn-primary ln-btn-lg">
                {primaryLabel} <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <a href="#how-it-works" className="ln-btn ln-btn-ghost ln-btn-lg">How it works</a>
            </div>
            <div className="ln-preview-stage">
              <ConsolePreview />
            </div>
          </div>
        </header>

        <section className="ln-section" id="features">
          <div className="ln-wrap">
            <div className="ln-section-head">
              <h2>One workspace, from spreadsheet to strategy</h2>
              <p>
                Every figure is calculated from the dataset you upload, not typed
                in by hand. The small previews below use sample data.
              </p>
            </div>
            <div className="ln-features">
              {features.map(({ icon: Icon, title, text, mini, wide }) => (
                <article key={title} className={`ln-feature${wide ? ' ln-feature-wide' : ''}`}>
                  <span className="ln-feature-icon">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                  {mini}
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="ln-section" id="how-it-works">
          <div className="ln-wrap">
            <div className="ln-section-head">
              <h2>How it works</h2>
              <p>Eight steps from a raw sales file to a report you can share.</p>
            </div>
            <ol className="ln-steps">
              {steps.map(({ title, text }, index) => (
                <li key={title} className="ln-step">
                  <span className="ln-step-num">{index + 1}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="ln-section" id="faq">
          <div className="ln-wrap ln-faq-wrap">
            <div className="ln-section-head">
              <h2>Questions</h2>
            </div>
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
