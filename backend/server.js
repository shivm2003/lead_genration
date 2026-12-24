const express = require('express');
const path = require('path');
const https = require('https');
const cors = require('cors');
require('dotenv').config();

const { pool, initializeDatabase } = require('./db');
const { getTelegramConfig } = require('./services/telegram');
const { deliverLeadNotification, createNotificationWorker } = require('./services/leadNotifier');
const { createFollowUpScheduler } = require('./services/followUpScheduler');
const { createTelegramBot } = require('./services/telegramBot');
const {
  ALLOWED_STATUSES,
  ALLOWED_PRIORITIES,
  ALLOWED_NOTE_TYPES,
  STATUS_LABELS,
  parsePaginationParams,
  buildPaginationMeta,
  buildLeadFilterClause,
  validateCrmPatch,
  getLeadStats,
  invalidateStatsCache
} = require('./services/leadQueries');
const {
  EXPORT_COLUMNS,
  resolveExportColumns,
  serializeCsv,
  buildExcelBuffer,
  fetchLeadsForExport
} = require('./services/leadExport');
const {
  getAuthConfig,
  timingSafeMatch,
  signToken,
  requireAdminAuth
} = require('./middleware/adminAuth');
const { createMobileRouter } = require('./routes/mobileRoutes');
const { createCallingRouter } = require('./routes/callingRoutes');
const { createStaffRouter } = require('./routes/staffRoutes');
const { createStaffOpsRouter, seedDefaultWhatsAppTemplates } = require('./routes/staffOpsRoutes');
const { seedAdminUser } = require('./services/seedAdmin');

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_BULK_UPDATE_IDS = 500;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const notificationWorker = createNotificationWorker(pool);
const followUpScheduler = createFollowUpScheduler(pool);
const telegramBot = createTelegramBot(pool);

// Mount real mobile app Auth & CRM routes (/api/auth/*, /api/mobile/*)
app.use('/api', createMobileRouter(pool));
// Mount admin Excel calling data routes (/api/admin/calling/*)
app.use('/api', createCallingRouter(pool));
// Mount unified Staff Mobile App routes (/api/staff/*)
app.use('/api/staff', createStaffRouter(pool));
app.use('/api/staff', createStaffOpsRouter(pool));

function sanitizeAuthor(value) {
  return String(value ?? '').trim().slice(0, 100) || 'Admin';
}

function formatDateLabelForLog(value) {
  if (!value) return 'none';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata'
  }).format(d) + ' IST';
}

// Route: API Status
app.get('/api/status', (req, res) => {
  const tgConfig = getTelegramConfig();
  res.json({
    status: 'ok',
    message: 'Loansolutions API is running',
    telegramConfigured: tgConfig.configured
  });
});

// Route: Health Check (for keep-alive)
app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

// Route: Admin Login for /leads dashboard
app.post('/api/admin/login', (req, res) => {
  const authConfig = getAuthConfig();
  if (!authConfig.configured) {
    return res.status(503).json({
      error: `Admin access is not configured on the server (missing ${authConfig.missing.join(', ')}).`
    });
  }

  const { password } = req.body || {};
  if (!password || !timingSafeMatch(String(password), authConfig.adminPassword)) {
    return res.status(401).json({ error: 'Invalid admin password.' });
  }

  const token = signToken({ role: 'admin' }, authConfig.signingSecret);
  res.json({ success: true, token });
});

