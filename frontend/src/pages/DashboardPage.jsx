import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  DollarSign, Percent, RefreshCw, ShoppingCart, TrendingDown,
  TrendingUp, UploadCloud, Users, Wallet,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import {
  fetchCategories, fetchOverview, fetchProducts, fetchRevenueSeries,
} from '../services/dataService';
import { formatMoney, formatNumber, formatPercent } from '../utils/format';

const CHART_COLORS = ['#a855f7', '#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#818cf8'];
const tooltipStyle = {
  background: '#0e1630',
  border: '1px solid rgba(129,140,248,0.35)',
  borderRadius: 12,
  color: '#eef1ff',
};

function KpiCard({ icon: Icon, label, value, detail }) {
  return (
    <div className="col-6 col-xl-2 col-lg-4">
      <div className="card-syn p-3 h-100">
        <div className="d-flex align-items-center gap-2 text-muted-syn" style={{ fontSize: '0.85rem' }}>
          <Icon size={16} /> {label}
        </div>
        <div className="h4 fw-bold mb-1 mt-2">{value}</div>
        {detail && <div className="text-muted-syn" style={{ fontSize: '0.8rem' }}>{detail}</div>}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { datasets, selectedDataset, selectedDatasetId, selectDataset, loading: datasetsLoading } = useDatasets();
  const [range, setRange] = useState({ startDate: '', endDate: '' });
  const [appliedRange, setAppliedRange] = useState({});
  const [overview, setOverview] = useState(null);
  const [revenue, setRevenue] = useState({ granularity: 'month', series: [] });
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    if (!selectedDatasetId) return;
    setLoading(true);
    setError('');
    try {
      const [overviewData, revenueData, categoryData, productData] = await Promise.all([
        fetchOverview(selectedDatasetId, appliedRange),
        fetchRevenueSeries(selectedDatasetId, appliedRange),
        fetchCategories(selectedDatasetId, appliedRange),
        fetchProducts(selectedDatasetId, appliedRange),
      ]);
      setOverview(overviewData);
      setRevenue(revenueData);
      setCategories(categoryData);
      setProducts(productData);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load analytics for this dataset.'));
    } finally {
      setLoading(false);
    }
  }, [selectedDatasetId, appliedRange]);

  useEffect(() => { loadAnalytics(); }, [loadAnalytics]);

  const growth = overview?.revenueGrowthPercent;

  return (
    <AppShell
      title={`Welcome, ${user?.name || ''}`}
      subtitle={selectedDataset
        ? `Showing real analytics from ${selectedDataset.originalFileName}.`
        : 'Your SYNAPSE workspace is ready.'}
    >
      {error && <div className="alert-syn-error mb-4" role="alert">{error}</div>}

      {!datasetsLoading && datasets.length === 0 && (
        <div className="card-syn empty-state">
          <span className="icon-chip mb-3" style={{ width: 60, height: 60 }}>
            <UploadCloud size={30} />
          </span>
          <h2 className="h4 fw-bold">Upload your first dataset</h2>
          <p className="text-muted-syn mx-auto" style={{ maxWidth: 540 }}>
            Your KPI dashboard and charts are calculated from your real uploaded data — nothing
            is shown until a dataset exists. A ready-to-use sample file is included in this
            project at <code>sample-data/sample-sales.csv</code>.
          </p>
          <Link to="/data" className="btn btn-syn">Go to Data Management</Link>
        </div>
      )}

      {datasets.length > 0 && (
        <>
          <div className="card-syn p-3 mb-4">
            <div className="row g-3 align-items-end">
              <div className="col-md-4">
                <label className="form-label" htmlFor="dataset-select">Dataset</label>
                <select
                  id="dataset-select"
                  className="form-select form-control-syn"
                  value={selectedDatasetId || ''}
                  onChange={(event) => selectDataset(event.target.value)}
                >
                  {datasets.map((dataset) => (
                    <option key={dataset.id} value={dataset.id}>
                      {dataset.originalFileName} ({formatNumber(dataset.rowCount)} rows)
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label" htmlFor="start-date">From</label>
                <input id="start-date" type="date" className="form-control form-control-syn"
                  value={range.startDate}
                  onChange={(e) => setRange((r) => ({ ...r, startDate: e.target.value }))} />
              </div>
              <div className="col-md-3">
                <label className="form-label" htmlFor="end-date">To</label>
                <input id="end-date" type="date" className="form-control form-control-syn"
                  value={range.endDate}
                  onChange={(e) => setRange((r) => ({ ...r, endDate: e.target.value }))} />
              </div>
              <div className="col-md-2 d-flex gap-2">
                <button type="button" className="btn btn-syn flex-grow-1" disabled={loading}
                  onClick={() => setAppliedRange({
                    startDate: range.startDate || undefined,
                    endDate: range.endDate || undefined,
                  })}>
                  Apply
                </button>
                <button type="button" className="btn btn-ghost-syn" disabled={loading}
                  onClick={() => { setRange({ startDate: '', endDate: '' }); setAppliedRange({}); }}>
                  Clear
                </button>
              </div>
            </div>
          </div>

          {loading && !overview && <p className="text-muted-syn">Calculating analytics…</p>}

          {overview && (
            <>
              <div className="row g-3 mb-4">
                <KpiCard icon={DollarSign} label="Total revenue" value={formatMoney(overview.totalRevenue)} />
                <KpiCard icon={Wallet} label="Total profit" value={formatMoney(overview.totalProfit)}
                  detail={overview.profitMargin !== null ? `${overview.profitMargin}% margin` : undefined} />
                <KpiCard icon={ShoppingCart} label="Orders" value={formatNumber(overview.totalOrders)} />
                <KpiCard icon={Users} label="Customers" value={formatNumber(overview.totalCustomers)} />
                <KpiCard icon={Percent} label="Avg. order value" value={formatMoney(overview.averageOrderValue)} />
                <KpiCard icon={growth !== null && growth < 0 ? TrendingDown : TrendingUp}
                  label="Revenue growth" value={formatPercent(growth)}
                  detail={overview.growthBasis || undefined} />
              </div>

              {overview.notes?.length > 0 && (
                <div className="card-syn p-3 mb-4">
                  {overview.notes.map((note) => (
                    <p key={note} className="text-muted-syn mb-1" style={{ fontSize: '0.9rem' }}>{note}</p>
                  ))}
                </div>
              )}

              <div className="row g-4">
                <div className="col-lg-8">
                  <section className="card-syn p-4 h-100">
                    <div className="d-flex justify-content-between align-items-center mb-3">
                      <h2 className="h5 fw-bold mb-0">
                        Revenue trend ({revenue.granularity === 'day' ? 'daily' : 'monthly'})
                      </h2>
                      <button type="button" className="btn btn-ghost-syn btn-sm"
                        onClick={loadAnalytics} disabled={loading}>
                        <RefreshCw size={14} className="me-1" />Refresh
                      </button>
                    </div>
                    {revenue.series.length === 0 ? (
                      <p className="text-muted-syn mb-0">
                        No dated records in this range, so a revenue trend cannot be drawn.
                      </p>
                    ) : (
                      <ResponsiveContainer width="100%" height={320}>
                        <AreaChart data={revenue.series}>
                          <defs>
                            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#a855f7" stopOpacity={0.55} />
                              <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.05} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="rgba(129,140,248,0.15)" />
                          <XAxis dataKey="period" stroke="#9aa6c7" fontSize={12} />
                          <YAxis stroke="#9aa6c7" fontSize={12} width={80}
                            tickFormatter={(v) => formatMoney(v)} />
                          <Tooltip contentStyle={tooltipStyle}
                            formatter={(value, name) => [formatMoney(value), name]} />
                          <Area type="monotone" dataKey="revenue" name="Revenue"
                            stroke="#a855f7" strokeWidth={2.5} fill="url(#revenueFill)" />
                          <Area type="monotone" dataKey="profit" name="Profit"
                            stroke="#38bdf8" strokeWidth={2} fill="transparent" />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </section>
                </div>

                <div className="col-lg-4">
                  <section className="card-syn p-4 h-100">
                    <h2 className="h5 fw-bold mb-3">Category performance</h2>
                    {categories.length === 0 ? (
                      <p className="text-muted-syn mb-0">No category column was mapped in this dataset.</p>
                    ) : (
                      <ResponsiveContainer width="100%" height={320}>
                        <BarChart data={categories} layout="vertical">
                          <CartesianGrid stroke="rgba(129,140,248,0.15)" />
                          <XAxis type="number" stroke="#9aa6c7" fontSize={12}
                            tickFormatter={(v) => formatMoney(v)} />
                          <YAxis type="category" dataKey="name" stroke="#9aa6c7" fontSize={12} width={90} />
                          <Tooltip contentStyle={tooltipStyle}
                            formatter={(value, name) => [formatMoney(value), name]} />
                          <Bar dataKey="revenue" name="Revenue" radius={[0, 8, 8, 0]}>
                            {categories.map((category, index) => (
                              <Cell key={category.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </section>
                </div>

                <div className="col-12">
                  <section className="card-syn p-4">
                    <h2 className="h5 fw-bold mb-3">Top products by revenue</h2>
                    {products.length === 0 ? (
                      <p className="text-muted-syn mb-0">No product column was mapped in this dataset.</p>
                    ) : (
                      <div className="table-responsive">
                        <table className="table table-syn mb-0">
                          <thead>
                            <tr>
                              <th>Product</th><th>Revenue</th><th>Profit</th>
                              <th>Margin</th><th>Quantity</th><th>Orders</th>
                            </tr>
                          </thead>
                          <tbody>
                            {products.map((product) => (
                              <tr key={product.name}>
                                <td className="fw-semibold">{product.name}</td>
                                <td>{formatMoney(product.revenue)}</td>
                                <td>{formatMoney(product.profit)}</td>
                                <td>{product.profitMargin === null ? '—' : `${product.profitMargin}%`}</td>
                                <td>{formatNumber(product.quantity)}</td>
                                <td>{formatNumber(product.orders)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </AppShell>
  );
}
