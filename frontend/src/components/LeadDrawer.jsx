import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  STATUS_OPTIONS,
  PRIORITY_OPTIONS,
  LOAN_TYPE_OPTIONS,
  EMPLOYMENT_OPTIONS,
  normalizeLeadForDisplay,
  buildLeadShareTemplates,
  getTelegramDeliveryState,
  getFollowUpState,
  formatTimestampIST,
  toDateTimeLocalValue
} from '../utils/leadTemplates';

const QUICK_REMARKS = [
  'No answer',
  'Busy — call back later',
  'Docs requested on WhatsApp',
  'Interested — sharing offer',
  'Low CIBIL / ineligible',
  'Wrong number'
];

const DOC_TODO_PRESETS = [
  'PAN Card',
  'Aadhaar Card',
  'Last 3 months bank statement',
  'Salary slips / ITR (2 yrs)',
  'Property / Collateral docs'
];

const NOTE_TYPE_LABELS = {
  remark: { icon: '📝', label: 'Remark' },
  call: { icon: '📞', label: 'Call Log' },
  whatsapp: { icon: '💬', label: 'WhatsApp' },
  document: { icon: '📄', label: 'Document' },
  todo: { icon: '✅', label: 'To-Do' },
  status_change: { icon: '🔄', label: 'Activity' }
};

const TEMPLATE_TABS = [
  { key: 'standard', label: 'Standard Share', hint: 'Best for internal WhatsApp groups, Slack, or notes.' },
  { key: 'partner', label: 'Partner Handoff', hint: 'Clean brief for banks & NBFCs (excludes promo code).' },
  { key: 'applicant', label: 'Applicant WhatsApp', hint: 'Ready-to-send greeting directly to the customer.' }
];

const AUTHOR_STORAGE_KEY = 'loansolutions_admin_author';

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

function buildQuickFollowUpValue(preset) {
  const now = new Date();
  if (preset === '2h') {
    now.setHours(now.getHours() + 2, 0, 0, 0);
  } else if (preset === 'tomorrow') {
    now.setDate(now.getDate() + 1);
    now.setHours(11, 0, 0, 0);
  } else if (preset === 'week') {
    now.setDate(now.getDate() + 7);
    now.setHours(11, 0, 0, 0);
  }
  return toDateTimeLocalValue(now);
}

