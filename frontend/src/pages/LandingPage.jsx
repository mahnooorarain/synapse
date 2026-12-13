import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Database,
  FileUp,
  LineChart,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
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

const features = [
  {
    icon: FileUp,
    title: 'Smart Data Upload',
    text: 'Upload CSV or Excel files. SYNAPSE recognises columns, maps fields, and reports missing values and duplicates before analysis.',
  },
  {
    icon: BarChart3,
    title: 'Executive Dashboard',
    text: 'Revenue, profit, orders, customers and growth — calculated by the backend from your real data, never invented by AI.',
  },
  {
    icon: BrainCircuit,
    title: 'AI Data Analyst',
    text: 'Ask questions in plain language. The AI calls approved analytics functions and explains the actual results with evidence.',
  },
  {
    icon: LineChart,
    title: 'Predictive Forecasting',
    text: 'Sales and revenue forecasts using moving averages and exponential smoothing, with confidence ranges and honest data warnings.',
  },
  {
    icon: TriangleAlert,
    title: 'Anomaly Detection',
    text: 'Statistical detection of unusual revenue, sales and refund patterns, ranked by severity with clear explanations.',
  },
  {
    icon: ShieldCheck,
    title: 'Secure by Design',
    text: 'JWT authentication, bcrypt password hashing, DTO validation, and ownership checks so users only ever see their own data.',
  },
];

const steps = [
  { title: 'Upload your data', text: 'Drop in a CSV or Excel sales file and confirm the column mapping.' },
  { title: 'Explore insights', text: 'KPIs, charts, forecasts and anomalies are generated automatically.' },
  { title: 'Ask and decide', text: 'Chat with the AI analyst and export evidence-based reports.' },
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <>
      <nav className="navbar navbar-syn sticky-top">
        <div className="container py-2">
          <Brand />
          <div className="d-flex align-items-center gap-2">
            {user ? (
              <Link to="/dashboard" className="btn btn-syn">
                Open dashboard <ArrowRight size={17} className="ms-1" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost-syn">Log in</Link>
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
              <span className="hero-eyebrow">
                <Sparkles size={15} /> AI-Powered Business Intelligence
              </span>
              <h1 className="hero-title mt-4">
                Turn raw business data into <span className="gradient-text">decisions</span>.
              </h1>
              <p className="lead text-muted-syn mt-3">
                SYNAPSE transforms your sales datasets into interactive dashboards,
                predictive forecasts, anomaly alerts and AI-generated recommendations —
                all grounded in your actual numbers.
              </p>
              <div className="d-flex flex-wrap gap-3 mt-4">
                <Link to={user ? '/dashboard' : '/register'} className="btn btn-syn btn-lg">
                  {user ? 'Go to your dashboard' : 'Create free account'} <ArrowRight size={18} className="ms-1" />
                </Link>
                <Link to="/login" className="btn btn-ghost-syn btn-lg">I already have an account</Link>
              </div>
              <p className="text-muted-syn mt-3 mb-0" style={{ fontSize: '0.9rem' }}>
                <Database size={15} className="me-1" />
                Built with React, NestJS and Supabase PostgreSQL.
              </p>
            </div>

            <div className="col-lg-6">
              <div className="card-syn p-4">
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <h2 className="h6 mb-0">Revenue vs Profit</h2>
                  <span className="badge-soon">Sample data preview</span>
                </div>
                <p className="text-muted-syn" style={{ fontSize: '0.85rem' }}>
                  Illustrative preview only — your dashboard uses your uploaded dataset.
                </p>
                <div style={{ width: '100%', height: 280 }}>
                  <ResponsiveContainer>
                    <AreaChart data={samplePreview}>
                      <defs>
                        <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#a855f7" stopOpacity={0.55} />
                          <stop offset="100%" stopColor="#a855f7" stopOpacity={0.05} />
                        </linearGradient>
                        <linearGradient id="prof" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.5} />
                          <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.05} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="rgba(129,140,248,0.15)" />
                      <XAxis dataKey="month" stroke="#9aa6c7" />
                      <YAxis stroke="#9aa6c7" />
                      <Tooltip
                        contentStyle={{ background: '#0e1630', border: '1px solid rgba(129,140,248,0.3)', borderRadius: 12, color: '#eef1ff' }}
                      />
                      <Area type="monotone" dataKey="revenue" stroke="#a855f7" fill="url(#rev)" strokeWidth={2} />
                      <Area type="monotone" dataKey="profit" stroke="#38bdf8" fill="url(#prof)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <section className="section-syn">
        <div className="container">
          <div className="text-center mb-5">
            <h2 className="fw-bold">Everything you need to understand your business</h2>
            <p className="text-muted-syn">One platform for data, analytics, forecasting and AI guidance.</p>
          </div>
          <div className="row g-4">
            {features.map(({ icon: Icon, title, text }) => (
              <div className="col-md-6 col-lg-4" key={title}>
                <div className="card-syn feature-card">
                  <span className="icon-chip mb-3"><Icon size={22} /></span>
                  <h3 className="h5">{title}</h3>
                  <p className="text-muted-syn mb-0">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-syn pt-0">
        <div className="container">
          <div className="glass-syn p-4 p-lg-5">
            <h2 className="fw-bold text-center mb-5">How SYNAPSE works</h2>
            <div className="row g-4 text-center">
              {steps.map((step, index) => (
                <div className="col-md-4" key={step.title}>
                  <span className="step-number mb-3">{index + 1}</span>
                  <h3 className="h5">{step.title}</h3>
                  <p className="text-muted-syn mb-0">{step.text}</p>
                </div>
              ))}
            </div>
            <div className="text-center mt-5">
              <Link to={user ? '/dashboard' : '/register'} className="btn btn-syn btn-lg">
                Start analysing <ArrowRight size={18} className="ms-1" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="py-4" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="container d-flex flex-wrap justify-content-between gap-2">
          <Brand />
          <span className="text-muted-syn">SYNAPSE — AI business intelligence &amp; decision support.</span>
        </div>
      </footer>
    </>
  );
}
