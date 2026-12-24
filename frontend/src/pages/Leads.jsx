import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  STATUS_OPTIONS,
  STATUS_LABEL_MAP,
  PRIORITY_OPTIONS,
  LOAN_TYPE_OPTIONS,
  normalizeLeadForDisplay,
  getTelegramDeliveryState,
  getFollowUpState
} from '../utils/leadTemplates';
import LeadPagination from '../components/LeadPagination';
import LeadDrawer from '../components/LeadDrawer';
import LeadExportModal from '../components/LeadExportModal';
import CallingDataPanel from '../components/CallingDataPanel';
import AppUsersPanel from '../components/AppUsersPanel';
import './Leads.css';

const API_URL = import.meta.env.VITE_API_URL || '';
const SESSION_TOKEN_KEY = 'loansolutions_admin_token';
const PAGE_SIZE = 50;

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

function getIsoDateOffset(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

function Leads() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tableTopRef = useRef(null);
  const selectAllRef = useRef(null);
  const abortRef = useRef(null);

  const [token, setToken] = useState(() => sessionStorage.getItem(SESSION_TOKEN_KEY) || '');
  const [activeMainTab, setActiveMainTab] = useState('leads');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Filters & page initialized from URL query params
  const [page, setPage] = useState(() => {
    const p = Number.parseInt(searchParams.get('page') || '1', 10);
    return Number.isFinite(p) && p > 0 ? p : 1;
  });
  const [searchInput, setSearchInput] = useState(() => searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || '');
  const [purposeFilter, setPurposeFilter] = useState(() => searchParams.get('purpose') || '');
  const [priorityFilter, setPriorityFilter] = useState(() => searchParams.get('priority') || '');
  const [assignedFilter, setAssignedFilter] = useState(() => searchParams.get('assignedTo') || '');
  const [telegramFilter, setTelegramFilter] = useState(() => searchParams.get('telegramStatus') || '');
  const [followUpFilter, setFollowUpFilter] = useState(() => searchParams.get('followUpBucket') || '');
  const [dateFrom, setDateFrom] = useState(() => searchParams.get('dateFrom') || '');
  const [dateTo, setDateTo] = useState(() => searchParams.get('dateTo') || '');

  // Data state
  const [leads, setLeads] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 1,
    hasNext: false,
    hasPrev: false,
    from: 0,
    to: 0
  });
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    quickLeads: 0,
    highPriority: 0,
    unassigned: 0,
    overdueFollowUps: 0,
    dueToday: 0,
    telegramSent: 0,
    telegramPending: 0,
    telegramFailed: 0,
    owners: []
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Multi-page selection
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkPriority, setBulkPriority] = useState('');
  const [bulkOwner, setBulkOwner] = useState('');
  const [bulkApplying, setBulkApplying] = useState(false);

  // Modals / Drawer
  const [drawerLead, setDrawerLead] = useState(null);
  const [drawerTab, setDrawerTab] = useState('crm');
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [resendingId, setResendingId] = useState(null);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const [updatingPurposeId, setUpdatingPurposeId] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = useCallback((message) => {
    setToast(message);
    setTimeout(() => setToast((prev) => (prev === message ? '' : prev)), 3200);
  }, []);

  const handleSignOut = useCallback(() => {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    setToken('');
    setLeads([]);
    setSelectedIds(new Set());
    setDrawerLead(null);
  }, []);

  // Debounce search input & reset to page 1 when search text changes
  useEffect(() => {
    const id = setTimeout(() => {
      const next = searchInput.trim();
      setDebouncedSearch((prev) => {
        if (prev !== next) setPage(1);
        return next;
      });
    }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  // Sync filters & page to URL query string
  useEffect(() => {
    const next = new URLSearchParams();
    if (page > 1) next.set('page', String(page));
    if (debouncedSearch) next.set('search', debouncedSearch);
    if (statusFilter) next.set('status', statusFilter);
    if (purposeFilter) next.set('purpose', purposeFilter);
    if (priorityFilter) next.set('priority', priorityFilter);
    if (assignedFilter) next.set('assignedTo', assignedFilter);
    if (telegramFilter) next.set('telegramStatus', telegramFilter);
    if (followUpFilter) next.set('followUpBucket', followUpFilter);
    if (dateFrom) next.set('dateFrom', dateFrom);
    if (dateTo) next.set('dateTo', dateTo);
    setSearchParams(next, { replace: true });
  }, [
    page,
    debouncedSearch,
    statusFilter,
    purposeFilter,
    priorityFilter,
    assignedFilter,
    telegramFilter,
    followUpFilter,
    dateFrom,
    dateTo,
    setSearchParams
  ]);

  const activeFiltersObj = useMemo(
    () => ({
      search: debouncedSearch,
      status: statusFilter,
      purpose: purposeFilter,
      priority: priorityFilter,
      assignedTo: assignedFilter,
      telegramStatus: telegramFilter,
      followUpBucket: followUpFilter,
      dateFrom,
      dateTo
    }),
    [
      debouncedSearch,
      statusFilter,
      purposeFilter,
      priorityFilter,
      assignedFilter,
      telegramFilter,
      followUpFilter,
      dateFrom,
      dateTo
    ]
  );

  const activeFilterLabels = useMemo(() => {
    const chips = [];
    if (debouncedSearch) chips.push(`Search: "${debouncedSearch}"`);
    if (statusFilter) chips.push(`Status: ${STATUS_LABEL_MAP[statusFilter] || statusFilter}`);
    if (purposeFilter) chips.push(`Loan: ${purposeFilter}`);
    if (priorityFilter) chips.push(`Priority: ${priorityFilter === 'high_urgent' ? 'High / Urgent' : priorityFilter}`);
    if (assignedFilter) chips.push(`Owner: ${assignedFilter === '__unassigned__' ? 'Unassigned' : assignedFilter}`);
    if (telegramFilter) chips.push(`Telegram: ${telegramFilter}`);
    if (followUpFilter) chips.push(`Follow-Up: ${followUpFilter}`);
    if (dateFrom) chips.push(`From: ${dateFrom}`);
    if (dateTo) chips.push(`To: ${dateTo}`);
    return chips;
  }, [
    debouncedSearch,
    statusFilter,
    purposeFilter,
    priorityFilter,
    assignedFilter,
    telegramFilter,
    followUpFilter,
    dateFrom,
    dateTo
  ]);

  // Separate lightweight stats call (cached 30s on server, NOT fired on every page flip)
  const fetchStats = useCallback(async (fresh = false) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/leads/stats${fresh ? '?fresh=true' : ''}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        handleSignOut();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.stats) {
        setStats(data.stats);
      }
    } catch {
      // keep existing stats
    }
  }, [token, handleSignOut]);

  // Paginated list fetch (strict 50 leads per page + AbortController)
  const fetchLeads = useCallback(async () => {
    if (!token) return;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError('');

    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('limit', String(PAGE_SIZE));
      Object.entries(activeFiltersObj).forEach(([k, v]) => {
        if (v) qs.set(k, v);
      });

      const res = await fetch(`${API_URL}/api/leads?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal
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
      if (data.pagination) {
        setPagination(data.pagination);
        if (data.pagination.page !== page) {
          setPage(data.pagination.page);
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message);
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, [token, page, activeFiltersObj, handleSignOut]);

  useEffect(() => {
    fetchStats(false);
  }, [fetchStats]);

  useEffect(() => {
    fetchLeads();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [fetchLeads]);

  // Select-all-on-page checkbox indeterminate handling
  const visibleIds = useMemo(() => leads.map((l) => l.id), [leads]);
  const selectedOnPageCount = useMemo(
    () => visibleIds.filter((id) => selectedIds.has(id)).length,
    [visibleIds, selectedIds]
  );
  const allOnPageSelected = visibleIds.length > 0 && selectedOnPageCount === visibleIds.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        selectedOnPageCount > 0 && selectedOnPageCount < visibleIds.length;
    }
  }, [selectedOnPageCount, visibleIds.length]);

  const toggleRowSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const updateFilter = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  const applyQuickView = (view) => {
    setStatusFilter('');
    setPriorityFilter('');
    setAssignedFilter('');
    setTelegramFilter('');
    setFollowUpFilter('');
    setDateFrom('');
    setDateTo('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);

    if (view === 'overdue') setFollowUpFilter('overdue');
    else if (view === 'today') setFollowUpFilter('today');
    else if (view === 'high') setPriorityFilter('high_urgent');
    else if (view === 'unassigned') setAssignedFilter('__unassigned__');
    else if (view === 'tg_failed') setTelegramFilter('failed');
  };

  const applyDatePreset = (preset) => {
    const today = getIsoDateOffset(0);
    setPage(1);
    if (preset === 'today') {
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === '7d') {
      setDateFrom(getIsoDateOffset(6));
      setDateTo(today);
    } else if (preset === '30d') {
      setDateFrom(getIsoDateOffset(29));
      setDateTo(today);
    } else {
      setDateFrom('');
      setDateTo('');
    }
  };

  const resetAllFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('');
    setPurposeFilter('');
    setPriorityFilter('');
    setAssignedFilter('');
    setTelegramFilter('');
    setFollowUpFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const handlePageChange = (newPage) => {
    setPage(newPage);
    if (tableTopRef.current) {
      tableTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleRefresh = () => {
    fetchStats(true);
    fetchLeads();
  };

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
      if (!res.ok) throw new Error(data.error || 'Login failed.');
      sessionStorage.setItem(SESSION_TOKEN_KEY, data.token);
      setToken(data.token);
      setPassword('');
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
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
        body: JSON.stringify({
          status: newStatus,
          updatedBy: localStorage.getItem('loansolutions_admin_author') || 'Admin'
        })
      });
      if (res.status === 401) {
        handleSignOut();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not update status.');
      setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status: newStatus } : l)));
      setDrawerLead((prev) => (prev && prev.id === leadId ? { ...prev, status: newStatus } : prev));
      fetchStats(true);
      showToast(`Lead #${leadId} → ${STATUS_LABEL_MAP[newStatus] || newStatus}`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handlePurposeChange = async (leadId, newPurpose) => {
    setUpdatingPurposeId(leadId);
    try {
      const res = await fetch(`${API_URL}/api/leads/${leadId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          purpose: newPurpose,
          updatedBy: localStorage.getItem('loansolutions_admin_author') || 'Admin'
        })
      });
      if (res.status === 401) {
        handleSignOut();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not update loan type.');
      if (data.lead) {
        handleLeadUpdated(data.lead);
      }
      const displayLabel = newPurpose === 'General' ? 'General Enquiry' : newPurpose;
      showToast(`Lead #${leadId} loan type → ${displayLabel}`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setUpdatingPurposeId(null);
    }
  };

  const handleLeadUpdated = useCallback((updatedLead) => {
    setLeads((prev) =>
      prev.map((l) =>
        l.id === updatedLead.id
          ? {
              ...l,
              ...updatedLead,
              remarks_preview: String(updatedLead.remarks || '').slice(0, 180)
            }
          : l
      )
    );
    setDrawerLead((prev) => (prev && prev.id === updatedLead.id ? { ...prev, ...updatedLead } : prev));
    fetchStats(true);
  }, [fetchStats]);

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
        setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, ...data.lead } : l)));
        setDrawerLead((prev) => (prev && prev.id === leadId ? { ...prev, ...data.lead } : prev));
      }
      if (data.success) {
        showToast(`Lead #${leadId} sent to Telegram!`);
        fetchStats(true);
      } else {
        showToast(data.delivery?.error || 'Telegram send failed. Will retry.');
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setResendingId(null);
    }
  };

  const handleBulkApply = async () => {
    if (selectedIds.size === 0) return;
    const payload = {
      ids: Array.from(selectedIds),
      updatedBy: localStorage.getItem('loansolutions_admin_author') || 'Admin'
    };
    if (bulkStatus) payload.status = bulkStatus;
    if (bulkPriority) payload.priority = bulkPriority;
    if (bulkOwner.trim()) payload.assignedTo = bulkOwner.trim();

    if (!payload.status && !payload.priority && !Object.prototype.hasOwnProperty.call(payload, 'assignedTo')) {
      showToast('Choose a status, priority, or owner to apply.');
      return;
    }

    setBulkApplying(true);
    try {
      const res = await fetch(`${API_URL}/api/leads/bulk-update`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      if (res.status === 401) {
        handleSignOut();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Bulk update failed.');
      showToast(`Updated ${data.updatedCount} selected lead(s)`);
      setBulkStatus('');
      setBulkPriority('');
      setBulkOwner('');
      fetchStats(true);
      fetchLeads();
    } catch (err) {
      showToast(err.message);
    } finally {
      setBulkApplying(false);
    }
  };

  const handleExport = async ({ mode, format, columns }) => {
    setExporting(true);
    try {
      const res = await fetch(`${API_URL}/api/leads/export`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          mode,
          format,
          selectedIds: mode === 'selected' ? Array.from(selectedIds) : undefined,
          filters: mode === 'filtered' ? activeFiltersObj : undefined,
          columns
        })
      });

      if (res.status === 401) {
        handleSignOut();
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Export failed.');
      }

      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match ? match[1] : `leads-export.${format}`;
      const exportCount = res.headers.get('X-Export-Count') || '';

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setExportOpen(false);
      showToast(`Exported ${exportCount ? `${exportCount} ` : ''}lead(s) to ${filename}`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setExporting(false);
    }
  };

  const openDrawer = (lead, tab = 'crm') => {
    setDrawerTab(tab);
    setDrawerLead(lead);
  };

  if (!token) {
    return (
      <div className="leads-auth-page fade-in">
        <div className="leads-auth-card">
          <span className="leads-auth-badge">Internal Team Portal</span>
          <h1>Leads CRM Dashboard</h1>
          <p>Sign in with your admin password to manage remarks, follow-ups, to-dos, Telegram alerts, and exports.</p>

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
            <span className="leads-eyebrow">Loan CRM · Remarks · Follow-Ups · Export</span>
            <h1>
              {activeMainTab === 'calling'
                ? 'Calling Data (Excel)'
                : activeMainTab === 'users'
                  ? 'App Users'
                  : 'Web Leads'}
            </h1>
          </div>
          <div className="leads-header-actions">
            {activeMainTab === 'leads' && (
              <>
                <button type="button" className="leads-btn leads-btn--whatsapp" onClick={() => setExportOpen(true)}>
                  ⬇ Export CSV / Excel
                </button>
                <button type="button" className="leads-btn leads-btn--ghost" onClick={handleRefresh} disabled={loading}>
                  {loading ? 'Refreshing…' : '↻ Refresh'}
                </button>
              </>
            )}
            <button type="button" className="leads-btn leads-btn--outline" onClick={handleSignOut}>
              Sign Out
            </button>
          </div>
        </header>

        {/* Top Switcher Tabs */}
        <nav className="leads-main-tabs" aria-label="CRM section switcher">
          <button
            type="button"
            className={`leads-main-tab ${activeMainTab === 'leads' ? 'is-active' : ''}`}
            onClick={() => setActiveMainTab('leads')}
          >
            📋 Web &amp; App Leads ({stats.total.toLocaleString('en-IN')})
          </button>
          <button
            type="button"
            className={`leads-main-tab ${activeMainTab === 'calling' ? 'is-active' : ''}`}
            onClick={() => setActiveMainTab('calling')}
          >
            📞 Calling Data (Excel)
          </button>
          <button
            type="button"
            className={`leads-main-tab ${activeMainTab === 'users' ? 'is-active' : ''}`}
            onClick={() => setActiveMainTab('users')}
          >
            👥 App Users
          </button>
        </nav>

        {activeMainTab === 'calling' ? (
          <CallingDataPanel
            apiUrl={API_URL}
            token={token}
            onUnauthorized={handleSignOut}
            showToast={showToast}
            onJumpToLead={(leadId) => {
              setActiveMainTab('leads');
              resetAllFilters();
              setSearchInput(String(leadId));
              setDebouncedSearch(String(leadId));
            }}
          />
        ) : activeMainTab === 'users' ? (
          <AppUsersPanel
            apiUrl={API_URL}
            token={token}
            onUnauthorized={handleSignOut}
            showToast={showToast}
          />
        ) : (
          <>
        {/* Stats Strip */}
        <section className="leads-stats-grid">
          <div className="leads-stat-card">
            <span className="leads-stat-label">Total Leads</span>
            <strong className="leads-stat-value">{stats.total.toLocaleString('en-IN')}</strong>
          </div>
          <div className="leads-stat-card">
            <span className="leads-stat-label">New / Untouched</span>
            <strong className="leads-stat-value leads-stat--amber">{stats.pending.toLocaleString('en-IN')}</strong>
          </div>
          <div className="leads-stat-card is-clickable" onClick={() => applyQuickView('overdue')}>
            <span className="leads-stat-label">Overdue Follow-Ups</span>
            <strong className="leads-stat-value leads-stat--red">{stats.overdueFollowUps.toLocaleString('en-IN')}</strong>
          </div>
          <div className="leads-stat-card is-clickable" onClick={() => applyQuickView('today')}>
            <span className="leads-stat-label">Due Today</span>
            <strong className="leads-stat-value leads-stat--indigo">{stats.dueToday.toLocaleString('en-IN')}</strong>
          </div>
          <div className="leads-stat-card is-clickable" onClick={() => applyQuickView('high')}>
            <span className="leads-stat-label">High / Urgent</span>
            <strong className="leads-stat-value leads-stat--amber">{stats.highPriority.toLocaleString('en-IN')}</strong>
          </div>
          <div className="leads-stat-card">
            <span className="leads-stat-label">Telegram Sent</span>
            <strong className="leads-stat-value leads-stat--green">{stats.telegramSent.toLocaleString('en-IN')}</strong>
          </div>
          <div className="leads-stat-card is-clickable" onClick={() => applyQuickView('tg_failed')}>
            <span className="leads-stat-label">Telegram Failed</span>
            <strong className="leads-stat-value leads-stat--red">{stats.telegramFailed.toLocaleString('en-IN')}</strong>
          </div>
        </section>

        {/* Quick View Pills */}
        <section className="leads-quick-views">
          <button
            type="button"
            className={`leads-pill ${activeFilterLabels.length === 0 ? 'is-active' : ''}`}
            onClick={() => applyQuickView('all')}
          >
            All Leads
          </button>
          <button
            type="button"
            className={`leads-pill is-danger ${followUpFilter === 'overdue' ? 'is-active' : ''}`}
            onClick={() => applyQuickView('overdue')}
          >
            ⏰ Overdue ({stats.overdueFollowUps})
          </button>
          <button
            type="button"
            className={`leads-pill ${followUpFilter === 'today' ? 'is-active' : ''}`}
            onClick={() => applyQuickView('today')}
          >
            📅 Due Today ({stats.dueToday})
          </button>
          <button
            type="button"
            className={`leads-pill ${priorityFilter === 'high_urgent' ? 'is-active' : ''}`}
            onClick={() => applyQuickView('high')}
          >
            🔥 High / Urgent ({stats.highPriority})
          </button>
          <button
            type="button"
            className={`leads-pill ${assignedFilter === '__unassigned__' ? 'is-active' : ''}`}
            onClick={() => applyQuickView('unassigned')}
          >
            👤 Unassigned ({stats.unassigned})
          </button>
          <button
            type="button"
            className={`leads-pill is-danger ${telegramFilter === 'failed' ? 'is-active' : ''}`}
            onClick={() => applyQuickView('tg_failed')}
          >
            ✈ Telegram Failed ({stats.telegramFailed})
          </button>
        </section>

        {/* Filter Bar */}
        <section className="leads-filters-panel">
          <div className="leads-filters-row">
            <input
              type="search"
              className="leads-search-input"
              placeholder="Search ID, name, phone, email, city, pincode, remark, lender…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <select value={statusFilter} onChange={(e) => updateFilter(setStatusFilter)(e.target.value)}>
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <select value={purposeFilter} onChange={(e) => updateFilter(setPurposeFilter)(e.target.value)}>
              <option value="">All Loan Types</option>
              {LOAN_TYPE_FILTERS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <select value={priorityFilter} onChange={(e) => updateFilter(setPriorityFilter)(e.target.value)}>
              <option value="">All Priorities</option>
              <option value="high_urgent">High &amp; Urgent</option>
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>

          <div className="leads-filters-row leads-filters-row--secondary">
            <select value={assignedFilter} onChange={(e) => updateFilter(setAssignedFilter)(e.target.value)}>
              <option value="">All Owners</option>
              <option value="__unassigned__">Unassigned</option>
              {(stats.owners || []).map((owner) => (
                <option key={owner} value={owner}>{owner}</option>
              ))}
            </select>
            <select value={telegramFilter} onChange={(e) => updateFilter(setTelegramFilter)(e.target.value)}>
              <option value="">All Telegram States</option>
              <option value="sent">Sent</option>
              <option value="pending">Queued / Retrying</option>
              <option value="failed">Failed</option>
            </select>
            <div className="leads-date-range">
              <input
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(e) => updateFilter(setDateFrom)(e.target.value)}
                aria-label="From date"
              />
              <span>to</span>
              <input
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => updateFilter(setDateTo)(e.target.value)}
                aria-label="To date"
              />
            </div>
            <div className="leads-date-presets">
              <button type="button" onClick={() => applyDatePreset('today')}>Today</button>
              <button type="button" onClick={() => applyDatePreset('7d')}>7d</button>
              <button type="button" onClick={() => applyDatePreset('30d')}>30d</button>
              {activeFilterLabels.length > 0 && (
                <button type="button" className="is-reset" onClick={resetAllFilters}>Clear All</button>
              )}
            </div>
          </div>
        </section>

        {/* Bulk Action Bar (persists selections across pages) */}
        {selectedIds.size > 0 && (
          <section className="leads-bulk-bar">
            <div className="leads-bulk-count">
              <strong>{selectedIds.size}</strong> selected
              <button type="button" className="leads-link-clear" onClick={() => setSelectedIds(new Set())}>
                Clear
              </button>
            </div>
            <div className="leads-bulk-controls">
              <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
                <option value="">Set status…</option>
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <select value={bulkPriority} onChange={(e) => setBulkPriority(e.target.value)}>
                <option value="">Set priority…</option>
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Assign owner…"
                value={bulkOwner}
                onChange={(e) => setBulkOwner(e.target.value)}
                list="bulk-owners-list"
              />
              <datalist id="bulk-owners-list">
                {(stats.owners || []).map((o) => <option key={o} value={o} />)}
              </datalist>
              <button
                type="button"
                className="leads-btn leads-btn--sm leads-btn--primary"
                disabled={bulkApplying}
                onClick={handleBulkApply}
              >
                {bulkApplying ? 'Applying…' : 'Apply'}
              </button>
              <button
                type="button"
                className="leads-btn leads-btn--sm leads-btn--whatsapp"
                onClick={() => setExportOpen(true)}
              >
                ⬇ Export Selected
              </button>
            </div>
          </section>
        )}

        {error && <div className="leads-error-box leads-banner-error">⚠️ {error}</div>}

        <div ref={tableTopRef} className="leads-table-card">
          <LeadPagination pagination={pagination} loading={loading} onPageChange={handlePageChange} />

          {loading && leads.length === 0 ? (
            <div className="leads-empty">Loading leads…</div>
          ) : leads.length === 0 ? (
            <div className="leads-empty">No leads match the current filters.</div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className={`leads-table-wrap ${loading ? 'is-loading' : ''}`}>
                <table className="leads-table">
                  <thead>
                    <tr>
                      <th className="leads-col-checkbox">
                        <input
                          ref={selectAllRef}
                          type="checkbox"
                          checked={allOnPageSelected}
                          onChange={toggleSelectAllPage}
                          aria-label="Select all 50 leads on this page"
                        />
                      </th>
                      <th>Lead</th>
                      <th>Applicant</th>
                      <th>Loan</th>
                      <th>Status &amp; Priority</th>
                      <th>Follow-Up &amp; Remarks</th>
                      <th>Telegram</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leads.map((lead) => {
                      const info = normalizeLeadForDisplay(lead);
                      const tg = getTelegramDeliveryState(lead);
                      const fu = getFollowUpState(lead);
                      const isChecked = selectedIds.has(lead.id);
                      const openTodos = Number(lead.open_todos) || 0;

                      return (
                        <tr key={lead.id} className={isChecked ? 'is-selected' : ''}>
                          <td className="leads-col-checkbox">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleRowSelect(lead.id)}
                              aria-label={`Select lead ${lead.id}`}
                            />
                          </td>
                          <td>
                            <div className="leads-id-cell">
                              <strong>#{lead.id}</strong>
                              <span className={`leads-source-tag ${info.isQuickLead ? 'is-quick' : 'is-full'}`}>
                                {info.sourceLabel}
                              </span>
                              <span className="leads-muted">{info.timeFormatted}</span>
                            </div>
                          </td>
                          <td>
                            <div className="leads-name-cell">
                              <strong>{info.displayName}</strong>
                              <span>{info.phone}</span>
                              {info.location && <span className="leads-muted">📍 {info.location}</span>}
                            </div>
                          </td>
                          <td>
                            <div className="leads-loan-cell">
                              <strong>{info.amountFormatted}</strong>
                              <select
                                className={`leads-purpose-select ${String(lead.purpose || '').toLowerCase() === 'general' ? 'is-general' : ''}`}
                                value={lead.purpose || 'General'}
                                disabled={updatingPurposeId === lead.id}
                                aria-label={`Loan type for lead ${lead.id}`}
                                onChange={(e) => handlePurposeChange(lead.id, e.target.value)}
                              >
                                {!LOAN_TYPE_OPTIONS.includes(lead.purpose) && lead.purpose && (
                                  <option value={lead.purpose}>{lead.purpose}</option>
                                )}
                                {LOAN_TYPE_OPTIONS.map((type) => (
                                  <option key={type} value={type}>
                                    {type === 'General' ? 'General Enquiry' : type}
                                  </option>
                                ))}
                              </select>
                              {info.lenderPartner && <span className="leads-muted">🏦 {info.lenderPartner}</span>}
                            </div>
                          </td>
                          <td>
                            <div className="leads-crm-cell">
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
                              <div className="leads-badge-row">
                                <span className={`leads-priority-badge prio-${info.priority}`}>
                                  {info.priorityLabel}
                                </span>
                                {info.assignedTo && (
                                  <span className="leads-owner-tag">👤 {info.assignedTo}</span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="leads-remark-cell">
                              {fu && (
                                <span className={`leads-fu-badge fu-${fu.key}`}>{fu.label}</span>
                              )}
                              {info.nextAction && (
                                <span className="leads-next-action">→ {info.nextAction}</span>
                              )}
                              {info.remarks && (
                                <span className="leads-remark-preview" title={info.remarks}>
                                  {info.remarks}
                                </span>
                              )}
                              {openTodos > 0 && (
                                <span className="leads-todo-pill">✅ {openTodos} open to-do</span>
                              )}
                              {!fu && !info.nextAction && !info.remarks && openTodos === 0 && (
                                <span className="leads-muted">—</span>
                              )}
                            </div>
                          </td>
                          <td>
                            <span
                              className={`leads-tg-badge tg-${tg.key}`}
                              title={lead.telegram_last_error || (lead.telegram_sent_at ? 'Delivered' : '')}
                            >
                              {tg.label}
                            </span>
                          </td>
                          <td>
                            <div className="leads-row-actions">
                              <button
                                type="button"
                                className="leads-btn leads-btn--sm leads-btn--primary"
                                onClick={() => openDrawer(lead, 'crm')}
                              >
                                Manage
                              </button>
                              <button
                                type="button"
                                className="leads-btn leads-btn--sm leads-btn--outline"
                                onClick={() => openDrawer(lead, 'share')}
                                title="Share template"
                              >
                                ↗
                              </button>
                              <button
                                type="button"
                                className="leads-btn leads-btn--sm leads-btn--ghost"
                                disabled={resendingId === lead.id}
                                onClick={() => handleResendTelegram(lead.id)}
                                title="Send or resend to Telegram"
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
              <div className={`leads-mobile-list ${loading ? 'is-loading' : ''}`}>
                {leads.map((lead) => {
                  const info = normalizeLeadForDisplay(lead);
                  const tg = getTelegramDeliveryState(lead);
                  const fu = getFollowUpState(lead);
                  const isChecked = selectedIds.has(lead.id);
                  const openTodos = Number(lead.open_todos) || 0;

                  return (
                    <article key={lead.id} className={`leads-mobile-card ${isChecked ? 'is-selected' : ''}`}>
                      <div className="leads-mobile-top">
                        <label className="leads-mobile-title-check">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowSelect(lead.id)}
                          />
                          <div>
                            <strong>#{lead.id} · {info.displayName}</strong>
                            <div className="leads-badge-row">
                              <span className={`leads-source-tag ${info.isQuickLead ? 'is-quick' : 'is-full'}`}>
                                {info.sourceLabel}
                              </span>
                              <span className={`leads-priority-badge prio-${info.priority}`}>
                                {info.priorityLabel}
                              </span>
                            </div>
                          </div>
                        </label>
                        <span className={`leads-tg-badge tg-${tg.key}`}>{tg.label}</span>
                      </div>
                      <div className="leads-mobile-details">
                        <span><strong>Amount:</strong> {info.amountFormatted}</span>
                        <select
                          className={`leads-purpose-select ${String(lead.purpose || '').toLowerCase() === 'general' ? 'is-general' : ''}`}
                          value={lead.purpose || 'General'}
                          disabled={updatingPurposeId === lead.id}
                          onChange={(e) => handlePurposeChange(lead.id, e.target.value)}
                        >
                          {!LOAN_TYPE_OPTIONS.includes(lead.purpose) && lead.purpose && (
                            <option value={lead.purpose}>{lead.purpose}</option>
                          )}
                          {LOAN_TYPE_OPTIONS.map((type) => (
                            <option key={type} value={type}>
                              {type === 'General' ? 'General Enquiry' : type}
                            </option>
                          ))}
                        </select>
                        <span><strong>Phone:</strong> {info.phone}</span>
                        {info.location && <span><strong>Location:</strong> {info.location}</span>}
                        {info.assignedTo && <span><strong>Owner:</strong> {info.assignedTo}</span>}
                        {fu && <span className={`leads-fu-badge fu-${fu.key}`}>{fu.label}</span>}
                        {info.nextAction && <span className="leads-next-action">→ {info.nextAction}</span>}
                        {info.remarks && <span className="leads-remark-preview">{info.remarks}</span>}
                        {openTodos > 0 && <span className="leads-todo-pill">✅ {openTodos} open to-do</span>}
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
                        <div className="leads-row-actions">
                          <button
                            type="button"
                            className="leads-btn leads-btn--sm leads-btn--outline"
                            onClick={() => openDrawer(lead, 'share')}
                          >
                            Share
                          </button>
                          <button
                            type="button"
                            className="leads-btn leads-btn--sm leads-btn--primary"
                            onClick={() => openDrawer(lead, 'crm')}
                          >
                            Manage
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}

          <LeadPagination pagination={pagination} loading={loading} onPageChange={handlePageChange} />
        </div>
          </>
        )}
      </div>

      {/* CRM / Remarks / To-Do / Share Drawer */}
      {drawerLead && (
        <LeadDrawer
          lead={drawerLead}
          initialTab={drawerTab}
          apiUrl={API_URL}
          token={token}
          onUnauthorized={handleSignOut}
          onClose={() => setDrawerLead(null)}
          onLeadUpdated={handleLeadUpdated}
          onResendTelegram={handleResendTelegram}
          resending={resendingId === drawerLead.id}
          showToast={showToast}
          knownOwners={stats.owners || []}
        />
      )}

      {/* Export CSV / Excel Modal */}
      <LeadExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        selectedCount={selectedIds.size}
        filteredTotal={pagination.total}
        activeFilterLabels={activeFilterLabels}
        exporting={exporting}
        onExport={handleExport}
      />

      {toast && <div className="leads-toast">{toast}</div>}
    </div>
  );
}

export default Leads;
