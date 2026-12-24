import Constants from 'expo-constants';

// Default points to your live Render backend; override via app.json extra.apiUrl for local testing
export const API_BASE_URL =
  Constants.expoConfig?.extra?.apiUrl || 'https://lead-genration-1.onrender.com';

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
  forgotPassword: (payload) => request('/api/auth/forgot-password', { method: 'POST', body: payload }),
  resetPassword: (payload) => request('/api/auth/reset-password', { method: 'POST', body: payload }),
  getMe: (token) => request('/api/mobile/me', { token }),
  updateMe: (token, payload) => request('/api/mobile/me', { method: 'PATCH', token, body: payload }),
  getApplications: (token) => request('/api/mobile/applications', { token }),
  getTracking: (token, id) => request(`/api/mobile/applications/${encodeURIComponent(id)}`, { token }),
  submitApplication: (token, payload) =>
    request('/api/mobile/applications', { method: 'POST', token, body: payload }),
  submitReferral: (token, payload) =>
    request('/api/mobile/referrals', { method: 'POST', token, body: payload }),
  sendAppInvite: (token, payload) =>
    request('/api/mobile/app-invite', { method: 'POST', token, body: payload }),

  // Admin Calling Data APIs (requires admin JWT)
  getCallingStats: (token) => request('/api/admin/calling/stats', { token }),
  getCallingBatches: (token) => request('/api/admin/calling/batches', { token }),
  getCallingList: (token, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        qs.set(k, String(v));
      }
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/admin/calling${suffix}`, { token });
  },
  getCallingDetail: (token, id) =>
    request(`/api/admin/calling/${encodeURIComponent(id)}`, { token }),
  updateCallingRow: (token, id, payload) =>
    request(`/api/admin/calling/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: payload,
    }),
  importCallingFile: async (token, fileAsset, { preview = false, mapping, skipDuplicates = true } = {}) => {
    const formData = new FormData();
    const name = fileAsset?.name || 'calling-data.xlsx';
    const isCsv = name.toLowerCase().endsWith('.csv');
    formData.append('file', {
      uri: fileAsset.uri,
      name,
      type:
        fileAsset.mimeType ||
        (isCsv
          ? 'text/csv'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
    });
    formData.append('skipDuplicates', String(skipDuplicates));
    if (mapping && Object.keys(mapping).length > 0) {
      formData.append('mapping', JSON.stringify(mapping));
    }

    const res = await fetch(
      `${API_BASE_URL}/api/admin/calling/import${preview ? '?preview=true' : ''}`,
      {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      }
    );

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Upload failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  },
};
