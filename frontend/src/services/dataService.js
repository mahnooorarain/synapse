import api from './api';

export async function fetchWorkspaces() {
  const { data } = await api.get('/workspaces');
  return data;
}

export async function createWorkspace(name) {
  const { data } = await api.post('/workspaces', { name });
  return data;
}

export async function fetchDatasets() {
  const { data } = await api.get('/datasets');
  return data;
}

export async function fetchDataset(id) {
  const { data } = await api.get(`/datasets/${id}`);
  return data;
}

export async function fetchDatasetPreview(id, limit = 10) {
  const { data } = await api.get(`/datasets/${id}/preview`, { params: { limit } });
  return data;
}

export async function uploadDataset(file, { workspaceId, mapping, onProgress } = {}) {
  const form = new FormData();
  form.append('file', file);
  if (workspaceId) form.append('workspaceId', workspaceId);
  if (mapping) form.append('mapping', JSON.stringify(mapping));
  const { data } = await api.post('/datasets/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
    onUploadProgress: (event) => {
      if (onProgress && event.total) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    },
  });
  return data; // { dataset, columns, mapping, qualitySummary, preview }
}

function cleanPayload(payload) {
  return Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  );
}

/** Paste raw CSV/TSV text. Returns the same shape as uploadDataset. */
export async function pasteDataset({ name, workspaceId, content, mapping } = {}) {
  const { data } = await api.post(
    '/datasets/paste',
    cleanPayload({ name, workspaceId, content, mapping }),
    { timeout: 120000 },
  );
  return data; // { dataset, columns, mapping, qualitySummary, preview }
}

/** Import a public ("anyone with the link") Google Sheet by URL. */
export async function importGoogleSheet({ url, name, workspaceId } = {}) {
  const { data } = await api.post(
    '/datasets/google-sheets',
    cleanPayload({ url, name, workspaceId }),
    { timeout: 120000 },
  );
  return data;
}

/** Create the built-in sample dataset (demo data, clearly labelled). */
export async function createSampleDataset({ workspaceId } = {}) {
  const { data } = await api.post('/datasets/sample', cleanPayload({ workspaceId }), {
    timeout: 120000,
  });
  return data;
}

/** Create a dataset from manually entered rows. */
export async function createManualDataset({ name, workspaceId, rows } = {}) {
  const { data } = await api.post(
    '/datasets/manual',
    cleanPayload({ name, workspaceId, rows }),
    { timeout: 120000 },
  );
  return data;
}

/** Append manually entered rows to an existing dataset. */
export async function appendManualRows(datasetId, rows) {
  const { data } = await api.post(`/datasets/${datasetId}/manual-rows`, { rows }, {
    timeout: 120000,
  });
  return data;
}

export async function deleteDataset(id) {
  const { data } = await api.delete(`/datasets/${id}`);
  return data;
}

function analyticsParams(datasetId, { startDate, endDate, limit } = {}) {
  const params = { datasetId };
  if (startDate) params.startDate = startDate;
  if (endDate) params.endDate = endDate;
  if (limit) params.limit = limit;
  return params;
}

export async function fetchOverview(datasetId, range) {
  const { data } = await api.get('/analytics/overview', {
    params: analyticsParams(datasetId, range),
  });
  return data;
}

export async function fetchRevenueSeries(datasetId, range) {
  const { data } = await api.get('/analytics/revenue', {
    params: analyticsParams(datasetId, range),
  });
  return data; // { granularity, series }
}

export async function fetchProducts(datasetId, range) {
  const { data } = await api.get('/analytics/products', {
    params: analyticsParams(datasetId, { ...range, limit: 8 }),
  });
  return data.products;
}

export async function fetchCategories(datasetId, range) {
  const { data } = await api.get('/analytics/categories', {
    params: analyticsParams(datasetId, range),
  });
  return data.categories;
}

export async function fetchCustomers(datasetId, range) {
  const { data } = await api.get('/analytics/customers', {
    params: analyticsParams(datasetId, range),
  });
  return data;
}
