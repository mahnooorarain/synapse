import api from './api';

// AI Data Analyst
export async function askAi(datasetId, question, conversationId) {
  const { data } = await api.post(
    '/ai/ask',
    { datasetId, question, ...(conversationId ? { conversationId } : {}) },
    { timeout: 60000 },
  );
  return data;
}

export async function fetchAiHistory(datasetId) {
  const { data } = await api.get('/ai/history', { params: datasetId ? { datasetId } : {} });
  return data; // { conversations, suggestedQuestions }
}

export async function fetchConversation(id) {
  const { data } = await api.get(`/ai/conversations/${id}`);
  return data; // { conversation, messages }
}

// Forecasting
export async function generateForecast(datasetId, horizonMonths) {
  const { data } = await api.post('/forecast/generate', { datasetId, horizonMonths });
  return data;
}

export async function fetchLatestForecast(datasetId) {
  const { data } = await api.get(`/forecast/${datasetId}`);
  return data;
}

// Anomalies
export async function fetchAnomalies(datasetId, { severity, metric, refresh } = {}) {
  const params = { datasetId };
  if (refresh) params.refresh = true;
  if (severity) params.severity = severity;
  if (metric) params.metric = metric;
  const { data } = await api.get('/anomalies', { params });
  return data; // { datasetId, total, anomalies }
}

// Recommendations
export async function generateRecommendations(datasetId) {
  const { data } = await api.post('/recommendations/generate', { datasetId });
  return data;
}

export async function fetchRecommendations(datasetId) {
  const { data } = await api.get('/recommendations', { params: { datasetId } });
  return data;
}

// Reports
export async function generateReport(datasetId, type) {
  const { data } = await api.post('/reports/generate', { datasetId, type });
  return data;
}

export async function fetchReports() {
  const { data } = await api.get('/reports');
  return data.reports;
}

export async function fetchReport(id) {
  const { data } = await api.get(`/reports/${id}`);
  return data;
}

/** Download a CSV export through the authenticated API and save it locally. */
export async function downloadCsv(datasetId, kind = 'records') {
  const response = await api.get('/reports/export/csv', {
    params: { datasetId, kind },
    responseType: 'blob',
    timeout: 60000,
  });
  const disposition = response.headers['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const fileName = match ? match[1] : `synapse-${kind}.csv`;
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return fileName;
}
