import api, { API_BASE_URL, TOKEN_KEY } from './api';

// AI Data Analyst
export async function askAi(datasetId, question, conversationId) {
  const { data } = await api.post(
    '/ai/ask',
    { datasetId, question, ...(conversationId ? { conversationId } : {}) },
    { timeout: 60000 },
  );
  return data;
}

/**
 * Streaming AI ask over Server-Sent Events (POST /insights/ask/stream).
 * EventSource cannot send an Authorization header, so this uses fetch with
 * the Bearer token from localStorage and parses the SSE frames manually:
 *   event: meta  -> { source, sourceLabel?, ... }
 *   event: token -> { text }          (appended live via onToken)
 *   event: done  -> full response     (same shape as askAi)
 *   event: error -> { message }
 * Resolves with the done payload; throws on HTTP/SSE/network failure so the
 * caller can fall back to the non-streaming askAi.
 */
export async function askAiStream(datasetId, question, conversationId, { onMeta, onToken } = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const response = await fetch(`${API_BASE_URL}/insights/ask/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      datasetId,
      question,
      ...(conversationId ? { conversationId } : {}),
    }),
  });

  if (!response.ok || !response.body) {
    let message = `Streaming request failed (${response.status}).`;
    try {
      const data = await response.json();
      if (data?.message) message = Array.isArray(data.message) ? data.message.join(' ') : data.message;
    } catch { /* non-JSON error body — keep the status message */ }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let streamedText = '';
  let donePayload = null;

  const handleFrame = (frame) => {
    let event = 'message';
    const dataLines = [];
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;
    let data;
    try { data = JSON.parse(dataLines.join('\n')); } catch { data = { text: dataLines.join('\n') }; }
    if (event === 'meta') {
      onMeta?.(data);
    } else if (event === 'token') {
      const text = data?.text ?? data?.token ?? '';
      if (text) {
        streamedText += text;
        onToken?.(text);
      }
    } else if (event === 'done') {
      donePayload = data?.response || data?.result || data;
    } else if (event === 'error') {
      throw new Error(data?.message || 'The AI analyst stream failed.');
    }
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf('\n\n');
    while (boundary !== -1) {
      handleFrame(buffer.slice(0, boundary));
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf('\n\n');
    }
  }
  if (buffer.trim()) handleFrame(buffer);

  if (donePayload) return donePayload;
  if (streamedText) return { answer: streamedText };
  throw new Error('The AI analyst stream ended without an answer.');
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
