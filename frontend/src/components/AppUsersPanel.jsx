import { useState, useEffect, useCallback } from 'react';
import LeadPagination from './LeadPagination';
import { formatTimestampIST } from '../utils/leadTemplates';

const PAGE_SIZE = 50;

function formatRelative(ts) {
  if (!ts) return 'Never';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return 'Never';
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return formatTimestampIST(ts);
}

export default function AppUsersPanel({ apiUrl, token, onUnauthorized, showToast }) {
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, inactive: 0 });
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
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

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

  const fetchUsers = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (statusFilter) qs.set('status', statusFilter);

      const res = await fetch(`${apiUrl}/api/admin/users?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to load app users.');
      setUsers(data.users || []);
      if (data.stats) setStats(data.stats);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }, [apiUrl, token, page, debouncedSearch, statusFilter, onUnauthorized, showToast]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleToggleStatus = async (user) => {
    const nextActive = !user.isActive;
    const actionLabel = nextActive ? 'activate' : 'deactivate';
    if (!window.confirm(`Are you sure you want to ${actionLabel} ${user.fullName} (+91 ${user.phone})?`)) {
      return;
    }

    setTogglingId(user.id);
    try {
      const res = await fetch(`${apiUrl}/api/admin/users/${user.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ isActive: nextActive })
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update account status.');

      showToast(`${user.fullName} marked as ${nextActive ? 'Active' : 'Deactivated'}`);
      fetchUsers();
    } catch (err) {
      showToast(err.message);
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="calling-panel">
      <section className="leads-stats-grid">
        <div className="leads-stat-card is-clickable" onClick={() => { setStatusFilter(''); setPage(1); }}>
          <span className="leads-stat-label">Total App Users</span>
          <strong className="leads-stat-value">{stats.total.toLocaleString('en-IN')}</strong>
        </div>
        <div className="leads-stat-card is-clickable" onClick={() => { setStatusFilter('active'); setPage(1); }}>
          <span className="leads-stat-label">Active</span>
          <strong className="leads-stat-value leads-stat--green">{stats.active.toLocaleString('en-IN')}</strong>
        </div>
        <div className="leads-stat-card is-clickable" onClick={() => { setStatusFilter('inactive'); setPage(1); }}>
          <span className="leads-stat-label">Deactivated</span>
          <strong className="leads-stat-value leads-stat--red">{stats.inactive.toLocaleString('en-IN')}</strong>
        </div>
      </section>

      <section className="leads-filters-panel">
        <div className="calling-filter-actions">
          <input
            type="search"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Search name, phone, or email…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <div className="leads-quick-views" style={{ marginBottom: 0 }}>
            <button type="button" className={`leads-pill ${!statusFilter ? 'is-active' : ''}`} onClick={() => { setStatusFilter(''); setPage(1); }}>
              All ({stats.total})
            </button>
            <button type="button" className={`leads-pill ${statusFilter === 'active' ? 'is-active' : ''}`} onClick={() => { setStatusFilter('active'); setPage(1); }}>
              Active ({stats.active})
            </button>
            <button type="button" className={`leads-pill is-danger ${statusFilter === 'inactive' ? 'is-active' : ''}`} onClick={() => { setStatusFilter('inactive'); setPage(1); }}>
              Deactivated ({stats.inactive})
            </button>
          </div>
          <button type="button" className="leads-btn leads-btn--sm leads-btn--ghost" onClick={fetchUsers} disabled={loading}>
            ↻ Refresh
          </button>
        </div>
      </section>

      <div className="leads-table-card">
        <LeadPagination pagination={pagination} loading={loading} onPageChange={setPage} />

        {loading && users.length === 0 ? (
          <div className="leads-empty">Loading app users…</div>
        ) : users.length === 0 ? (
          <div className="leads-empty">No app users match the current filters.</div>
        ) : (
          <div className={`leads-table-wrap ${loading ? 'is-loading' : ''}`}>
            <table className="leads-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>User</th>
                  <th>Phone &amp; Email</th>
                  <th>Role</th>
                  <th>Last Active App</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><strong>#{u.id}</strong></td>
                    <td>
                      <div className="leads-name-cell">
                        <strong>{u.fullName}</strong>
                        <span className="leads-muted">Joined {formatTimestampIST(u.createdAt)}</span>
                      </div>
                    </td>
                    <td>
                      <div className="leads-name-cell">
                        <span>+91 {u.phone}</span>
                        <span className="leads-muted">{u.email}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`leads-source-tag ${u.role === 'admin' ? 'is-full' : 'is-quick'}`}>
                        {u.role === 'admin' ? 'Admin' : 'User'}
                      </span>
                    </td>
                    <td>
                      <div className="leads-name-cell">
                        <strong>{formatRelative(u.lastActiveAt)}</strong>
                        <span className="leads-muted">
                          {u.lastActiveAt ? formatTimestampIST(u.lastActiveAt) : 'No app session recorded yet'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`calling-status-pill ${u.isActive ? 'st-lead' : 'st-rejected'}`}>
                        {u.isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`leads-btn leads-btn--sm ${u.isActive ? 'leads-btn--outline' : 'leads-btn--whatsapp'}`}
                        disabled={togglingId === u.id || u.role === 'admin'}
                        title={u.role === 'admin' ? 'Primary admin account stays active' : ''}
                        onClick={() => handleToggleStatus(u)}
                      >
                        {togglingId === u.id ? 'Saving…' : u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <LeadPagination pagination={pagination} loading={loading} onPageChange={setPage} />
      </div>
    </div>
  );
}

