import { useCallback, useEffect, useMemo, useState } from 'react';
import { Coins, Repeat, ShoppingBag, Users } from 'lucide-react';
import AppShell from '../components/AppShell';
import CustomerSegments from '../components/CustomerSegments';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import { fetchCustomers, fetchOverview, fetchProducts } from '../services/dataService';
import { formatNumber } from '../utils/format';
import { makeMoneyFormatter, readDisplayCurrency } from '../utils/money';
import {
  NoDatasetState, RowsSkeleton, Section, SectionError, StatCard, StatRowSkeleton,
  datasetSubtitle,
} from './pageShared';
import '../styles/inner-pages.css';
import '../styles/scope-b.css';

// Locked chart palette.
const CHART_COLORS = ['#FF6A2B', '#2DD4BF', '#8B98B8', '#F2B24C', '#5B6472'];

/**
 * Customers: segments (reused component), repeat-customer summary with the
 * top customers table, and top products. All numbers come from the existing
 * analytics APIs; the page is read-only, so viewers can open it safely.
 */
export default function CustomersPage() {
  const { datasets, selectedDataset, selectedDatasetId, loading: datasetsLoading } = useDatasets();
  const [customers, setCustomers] = useState(null);
  const [overview, setOverview] = useState(null);
  const [products, setProducts] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const fmtMoney = useMemo(() => makeMoneyFormatter(readDisplayCurrency()), []);

  const load = useCallback(async () => {
    if (!selectedDatasetId) return;
    setLoading(true);
    const [customersResult, overviewResult, productsResult] = await Promise.allSettled([
      fetchCustomers(selectedDatasetId),
      fetchOverview(selectedDatasetId),
      fetchProducts(selectedDatasetId),
    ]);
    const nextErrors = {};
    if (customersResult.status === 'fulfilled') setCustomers(customersResult.value);
    else {
      setCustomers(null);
      nextErrors.customers = getErrorMessage(
        customersResult.reason, 'Could not load customer analytics for this dataset.',
      );
    }
    if (overviewResult.status === 'fulfilled') setOverview(overviewResult.value);
    else setOverview(null);
    if (productsResult.status === 'fulfilled') setProducts(productsResult.value);
    else {
      setProducts(null);
      nextErrors.products = getErrorMessage(
        productsResult.reason, 'Could not load top products for this dataset.',
      );
    }
    setErrors(nextErrors);
    setLoading(false);
  }, [selectedDatasetId]);

  useEffect(() => {
    setCustomers(null);
    setOverview(null);
    setProducts(null);
    setErrors({});
    load();
  }, [load]);

  const totalCustomers = customers?.totalCustomers ?? null;
  const repeatCustomers = customers?.repeatCustomers ?? null;
  const repeatRate = customers?.repeatCustomerRate ?? null;
  const topCustomers = Array.isArray(customers?.topCustomers) ? customers.topCustomers : [];
  const topCustomerRevenue = topCustomers.reduce((sum, c) => sum + (c.revenue || 0), 0);
  const revenuePerCustomer = totalCustomers > 0 && overview?.totalRevenue != null
    ? overview.totalRevenue / totalCustomers
    : null;
  const ordersPerCustomer = totalCustomers > 0 && overview?.totalOrders != null
    ? overview.totalOrders / totalCustomers
    : null;

  const productList = Array.isArray(products) ? products : [];
  const maxProductRevenue = Math.max(0, ...productList.map((p) => Math.abs(p.revenue || 0)));
  const productRevenueTotal = productList.reduce((sum, p) => sum + (p.revenue || 0), 0);

  return (
    <AppShell title="Customers" subtitle={datasetSubtitle(selectedDataset)}>
      <div className="page-enter syn-inner syn-b syn-page-customers">
        {!datasetsLoading && datasets.length === 0 && <NoDatasetState />}

        {datasets.length > 0 && (
          <>
            {loading && !customers ? (
              <StatRowSkeleton />
            ) : (
              <div className="syn-b-stats">
                <StatCard
                  icon={Users}
                  label="Total customers"
                  accent="#FF6A2B"
                  value={formatNumber(totalCustomers)}
                  detail={totalCustomers === null
                    ? (errors.customers ? 'Unavailable right now' : 'No customer column mapped')
                    : ordersPerCustomer !== null
                      ? `${ordersPerCustomer.toFixed(1)} orders per customer`
                      : undefined}
                />
                <StatCard
                  icon={Repeat}
                  label="Repeat customers"
                  accent="#2DD4BF"
                  value={formatNumber(repeatCustomers)}
                  detail={repeatCustomers === null
                    ? (errors.customers ? 'Unavailable right now' : 'No customer column mapped')
                    : 'Ordered more than once'}
                />
                <StatCard
                  icon={Repeat}
                  label="Repeat customer rate"
                  accent="#8B98B8"
                  value={repeatRate === null ? '—' : `${Number(repeatRate).toFixed(1)}%`}
                  detail={repeatRate === null
                    ? (errors.customers ? 'Unavailable right now' : 'No customer column mapped')
                    : repeatRate >= 50
                      ? <span className="up">Strong repeat buying</span>
                      : repeatRate >= 30
                        ? 'Room to grow retention'
                        : <span className="warn">Most customers buy once</span>}
                />
                <StatCard
                  icon={Coins}
                  label="Revenue per customer"
                  accent="#F2B24C"
                  value={revenuePerCustomer === null ? '—' : fmtMoney(revenuePerCustomer)}
                  detail={overview?.totalRevenue != null
                    ? `Total revenue ${fmtMoney(overview.totalRevenue)}`
                    : undefined}
                />
              </div>
            )}

            <CustomerSegments datasetId={selectedDatasetId} fmtMoney={fmtMoney} />

            <Section
              title="Repeat customers"
              action={repeatRate !== null && (
                <span className={`syn-b-pill ${repeatRate >= 50 ? 'ok' : repeatRate >= 30 ? 'warn' : 'bad'}`}>
                  {Number(repeatRate).toFixed(1)}% repeat rate
                </span>
              )}
            >
              {loading && !customers && <RowsSkeleton rows={5} rowHeight={44} label="Loading customers" />}
              {!loading && errors.customers && (
                <SectionError message={errors.customers} onRetry={load} />
              )}
              {!loading && !errors.customers && customers?.note && (
                <p className="syn-b-empty">{customers.note}</p>
              )}
              {!loading && !errors.customers && !customers?.note && topCustomers.length === 0 && (
                <p className="syn-b-empty">No customers found in this dataset.</p>
              )}
              {topCustomers.length > 0 && (
                <>
                  <p className="syn-b-note" style={{ marginBottom: 8 }}>
                    {formatNumber(repeatCustomers)} of {formatNumber(totalCustomers)} customers
                    ordered more than once. Top customers by revenue:
                  </p>
                  <div className="syn-b-table-wrap">
                    <table className="table syn-b-table" aria-label="Top customers">
                      <thead>
                        <tr>
                          <th scope="col">Customer</th>
                          <th scope="col" className="syn-b-num">Orders</th>
                          <th scope="col" className="syn-b-num">Revenue</th>
                          <th scope="col" className="syn-b-num">Profit</th>
                          <th scope="col" className="syn-b-num">Share of top revenue</th>
                          <th scope="col">Type</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topCustomers.map((customer) => {
                          const share = topCustomerRevenue > 0
                            ? ((customer.revenue || 0) / topCustomerRevenue) * 100
                            : null;
                          const isRepeat = (customer.orders || 0) > 1;
                          return (
                            <tr key={customer.customerId}>
                              <td className="syn-b-name">{customer.customerId}</td>
                              <td className="syn-b-num">{formatNumber(customer.orders)}</td>
                              <td className="syn-b-num fw-semibold">{fmtMoney(customer.revenue)}</td>
                              <td className="syn-b-num">{fmtMoney(customer.profit)}</td>
                              <td className="syn-b-num">
                                {share === null ? '—' : `${share.toFixed(1)}%`}
                              </td>
                              <td>
                                <span className={`syn-b-pill ${isRepeat ? 'ok' : ''}`}>
                                  {isRepeat ? 'Repeat' : 'One-time'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Section>

            <Section
              title="Top products"
              action={productList.length > 0 && (
                <span className="syn-b-pill">
                  <ShoppingBag size={13} aria-hidden="true" />
                  {productList.length} products
                </span>
              )}
            >
              {loading && !products && <RowsSkeleton rows={5} rowHeight={52} label="Loading top products" />}
              {!loading && errors.products && (
                <SectionError message={errors.products} onRetry={load} />
              )}
              {!loading && !errors.products && productList.length === 0 && (
                <p className="syn-b-empty">No product data in this dataset.</p>
              )}
              {productList.length > 0 && (
                <div className="syn-b-table-wrap">
                  <table className="table syn-b-table" aria-label="Top products">
                    <thead>
                      <tr>
                        <th scope="col">Product</th>
                        <th scope="col" className="syn-b-num">Revenue</th>
                        <th scope="col" className="syn-b-num">Orders</th>
                        <th scope="col" className="syn-b-num">Margin</th>
                        <th scope="col" className="syn-b-num">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {productList.map((product, index) => {
                        const width = maxProductRevenue > 0
                          ? (Math.abs(product.revenue || 0) / maxProductRevenue) * 100
                          : 0;
                        const share = productRevenueTotal > 0
                          ? ((product.revenue || 0) / productRevenueTotal) * 100
                          : null;
                        const margin = product.profitMargin;
                        const marginTone = margin === null || margin === undefined
                          ? 'warn'
                          : margin >= 20 ? 'ok' : margin >= 0 ? 'warn' : 'bad';
                        return (
                          <tr key={product.name}>
                            <td style={{ minWidth: 200 }}>
                              <span className="syn-b-pill" style={{ marginRight: 8 }}>
                                #{index + 1}
                              </span>
                              <span className="syn-b-name">{product.name}</span>
                              <div
                                className="syn-b-bar"
                                role="progressbar"
                                aria-valuenow={Math.round(width)}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-label={`${product.name} revenue relative to top product`}
                              >
                                <div
                                  className="syn-b-bar-fill"
                                  style={{
                                    width: `${width}%`,
                                    background: CHART_COLORS[index % CHART_COLORS.length],
                                  }}
                                />
                              </div>
                            </td>
                            <td className="syn-b-num fw-semibold">
                              {fmtMoney(product.revenue)}
                              <div className="syn-b-sub">Profit {fmtMoney(product.profit)}</div>
                            </td>
                            <td className="syn-b-num">{formatNumber(product.orders)}</td>
                            <td className="syn-b-num">
                              <span className={`syn-b-pill ${marginTone}`}>
                                {margin === null || margin === undefined ? '—' : `${margin}%`}
                              </span>
                            </td>
                            <td className="syn-b-num">
                              <span className="syn-b-pill ok">
                                {share === null ? '—' : `${share.toFixed(1)}%`}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          </>
        )}
      </div>
    </AppShell>
  );
}