// Route: Create a new lead (Public)
app.post('/api/leads', async (req, res) => {
  try {
    const { fullName, email, phone, loanAmount, purpose, city, pincode, employment, promoCode } = req.body;

    // Validate required fields (email and promoCode are optional)
    if (!fullName || !phone || !loanAmount || !purpose || !pincode) {
      return res.status(400).json({ error: 'Name, phone, loan amount, loan type, and pincode are required.' });
    }

    // Clean loan amount: remove commas, ₹ currency symbols, spaces
    const cleanAmount = String(loanAmount).replace(/[^0-9.]/g, '');
    if (!cleanAmount || isNaN(Number(cleanAmount)) || Number(cleanAmount) <= 0) {
      return res.status(400).json({ error: 'Please enter a valid numeric loan amount.' });
    }

    const insertQuery = `
      INSERT INTO leads (
        full_name, email, phone, loan_amount, purpose, address, pincode, employment, promo_code,
        telegram_next_retry_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)
      RETURNING id, full_name, email, phone, loan_amount, purpose, address, pincode,
                employment, promo_code, status, created_at, telegram_attempts;
    `;

    const values = [
      String(fullName).trim(),
      email ? String(email).trim() : '',
      String(phone).trim(),
      Number(cleanAmount),
      String(purpose).trim(),
      city ? String(city).trim() : '',
      String(pincode).trim(),
      employment ? String(employment).trim() : '',
      promoCode ? String(promoCode).trim() : ''
    ];

    const result = await pool.query(insertQuery, values);
    const savedLead = result.rows[0];
    invalidateStatsCache();

    // Immediate Telegram send attempt (non-fatal: DB outbox worker retries any failure)
    try {
      await deliverLeadNotification(pool, savedLead);
    } catch (notifyErr) {
      console.error(`[Telegram] Immediate delivery error for lead #${savedLead.id}:`, notifyErr.message);
    }

    res.status(201).json({
      success: true,
      message: 'Lead created successfully',
      leadId: savedLead.id,
      createdAt: savedLead.created_at
    });
  } catch (error) {
    console.error('Error creating lead:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// Route: Cached KPI stats (Admin protected) — separate from paging so page flips stay light
app.get('/api/leads/stats', requireAdminAuth, async (req, res) => {
  try {
    const fresh = String(req.query.fresh ?? '').toLowerCase() === 'true';
    const { stats, cached } = await getLeadStats(pool, { fresh });
    res.json({ stats, cached });
  } catch (error) {
    console.error('Error loading lead stats:', error);
    res.status(500).json({ error: 'Failed to load lead stats.' });
  }
});

// Route: Export leads to CSV or Excel (.xlsx) — selective or filtered (Admin protected)
app.post('/api/leads/export', requireAdminAuth, async (req, res) => {
  try {
    const format = String(req.body?.format ?? 'xlsx').trim().toLowerCase() === 'csv' ? 'csv' : 'xlsx';
    const mode = String(req.body?.mode ?? 'filtered').trim().toLowerCase() === 'selected' ? 'selected' : 'filtered';
    const selectedIds = req.body?.selectedIds;
    const filters = req.body?.filters || {};
    const columns = resolveExportColumns(req.body?.columns);

    const fetched = await fetchLeadsForExport(pool, { mode, selectedIds, filters });
    if (fetched.error) {
      return res.status(fetched.statusCode || 400).json({ error: fetched.error });
    }

    const rows = fetched.rows || [];
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `leads-${mode}-${dateStamp}.${format}`;

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Export-Count', String(rows.length));
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Export-Count');

    if (format === 'csv') {
      const csv = serializeCsv(rows, columns);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.status(200).send(csv);
    }

    const buffer = await buildExcelBuffer(rows, columns, { mode, filters });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(buffer);
  } catch (error) {
    console.error('Error exporting leads:', error);
    res.status(500).json({ error: 'Failed to export leads.' });
  }
});

// Route: Export column metadata (Admin protected)
app.get('/api/leads/export-columns', requireAdminAuth, (req, res) => {
  res.json({ columns: EXPORT_COLUMNS.map(({ key, label }) => ({ key, label })) });
});

// Route: Bulk update selected leads (Admin protected)
app.patch('/api/leads/bulk-update', requireAdminAuth, async (req, res) => {
  try {
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = Array.from(
      new Set(
        rawIds
          .map((x) => Number.parseInt(String(x), 10))
          .filter((n) => Number.isFinite(n) && n > 0)
      )
    );

    if (ids.length === 0) {
      return res.status(400).json({ error: 'Please select at least one lead.' });
    }
    if (ids.length > MAX_BULK_UPDATE_IDS) {
      return res.status(400).json({ error: `You can bulk update at most ${MAX_BULK_UPDATE_IDS} leads at once.` });
    }

    const setClauses = ['updated_at = CURRENT_TIMESTAMP'];
    const params = [ids];
    const logSummary = [];
    const author = sanitizeAuthor(req.body?.updatedBy);

    if (Object.prototype.hasOwnProperty.call(req.body, 'status') && req.body.status) {
      const status = String(req.body.status).trim().toLowerCase();
      if (!ALLOWED_STATUSES.has(status)) {
        return res.status(400).json({ error: 'Invalid status value.' });
      }
      params.push(status);
      setClauses.push(`status = $${params.length}`);
      logSummary.push(`Status → ${STATUS_LABELS[status] || status}`);
    }

    if (Object.prototype.hasOwnProperty.call(req.body, 'priority') && req.body.priority) {
      const priority = String(req.body.priority).trim().toLowerCase();
      if (!ALLOWED_PRIORITIES.has(priority)) {
        return res.status(400).json({ error: 'Invalid priority value.' });
      }
      params.push(priority);
      setClauses.push(`priority = $${params.length}`);
      logSummary.push(`Priority → ${priority}`);
    }

    if (Object.prototype.hasOwnProperty.call(req.body, 'assignedTo')) {
      const assignedTo = String(req.body.assignedTo ?? '').trim().slice(0, 100) || null;
      params.push(assignedTo);
      setClauses.push(`assigned_to = $${params.length}`);
      logSummary.push(`Assigned → ${assignedTo || 'Unassigned'}`);
    }

    if (setClauses.length === 1) {
      return res.status(400).json({ error: 'No bulk changes provided.' });
    }

    const updateRes = await pool.query(
      `UPDATE leads SET ${setClauses.join(', ')} WHERE id = ANY($1::int[]) RETURNING id;`,
      params
    );

    const updatedIds = updateRes.rows.map((r) => r.id);
    if (updatedIds.length > 0 && logSummary.length > 0) {
      await pool.query(
        `
          INSERT INTO lead_notes (lead_id, note_type, content, created_by)
          SELECT id, 'status_change', $2, $3
          FROM unnest($1::int[]) AS id;
        `,
        [updatedIds, `Bulk update: ${logSummary.join(' · ')}`, author]
      );
    }

    invalidateStatsCache();
    res.json({ success: true, updatedCount: updatedIds.length });
  } catch (error) {
    console.error('Error during bulk update:', error);
    res.status(500).json({ error: 'Failed to update selected leads.' });
  }
});

// Route: List leads — strictly capped at 50 leads/page (Admin protected)
app.get('/api/leads', requireAdminAuth, async (req, res) => {
  try {
    const { page, pageSize } = parsePaginationParams(req.query);
    const { whereClause, params } = buildLeadFilterClause(req.query);

    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS total FROM leads l ${whereClause};`,
      params
    );
    const total = countRes.rows[0]?.total ?? 0;
    const pagination = buildPaginationMeta(page, pageSize, total);
    const effectiveOffset = (pagination.page - 1) * pagination.pageSize;

    const listQuery = `
      SELECT l.id, l.full_name, l.email, l.phone, l.loan_amount, l.purpose, l.address, l.pincode,
             l.employment, l.promo_code, l.status, l.priority, l.assigned_to,
             l.next_follow_up_at, l.next_action, l.lender_partner, l.cibil_score, l.monthly_income,
             LEFT(COALESCE(l.remarks, ''), 180) AS remarks_preview,
             l.remarks,
             l.created_at, l.updated_at,
             l.telegram_sent_at, l.telegram_message_id, l.telegram_attempts,
             l.telegram_next_retry_at, l.telegram_last_error, l.telegram_failed_permanently,
             (
               SELECT COUNT(*)::int
               FROM lead_notes n
               WHERE n.lead_id = l.id AND n.note_type = 'todo' AND n.is_completed = FALSE
             ) AS open_todos
      FROM leads l
      ${whereClause}
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2};
    `;

    const listRes = await pool.query(listQuery, [...params, pagination.pageSize, effectiveOffset]);

    res.json({
      leads: listRes.rows,
      total: pagination.total,
      pagination
    });
  } catch (error) {
    console.error('Error listing leads:', error);
    res.status(500).json({ error: 'Failed to load leads.' });
  }
});

// Route: Full single lead + notes/to-dos timeline (Admin protected)
app.get('/api/leads/:id', requireAdminAuth, async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid lead ID.' });
    }

    const [leadRes, notesRes] = await Promise.all([
      pool.query(
        `
          SELECT id, full_name, email, phone, loan_amount, purpose, address, pincode,
                 employment, promo_code, status, remarks, priority, assigned_to,
                 next_follow_up_at, next_action, lender_partner, cibil_score, monthly_income,
                 created_at, updated_at,
                 telegram_sent_at, telegram_message_id, telegram_attempts,
                 telegram_next_retry_at, telegram_last_error, telegram_failed_permanently
          FROM leads
          WHERE id = $1;
        `,
        [id]
      ),
      pool.query(
        `
          SELECT id, lead_id, note_type, content, is_completed, due_at, created_by, created_at, updated_at
          FROM lead_notes
          WHERE lead_id = $1
          ORDER BY created_at DESC, id DESC
          LIMIT 200;
        `,
        [id]
      )
    ]);

    if (leadRes.rowCount === 0) {
      return res.status(404).json({ error: 'Lead not found.' });
    }

    const openTodos = notesRes.rows.filter((n) => n.note_type === 'todo' && !n.is_completed).length;

    res.json({
      lead: { ...leadRes.rows[0], open_todos: openTodos },
      notes: notesRes.rows
    });
  } catch (error) {
    console.error('Error fetching lead detail:', error);
    res.status(500).json({ error: 'Failed to load lead details.' });
  }
});

// Route: Update lead CRM fields + auto-log changes (Admin protected)
app.patch('/api/leads/:id', requireAdminAuth, async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid lead ID.' });
    }

    const { updates, errors } = validateCrmPatch(req.body || {});
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' ') });
    }

    const keys = Object.keys(updates);
    if (keys.length === 0) {
      return res.status(400).json({ error: 'No fields provided to update.' });
    }

    const existingRes = await pool.query(
      `SELECT id, full_name, purpose, loan_amount, status, priority, assigned_to, next_follow_up_at, lender_partner FROM leads WHERE id = $1;`,
      [id]
    );
    if (existingRes.rowCount === 0) {
      return res.status(404).json({ error: 'Lead not found.' });
    }
    const prev = existingRes.rows[0];

    const setClauses = ['updated_at = CURRENT_TIMESTAMP'];
    const params = [id];
    for (const key of keys) {
      params.push(updates[key]);
      setClauses.push(`${key} = $${params.length}`);
    }

    // Re-arm Telegram follow-up reminder whenever the scheduled date/time changes
    if (Object.prototype.hasOwnProperty.call(updates, 'next_follow_up_at')) {
      const prevTs = prev.next_follow_up_at ? new Date(prev.next_follow_up_at).getTime() : null;
      const nextTs = updates.next_follow_up_at ? new Date(updates.next_follow_up_at).getTime() : null;
      if (prevTs !== nextTs) {
        setClauses.push('follow_up_reminded_for = NULL', 'follow_up_reminded_at = NULL');
      }
    }

    const updatedRes = await pool.query(
      `
        UPDATE leads
        SET ${setClauses.join(', ')}
        WHERE id = $1
        RETURNING id, full_name, email, phone, loan_amount, purpose, address, pincode,
                  employment, promo_code, status, remarks, priority, assigned_to,
                  next_follow_up_at, next_action, lender_partner, cibil_score, monthly_income,
                  created_at, updated_at,
                  telegram_sent_at, telegram_message_id, telegram_attempts,
                  telegram_next_retry_at, telegram_last_error, telegram_failed_permanently;
      `,
      params
    );

    const updated = updatedRes.rows[0];
    const author = sanitizeAuthor(req.body?.updatedBy);
    const changes = [];

    if (updates.purpose && updates.purpose !== String(prev.purpose || '')) {
      const fromLabel = String(prev.purpose || '').toLowerCase() === 'general' ? 'General Enquiry' : prev.purpose;
      const toLabel = String(updates.purpose).toLowerCase() === 'general' ? 'General Enquiry' : updates.purpose;
      changes.push(`Loan type changed from ${fromLabel || 'none'} to ${toLabel}`);
    }
    if (updates.full_name && updates.full_name !== String(prev.full_name || '')) {
      changes.push(`Name updated to ${updates.full_name}`);
    }
    if (
      Object.prototype.hasOwnProperty.call(updates, 'loan_amount') &&
      Number(updates.loan_amount) !== Number(prev.loan_amount)
    ) {
      changes.push(`Loan amount updated to ₹${new Intl.NumberFormat('en-IN').format(Number(updates.loan_amount))}`);
    }
    if (updates.status && updates.status !== String(prev.status || 'pending').toLowerCase()) {
      changes.push(
        `Status changed from ${STATUS_LABELS[prev.status] || prev.status} to ${STATUS_LABELS[updates.status] || updates.status}`
      );
    }
    if (updates.priority && updates.priority !== String(prev.priority || 'medium').toLowerCase()) {
      changes.push(`Priority set to ${updates.priority}`);
    }
    if (
      Object.prototype.hasOwnProperty.call(updates, 'assigned_to') &&
      (updates.assigned_to || '') !== (prev.assigned_to || '')
    ) {
      changes.push(`Assigned to ${updates.assigned_to || 'Unassigned'}`);
    }
    if (
      Object.prototype.hasOwnProperty.call(updates, 'lender_partner') &&
      (updates.lender_partner || '') !== (prev.lender_partner || '')
    ) {
      changes.push(`Lender updated to ${updates.lender_partner || 'none'}`);
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'next_follow_up_at')) {
      const prevTs = prev.next_follow_up_at ? new Date(prev.next_follow_up_at).getTime() : null;
      const nextTs = updates.next_follow_up_at ? new Date(updates.next_follow_up_at).getTime() : null;
      if (prevTs !== nextTs) {
        changes.push(`Next follow-up set to ${formatDateLabelForLog(updates.next_follow_up_at)}`);
      }
    }

    if (changes.length > 0) {
      await pool.query(
        `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'status_change', $2, $3);`,
        [id, changes.join(' · '), author]
      );
    }

    invalidateStatsCache();
    res.json({ success: true, lead: updated });
  } catch (error) {
    console.error('Error updating lead CRM fields:', error);
    res.status(500).json({ error: 'Failed to update lead.' });
  }
});

// Route: Update lead workflow status (Admin protected, kept for compatibility)
app.patch('/api/leads/:id/status', requireAdminAuth, async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const status = String(req.body?.status ?? '').trim().toLowerCase();
    const author = sanitizeAuthor(req.body?.updatedBy);

    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid lead ID.' });
    }
    if (!ALLOWED_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Invalid lead status.' });
    }

    const prevRes = await pool.query(`SELECT status FROM leads WHERE id = $1;`, [id]);
    if (prevRes.rowCount === 0) {
      return res.status(404).json({ error: 'Lead not found.' });
    }
    const prevStatus = String(prevRes.rows[0].status || 'pending').toLowerCase();

    const result = await pool.query(
      `
        UPDATE leads
        SET status = $2, updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
        RETURNING id, status, updated_at;
      `,
      [id, status]
    );

    if (prevStatus !== status) {
      await pool.query(
        `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'status_change', $2, $3);`,
        [id, `Status changed from ${STATUS_LABELS[prevStatus] || prevStatus} to ${STATUS_LABELS[status] || status}`, author]
      );
    }

    invalidateStatsCache();
    res.json({ success: true, lead: result.rows[0] });
  } catch (error) {
    console.error('Error updating lead status:', error);
    res.status(500).json({ error: 'Failed to update lead status.' });
  }
});

// Route: Add note / call log / document / to-do (Admin protected)
app.post('/api/leads/:id/notes', requireAdminAuth, async (req, res) => {
  try {
    const leadId = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(leadId) || leadId <= 0) {
      return res.status(400).json({ error: 'Invalid lead ID.' });
    }

    const noteType = String(req.body?.noteType ?? 'remark').trim().toLowerCase();
    const content = String(req.body?.content ?? '').trim().slice(0, 4000);
    const createdBy = sanitizeAuthor(req.body?.createdBy);
    const syncToRemark = Boolean(req.body?.syncToRemark);
    let dueAt = null;

    if (!ALLOWED_NOTE_TYPES.has(noteType)) {
      return res.status(400).json({ error: 'Invalid note type.' });
    }
    if (!content) {
      return res.status(400).json({ error: 'Note content is required.' });
    }
    if (req.body?.dueAt) {
      const parsed = new Date(req.body.dueAt);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ error: 'Invalid due date.' });
      }
      dueAt = parsed.toISOString();
    }

    const exists = await pool.query(`SELECT id FROM leads WHERE id = $1;`, [leadId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: 'Lead not found.' });
    }

    const inserted = await pool.query(
      `
        INSERT INTO lead_notes (lead_id, note_type, content, due_at, created_by)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, lead_id, note_type, content, is_completed, due_at, created_by, created_at, updated_at;
      `,
      [leadId, noteType, content, dueAt, createdBy]
    );

    if (syncToRemark || noteType === 'remark') {
      await pool.query(
        `UPDATE leads SET remarks = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [leadId, content]
      );
    } else {
      await pool.query(
        `UPDATE leads SET updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [leadId]
      );
    }

    res.status(201).json({ success: true, note: inserted.rows[0] });
  } catch (error) {
    console.error('Error creating lead note:', error);
    res.status(500).json({ error: 'Failed to add note.' });
  }
});

// Route: Edit or toggle completion on a note / to-do (Admin protected)
app.patch('/api/leads/:id/notes/:noteId', requireAdminAuth, async (req, res) => {
  try {
    const leadId = Number.parseInt(req.params.id, 10);
    const noteId = Number.parseInt(req.params.noteId, 10);
    if (!Number.isFinite(leadId) || leadId <= 0 || !Number.isFinite(noteId) || noteId <= 0) {
      return res.status(400).json({ error: 'Invalid ID.' });
    }

    const setClauses = ['updated_at = CURRENT_TIMESTAMP'];
    const params = [leadId, noteId];

    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'isCompleted')) {
      params.push(Boolean(req.body.isCompleted));
      setClauses.push(`is_completed = $${params.length}`);
    }
    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'content')) {
      const content = String(req.body.content ?? '').trim().slice(0, 4000);
      if (!content) {
        return res.status(400).json({ error: 'Content cannot be empty.' });
      }
      params.push(content);
      setClauses.push(`content = $${params.length}`);
    }
    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'dueAt')) {
      if (!req.body.dueAt) {
        setClauses.push('due_at = NULL');
      } else {
        const parsed = new Date(req.body.dueAt);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({ error: 'Invalid due date.' });
        }
        params.push(parsed.toISOString());
        setClauses.push(`due_at = $${params.length}`);
      }
    }

    if (setClauses.length === 1) {
      return res.status(400).json({ error: 'No note changes provided.' });
    }

    const updated = await pool.query(
      `
        UPDATE lead_notes
        SET ${setClauses.join(', ')}
        WHERE lead_id = $1 AND id = $2
        RETURNING id, lead_id, note_type, content, is_completed, due_at, created_by, created_at, updated_at;
      `,
      params
    );

    if (updated.rowCount === 0) {
      return res.status(404).json({ error: 'Note not found.' });
    }

    res.json({ success: true, note: updated.rows[0] });
  } catch (error) {
    console.error('Error updating lead note:', error);
    res.status(500).json({ error: 'Failed to update note.' });
  }
});

// Route: Delete a note / to-do (Admin protected)
app.delete('/api/leads/:id/notes/:noteId', requireAdminAuth, async (req, res) => {
  try {
    const leadId = Number.parseInt(req.params.id, 10);
    const noteId = Number.parseInt(req.params.noteId, 10);
    if (!Number.isFinite(leadId) || leadId <= 0 || !Number.isFinite(noteId) || noteId <= 0) {
      return res.status(400).json({ error: 'Invalid ID.' });
    }

    const deleted = await pool.query(
      `DELETE FROM lead_notes WHERE lead_id = $1 AND id = $2 RETURNING id;`,
      [leadId, noteId]
    );
    if (deleted.rowCount === 0) {
      return res.status(404).json({ error: 'Note not found.' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting lead note:', error);
    res.status(500).json({ error: 'Failed to delete note.' });
  }
});

// Route: Send or resend a lead notification to Telegram (Admin protected)
app.post('/api/leads/:id/resend-telegram', requireAdminAuth, async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid lead ID.' });
    }

    const existing = await pool.query(
      `
        SELECT id, full_name, email, phone, loan_amount, purpose, address, pincode,
               employment, promo_code, status, created_at, telegram_attempts
        FROM leads
        WHERE id = $1;
      `,
      [id]
    );

    if (existing.rowCount === 0) {
      return res.status(404).json({ error: 'Lead not found.' });
    }

    await pool.query(
      `
        UPDATE leads
        SET telegram_failed_permanently = FALSE,
            telegram_next_retry_at = CURRENT_TIMESTAMP
        WHERE id = $1;
      `,
      [id]
    );

    const delivery = await deliverLeadNotification(pool, existing.rows[0]);
    invalidateStatsCache();

    const refreshed = await pool.query(
      `
        SELECT id, full_name, email, phone, loan_amount, purpose, address, pincode,
               employment, promo_code, status, remarks, priority, assigned_to,
               next_follow_up_at, next_action, lender_partner, cibil_score, monthly_income,
               created_at, updated_at,
               telegram_sent_at, telegram_message_id, telegram_attempts,
               telegram_next_retry_at, telegram_last_error, telegram_failed_permanently
        FROM leads
        WHERE id = $1;
      `,
      [id]
    );

    res.status(delivery.ok ? 200 : 502).json({
      success: delivery.ok,
      delivery,
      lead: refreshed.rows[0]
    });
  } catch (error) {
    console.error('Error resending Telegram notification:', error);
    res.status(500).json({ error: 'Failed to resend Telegram notification.' });
  }
});

// Serve static frontend files in production
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// Catch-all route for React Router (must be AFTER API routes)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
});

let keepAliveTimer = null;

async function startServer() {
  const tgConfig = getTelegramConfig();
  const authConfig = getAuthConfig();

  console.log(
    tgConfig.configured
      ? '[Telegram] Notifications configured'
      : `[Telegram] NOT configured (missing: ${tgConfig.missing.join(', ')})`
  );
  console.log(
    authConfig.configured
      ? '[AdminAuth] /leads dashboard auth configured'
      : `[AdminAuth] NOT configured (missing: ${authConfig.missing.join(', ')})`
  );

  await initializeDatabase();
  await seedAdminUser(pool).catch((err) => console.error('[SeedAdmin] Error:', err.message));
  await seedDefaultWhatsAppTemplates(pool).catch((err) => console.error('[WhatsAppSeed] Error:', err.message));
  notificationWorker.start();
  followUpScheduler.start();
  telegramBot.start();

  const server = app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);

    // Keep the server alive by pinging the /health endpoint every 5 minutes
    const KEEP_ALIVE_URL = process.env.KEEP_ALIVE_URL || 'https://lead-genration-1.onrender.com/health';
    keepAliveTimer = setInterval(() => {
      https.get(KEEP_ALIVE_URL, (res) => {
        console.log(`Keep-alive ping sent to ${KEEP_ALIVE_URL}. Status: ${res.statusCode}`);
      }).on('error', (err) => {
        console.error(`Error during keep-alive ping: ${err.message}`);
      });
    }, 5 * 60 * 1000);
    if (typeof keepAliveTimer.unref === 'function') {
      keepAliveTimer.unref();
    }
  });

  const shutdown = () => {
    console.log('Shutting down gracefully...');
    notificationWorker.stop();
    followUpScheduler.stop();
    telegramBot.stop();
    if (keepAliveTimer) clearInterval(keepAliveTimer);
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
