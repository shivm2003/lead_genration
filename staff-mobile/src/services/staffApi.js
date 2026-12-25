import Constants from 'expo-constants';
import { Platform } from 'react-native';

export const API_BASE_URL =
  Constants.expoConfig?.extra?.apiUrl || 'https://lead-genration-1.onrender.com';

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/api/staff${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      qs.set(k, String(v));
    }
  });
  return qs.toString() ? `?${qs.toString()}` : '';
}

export const staffApi = {
  // Auth
  login: (payload) =>
    request('/auth/login', {
      method: 'POST',
      body: {
        ...payload,
        deviceInfo: `${Platform.OS} ${Platform.Version}`,
      },
    }),
  refresh: (refreshToken) => request('/auth/refresh', { method: 'POST', body: { refreshToken } }),
  logout: (token) => request('/auth/logout', { method: 'POST', token }),
  me: (token) => request('/auth/me', { token }),
  updateProfile: (token, payload) => request('/auth/profile', { method: 'PATCH', token, body: payload }),
  changePassword: (token, payload) => request('/auth/change-password', { method: 'POST', token, body: payload }),
  switchMyRole: (token, targetRole) => request('/auth/switch-role', { method: 'POST', token, body: { targetRole } }),

  // Activity & Notifications
  heartbeat: (token, screenName) =>
    request('/activity/heartbeat', { method: 'POST', token, body: { screenName } }),
  logEvent: (token, eventType, screenName, metadata = {}) =>
    request('/activity/event', { method: 'POST', token, body: { eventType, screenName, metadata } }),
  getNotifications: (token) => request('/notifications', { token }),
  markNotificationsRead: (token) => request('/notifications/read', { method: 'PATCH', token }),
  markNotificationRead: (token, id) => request(`/notifications/${id}/read`, { method: 'PATCH', token }),

  // Super Admin — Monitoring & Admins
  getActivityMonitor: (token) => request('/superadmin/activity', { token }),
  getAdminActivityLogs: (token, adminId) => request(`/superadmin/activity/${adminId}`, { token }),
  getSessions: (token) => request('/superadmin/sessions', { token }),
  revokeSession: (token, sessionId) => request(`/superadmin/sessions/${sessionId}/revoke`, { method: 'POST', token }),
  getAdmins: (token, params = {}) => request(`/admins${buildQuery(params)}`, { token }),
  createAdmin: (token, payload) => request('/admins', { method: 'POST', token, body: payload }),
  getAdminDetail: (token, id) => request(`/admins/${id}`, { token }),
  updateAdmin: (token, id, payload) => request(`/admins/${id}`, { method: 'PUT', token, body: payload }),
  setAdminStatus: (token, id, isActive) => request(`/admins/${id}/status`, { method: 'PATCH', token, body: { isActive } }),
  setAdminRole: (token, id, staffRole) => request(`/admins/${id}/role`, { method: 'PATCH', token, body: { staffRole } }),
  resetAdminPassword: (token, id, newPassword) => request(`/admins/${id}/reset-password`, { method: 'POST', token, body: { newPassword } }),

  // Excel / CSV Import
  previewImport: async (token, fileAsset) => {
    const formData = new FormData();
    const name = fileAsset.name || 'leads.xlsx';
    const isCsv = name.toLowerCase().endsWith('.csv');
    formData.append('file', {
      uri: fileAsset.uri,
      name,
      type: fileAsset.mimeType || (isCsv ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
    });
    const res = await fetch(`${API_BASE_URL}/api/staff/leads/import/preview`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Preview failed (${res.status})`);
    return data;
  },
  confirmImport: (token, payload) => request('/leads/import/confirm', { method: 'POST', token, body: payload }),
  getImportHistory: (token) => request('/leads/import/history', { token }),
  getImportBatch: (token, id) => request(`/leads/import/${id}`, { token }),
  getImportErrors: (token, id) => request(`/leads/import/${id}/errors`, { token }),

  // Leads
  getLeads: (token, params = {}) => request(`/leads${buildQuery(params)}`, { token }),
  getCallQueue: (token, limit = 25) => request(`/leads/queue?limit=${limit}`, { token }),
  getLeadDetail: (token, id) => request(`/leads/${id}`, { token }),
  updateLeadDetails: (token, id, payload) => request(`/leads/${id}/details`, { method: 'PATCH', token, body: payload }),
  getLeadDocuments: (token, id) => request(`/leads/${id}/documents`, { token }),
  updateLeadDocument: (token, id, payload) => request(`/leads/${id}/documents`, { method: 'PATCH', token, body: payload }),
  createLead: (token, payload) => request('/leads', { method: 'POST', token, body: payload }),
  updateLead: (token, id, payload) => request(`/leads/${id}`, { method: 'PUT', token, body: payload }),
  updateLeadStatus: (token, id, payload) => request(`/leads/${id}/status`, { method: 'PATCH', token, body: payload }),
  toggleLeadHeart: (token, id, isHearted) => request(`/leads/${id}/heart`, { method: 'PATCH', token, body: { isHearted } }),
  addLeadNote: (token, id, content) => request(`/leads/${id}/notes`, { method: 'POST', token, body: { content } }),

  // Assignment
  assignLead: (token, leadId, payload) => request(`/leads/${leadId}/assign`, { method: 'POST', token, body: payload }),
  bulkAssign: (token, payload) => request('/leads/bulk-assign', { method: 'POST', token, body: payload }),
  autoAssign: (token, payload) => request('/leads/auto-assign', { method: 'POST', token, body: payload }),
  getAssignmentHistory: (token) => request('/leads/assignments', { token }),
  getLeadAssignmentHistory: (token, leadId) => request(`/leads/${leadId}/assignments/history`, { token }),
  getAssignmentSettings: (token) => request('/assignment-settings', { token }),
  updateAssignmentSettings: (token, payload) => request('/assignment-settings', { method: 'PUT', token, body: payload }),

  // Calling
  initiateCall: (token, leadId, idempotencyKey) =>
    request('/calls/initiate', { method: 'POST', token, body: { leadId, idempotencyKey } }),
  recordCallOutcome: (token, callEventId, payload) =>
    request(`/calls/${callEventId}/outcome`, { method: 'POST', token, body: payload }),
  getMyCallHistory: (token) => request('/calls/my-history', { token }),
  getCallAudit: (token, params = {}) => request(`/superadmin/calls${buildQuery(params)}`, { token }),

  // WhatsApp
  getWhatsAppTemplates: (token) => request('/whatsapp/templates', { token }),
  createWhatsAppTemplate: (token, payload) => request('/whatsapp/templates', { method: 'POST', token, body: payload }),
  updateWhatsAppTemplate: (token, id, payload) => request(`/whatsapp/templates/${id}`, { method: 'PUT', token, body: payload }),
  setWhatsAppTemplateStatus: (token, id, isActive) => request(`/whatsapp/templates/${id}/status`, { method: 'PATCH', token, body: { isActive } }),
  duplicateWhatsAppTemplate: (token, id) => request(`/whatsapp/templates/${id}/duplicate`, { method: 'POST', token }),
  getWhatsAppTemplateVersions: (token, id) => request(`/whatsapp/templates/${id}/versions`, { token }),
  archiveWhatsAppTemplate: (token, id) => request(`/whatsapp/templates/${id}`, { method: 'DELETE', token }),
  prepareWhatsAppMessage: (token, leadId, templateId) =>
    request('/whatsapp/prepare-message', { method: 'POST', token, body: { leadId, templateId } }),
  logWhatsAppActivity: (token, payload) => request('/whatsapp/activity', { method: 'POST', token, body: payload }),
  getSuperAdminWhatsAppLogs: (token, params = {}) =>
    request(`/superadmin/whatsapp-logs${buildQuery(params)}`, { token }),
  broadcastAlert: (token, payload) =>
    request('/superadmin/notifications/broadcast', { method: 'POST', token, body: payload }),
  getSuperAdminDocuments: (token, params = {}) =>
    request(`/superadmin/documents${buildQuery(params)}`, { token }),
  getSuperAdminUsers: (token, params = {}) =>
    request(`/superadmin/users${buildQuery(params)}`, { token }),

  // Follow-ups
  getFollowUps: (token, params = {}) => request(`/followups${buildQuery(params)}`, { token }),
  createFollowUp: (token, payload) => request('/followups', { method: 'POST', token, body: payload }),
  updateFollowUp: (token, id, payload) => request(`/followups/${id}`, { method: 'PUT', token, body: payload }),
  completeFollowUp: (token, id) => request(`/followups/${id}/complete`, { method: 'PATCH', token }),

  // Analytics, Audit & Settings
  getSuperAdminAnalytics: (token, params = {}) => request(`/analytics/superadmin${buildQuery(params)}`, { token }),
  getAdminAnalytics: (token) => request('/analytics/admin', { token }),
  getLeadDistribution: (token) => request('/analytics/lead-distribution', { token }),
  getAuditLogs: (token, params = {}) => request(`/audit-logs${buildQuery(params)}`, { token }),
  getSettings: (token) => request('/settings', { token }),
  updateSettings: (token, payload) => request('/settings', { method: 'PUT', token, body: payload }),
};

