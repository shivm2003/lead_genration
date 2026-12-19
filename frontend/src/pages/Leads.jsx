import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  normalizeLeadForDisplay,
  buildLeadShareTemplates,
  getTelegramDeliveryState
} from '../utils/leadTemplates';
import './Leads.css';

const API_URL = import.meta.env.VITE_API_URL || '';
const SESSION_TOKEN_KEY = 'loansolutions_admin_token';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'closed', label: 'Closed' }
];

const LOAN_TYPE_FILTERS = [
  'General',
  'Home Loan',
  'Loan Against Property',
  'Personal Loan',
  'Personal',
  'Business Loan',
  'Vehicle Loan',
  'Education Loan',
  'Gold Loan'
];

const TEMPLATE_TABS = [
  { key: 'standard', label: 'Standard Share', hint: 'Best for internal WhatsApp groups, Slack, or notes.' },
  { key: 'partner', label: 'Partner Handoff', hint: 'Clean brief for banks & NBFCs (excludes promo code).' },
  { key: 'applicant', label: 'Applicant WhatsApp', hint: 'Ready-to-send greeting directly to the customer.' }
];

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
}

function Leads() {
  const [token, setToken] = useState(() => sessionStorage.getItem(SESSION_TOKEN_KEY) || '');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    quickLeads: 0,
    telegramSent: 0,
    telegramPending: 0,
    telegramFailed: 0
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [purposeFilter, setPurposeFilter] = useState('');
  const [telegramFilter, setTelegramFilter] = useState('');

  const [selectedLead, setSelectedLead] = useState(null);
  const [activeTemplate, setActiveTemplate] = useState('standard');
  const [templateDraft, setTemplateDraft] = useState('');
  const [copiedMsg, setCopiedMsg] = useState('');
  const [resendingId, setResendingId] = useState(null);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  const showToast = useCallback((message) => {
    setToast(message);
    setTimeout(() => setToast((prev) => (prev === message ? '' : prev)), 3000);
  }, []);

  const handleSignOut = useCallback(() => {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    setToken('');
    setLeads([]);
    setSelectedLead(null);
  }, []);

  const fetchLeads = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');

    try {
      const qs = new URLSearchParams();
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (statusFilter) qs.set('status', statusFilter);
      if (purposeFilter) qs.set('purpose', purposeFilter);
      if (telegramFilter) qs.set('telegramStatus', telegramFilter);
      qs.set('limit', '100');

      const res = await fetch(`${API_URL}/api/leads?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401) {
        handleSignOut();
        setAuthError('Session expired. Please sign in again.');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load leads.');
      }

      setLeads(data.leads || []);
      setTotal(data.total || 0);
      if (data.stats) setStats(data.stats);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, debouncedSearch, statusFilter, purposeFilter, telegramFilter, handleSignOut]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const generatedTemplates = useMemo(() => {
    if (!selectedLead) return { standard: '', partner: '', applicant: '' };
    return buildLeadShareTemplates(selectedLead);
  }, [selectedLead]);

  useEffect(() => {
    if (selectedLead) {
      setTemplateDraft(generatedTemplates[activeTemplate] || '');
    }
  }, [selectedLead, activeTemplate, generatedTemplates]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');

    try {
      const res = await fetch(`${API_URL}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Login failed.');
      }
      sessionStorage.setItem(SESSION_TOKEN_KEY, data.token);
      setToken(data.token);
      setPassword('');
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const openLeadDrawer = (lead, tab = 'standard') => {
    setSelectedLead(lead);
    setActiveTemplate(tab);
    setCopiedMsg('');
  };

  const handleStatusChange = async (leadId, newStatus) => {
    setUpdatingStatusId(leadId);
    try {
      const res = await fetch(`${API_URL}/api/leads/${leadId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.status === 401) {
        handleSignOut();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not update status.');
      }
      setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status: newStatus } : l)));
      setSelectedLead((prev) => (prev && prev.id === leadId ? { ...prev, status: newStatus } : prev));
      showToast(`Lead #${leadId} marked as ${newStatus}`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleResendTelegram = async (leadId) => {
    setResendingId(leadId);
    try {
      const res = await fetch(`${API_URL}/api/leads/${leadId}/resend-telegram`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        handleSignOut();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (data.lead) {
        setLeads((prev) => prev.map((l) => (l.id === leadId ? data.lead : l)));
        setSelectedLead((prev) => (prev && prev.id === leadId ? data.lead : prev));
      }
      if (data.success) {
        showToast(`Lead #${leadId} sent to Telegram!`);
        fetchLeads();
      } else {
        showToast(data.delivery?.error || 'Telegram send failed. Will retry.');
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setResendingId(null);
    }
  };

  const handleCopy = async () => {
    try {
      await copyTextToClipboard(templateDraft);
      setCopiedMsg('Copied!');
      showToast('Share template copied to clipboard');
      setTimeout(() => setCopiedMsg(''), 2000);
    } catch {
      showToast('Could not copy automatically — please select and copy.');
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: selectedLead ? `Loan Lead #${selectedLead.id}` : 'Loan Lead',
        text: templateDraft
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const selectedInfo = selectedLead ? normalizeLeadForDisplay(selectedLead) : null;
  const selectedTgState = selectedLead ? getTelegramDeliveryState(selectedLead) : null;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(templateDraft)}`;
  const whatsappApplicantUrl =
    selectedInfo?.waDigits
      ? `https://wa.me/${selectedInfo.waDigits}?text=${encodeURIComponent(
          activeTemplate === 'applicant' ? templateDraft : generatedTemplates.applicant
        )}`
      : '';

  if (!token) {
    return (
      <div className="leads-auth-page fade-in">
        <div className="leads-auth-card">
          <span className="leads-auth-badge">Internal Team Portal</span>
          <h1>Leads Dashboard</h1>
          <p>Sign in with your admin password to view web leads, check Telegram delivery status, and share lead templates.</p>

          <form onSubmit={handleLogin} className="leads-auth-form">
            <label htmlFor="admin-password">Admin Password</label>
            <input
              id="admin-password"
              type="password"
              placeholder="Enter admin password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoFocus
            />
            {authError && <div className="leads-error-box">⚠️ {authError}</div>}
            <button type="submit" className="leads-btn leads-btn--primary" disabled={authLoading}>
              {authLoading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="leads-page fade-in">
      <div className="container">
        <header className="leads-header">
          <div>
            <span className="leads-eyebrow">Lead Management &amp; Sharing</span>
            <h1>Web Leads</h1>
          </div>
          <div className="leads-header-actions">
            <button type="button" className="leads-btn leads-btn--ghost" onClick={fetchLeads} disabled={loading}>
              {loading ? 'Refreshing…' : '↻ Refresh'}
            </button>
            <button type="button" className="leads-btn leads-btn--outline" onClick={handleSignOut}>
              Sign Out
            </button>
          </div>
        </header>

        {/* Stats Strip */}
        <section className="leads-stats-grid">
          <div className="leads-stat-card">
            <span className="leads-stat-label">Total Leads</span>
            <strong className="leads-stat-value">{stats.total}</strong>
          </div>
          <div className="leads-stat-card">
            <span className="leads-stat-label">Pending Follow-up</span>
            <strong className="leads-stat-value leads-stat--amber">{stats.pending}</strong>
          </div>
          <div className="leads-stat-card">
            <span className="leads-stat-label">Quick Leads</span>
            <strong className="leads-stat-value">{stats.quickLeads}</strong>
          </div>
          <div className="leads-stat-card">
            <span className="leads-stat-label">Telegram Sent</span>
            <strong className="leads-stat-value leads-stat--green">{stats.telegramSent}</strong>
          </div>
          <div className="leads-stat-card">
            <span className="leads-stat-label">Queued / Retrying</span>
            <strong className="leads-stat-value leads-stat--indigo">{stats.telegramPending}</strong>
          </div>
          <div className="leads-stat-card">
            <span className="leads-stat-label">Telegram Failed</span>
            <strong className="leads-stat-value leads-stat--red">{stats.telegramFailed}</strong>
          </div>
        </section>

        {/* Filters */}
        <section className="leads-filters">
          <input
            type="search"
            className="leads-search-input"
            placeholder="Search by ID, name, phone, email, city, pincode…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <select value={purposeFilter} onChange={(e) => setPurposeFilter(e.target.value)}>
            <option value="">All Loan Types</option>
            {LOAN_TYPE_FILTERS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select value={telegramFilter} onChange={(e) => setTelegramFilter(e.target.value)}>
            <option value="">All Telegram States</option>
            <option value="sent">Sent</option>
            <option value="pending">Queued / Retrying</option>
            <option value="failed">Failed</option>
          </select>
        </section>

        {error && <div className="leads-error-box leads-banner-error">⚠️ {error}</div>}

        <div className="leads-meta-bar">
          Showing <strong>{leads.length}</strong> of <strong>{total}</strong> matching leads
        </div>

        {/* Desktop Table */}
        <div className="leads-table-card">
          {loading && leads.length === 0 ? (
            <div className="leads-empty">Loading leads…</div>
          ) : leads.length === 0 ? (
            <div className="leads-empty">No leads match the current filters.</div>
          ) : (
            <>
              <div className="leads-table-wrap">
                <table className="leads-table">
                  <thead>
                    <tr>
                      <th>Lead</th>
                      <th>Applicant</th>
                      <th>Loan</th>
                      <th>Location</th>
                      <th>Status</th>
                      <th>Telegram</th>
                      <th>Received</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leads.map((lead) => {
                      const info = normalizeLeadForDisplay(lead);
                      const tg = getTelegramDeliveryState(lead);
                      return (
                        <tr key={lead.id}>
                          <td>
                            <div className="leads-id-cell">
                              <strong>#{lead.id}</strong>
                              <span className={`leads-source-tag ${info.isQuickLead ? 'is-quick' : 'is-full'}`}>
                                {info.sourceLabel}
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="leads-name-cell">
                              <strong>{info.displayName}</strong>
                              <span>{info.phone}</span>
                              {info.email && <span className="leads-muted">{info.email}</span>}
                            </div>
                          </td>
                          <td>
                            <div className="leads-loan-cell">
                              <strong>{info.amountFormatted}</strong>
                              <span>{info.purpose}</span>
                            </div>
                          </td>
                          <td>
                            <span>{info.location || '—'}</span>
                          </td>
                          <td>
                            <select
                              className={`leads-status-select status-${info.status}`}
                              value={info.status}
                              disabled={updatingStatusId === lead.id}
                              onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <span
                              className={`leads-tg-badge tg-${tg.key}`}
                              title={lead.telegram_last_error || (lead.telegram_sent_at ? `Delivered` : '')}
                            >
                              {tg.label}
                            </span>
                          </td>
                          <td className="leads-time-cell">{info.timeFormatted}</td>
                          <td>
                            <div className="leads-row-actions">
                              <button
                                type="button"
                                className="leads-btn leads-btn--sm leads-btn--primary"
                                onClick={() => openLeadDrawer(lead, 'standard')}
                              >
                                Share / Details
                              </button>
                              <button
                                type="button"
                                className="leads-btn leads-btn--sm leads-btn--ghost"
                                disabled={resendingId === lead.id}
                                onClick={() => handleResendTelegram(lead.id)}
                                title="Send or resend this lead to Telegram"
                              >
                                {resendingId === lead.id ? '…' : '✈'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="leads-mobile-list">
                {leads.map((lead) => {
                  const info = normalizeLeadForDisplay(lead);
                  const tg = getTelegramDeliveryState(lead);
                  return (
                    <article key={lead.id} className="leads-mobile-card">
                      <div className="leads-mobile-top">
                        <div>
                          <strong>#{lead.id} · {info.displayName}</strong>
                          <span className={`leads-source-tag ${info.isQuickLead ? 'is-quick' : 'is-full'}`}>
                            {info.sourceLabel}
                          </span>
                        </div>
                        <span className={`leads-tg-badge tg-${tg.key}`}>{tg.label}</span>
                      </div>
                      <div className="leads-mobile-details">
                        <span><strong>Amount:</strong> {info.amountFormatted}</span>
                        <span><strong>Type:</strong> {info.purpose}</span>
                        <span><strong>Phone:</strong> {info.phone}</span>
                        {info.location && <span><strong>Location:</strong> {info.location}</span>}
                        <span className="leads-muted">{info.timeFormatted}</span>
                      </div>
                      <div className="leads-mobile-actions">
                        <select
                          className={`leads-status-select status-${info.status}`}
                          value={info.status}
                          disabled={updatingStatusId === lead.id}
                          onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="leads-btn leads-btn--sm leads-btn--primary"
                          onClick={() => openLeadDrawer(lead, 'standard')}
                        >
                          Share / Details
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Share Template Drawer / Modal */}
      {selectedLead && selectedInfo && (
        <div className="leads-modal-overlay" onClick={() => setSelectedLead(null)}>
          <div className="leads-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="leads-modal-head">
              <div>
                <span className="leads-eyebrow">Lead #{selectedLead.id} · {selectedInfo.sourceLabel}</span>
                <h2>{selectedInfo.displayName}</h2>
              </div>
              <button
                type="button"
                className="leads-modal-close"
                onClick={() => setSelectedLead(null)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="leads-detail-grid">
              <div><span>Loan Amount</span><strong>{selectedInfo.amountFormatted}</strong></div>
              <div><span>Loan Type</span><strong>{selectedInfo.purpose}</strong></div>
              <div><span>Mobile</span><strong>{selectedInfo.phone || '—'}</strong></div>
              <div><span>Email</span><strong>{selectedInfo.email || '—'}</strong></div>
              <div><span>Employment</span><strong>{selectedInfo.employment || '—'}</strong></div>
              <div><span>Location</span><strong>{selectedInfo.location || '—'}</strong></div>
              <div><span>Promo Code</span><strong>{selectedInfo.promoCode || '—'}</strong></div>
              <div><span>Received</span><strong>{selectedInfo.timeFormatted}</strong></div>
            </div>

            <div className="leads-tg-status-panel">
              <div>
                <span className={`leads-tg-badge tg-${selectedTgState.key}`}>
                  Telegram: {selectedTgState.label}
                </span>
                <span className="leads-muted">
                  Attempts: {selectedLead.telegram_attempts || 0}
                </span>
              </div>
              <button
                type="button"
                className="leads-btn leads-btn--sm leads-btn--outline"
                disabled={resendingId === selectedLead.id}
                onClick={() => handleResendTelegram(selectedLead.id)}
              >
                {resendingId === selectedLead.id ? 'Sending…' : '✈ Send / Resend to Telegram'}
              </button>
            </div>
            {selectedLead.telegram_last_error && (
              <div className="leads-error-box">
                Last error: {selectedLead.telegram_last_error}
              </div>
            )}

            <div className="leads-template-section">
              <div className="leads-template-header">
                <h3>Share Details Template</h3>
                <div className="leads-template-tabs">
                  {TEMPLATE_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      className={`leads-tab-btn ${activeTemplate === tab.key ? 'is-active' : ''}`}
                      onClick={() => setActiveTemplate(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="leads-template-hint">
                {TEMPLATE_TABS.find((t) => t.key === activeTemplate)?.hint}
              </p>

              <textarea
                className="leads-template-box"
                rows={10}
                value={templateDraft}
                onChange={(e) => setTemplateDraft(e.target.value)}
              />

              <div className="leads-share-actions">
                <button type="button" className="leads-btn leads-btn--primary" onClick={handleCopy}>
                  {copiedMsg ? '✓ Copied!' : '📋 Copy Template'}
                </button>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="leads-btn leads-btn--whatsapp"
                >
                  ↗ Share on WhatsApp
                </a>
                {whatsappApplicantUrl && (
                  <a
                    href={whatsappApplicantUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="leads-btn leads-btn--outline"
                  >
                    💬 Message Applicant
                  </a>
                )}
                {selectedInfo.telUrl && (
                  <a href={selectedInfo.telUrl} className="leads-btn leads-btn--ghost">
                    📞 Call
                  </a>
                )}
                {typeof navigator !== 'undefined' && navigator.share && (
                  <button type="button" className="leads-btn leads-btn--ghost" onClick={handleNativeShare}>
                    Share…
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="leads-toast">{toast}</div>}
    </div>
  );
}

export default Leads;

