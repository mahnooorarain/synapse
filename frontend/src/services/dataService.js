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
