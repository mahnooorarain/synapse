import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Check,
  Database,
  FileText,
  FileUp,
  LineChart,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  TriangleAlert,
  UploadCloud,
  WandSparkles,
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
import { AnimatedNumber, Reveal, SpotlightCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';

// Clearly-labelled SAMPLE data for the marketing preview only.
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
  { label: 'Revenue', value: 32600, prefix: '$', suffix: '', accent: '#14B8A6' },
  { label: 'Profit', value: 10800, prefix: '$', suffix: '', accent: '#F59E0B' },
  { label: 'Orders', value: 1284, prefix: '', suffix: '', accent: '#38BDF8' },
  { label: 'Growth', value: 12, prefix: '+', suffix: '%', accent: '#10B981' },
];

const heroTicks = [
  'CSV & Excel upload',
  'Backend-computed KPIs',
  'JWT-secured workspaces',
];

const features = [
  {
    icon: FileUp,
    accent: '#14B8A6',
    title: 'Smart Data Upload',
    text: 'Drop in a CSV or Excel file. SYNAPSE recognises columns, maps fields, and flags missing values and duplicates before any analysis runs.',
    wide: true,
  },
  {
    icon: BarChart3,
    accent: '#38BDF8',
    title: 'Executive Dashboard',
    text: 'Revenue, profit, orders, customers and growth — calculated by the NestJS analytics engine from your real data, never invented by AI.',
    wide: true,
  },
  {
    icon: BrainCircuit,
    accent: '#10B981',
    title: 'AI Data Analyst',
    text: 'Ask questions in plain language. Gemini calls approved backend analytics functions and explains the actual results, with the supporting evidence attached.',
    wide: true,
  },
  {
    icon: LineChart,
    accent: '#F59E0B',
    title: 'Predictive Forecasting',
    text: 'Moving averages and exponential smoothing project sales and revenue with confidence ranges — and honest warnings when data is thin.',
    wide: false,
  },
  {
    icon: TriangleAlert,
    accent: '#F97316',
    title: 'Anomaly Detection',
    text: 'Statistical detection of unusual revenue, sales and refund patterns, ranked by severity with clear explanations.',
    wide: false,
  },
  {
    icon: FileText,
    accent: '#14B8A6',
    title: 'Recommendations & Reports',
    text: 'Prioritised, evidence-backed actions plus executive, sales and revenue reports you can download as CSV or print to PDF.',
    wide: false,
    banner: true,
  },
];

const steps = [
  {
    icon: UploadCloud,
    title: 'Upload & map',
    text: 'Drop in a CSV or Excel sales file and confirm how its columns map to SYNAPSE fields.',
  },
  {
    icon: WandSparkles,
    title: 'Clean & validate',
    text: 'Missing values, duplicates and data-quality issues are detected and reported up front.',
  },
  {
    icon: BarChart3,
    title: 'Explore insights',
    text: 'KPIs, charts, forecasts, anomalies and recommendations are generated automatically.',
  },
  {
    icon: BrainCircuit,
    title: 'Ask & export',
    text: 'Chat with the AI analyst over real evidence, then export reports for your team.',
  },
];

const techStack = [
  'React',
  'NestJS',
  'PostgreSQL',
  'TypeORM',
  'Redux Toolkit',
  'JWT',
  'Gemini AI',
  'GitHub Actions CI',
];

