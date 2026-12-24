import { useState, useEffect, useCallback, useRef } from 'react';
import LeadPagination from './LeadPagination';
import { LOAN_TYPE_OPTIONS, formatTimestampIST } from '../utils/leadTemplates';

const PAGE_SIZE = 50;

const CALLING_STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'no_answer', label: 'No Answer / Busy' },
  { value: 'follow_up', label: 'Following' },
  { value: 'lead', label: 'Lead' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'not_interested', label: 'Not Interested' }
];

const CALLING_STATUS_LABELS = Object.fromEntries(
  CALLING_STATUS_OPTIONS.map((o) => [o.value, o.label])
);

const QUICK_REMARKS = [
  'Ringing / no answer',
  'Call back later',
  'Interested — send details',
  'Not eligible / low CIBIL',
  'Wrong number'
];

function toIstDateTimeLocal(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const datePart = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
  const timePart = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata'
  }).format(d);
  return `${datePart}T${timePart}`;
}

function fromIstDateTimeLocal(val) {
  if (!val) return null;
  const parsed = new Date(`${val}:00+05:30`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function computeQuickIst(code) {
  const now = new Date();
  if (code === '2h') return toIstDateTimeLocal(new Date(now.getTime() + 2 * 60 * 60 * 1000));
  if (code === 'tmrw') {
    const istDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
    const [y, m, d] = istDate.split('-').map(Number);
    return toIstDateTimeLocal(new Date(Date.UTC(y, m - 1, d + 1, 5, 30, 0, 0)));
  }
  if (code === '7d') return toIstDateTimeLocal(new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000));
  return '';
}

function formatWaUrl(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}

export default function CallingDataPanel({
  apiUrl,
  token,
  onUnauthorized,
  showToast,
  onJumpToLead
}) {
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);

  const [stats, setStats] = useState({
    total: 0,
    new: 0,
    noAnswer: 0,
    followUp: 0,
    dueNow: 0,
    leads: 0,
    rejected: 0,
    notInterested: 0
  });
  const [batches, setBatches] = useState([]);
  const [rows, setRows] = useState([]);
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
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loanTypeFilter, setLoanTypeFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [dueBucket, setDueBucket] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Import modal state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState(null);
  const [previewInfo, setPreviewInfo] = useState(null);
  const [mapping, setMapping] = useState({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Edit modal state
  const [editingRow, setEditingRow] = useState(null);
  const [detailNotes, setDetailNotes] = useState([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [editStatus, setEditStatus] = useState('new');
  const [editLoanType, setEditLoanType] = useState('General');
  const [editFollowUpLocal, setEditFollowUpLocal] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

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

  const fetchStatsAndBatches = useCallback(async () => {
    if (!token) return;
    try {
      const [sRes, bRes] = await Promise.all([
        fetch(`${apiUrl}/api/admin/calling/stats`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${apiUrl}/api/admin/calling/batches`, { headers: { Authorization: `Bearer ${token}` } })
      ]);
      if (sRes.status === 401 || bRes.status === 401) {
        onUnauthorized();
        return;
      }
      const sData = await sRes.json().catch(() => ({}));
      const bData = await bRes.json().catch(() => ({}));
      if (sRes.ok && sData.stats) setStats(sData.stats);
      if (bRes.ok && Array.isArray(bData.batches)) setBatches(bData.batches);
    } catch {
      // keep existing
    }
  }, [apiUrl, token, onUnauthorized]);

  const fetchRows = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (statusFilter) qs.set('status', statusFilter);
      if (loanTypeFilter) qs.set('loanType', loanTypeFilter);
      if (batchFilter) qs.set('batchId', batchFilter);
      if (dueBucket) qs.set('dueBucket', dueBucket);

      const res = await fetch(`${apiUrl}/api/admin/calling?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to load calling data.');
      setRows(data.rows || []);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }, [apiUrl, token, page, debouncedSearch, statusFilter, loanTypeFilter, batchFilter, dueBucket, onUnauthorized, showToast]);

  useEffect(() => {
    fetchStatsAndBatches();
  }, [fetchStatsAndBatches]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  const handleDownloadTemplate = async () => {
    try {
      const res = await fetch(`${apiUrl}/api/admin/calling/template.xlsx`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) throw new Error('Could not download template.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'calling-data-template.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err.message);
    }
  };

  const startPreviewUpload = async (file) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
      showToast('Only .xlsx or .csv files are supported.');
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`${apiUrl}/api/admin/calling/import?preview=true`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not parse uploaded file.');

      setPendingFile(file);
      setPreviewInfo(data);
      setMapping(data.detectedMapping || {});
      setSkipDuplicates(true);
      setPreviewOpen(true);
    } catch (err) {
      showToast(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingFile) return;
    if (!mapping.phone) {
      showToast('Please map the Mobile Number column first.');
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', pendingFile);
      form.append('mapping', JSON.stringify(mapping));
      form.append('skipDuplicates', String(skipDuplicates));

      const res = await fetch(`${apiUrl}/api/admin/calling/import`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Import failed.');

      const s = data.summary || {};
      setPreviewOpen(false);
      setPendingFile(null);
      setPreviewInfo(null);
      showToast(`Imported ${s.importedRows || 0} rows (${s.duplicateRows || 0} duplicates, ${s.skippedRows || 0} skipped)`);
      setPage(1);
      fetchStatsAndBatches();
      fetchRows();
    } catch (err) {
      showToast(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleExport = async (format) => {
    setExporting(true);
    try {
      const res = await fetch(`${apiUrl}/api/admin/calling/export`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          format,
          filters: {
            search: debouncedSearch,
            status: statusFilter,
            loanType: loanTypeFilter,
            batchId: batchFilter,
            dueBucket
          }
        })
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Export failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `calling-data-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Exported calling data (${format.toUpperCase()})`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setExporting(false);
    }
  };

  const openEditModal = async (row) => {
    setEditingRow(row);
    setEditStatus(row.status || 'new');
    setEditLoanType(row.loan_type || 'General');
    setEditRemarks(row.remarks || '');
    setEditFollowUpLocal(toIstDateTimeLocal(row.next_follow_up_at));
    setEditError('');
    setDetailNotes([]);
    setNotesLoading(true);
    try {
      const res = await fetch(`${apiUrl}/api/admin/calling/${row.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.row) setEditingRow(data.row);
        setDetailNotes(data.notes || []);
      }
    } catch {
      // show modal with existing row
    } finally {
      setNotesLoading(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingRow) return;
    const trimmedRemark = editRemarks.trim();
    if (editStatus !== 'new' && !trimmedRemark) {
      setEditError('Remark is mandatory when updating calling status.');
      return;
    }

    let nextFollowUpAt = null;
    if (editStatus === 'follow_up') {
      nextFollowUpAt = fromIstDateTimeLocal(editFollowUpLocal);
      if (!nextFollowUpAt) {
        setEditError('Next follow-up date & time is required when status is Following.');
        return;
      }
    } else if (editFollowUpLocal) {
      nextFollowUpAt = fromIstDateTimeLocal(editFollowUpLocal);
    }

    setEditError('');
    setSaving(true);
    try {
      const res = await fetch(`${apiUrl}/api/admin/calling/${editingRow.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          status: editStatus,
          loanType: editLoanType,
          remarks: trimmedRemark,
          nextFollowUpAt,
          updatedBy: localStorage.getItem('loansolutions_admin_author') || 'Shivam Mishra'
        })
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update calling record.');

      setEditingRow(null);
      fetchStatsAndBatches();
      fetchRows();

      if (data.newlyConverted && data.convertedLeadId) {
        showToast(`Converted to Lead #${data.convertedLeadId} & Telegram alert sent!`);
      } else {
        showToast(`Updated Calling #C-${editingRow.id}`);
      }
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const applyQuickPill = (kind) => {
    setPage(1);
    setDueBucket('');
    setStatusFilter('');
    if (kind === 'due') setDueBucket('due');
    else if (kind !== 'all') setStatusFilter(kind);
  };

  return (
    <div className="calling-panel">
      {/* Upload Dropzone & Template */}
      <section
        className={`calling-dropzone ${dragActive ? 'is-drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const f = e.dataTransfer?.files?.[0];
          if (f) startPreviewUpload(f);
        }}
      >
        <div>
          <strong>📤 Upload Calling Excel / CSV</strong>
          <p>Drop `.xlsx` or `.csv` here (columns: <b>Mobile Number</b> &amp; <b>Name</b>, optional Loan Type, Amount, City, Remarks). Max 5 MB / 5,000 rows.</p>
        </div>
        <div className="calling-dropzone-actions">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.csv"
            hidden
            onChange={(e) => startPreviewUpload(e.target.files?.[0])}
          />
          <button
            type="button"
            className="leads-btn leads-btn--outline leads-btn--sm"
            onClick={handleDownloadTemplate}
          >
            ⬇ Sample Template (.xlsx)
          </button>
          <button
            type="button"
            className="leads-btn leads-btn--primary leads-btn--sm"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? 'Reading…' : 'Choose Excel / CSV'}
          </button>
        </div>
      </section>

      {/* Stats Strip */}
      <section className="leads-stats-grid">
        <div className="leads-stat-card is-clickable" onClick={() => applyQuickPill('all')}>
          <span className="leads-stat-label">Total Calling</span>
          <strong className="leads-stat-value">{stats.total.toLocaleString('en-IN')}</strong>
        </div>
        <div className="leads-stat-card is-clickable" onClick={() => applyQuickPill('due')}>
          <span className="leads-stat-label">Due Now</span>
          <strong className="leads-stat-value leads-stat--red">{stats.dueNow.toLocaleString('en-IN')}</strong>
        </div>
        <div className="leads-stat-card is-clickable" onClick={() => applyQuickPill('new')}>
          <span className="leads-stat-label">New</span>
          <strong className="leads-stat-value leads-stat--indigo">{stats.new.toLocaleString('en-IN')}</strong>
        </div>
        <div className="leads-stat-card is-clickable" onClick={() => applyQuickPill('follow_up')}>
          <span className="leads-stat-label">Following</span>
          <strong className="leads-stat-value leads-stat--amber">{stats.followUp.toLocaleString('en-IN')}</strong>
        </div>
        <div className="leads-stat-card is-clickable" onClick={() => applyQuickPill('no_answer')}>
          <span className="leads-stat-label">No Answer</span>
          <strong className="leads-stat-value">{stats.noAnswer.toLocaleString('en-IN')}</strong>
        </div>
        <div className="leads-stat-card is-clickable" onClick={() => applyQuickPill('lead')}>
          <span className="leads-stat-label">Converted Leads</span>
          <strong className="leads-stat-value leads-stat--green">{stats.leads.toLocaleString('en-IN')}</strong>
        </div>
        <div className="leads-stat-card is-clickable" onClick={() => applyQuickPill('rejected')}>
          <span className="leads-stat-label">Rejected</span>
          <strong className="leads-stat-value leads-stat--red">{stats.rejected.toLocaleString('en-IN')}</strong>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="leads-filters-panel">
        <div className="leads-filters-row">
          <input
            type="search"
            placeholder="Search ID, name, mobile, city, remark…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setDueBucket(''); setPage(1); }}>
            <option value="">All Statuses</option>
            {CALLING_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <select value={loanTypeFilter} onChange={(e) => { setLoanTypeFilter(e.target.value); setPage(1); }}>
            <option value="">All Loan Types</option>
            {LOAN_TYPE_OPTIONS.map((t) => (
              <option key={t} value={t}>{t === 'General' ? 'General Enquiry' : t}</option>
            ))}
          </select>
          <select value={batchFilter} onChange={(e) => { setBatchFilter(e.target.value); setPage(1); }}>
            <option value="">All Uploaded Files</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                #{b.id} · {b.file_name} ({b.imported_rows})
              </option>
            ))}
          </select>
        </div>

        <div className="calling-filter-actions">
          <div className="leads-quick-views" style={{ marginBottom: 0 }}>
            <button type="button" className={`leads-pill ${!statusFilter && !dueBucket ? 'is-active' : ''}`} onClick={() => applyQuickPill('all')}>
              All ({stats.total})
            </button>
            <button type="button" className={`leads-pill is-danger ${dueBucket === 'due' ? 'is-active' : ''}`} onClick={() => applyQuickPill('due')}>
              ⏰ Due Now ({stats.dueNow})
            </button>
            <button type="button" className={`leads-pill ${statusFilter === 'follow_up' ? 'is-active' : ''}`} onClick={() => applyQuickPill('follow_up')}>
              Following ({stats.followUp})
            </button>
            <button type="button" className={`leads-pill ${statusFilter === 'lead' ? 'is-active' : ''}`} onClick={() => applyQuickPill('lead')}>
              Leads ({stats.leads})
            </button>
            <button type="button" className={`leads-pill ${statusFilter === 'not_interested' ? 'is-active' : ''}`} onClick={() => applyQuickPill('not_interested')}>
              Not Interested ({stats.notInterested})
            </button>
          </div>
          <div className="calling-export-btns">
            <button type="button" className="leads-btn leads-btn--sm leads-btn--outline" disabled={exporting} onClick={() => handleExport('csv')}>
              ⬇ CSV
            </button>
            <button type="button" className="leads-btn leads-btn--sm leads-btn--whatsapp" disabled={exporting} onClick={() => handleExport('xlsx')}>
              ⬇ Excel
            </button>
          </div>
        </div>
      </section>

      {/* Paginated Calling Data Table */}
      <div className="leads-table-card">
        <LeadPagination pagination={pagination} loading={loading} onPageChange={setPage} />

        {loading && rows.length === 0 ? (
          <div className="leads-empty">Loading calling data…</div>
        ) : rows.length === 0 ? (
          <div className="leads-empty">No calling records match the current filters. Upload an Excel or CSV file above to start!</div>
        ) : (
          <div className={`leads-table-wrap ${loading ? 'is-loading' : ''}`}>
            <table className="leads-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name &amp; Mobile</th>
                  <th>Loan Type</th>
                  <th>Status</th>
                  <th>Follow-Up</th>
                  <th>Last Remark</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const isDue =
                    row.status === 'follow_up' &&
                    row.next_follow_up_at &&
                    new Date(row.next_follow_up_at).getTime() <= Date.now();
                  return (
                    <tr key={row.id}>
                      <td>
                        <strong>#C-{row.id}</strong>
                        {row.converted_lead_id && (
                          <div style={{ marginTop: 4 }}>
                            <button
                              type="button"
                              className="calling-lead-link"
                              onClick={() => onJumpToLead?.(row.converted_lead_id)}
                              title="View in Web & App Leads tab"
                            >
                              → Lead #{row.converted_lead_id}
                            </button>
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="leads-name-cell">
                          <strong>{row.full_name || 'Unknown'}</strong>
                          <span>{row.phone}</span>
                          {row.city && <span className="leads-muted">📍 {row.city}</span>}
                        </div>
                      </td>
                      <td>
                        <span className={`calling-type-badge ${String(row.loan_type || '').toLowerCase() === 'general' ? 'is-general' : ''}`}>
                          {row.loan_type || 'General'}
                        </span>
                      </td>
                      <td>
                        <span className={`calling-status-pill st-${row.status}`}>
                          {CALLING_STATUS_LABELS[row.status] || row.status}
                        </span>
                      </td>
                      <td>
                        {row.next_follow_up_at ? (
                          <span className={`leads-fu-badge ${isDue ? 'fu-overdue' : 'fu-upcoming'}`}>
                            {isDue ? 'DUE · ' : ''}{formatTimestampIST(row.next_follow_up_at)}
                          </span>
                        ) : (
                          <span className="leads-muted">—</span>
                        )}
                      </td>
                      <td>
                        <div className="leads-remark-cell">
                          {row.remarks ? (
                            <span className="leads-remark-preview" title={row.remarks}>{row.remarks}</span>
                          ) : (
                            <span className="leads-muted">—</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="leads-row-actions">
                          <a className="leads-btn leads-btn--sm leads-btn--outline" href={`tel:${row.phone}`} title="Call">
                            📞
                          </a>
                          <a
                            className="leads-btn leads-btn--sm leads-btn--whatsapp"
                            href={formatWaUrl(row.phone)}
                            target="_blank"
                            rel="noreferrer"
                            title="WhatsApp"
                          >
                            💬
                          </a>
                          <button
                            type="button"
                            className="leads-btn leads-btn--sm leads-btn--primary"
                            onClick={() => openEditModal(row)}
                          >
                            Update
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <LeadPagination pagination={pagination} loading={loading} onPageChange={setPage} />
      </div>

      {/* Import Preview & Column Mapping Modal */}
      {previewOpen && previewInfo && (
        <div className="leads-modal-backdrop" onClick={() => setPreviewOpen(false)}>
          <div className="leads-modal calling-modal" onClick={(e) => e.stopPropagation()}>
            <div className="calling-modal-head">
              <div>
                <h2>Preview Excel Import</h2>
                <p className="leads-muted">
                  {previewInfo.fileName} · <b>{previewInfo.totalRows}</b> row(s) detected
                </p>
              </div>
              <button type="button" className="leads-btn leads-btn--sm leads-btn--outline" onClick={() => setPreviewOpen(false)}>
                ✕
              </button>
            </div>

            <div className="calling-mapping-grid">
              {[
                { key: 'phone', label: 'Mobile Number *' },
                { key: 'fullName', label: 'Customer Name' },
                { key: 'loanType', label: 'Loan Type' },
                { key: 'loanAmount', label: 'Loan Amount' },
                { key: 'city', label: 'City / Location' },
                { key: 'remarks', label: 'Remarks' }
              ].map((f) => (
                <label key={f.key} className="calling-map-field">
                  <span>{f.label}</span>
                  <select
                    value={mapping[f.key] || ''}
                    onChange={(e) => setMapping((prev) => ({ ...prev, [f.key]: e.target.value || undefined }))}
                  >
                    <option value="">— Not mapped —</option>
                    {(previewInfo.headers || []).map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            <label className="leads-col-check" style={{ marginTop: 10 }}>
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
              />
              Skip duplicate mobile numbers (already imported or repeated in file)
            </label>

            {previewInfo.sampleRows?.length > 0 && (
              <div className="calling-sample-wrap">
                <table className="leads-table">
                  <thead>
                    <tr>
                      <th>Mobile</th>
                      <th>Name</th>
                      <th>Loan Type</th>
                      <th>Remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewInfo.sampleRows.slice(0, 5).map((sr, i) => (
                      <tr key={i}>
                        <td>{mapping.phone ? sr[mapping.phone] : '—'}</td>
                        <td>{mapping.fullName ? sr[mapping.fullName] : '—'}</td>
                        <td>{mapping.loanType ? sr[mapping.loanType] : 'General'}</td>
                        <td>{mapping.remarks ? sr[mapping.remarks] : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="leads-export-footer">
              <button type="button" className="leads-btn leads-btn--outline" onClick={() => setPreviewOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="leads-btn leads-btn--primary"
                disabled={uploading || !mapping.phone}
                onClick={handleConfirmImport}
              >
                {uploading ? 'Importing…' : `Import ${previewInfo.totalRows} Row(s)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Update Calling Record Modal */}
      {editingRow && (
        <div className="leads-modal-backdrop" onClick={() => setEditingRow(null)}>
          <div className="leads-modal calling-modal" onClick={(e) => e.stopPropagation()}>
            <div className="calling-modal-head">
              <div>
                <h2>{editingRow.full_name || 'Unknown'} · #C-{editingRow.id}</h2>
                <p className="leads-muted">
                  +91 {editingRow.phone}
                  {editingRow.converted_lead_id ? ` · Linked to Lead #${editingRow.converted_lead_id}` : ''}
                </p>
              </div>
              <button type="button" className="leads-btn leads-btn--sm leads-btn--outline" onClick={() => setEditingRow(null)}>
                ✕
              </button>
            </div>

            <div className="leads-crm-grid leads-crm-grid--2">
              <label className="calling-map-field">
                <span>Status *</span>
                <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                  {CALLING_STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </label>

              <label className="calling-map-field">
                <span>Loan Type</span>
                <select
                  className={String(editLoanType).toLowerCase() === 'general' ? 'leads-select-needs-choice' : ''}
                  value={editLoanType}
                  onChange={(e) => setEditLoanType(e.target.value)}
                >
                  {LOAN_TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>{t === 'General' ? 'General Enquiry' : t}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="calling-map-field">
              <span>Next Follow-Up (IST) {editStatus === 'follow_up' ? '*' : '(optional)'}</span>
              <div className="calling-quick-chips">
                <button type="button" onClick={() => { setEditStatus('follow_up'); setEditFollowUpLocal(computeQuickIst('2h')); }}>+2 Hours</button>
                <button type="button" onClick={() => { setEditStatus('follow_up'); setEditFollowUpLocal(computeQuickIst('tmrw')); }}>Tmrw 11AM IST</button>
                <button type="button" onClick={() => { setEditStatus('follow_up'); setEditFollowUpLocal(computeQuickIst('7d')); }}>+7 Days</button>
                {editFollowUpLocal && (
                  <button type="button" className="is-clear" onClick={() => setEditFollowUpLocal('')}>Clear</button>
                )}
              </div>
              <input
                type="datetime-local"
                value={editFollowUpLocal}
                onChange={(e) => setEditFollowUpLocal(e.target.value)}
              />
            </div>

            <div className="calling-map-field">
              <span>Remark {editStatus !== 'new' ? '* (mandatory)' : '(optional)'}</span>
              <div className="calling-quick-chips">
                {QUICK_REMARKS.map((r) => (
                  <button key={r} type="button" onClick={() => setEditRemarks(r)}>{r}</button>
                ))}
              </div>
              <textarea
                rows={3}
                placeholder="Write call remark…"
                value={editRemarks}
                onChange={(e) => setEditRemarks(e.target.value)}
              />
            </div>

            {editError && <div className="leads-error-box">⚠️ {editError}</div>}

            <div className="calling-notes-box">
              <strong>Update History</strong>
              {notesLoading ? (
                <p className="leads-muted">Loading history…</p>
              ) : detailNotes.length === 0 ? (
                <p className="leads-muted">No updates yet.</p>
              ) : (
                detailNotes.map((n) => (
                  <div key={n.id} className="calling-note-item">
                    <div>{n.content}</div>
                    <span className="leads-muted">{n.created_by} · {formatTimestampIST(n.created_at)}</span>
                  </div>
                ))
              )}
            </div>

            <div className="leads-export-footer">
              <button type="button" className="leads-btn leads-btn--outline" onClick={() => setEditingRow(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="leads-btn leads-btn--primary"
                disabled={saving}
                onClick={handleSaveEdit}
              >
                {saving ? 'Saving…' : editStatus === 'lead' ? 'Save & Convert to Lead' : 'Save Update'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

