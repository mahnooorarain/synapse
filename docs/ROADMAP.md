# SYNAPSE — Product Roadmap

SYNAPSE is an AI-powered business intelligence and decision-support platform.
A business brings its sales data, and SYNAPSE cleans it, calculates real KPIs,
detects anomalies, forecasts revenue with confidence ranges, and generates
evidence-based recommendations. The AI analyst never guesses: every answer is
computed by the backend first, and the AI only explains that evidence.

## Working today

- Five data-import methods through one mapping/quality pipeline: CSV/Excel
  upload, paste data from Excel/Sheets, public Google Sheets link import,
  one-click sample dataset, and manual sale entry (create or append).
- KPI dashboard with date-range presets, previous-period comparison, and
  chart PNG export.
- AI Data Analyst grounded in approved backend analytics, with a clearly
  labelled calculated fallback when the AI API is unavailable.
- Revenue forecasting with confidence ranges, backtest accuracy, and a
  what-if scenario slider.
- Anomaly detection with severity, method, and explanation, surfaced in a
  notification centre.
- Prioritised, evidence-based recommendations.
- Executive, sales, and revenue reports with CSV and Excel (.xlsx) download
  and Print / Save as PDF.
- Dashboard live auto-refresh, user-set smart alert rules evaluated on real
  analytics/anomalies, saved dashboard views, and rule-based RFM customer
  segmentation (labelled as rules, not ML).
- JWT authentication, workspaces, DTO validation, TypeORM over PostgreSQL,
  and GitHub Actions CI on every push.

## Next

1. **REST API and database connectors** — pull live data from other systems.

## Future

- **Email/push delivery** for smart alerts (in-app alert rules work today).
- **Churn-risk prediction** beyond today's rule-based RFM segments.
- **Team collaboration**: workspace members, roles, comments, shared reports.
- **Scheduled reports** delivered by email on a weekly or monthly cadence.
- **PowerPoint export** for presentation-ready reporting (Excel works today).
- **Voice analyst**: ask questions by speaking.
- **Data versioning** with rollback to earlier uploads.
- **API keys and webhooks** so other systems can integrate with SYNAPSE.
