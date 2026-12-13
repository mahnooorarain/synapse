# Sample data

`sample-sales.csv` — a realistic business sales dataset for developing and
demonstrating SYNAPSE. It is **sample data**, not real business data.

- 259 rows, 1 July – 31 December 2026 (six months, so forecasting has history)
- Columns: `order_id, order_date, product, category, quantity, unit_price,
  revenue, cost, profit, customer_id, region, payment_status`
- Built-in patterns: overall growth trend, weekend sales boost, repeat
  customers (`CUST-001` … `CUST-090`), five regions, four product categories
- Regenerate any time with `node sample-data/generate-sample-data.mjs`
  (seeded, so the file is identical on every run)

## Intentional data-quality issues

These are deliberate, so the data-cleaning and anomaly phases have something
real to find:

| Issue | Where | Purpose |
| --- | --- | --- |
| Revenue spike (bulk order of 60 desks, revenue 23,999.40) | 2026-11-18 | Anomaly detection |
| Refund cluster (5 Smart Watch refunds same day) | 2026-10-09 | Anomaly detection |
| 2 exact duplicate rows (repeated `order_id`) | copied from earlier rows | Duplicate detection |
| Missing `customer_id`, missing `region`, missing `profit` | 3 rows | Missing-value detection |
| Negative `quantity` (-2) | 1 row | Invalid-record reporting |