/** True when the viewport is at least `query` wide; updates on resize. */
function useMediaQuery(query) {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = (event) => setMatches(event.matches);
    setMatches(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** 3D tilt that follows the pointer; disabled for reduced-motion users. */
function useTilt(maxDegrees = 6) {
  const ref = useRef(null);
  const [transform, setTransform] = useState('');

  const onMouseMove = useCallback((event) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    setTransform(
      `perspective(1100px) rotateX(${(-y * maxDegrees).toFixed(2)}deg) rotateY(${(x * maxDegrees).toFixed(2)}deg)`,
    );
  }, [maxDegrees]);

  const onMouseLeave = useCallback(() => setTransform(''), []);

  return { ref, transform, onMouseMove, onMouseLeave };
}

function HeroPreview() {
  const tilt = useTilt();

  return (
    <div className="tilt-wrap position-relative">
      <div
        ref={tilt.ref}
        className="hero-preview"
        onMouseMove={tilt.onMouseMove}
        onMouseLeave={tilt.onMouseLeave}
        style={{
          transform: tilt.transform,
          transition: tilt.transform ? 'transform 0.12s ease-out' : 'transform 0.45s ease',
          willChange: 'transform',
        }}
      >
        <div className="d-flex justify-content-between align-items-center mb-1">
          <div>
            <div className="text-muted-syn" style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase' }}>
              Workspace preview
            </div>
            <h2 className="h6 mb-0 mt-1">Revenue vs Profit</h2>
          </div>
          <span className="sample-tag">Sample preview</span>
        </div>
        <p className="text-muted-syn" style={{ fontSize: '0.85rem' }}>
          Illustrative sample data only — your dashboard uses your uploaded dataset.
        </p>

        <div className="hero-preview-kpis mb-3">
          {sampleKpis.map((kpi) => (
            <div key={kpi.label} className="glass-syn hero-preview-kpi" style={{ borderTop: `2px solid ${kpi.accent}` }}>
              <div className="hero-preview-kpi-label">{kpi.label}</div>
              <div className="hero-preview-kpi-value">
                <AnimatedNumber value={kpi.value} prefix={kpi.prefix} suffix={kpi.suffix} />
              </div>
            </div>
          ))}
        </div>

        <div style={{ width: '100%', height: 250 }}>
          <ResponsiveContainer>
            <AreaChart data={samplePreview}>
              <defs>
                <linearGradient id="landing-rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.38} />
                  <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.03} />
                </linearGradient>
                <linearGradient id="landing-prof" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#F59E0B" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(148,163,184,0.14)" vertical={false} />
              <XAxis dataKey="month" stroke="#94A3B8" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
              <YAxis
                stroke="#94A3B8"
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) => `$${Math.round(value / 1000)}k`}
              />
              <Tooltip
                contentStyle={{ background: '#0D141B', border: '1px solid rgba(20,184,166,0.35)', borderRadius: 10, color: '#E8EEF4' }}
                formatter={(value, name) => [`$${Number(value).toLocaleString()} (sample)`, name]}
              />
              <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#14B8A6" fill="url(#landing-rev)" strokeWidth={2.5} />
              <Area type="monotone" dataKey="profit" name="Profit" stroke="#F59E0B" fill="url(#landing-prof)" strokeWidth={2} strokeDasharray="6 4" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="chart-legend mt-2" aria-hidden="true">
          <span className="d-inline-flex align-items-center gap-2 text-muted-syn">
            <span style={{ width: 18, height: 3, borderRadius: 2, background: '#14B8A6', display: 'inline-block' }} />
            Revenue (sample)
          </span>
          <span className="d-inline-flex align-items-center gap-2 text-muted-syn">
            <span style={{ width: 18, height: 0, borderTop: '3px dashed #F59E0B', display: 'inline-block' }} />
            Profit (sample)
          </span>
        </div>
      </div>

      <div
        className="chip glass-syn preview-float-chip d-none d-md-flex align-items-center gap-2 position-absolute"
        style={{ top: -18, right: 18, zIndex: 2 }}
        aria-hidden="true"
      >
        <TriangleAlert size={15} style={{ color: '#F59E0B' }} />
        Anomaly detected
        <span className="sample-tag">Sample</span>
      </div>
      <div
        className="chip glass-syn preview-float-chip d-none d-md-flex align-items-center gap-2 position-absolute"
        style={{ bottom: -18, left: 18, zIndex: 2 }}
        aria-hidden="true"
      >
        <TrendingUp size={15} style={{ color: '#10B981' }} />
        Forecast +12%
        <span className="sample-tag">Sample</span>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { user } = useAuth();
  const isDesktop = useMediaQuery('(min-width: 992px)');

  return (
    <div className="page-enter">
      <nav className="navbar navbar-syn sticky-top">
        <div className="container py-2">
          <Brand />
          <div className="d-none d-lg-flex align-items-center gap-4">
            <a href="#features" className="nav-link-syn text-decoration-none">Features</a>
            <a href="#how-it-works" className="nav-link-syn text-decoration-none">How it works</a>
            <a href="#stack" className="nav-link-syn text-decoration-none">Stack</a>
          </div>
          <div className="d-flex align-items-center gap-2">
            {user ? (
              <Link to="/dashboard" className="btn btn-syn">
                Open dashboard <ArrowRight size={17} className="ms-1" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost-syn">Sign in</Link>
                <Link to="/register" className="btn btn-syn">Get started</Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <header className="hero-syn">
        <div className="container">
          <div className="row align-items-center g-5">
            <div className="col-lg-6">
              <Reveal>
                <span className="eyebrow hero-eyebrow">
                  <Sparkles size={15} /> AI-Powered Business Intelligence
                </span>
                <h1 className="hero-title mt-4">
                  Turn raw business data into <span className="hero-accent">decisions</span>.
                </h1>
                <p className="lead text-muted-syn mt-3" style={{ fontSize: '1.05rem', lineHeight: 1.65, maxWidth: 540 }}>
                  SYNAPSE transforms your sales datasets into interactive dashboards,
                  predictive forecasts, anomaly alerts and AI-generated recommendations —
                  every number grounded in your actual data, computed by the backend
                  before the AI ever sees it.
                </p>
                <div className="d-flex flex-wrap gap-3 mt-4">
                  <Link to={user ? '/dashboard' : '/register'} className="btn btn-syn btn-lg link-arrow">
                    {user ? 'Open dashboard' : 'Create free account'} <ArrowRight size={18} className="ms-1" />
                  </Link>
                  {!user && (
                    <Link to="/login" className="btn btn-ghost-syn btn-lg">I already have an account</Link>
                  )}
                </div>
                <ul className="stat-strip list-unstyled mt-4 mb-0">
                  {heroTicks.map((tick) => (
                    <li key={tick} className="d-flex align-items-center gap-2 text-muted-syn" style={{ fontSize: '0.92rem' }}>
                      <Check size={16} style={{ color: '#10B981' }} /> {tick}
                    </li>
                  ))}
                </ul>
                <p className="text-muted-syn mt-3 mb-0" style={{ fontSize: '0.9rem' }}>
                  <Database size={15} className="me-1" />
                  Built with React, NestJS and Supabase PostgreSQL.
                </p>
              </Reveal>
            </div>

            <div className="col-lg-6">
              <Reveal style={{ transitionDelay: '120ms' }}>
                <HeroPreview />
              </Reveal>
            </div>
          </div>
        </div>
      </header>

      <section className="section-syn" id="features">
        <div className="container">
          <Reveal>
            <div className="text-center mb-5">
              <span className="eyebrow">01 · Platform</span>
              <h2 className="section-title fw-bold mt-3">Everything you need to understand your business</h2>
              <p className="text-muted-syn">
                Six working modules, one pipeline: upload → analyse → forecast → act.
              </p>
            </div>
          </Reveal>

          <div className="bento-grid">
            {features.map(({ icon: Icon, accent, title, text, wide, banner }, index) => (
              <Reveal
                key={title}
                style={{
                  transitionDelay: `${(index % 3) * 90}ms`,
                  ...(isDesktop && banner ? { gridColumn: 'span 4' } : {}),
                  ...(isDesktop && wide ? { gridColumn: 'span 2' } : {}),
                }}
              >
                <SpotlightCard className="bento-card feature-card h-100">
                  <span className="icon-chip mb-3" style={{ color: accent }}><Icon size={22} /></span>
                  <h3 className="h5">{title}</h3>
                  <p className="text-muted-syn mb-0">{text}</p>
                  {title === 'AI Data Analyst' && (
                    <div className="d-flex flex-wrap gap-2 mt-3">
                      <span className="chip">“Why did profit dip in March?”</span>
                      <span className="chip">“Which region grows fastest?”</span>
                    </div>
                  )}
                  {banner && (
                    <div className="d-flex flex-wrap gap-2 mt-3">
                      <span className="chip">Executive report</span>
                      <span className="chip">Sales report</span>
                      <span className="chip">Revenue report</span>
                      <span className="chip">CSV download</span>
                      <span className="chip">Print / Save as PDF</span>
                    </div>
                  )}
                </SpotlightCard>
              </Reveal>
            ))}
          </div>

          <Reveal style={{ transitionDelay: '120ms' }}>
            <p className="text-muted-syn text-center mt-4 mb-0" style={{ fontSize: '0.92rem' }}>
              <ShieldCheck size={16} className="me-1" style={{ color: '#10B981' }} />
              Secure by design: JWT authentication, bcrypt password hashing, DTO validation,
              and ownership checks so users only ever see their own data.
            </p>
          </Reveal>
        </div>
      </section>

      <div className="container"><div className="glass-divider" /></div>

      <section className="section-syn" id="how-it-works">
        <div className="container">
          <Reveal>
            <div className="text-center mb-5">
              <span className="eyebrow">02 · Workflow</span>
              <h2 className="section-title fw-bold mt-3">How SYNAPSE works</h2>
              <p className="text-muted-syn">From a raw spreadsheet to an evidence-backed decision in four steps.</p>
            </div>
          </Reveal>
          <div className="row g-4">
            {steps.map(({ icon: Icon, title, text }, index) => (
              <div className="col-md-6 col-lg-3" key={title}>
                <Reveal style={{ transitionDelay: `${index * 110}ms` }} className="h-100">
                  <div className="card-syn feature-card h-100 text-center">
                    <span className="step-number mb-3" style={{ color: '#14B8A6' }}>{index + 1}</span>
                    <div className="d-flex justify-content-center mb-2">
                      <span className="icon-chip"><Icon size={20} /></span>
                    </div>
                    <h3 className="h5">{title}</h3>
                    <p className="text-muted-syn mb-0">{text}</p>
                  </div>
                </Reveal>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-syn pt-0" id="stack">
        <div className="container">
          <Reveal>
            <div className="text-center mb-4">
              <span className="eyebrow">03 · Tech &amp; course coverage</span>
              <h2 className="section-title fw-bold mt-3">Built on a modern full-stack architecture</h2>
              <p className="text-muted-syn">
                React frontend, NestJS API with guards, pipes and DTO validation,
                PostgreSQL via TypeORM — shipped with CI on every push.
              </p>
            </div>
            <div className="tech-strip">
              {techStack.map((tech) => (
                <span key={tech} className="chip">{tech}</span>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section-syn pt-0">
        <div className="container">
          <Reveal>
            <div className="glass-syn cta-panel p-4 p-lg-5 text-center position-relative overflow-hidden">
              <span className="eyebrow">
                <Sparkles size={15} /> Ready when your data is
              </span>
              <h2 className="section-title fw-bold mt-3">
                See what your numbers are <span className="hero-accent">really</span> saying
              </h2>
              <p className="text-muted-syn mx-auto" style={{ maxWidth: 560 }}>
                Create an account, upload a sales file, and get a dashboard, forecast,
                anomaly scan and AI analyst working on your own data.
              </p>
              <div className="d-flex flex-wrap justify-content-center gap-3 mt-4">
                <Link to={user ? '/dashboard' : '/register'} className="btn btn-syn btn-lg link-arrow">
                  {user ? 'Open dashboard' : 'Get started'} <ArrowRight size={18} className="ms-1" />
                </Link>
                <a href="#features" className="btn btn-ghost-syn btn-lg">Explore features</a>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <footer className="footer-syn">
        <div className="container d-flex flex-wrap align-items-center justify-content-between gap-3">
          <Brand />
          <div className="d-flex flex-wrap gap-4">
            <a href="#features" className="nav-link-syn text-decoration-none">Features</a>
            <a href="#how-it-works" className="nav-link-syn text-decoration-none">How it works</a>
            <a href="#stack" className="nav-link-syn text-decoration-none">Stack</a>
            <Link to={user ? '/dashboard' : '/login'} className="text-muted-syn text-decoration-none">
              {user ? 'Open dashboard' : 'Sign in'}
            </Link>
          </div>
          <span className="text-muted-syn">SYNAPSE — AI business intelligence &amp; decision support.</span>
        </div>
      </footer>
    </div>
  );
}
