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
  requestCallback: (token, leadId, payload) =>
    request(`/api/mobile/applications/${encodeURIComponent(leadId)}/callback`, { method: 'POST', token, body: payload }),
  getNotifications: (token) => request('/api/mobile/notifications', { token }),
  markNotificationsRead: (token) => request('/api/mobile/notifications/read', { method: 'PATCH', token }),
};
