import api from './api';

/**
 * Phase B product features service.
 *
 * Backend contract (built in parallel):
 *   GET /reports/export/xlsx?datasetId=&kind=records   -> .xlsx blob download
 *   GET /analytics/customers/segments?datasetId=       -> rule-based RFM segments
 *        { method, segments: [{ name, count, revenue, avgSpend, ... }], ... }
 *        with an honest empty result when the dataset has no customer data.
 */

function fileNameFromDisposition(disposition, fallback) {
  if (!disposition) return fallback;
  // RFC 5987 form first: filename*=UTF-8''name.xlsx
  const encoded = disposition.match(/filename\*=(?:UTF-8'')?([^;]+)/i);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ''));
    } catch {
      return encoded[1].trim().replace(/^"|"$/g, '');
    }
  }
  const plain = disposition.match(/filename="?([^";]+)"?/i);
  return plain ? plain[1] : fallback;
}

/**
 * Blob endpoints return JSON error bodies as Blobs, which getErrorMessage()
 * cannot read. Parse the message out and rethrow in the shape the rest of
 * the app already understands ({ response: { data: { message } } }).
 */
async function normalizeBlobError(error, fallback) {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const parsed = JSON.parse(await data.text());
      const message = Array.isArray(parsed?.message)
        ? parsed.message.join(' ')
        : parsed?.message;
      if (message) {
        const normalized = new Error(message);
        normalized.response = { data: { message } };
        return normalized;
      }
    } catch {
      /* not JSON — fall through to the original error */
    }
  }
  if (!error?.response && error?.message) return error;
  return error || new Error(fallback);
}

/** Download an Excel (.xlsx) export through the authenticated API. */
export async function downloadXlsx(datasetId, kind = 'records') {
  let response;
  try {
    response = await api.get('/reports/export/xlsx', {
      params: { datasetId, kind },
      responseType: 'blob',
      timeout: 60000,
    });
  } catch (error) {
    throw await normalizeBlobError(error, 'Excel export failed.');
  }

  // A JSON body here means the backend reported an error without a file.
  const contentType = response.headers['content-type'] || response.data?.type || '';
  if (contentType.includes('application/json')) {
    throw await normalizeBlobError(
      { response: { data: response.data } },
      'Excel export failed.',
    );
  }

  const fileName = fileNameFromDisposition(
    response.headers['content-disposition'],
    `synapse-${kind}.xlsx`,
  );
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

/**
 * Rule-based RFM customer segments for a dataset.
 * Returns the backend payload as-is: { method, segments, ... }.
 * An empty `segments` array is a real result (no customer column / no
 * identifiable customers), not an error — callers must show it honestly.
 */
export async function fetchCustomerSegments(datasetId) {
  const { data } = await api.get('/analytics/customers/segments', {
    params: { datasetId },
  });
  return data;
}
