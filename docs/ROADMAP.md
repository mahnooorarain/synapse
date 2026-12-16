# SYNAPSE — Product Roadmap

SYNAPSE is an AI-powered business intelligence and decision-support platform.
A business brings its sales data, and SYNAPSE cleans it, calculates real KPIs,
detects anomalies, forecasts revenue with confidence ranges, and generates
evidence-based recommendations. The AI analyst never guesses: every answer is
computed by the backend first, and the AI only explains that evidence.

## Working today

- CSV and Excel upload with automatic column mapping and a data-quality
  report (missing values, duplicates, invalid rows).
- KPI dashboard with date-range presets, previous-period comparison, and
  chart PNG export.
- AI Data Analyst grounded in approved backend analytics, with a clearly
  labelled calculated fallback when the AI API is unavailable.
- Revenue forecasting with confidence ranges, backtest accuracy, and a
  what-if scenario slider.
- Anomaly detection with severity, method, and explanation, surfaced in a
  notification centre.
- Prioritised, evidence-based recommendations.
- Executive, sales, and revenue reports with CSV download and Print / Save
  as PDF.
- JWT authentication, workspaces, DTO validation, TypeORM over PostgreSQL,
  and GitHub Actions CI on every push.

## Next: more ways to bring data in

1. **Paste data** — copy cells from Excel or Google Sheets and paste them
   directly; SYNAPSE detects the columns and builds the dataset.
2. **Google Sheets link import** — connect a public sheet and import it
   without downloading a file first.
3. **One-click sample dataset** — explore the full platform instantly with
   realistic sample sales data.
4. **Manual entry** — add individual sales through a form, for very small
   businesses.
5. **REST API and database connectors** — pull live data from other systems.

## Future

- **Smart alerts** when revenue drops sharply or a serious anomaly appears.
- **Customer intelligence**: RFM segmentation and churn-risk prediction.
- **Team collaboration**: workspace members, roles, comments, shared reports.
- **Scheduled reports** delivered by email on a weekly or monthly cadence.
- **Saved views** for filters and chart configurations.
- **Excel and PowerPoint export** for presentation-ready reporting.
- **Voice analyst**: ask questions by speaking.
- **Data versioning** with rollback to earlier uploads.
- **API keys and webhooks** so other systems can integrate with SYNAPSE.