function LeadDrawer({
  lead,
  initialTab = 'crm',
  apiUrl,
  token,
  onUnauthorized,
  onClose,
  onLeadUpdated,
  onResendTelegram,
  resending,
  showToast,
  knownOwners = []
}) {
  const [drawerTab, setDrawerTab] = useState(initialTab);
  const [detailLead, setDetailLead] = useState(lead);
  const [notes, setNotes] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [author, setAuthor] = useState(() => localStorage.getItem(AUTHOR_STORAGE_KEY) || 'Admin');

  // Full Application + CRM editable form state
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    purpose: 'General',
    loanAmount: '',
    employment: '',
    address: '',
    pincode: '',
    promoCode: '',
    status: 'pending',
    priority: 'medium',
    assignedTo: '',
    lenderPartner: '',
    cibilScore: '',
    monthlyIncome: '',
    nextFollowUpAt: '',
    nextAction: '',
    remarks: ''
  });
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Note / To-Do composer
  const [noteType, setNoteType] = useState('remark');
  const [noteContent, setNoteContent] = useState('');
  const [noteDueAt, setNoteDueAt] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  // Share templates tab
  const [activeTemplate, setActiveTemplate] = useState('standard');
  const [includeInternal, setIncludeInternal] = useState(false);
  const [templateDraft, setTemplateDraft] = useState('');
  const [copiedMsg, setCopiedMsg] = useState('');

  const syncFormFromLead = useCallback((src) => {
    const rawEmail = String(src?.email || '').trim();
    const rawPincode = String(src?.pincode || '').trim();
    setForm({
      fullName: String(src?.full_name || '').trim(),
      phone: String(src?.phone || '').trim(),
      email: rawEmail.toLowerCase() === 'pending@user.com' ? '' : rawEmail,
      purpose: String(src?.purpose || 'General').trim() || 'General',
      loanAmount: src?.loan_amount ?? '',
      employment: String(src?.employment || '').trim(),
      address: String(src?.address || '').trim(),
      pincode: rawPincode === '000000' ? '' : rawPincode,
      promoCode: String(src?.promo_code || '').trim(),
      status: String(src?.status || 'pending').toLowerCase(),
      priority: String(src?.priority || 'medium').toLowerCase(),
      assignedTo: src?.assigned_to || '',
      lenderPartner: src?.lender_partner || '',
      cibilScore: src?.cibil_score ?? '',
      monthlyIncome: src?.monthly_income ?? '',
      nextFollowUpAt: toDateTimeLocalValue(src?.next_follow_up_at),
      nextAction: src?.next_action || '',
      remarks: src?.remarks || ''
    });
    setDirty(false);
    setSaveError('');
  }, []);

  useEffect(() => {
    setAuthor((prev) => {
      localStorage.setItem(AUTHOR_STORAGE_KEY, prev || 'Admin');
      return prev;
    });
  }, [author]);

  useEffect(() => {
    if (!lead?.id) return;
    setDrawerTab(initialTab);
    setDetailLead(lead);
    syncFormFromLead(lead);

    let cancelled = false;
    setLoadingDetail(true);
    fetch(`${apiUrl}/api/leads/${lead.id}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(async (res) => {
        if (res.status === 401) {
          onUnauthorized();
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok || cancelled) return;
        if (data.lead) {
          setDetailLead(data.lead);
          syncFormFromLead(data.lead);
        }
        setNotes(Array.isArray(data.notes) ? data.notes : []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lead?.id, initialTab, apiUrl, token, onUnauthorized, syncFormFromLead]);

  // Keep telegram delivery fields synced if resend ran from parent
  useEffect(() => {
    if (lead && detailLead && lead.id === detailLead.id) {
      setDetailLead((prev) => ({
        ...prev,
        telegram_sent_at: lead.telegram_sent_at,
        telegram_message_id: lead.telegram_message_id,
        telegram_attempts: lead.telegram_attempts,
        telegram_next_retry_at: lead.telegram_next_retry_at,
        telegram_last_error: lead.telegram_last_error,
        telegram_failed_permanently: lead.telegram_failed_permanently
      }));
    }
  }, [lead?.telegram_sent_at, lead?.telegram_attempts, lead?.telegram_last_error, lead?.telegram_failed_permanently]);

  const info = detailLead ? normalizeLeadForDisplay(detailLead) : null;
  const tgState = detailLead ? getTelegramDeliveryState(detailLead) : null;
  const followUpState = detailLead ? getFollowUpState(detailLead) : null;

  const generatedTemplates = useMemo(() => {
    if (!detailLead) return { standard: '', partner: '', applicant: '' };
    return buildLeadShareTemplates(detailLead, { includeInternal });
  }, [detailLead, includeInternal]);

  useEffect(() => {
    if (detailLead) {
      setTemplateDraft(generatedTemplates[activeTemplate] || '');
    }
  }, [detailLead, activeTemplate, generatedTemplates]);

  const refreshDetail = async () => {
    if (!detailLead?.id) return;
    const res = await fetch(`${apiUrl}/api/leads/${detailLead.id}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.status === 401) {
      onUnauthorized();
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.lead) {
      setDetailLead(data.lead);
      setNotes(Array.isArray(data.notes) ? data.notes : []);
      onLeadUpdated(data.lead);
    }
  };

  const updateFormField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    setSaveError('');
  };

  const appendQuickRemark = (snippet) => {
    setForm((prev) => {
      const current = prev.remarks.trim();
      const next = current ? `${current}\n• ${snippet}` : snippet;
      return { ...prev, remarks: next };
    });
    setDirty(true);
  };

  const handleSaveCrm = async (e) => {
    e.preventDefault();
    if (!detailLead?.id) return;
    setSaving(true);
    setSaveError('');

    try {
      const payload = {
        fullName: form.fullName,
        phone: form.phone,
        email: form.email,
        purpose: form.purpose,
        loanAmount: form.loanAmount,
        employment: form.employment,
        address: form.address,
        pincode: form.pincode,
        promoCode: form.promoCode,
        status: form.status,
        priority: form.priority,
        assignedTo: form.assignedTo,
        lenderPartner: form.lenderPartner,
        cibilScore: form.cibilScore === '' ? null : form.cibilScore,
        monthlyIncome: form.monthlyIncome === '' ? null : form.monthlyIncome,
        nextFollowUpAt: form.nextFollowUpAt ? new Date(form.nextFollowUpAt).toISOString() : null,
        nextAction: form.nextAction,
        remarks: form.remarks,
        updatedBy: author || 'Admin'
      };

      const res = await fetch(`${apiUrl}/api/leads/${detailLead.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (res.status === 401) {
        onUnauthorized();
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save changes.');
      }

      setDetailLead(data.lead);
      syncFormFromLead(data.lead);
      onLeadUpdated(data.lead);
      showToast(`Lead #${detailLead.id} updated`);
      // Refresh timeline to show any auto-logged status/owner changes
      await refreshDetail();
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddNote = async (e, override) => {
    if (e) e.preventDefault();
    const type = override?.noteType || noteType;
    const content = (override?.content ?? noteContent).trim();
    if (!content || !detailLead?.id) return;

    setAddingNote(true);
    try {
      const res = await fetch(`${apiUrl}/api/leads/${detailLead.id}/notes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          noteType: type,
          content,
          dueAt: !override && noteDueAt ? new Date(noteDueAt).toISOString() : null,
          createdBy: author || 'Admin',
          syncToRemark: type === 'remark'
        })
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to add entry.');
      }
      setNotes((prev) => [data.note, ...prev]);
      if (type === 'remark') {
        setForm((prev) => ({ ...prev, remarks: content }));
      }
      if (!override) {
        setNoteContent('');
        setNoteDueAt('');
      }
      await refreshDetail();
      showToast(type === 'todo' ? 'To-Do added' : 'Note logged');
    } catch (err) {
      showToast(err.message);
    } finally {
      setAddingNote(false);
    }
  };

  const handleToggleTodo = async (note) => {
    try {
      const res = await fetch(`${apiUrl}/api/leads/${detailLead.id}/notes/${note.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ isCompleted: !note.is_completed })
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update to-do.');
      setNotes((prev) => prev.map((n) => (n.id === note.id ? data.note : n)));
      await refreshDetail();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDeleteNote = async (noteId) => {
    try {
      const res = await fetch(`${apiUrl}/api/leads/${detailLead.id}/notes/${noteId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) throw new Error('Failed to delete entry.');
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      await refreshDetail();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleCopy = async () => {
    try {
      await copyTextToClipboard(templateDraft);
      setCopiedMsg('Copied!');
      showToast('Share template copied to clipboard');
      setTimeout(() => setCopiedMsg(''), 2000);
    } catch {
      showToast('Could not copy automatically.');
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `Loan Lead #${detailLead.id}`,
        text: templateDraft
      });
    } catch {
      // dismissed
    }
  };

  if (!detailLead || !info) return null;

  const todos = notes.filter((n) => n.note_type === 'todo');
  const openTodoCount = todos.filter((n) => !n.is_completed).length;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(templateDraft)}`;
  const whatsappApplicantUrl = info.waDigits
    ? `https://wa.me/${info.waDigits}?text=${encodeURIComponent(
        activeTemplate === 'applicant' ? templateDraft : generatedTemplates.applicant
      )}`
    : '';

  return (
    <div className="leads-modal-overlay" onClick={onClose}>
      <div className="leads-modal leads-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="leads-modal-head">
          <div>
            <span className="leads-eyebrow">
              Lead #{detailLead.id} · {info.sourceLabel}
              {followUpState && (
                <span className={`leads-inline-followup fu-${followUpState.key}`}>
                  {' '}· {followUpState.label}
                </span>
              )}
            </span>
            <h2>{info.displayName}</h2>
            <div className="leads-drawer-quicklinks">
              {info.phone && <span className="leads-muted">📱 {info.phone}</span>}
              {info.telUrl && <a href={info.telUrl} className="leads-mini-link">Call</a>}
              {info.whatsappUrl && (
                <a href={info.whatsappUrl} target="_blank" rel="noopener noreferrer" className="leads-mini-link is-wa">
                  WhatsApp
                </a>
              )}
            </div>
          </div>
          <button type="button" className="leads-modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {/* Drawer Tabs */}
        <div className="leads-drawer-tabs">
          <button
            type="button"
            className={`leads-drawer-tab ${drawerTab === 'crm' ? 'is-active' : ''}`}
            onClick={() => setDrawerTab('crm')}
          >
            Overview &amp; Remarks {dirty && <span className="leads-dirty-dot" title="Unsaved changes" />}
          </button>
          <button
            type="button"
            className={`leads-drawer-tab ${drawerTab === 'notes' ? 'is-active' : ''}`}
            onClick={() => setDrawerTab('notes')}
          >
            To-Do &amp; Timeline {openTodoCount > 0 && <span className="leads-count-pill">{openTodoCount}</span>}
          </button>
          <button
            type="button"
            className={`leads-drawer-tab ${drawerTab === 'share' ? 'is-active' : ''}`}
            onClick={() => setDrawerTab('share')}
          >
            Share Templates
          </button>
          <div className="leads-author-box">
            <label htmlFor="drawer-author">By</label>
            <input
              id="drawer-author"
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Admin"
              maxLength={40}
            />
          </div>
        </div>

        {/* TAB 1: OVERVIEW & REMARKS */}
        {drawerTab === 'crm' && (
          <div className="leads-drawer-body">
            <div className="leads-tg-status-panel">
              <div>
                <span className={`leads-tg-badge tg-${tgState.key}`}>
                  Telegram: {tgState.label}
                </span>
                <span className="leads-muted">Attempts: {detailLead.telegram_attempts || 0}</span>
                <span className="leads-muted">Received: {info.timeFormatted}</span>
              </div>
              <button
                type="button"
                className="leads-btn leads-btn--sm leads-btn--outline"
                disabled={resending}
                onClick={() => onResendTelegram(detailLead.id)}
              >
                {resending ? 'Sending…' : '✈ Send / Resend'}
              </button>
            </div>
            {detailLead.telegram_last_error && (
              <div className="leads-error-box">Last error: {detailLead.telegram_last_error}</div>
            )}

            <form onSubmit={handleSaveCrm} className="leads-crm-form">
              <div className="leads-form-section-title">
                Applicant &amp; Loan Details
                {(form.purpose.toLowerCase() === 'general' || form.fullName.toLowerCase() === 'quick lead') && (
                  <span className="leads-quick-hint">Quick Lead — select Loan Type &amp; complete details below</span>
                )}
              </div>

              <div className="leads-crm-grid">
                <div className="leads-field">
                  <label htmlFor="crm-fullname">Full Name *</label>
                  <input
                    id="crm-fullname"
                    type="text"
                    placeholder="Rahul Sharma"
                    value={form.fullName}
                    onChange={(e) => updateFormField('fullName', e.target.value)}
                    required
                  />
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-phone">Mobile Number *</label>
                  <input
                    id="crm-phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={form.phone}
                    onChange={(e) => updateFormField('phone', e.target.value)}
                    required
                  />
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-email">Email</label>
                  <input
                    id="crm-email"
                    type="email"
                    placeholder="rahul@gmail.com"
                    value={form.email}
                    onChange={(e) => updateFormField('email', e.target.value)}
                  />
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-purpose">Loan Type *</label>
                  <select
                    id="crm-purpose"
                    className={form.purpose.toLowerCase() === 'general' ? 'leads-select-needs-choice' : ''}
                    value={form.purpose}
                    onChange={(e) => updateFormField('purpose', e.target.value)}
                    required
                  >
                    {!LOAN_TYPE_OPTIONS.includes(form.purpose) && form.purpose && (
                      <option value={form.purpose}>{form.purpose}</option>
                    )}
                    {LOAN_TYPE_OPTIONS.map((type) => (
                      <option key={type} value={type}>
                        {type === 'General' ? 'General Enquiry (Select loan type)' : type}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-amount">Loan Amount (₹) *</label>
                  <input
                    id="crm-amount"
                    type="number"
                    min="1"
                    step="any"
                    placeholder="500000"
                    value={form.loanAmount}
                    onChange={(e) => updateFormField('loanAmount', e.target.value)}
                    required
                  />
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-employment">Employment Type</label>
                  <select
                    id="crm-employment"
                    value={form.employment}
                    onChange={(e) => updateFormField('employment', e.target.value)}
                  >
                    <option value="">Select…</option>
                    {!EMPLOYMENT_OPTIONS.includes(form.employment) && form.employment && (
                      <option value={form.employment}>{form.employment}</option>
                    )}
                    {EMPLOYMENT_OPTIONS.map((emp) => (
                      <option key={emp} value={emp}>{emp}</option>
                    ))}
                  </select>
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-address">Address / City</label>
                  <input
                    id="crm-address"
                    type="text"
                    placeholder="Mumbai"
                    value={form.address}
                    onChange={(e) => updateFormField('address', e.target.value)}
                  />
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-pincode">Pincode</label>
                  <input
                    id="crm-pincode"
                    type="text"
                    maxLength={10}
                    placeholder="400001"
                    value={form.pincode}
                    onChange={(e) => updateFormField('pincode', e.target.value)}
                  />
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-promo">Promo Code</label>
                  <input
                    id="crm-promo"
                    type="text"
                    placeholder="SAVE2026"
                    value={form.promoCode}
                    onChange={(e) => updateFormField('promoCode', e.target.value)}
                  />
                </div>
              </div>

              <div className="leads-form-section-title">CRM Tracking &amp; Follow-Up</div>
              <div className="leads-crm-grid">
                <div className="leads-field">
                  <label htmlFor="crm-status">Pipeline Status</label>
                  <select
                    id="crm-status"
                    value={form.status}
                    onChange={(e) => updateFormField('status', e.target.value)}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-priority">Priority</label>
                  <select
                    id="crm-priority"
                    value={form.priority}
                    onChange={(e) => updateFormField('priority', e.target.value)}
                  >
                    {PRIORITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-assigned">Assigned To</label>
                  <input
                    id="crm-assigned"
                    type="text"
                    list="crm-owners-list"
                    placeholder="e.g. Shivam, Rahul"
                    value={form.assignedTo}
                    onChange={(e) => updateFormField('assignedTo', e.target.value)}
                  />
                  <datalist id="crm-owners-list">
                    {knownOwners.map((o) => (
                      <option key={o} value={o} />
                    ))}
                  </datalist>
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-lender">Lender / Bank Partner</label>
                  <input
                    id="crm-lender"
                    type="text"
                    placeholder="e.g. HDFC Bank, Bajaj Finserv"
                    value={form.lenderPartner}
                    onChange={(e) => updateFormField('lenderPartner', e.target.value)}
                  />
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-cibil">CIBIL Score (300–900)</label>
                  <input
                    id="crm-cibil"
                    type="number"
                    min="300"
                    max="900"
                    placeholder="e.g. 745"
                    value={form.cibilScore}
                    onChange={(e) => updateFormField('cibilScore', e.target.value)}
                  />
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-income">Monthly Income (₹)</label>
                  <input
                    id="crm-income"
                    type="number"
                    min="0"
                    placeholder="e.g. 65000"
                    value={form.monthlyIncome}
                    onChange={(e) => updateFormField('monthlyIncome', e.target.value)}
                  />
                </div>
              </div>

              <div className="leads-crm-grid leads-crm-grid--2">
                <div className="leads-field">
                  <div className="leads-label-row">
                    <label htmlFor="crm-followup">Next Follow-Up</label>
                    <div className="leads-quick-times">
                      <button type="button" onClick={() => updateFormField('nextFollowUpAt', buildQuickFollowUpValue('2h'))}>+2h</button>
                      <button type="button" onClick={() => updateFormField('nextFollowUpAt', buildQuickFollowUpValue('tomorrow'))}>Tmrw 11am</button>
                      <button type="button" onClick={() => updateFormField('nextFollowUpAt', buildQuickFollowUpValue('week'))}>+7d</button>
                      {form.nextFollowUpAt && (
                        <button type="button" onClick={() => updateFormField('nextFollowUpAt', '')}>Clear</button>
                      )}
                    </div>
                  </div>
                  <input
                    id="crm-followup"
                    type="datetime-local"
                    value={form.nextFollowUpAt}
                    onChange={(e) => updateFormField('nextFollowUpAt', e.target.value)}
                  />
                </div>

                <div className="leads-field">
                  <label htmlFor="crm-next-action">Next Action / To-Do Summary</label>
                  <input
                    id="crm-next-action"
                    type="text"
                    placeholder="e.g. Collect 3-month bank statement"
                    value={form.nextAction}
                    onChange={(e) => updateFormField('nextAction', e.target.value)}
                  />
                </div>
              </div>

              <div className="leads-field">
                <label htmlFor="crm-remarks">Primary Remarks</label>
                <div className="leads-quick-chips">
                  {QUICK_REMARKS.map((chip) => (
                    <button key={chip} type="button" className="leads-chip-btn" onClick={() => appendQuickRemark(chip)}>
                      + {chip}
                    </button>
                  ))}
                </div>
                <textarea
                  id="crm-remarks"
                  rows={4}
                  placeholder="Call outcome, eligibility notes, documents discussed, customer expectations…"
                  value={form.remarks}
                  onChange={(e) => updateFormField('remarks', e.target.value)}
                />
              </div>

              {saveError && <div className="leads-error-box">⚠️ {saveError}</div>}

              <div className="leads-crm-savebar">
                <span className="leads-muted">
                  {dirty ? '● Unsaved changes' : 'All changes saved'}
                  {detailLead.updated_at && ` · Updated ${formatTimestampIST(detailLead.updated_at)}`}
                </span>
                <button type="submit" className="leads-btn leads-btn--primary" disabled={saving || !dirty}>
                  {saving ? 'Saving…' : '💾 Save Lead Details'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 2: TO-DO & TIMELINE */}
        {drawerTab === 'notes' && (
          <div className="leads-drawer-body">
            <form onSubmit={handleAddNote} className="leads-note-composer">
              <div className="leads-note-composer-top">
                <select value={noteType} onChange={(e) => setNoteType(e.target.value)}>
                  <option value="remark">📝 Remark</option>
                  <option value="call">📞 Call Log</option>
                  <option value="whatsapp">💬 WhatsApp</option>
                  <option value="document">📄 Document</option>
                  <option value="todo">✅ To-Do Task</option>
                </select>
                {noteType === 'todo' && (
                  <input
                    type="datetime-local"
                    value={noteDueAt}
                    onChange={(e) => setNoteDueAt(e.target.value)}
                    title="Optional due date"
                  />
                )}
              </div>
              <textarea
                rows={2}
                placeholder={noteType === 'todo' ? 'Add a task for this lead…' : 'Log a call, remark, or document update…'}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                required
              />
              <div className="leads-note-composer-foot">
                <div className="leads-quick-chips">
                  {DOC_TODO_PRESETS.map((doc) => (
                    <button
                      key={doc}
                      type="button"
                      className="leads-chip-btn"
                      disabled={addingNote}
                      onClick={() => handleAddNote(null, { noteType: 'todo', content: `Collect ${doc}` })}
                    >
                      + {doc}
                    </button>
                  ))}
                </div>
                <button type="submit" className="leads-btn leads-btn--sm leads-btn--primary" disabled={addingNote || !noteContent.trim()}>
                  {addingNote ? 'Adding…' : 'Add Entry'}
                </button>
              </div>
            </form>

            {loadingDetail ? (
              <div className="leads-empty">Loading timeline…</div>
            ) : notes.length === 0 ? (
              <div className="leads-empty">No remarks, calls, or to-dos recorded yet.</div>
            ) : (
              <div className="leads-timeline">
                {notes.map((n) => {
                  const meta = NOTE_TYPE_LABELS[n.note_type] || { icon: '•', label: n.note_type };
                  return (
                    <div key={n.id} className={`leads-timeline-item type-${n.note_type} ${n.is_completed ? 'is-done' : ''}`}>
                      <div className="leads-timeline-head">
                        <span className="leads-timeline-type">
                          {n.note_type === 'todo' ? (
                            <label className="leads-todo-check">
                              <input
                                type="checkbox"
                                checked={Boolean(n.is_completed)}
                                onChange={() => handleToggleTodo(n)}
                              />
                              <strong>To-Do</strong>
                            </label>
                          ) : (
                            <strong>{meta.icon} {meta.label}</strong>
                          )}
                        </span>
                        <div className="leads-timeline-meta">
                          <span>{n.created_by || 'Admin'} · {formatTimestampIST(n.created_at)}</span>
                          {n.due_at && <span className="leads-chip">Due {formatTimestampIST(n.due_at)}</span>}
                          <button
                            type="button"
                            className="leads-icon-del"
                            title="Delete entry"
                            onClick={() => handleDeleteNote(n.id)}
                          >
                            🗑
                          </button>
                        </div>
                      </div>
                      <p className="leads-timeline-content">{n.content}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SHARE TEMPLATES */}
        {drawerTab === 'share' && (
          <div className="leads-drawer-body">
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
              <div className="leads-template-subbar">
                <p className="leads-template-hint">
                  {TEMPLATE_TABS.find((t) => t.key === activeTemplate)?.hint}
                </p>
                {activeTemplate !== 'applicant' && (
                  <label className="leads-col-check">
                    <input
                      type="checkbox"
                      checked={includeInternal}
                      onChange={(e) => setIncludeInternal(e.target.checked)}
                    />
                    <span>Include internal remarks</span>
                  </label>
                )}
              </div>

              <textarea
                className="leads-template-box"
                rows={11}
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
                {info.telUrl && (
                  <a href={info.telUrl} className="leads-btn leads-btn--ghost">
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
        )}
      </div>
    </div>
  );
}

export default LeadDrawer;

