// Deterministic sample-data generator for SYNAPSE demos.
// Run: node sample-data/generate-sample-data.mjs
// Produces sample-sales.csv (~300 rows, Jul–Dec 2026) with a growth trend,
// weekly seasonality, and a few intentional data-quality issues (see README).
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Small seeded PRNG so the file is identical on every run.
let seed = 42;
function rand() {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const round2 = (n) => Math.round(n * 100) / 100;

const products = [
  { name: 'Wireless Headphones', category: 'Electronics', price: 79.99, costRatio: 0.6 },
  { name: 'Smart Watch Series 5', category: 'Electronics', price: 199.99, costRatio: 0.62 },
  { name: 'Bluetooth Speaker', category: 'Electronics', price: 49.99, costRatio: 0.58 },
  { name: 'Ergonomic Office Chair', category: 'Furniture', price: 249.99, costRatio: 0.65 },
  { name: 'Standing Desk', category: 'Furniture', price: 399.99, costRatio: 0.68 },
  { name: 'LED Desk Lamp', category: 'Furniture', price: 34.99, costRatio: 0.55 },
  { name: 'Cotton Hoodie', category: 'Apparel', price: 44.99, costRatio: 0.5 },
  { name: 'Running Shoes', category: 'Apparel', price: 119.99, costRatio: 0.57 },
  { name: 'Yoga Mat Pro', category: 'Fitness', price: 29.99, costRatio: 0.48 },
  { name: 'Adjustable Dumbbell Set', category: 'Fitness', price: 149.99, costRatio: 0.63 },
];
const regions = ['Punjab', 'Sindh', 'KPK', 'Balochistan', 'Islamabad'];
const statuses = ['paid', 'paid', 'paid', 'paid', 'paid', 'paid', 'paid', 'paid', 'pending', 'refunded'];

const rows = [];
const start = new Date('2026-07-01T00:00:00Z');
let orderSeq = 1001;

for (let day = 0; day < 184; day += 1) {
  const date = new Date(start.getTime() + day * 86400000);
  const growth = 1 + day / 184; // demand roughly doubles by December
  const weekendBoost = [0, 6].includes(date.getUTCDay()) ? 1.5 : 1;
  const ordersToday = Math.max(0, Math.round((rand() * 2.2 - 0.35) * growth * weekendBoost));

  for (let i = 0; i < ordersToday; i += 1) {
    const product = pick(products);
    const quantity = 1 + Math.floor(rand() * rand() * 6);
    const unitPrice = round2(product.price * (0.95 + rand() * 0.1));
    const revenue = round2(unitPrice * quantity);
    const cost = round2(revenue * product.costRatio * (0.96 + rand() * 0.08));
    rows.push({
      order_id: `ORD-${orderSeq++}`,
      order_date: date.toISOString().slice(0, 10),
      product: product.name,
      category: product.category,
      quantity,
      unit_price: unitPrice.toFixed(2),
      revenue: revenue.toFixed(2),
      cost: cost.toFixed(2),
      profit: round2(revenue - cost).toFixed(2),
      customer_id: `CUST-${String(1 + Math.floor(rand() * 90)).padStart(3, '0')}`,
      region: pick(regions),
      payment_status: pick(statuses),
    });
  }
}

// --- Intentional data-quality issues for cleaning/anomaly demos (documented in README) ---
// 1) Revenue spike anomaly: one bulk order far above normal.
rows.push({
  order_id: `ORD-${orderSeq++}`, order_date: '2026-11-18', product: 'Standing Desk',
  category: 'Furniture', quantity: 60, unit_price: '399.99', revenue: '23999.40',
  cost: '16319.59', profit: '7679.81', customer_id: 'CUST-007', region: 'Punjab', payment_status: 'paid',
});
// 2) Refund cluster anomaly: several refunds on the same day/product.
for (let i = 0; i < 5; i += 1) {
  rows.push({
    order_id: `ORD-${orderSeq++}`, order_date: '2026-10-09', product: 'Smart Watch Series 5',
    category: 'Electronics', quantity: 1, unit_price: '199.99', revenue: '199.99',
    cost: '123.99', profit: '76.00', customer_id: `CUST-0${20 + i}`, region: 'Sindh', payment_status: 'refunded',
  });
}
// 3) Exact duplicate rows (same order_id twice).
rows.push({ ...rows[10] }, { ...rows[25] });
// 4) Missing values: blank customer_id / region, and one missing profit.
rows.push({ ...rows[40], order_id: `ORD-${orderSeq++}`, customer_id: '' });
rows.push({ ...rows[55], order_id: `ORD-${orderSeq++}`, region: '' });
rows.push({ ...rows[70], order_id: `ORD-${orderSeq++}`, profit: '' });
// 5) Invalid value: negative quantity.
rows.push({ ...rows[80], order_id: `ORD-${orderSeq++}`, quantity: -2 });

rows.sort((a, b) => a.order_date.localeCompare(b.order_date));

const header = 'order_id,order_date,product,category,quantity,unit_price,revenue,cost,profit,customer_id,region,payment_status';
const lines = rows.map((r) => [
  r.order_id, r.order_date, r.product, r.category, r.quantity, r.unit_price,
  r.revenue, r.cost, r.profit, r.customer_id, r.region, r.payment_status,
].join(','));

const outPath = join(dirname(fileURLToPath(import.meta.url)), 'sample-sales.csv');
writeFileSync(outPath, `${header}\n${lines.join('\n')}\n`);
console.log(`Wrote ${rows.length} rows to ${outPath}`);
