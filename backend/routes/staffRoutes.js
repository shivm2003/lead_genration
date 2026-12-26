const express = require('express');
const multer = require('multer');
const ExcelJS = require('exceljs');
const {
  normalizeMobilePhone,
  isValidEmail,
  hashPassword,
  verifyPassword,
  createSimpleRateLimiter
} = require('../middleware/mobileAuth');
const {
  STAFF_REFRESH_TTL_DAYS,
  staffEvents,
  emitStaffEvent,
  normalizeStaffRole,
  computeEffectiveStaffRole,
  hashToken,
  generateRandomToken,
  signStaffAccessToken,
  sanitizeStaffUser,
  getClientIp,
  requireStaffAuth,
  requireSuperAdmin,
  writeAuditLog,
  createStaffNotification,
  computeActivityState
} = require('../services/staffAuth');
const {
  computeAutoDistribution,
  applyAssignmentsTransactional,
  ALLOWED_ALGORITHMS
} = require('../services/assignmentEngine');
const {
  parseCsvText,
  detectColumnMapping,
  MAX_IMPORT_ROWS,
  MAX_IMPORT_FILE_BYTES
} = require('../services/callingImport');
const { sanitizeCsvCell } = require('../services/leadExport');
const { parsePaginationParams, buildPaginationMeta } = require('../services/leadQueries');

const STAFF_HEADER_ALIASES = {
  fullName: ['name', 'full name', 'customer name', 'applicant', 'applicant name', 'client name'],
  phone: ['mobile', 'mobile number', 'phone', 'phone number', 'contact', 'contact number', 'mob', 'number'],
  alternateMobile: ['alternate mobile', 'alt mobile', 'alt phone', 'secondary phone', 'alternate number'],
  email: ['email', 'email address', 'mail'],
  city: ['city', 'location', 'area', 'address'],
  state: ['state'],
  pincode: ['pincode', 'pin', 'pin code', 'postal code', 'zip'],
  loanType: ['loan type', 'purpose', 'product', 'category'],
  loanAmount: ['loan amount', 'amount', 'desired amount', 'loan amt'],
  employmentType: ['employment', 'employment type', 'occupation'],
  companyName: ['company', 'company name', 'employer', 'organization'],
  existingLoan: ['existing loan', 'current loan'],
  source: ['source', 'lead source', 'channel'],
  remarks: ['remark', 'remarks', 'note', 'notes', 'comment', 'comments']
};

const STAFF_LEAD_STATUSES = new Set([
  'new', 'pending', 'no_answer', 'interested', 'follow_up',
  'not_interested', 'converted', 'lead', 'invalid', 'do_not_contact', 'rejected'
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMPORT_FILE_BYTES },
  fileFilter: (_req, file, cb) => {
    const n = String(file.originalname || '').toLowerCase();
    if (n.endsWith('.xlsx') || n.endsWith('.xls') || n.endsWith('.csv')) cb(null, true);
    else cb(new Error('Only .xlsx, .xls, or .csv files are supported.'));
  }
});

// In-memory staging map for previewed uploads (TTL 15 min) so confirm step uses validated file
const previewCache = new Map();
function savePreviewBuffer(key, value) {
  previewCache.set(key, { ...value, expiresAt: Date.now() + 15 * 60 * 1000 });
  for (const [k, v] of previewCache.entries()) {
    if (v.expiresAt < Date.now()) previewCache.delete(k);
  }
}

function cellToStr(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v.text) return String(v.text).trim();
    if (v.result !== undefined) return String(v.result).trim();
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text || '').join('').trim();
  }
  return String(v).trim();
}

async function parseStaffSpreadsheet(buffer, fileName = '') {
  const lower = String(fileName).toLowerCase();
  if (lower.endsWith('.csv')) {
    return parseCsvText(buffer.toString('utf8'));
  }
  // Reject legacy binary Excel 97-2003 (.xls OLE2 magic bytes) clearly instead of crashing ExcelJS
  if (
    buffer.length >= 4 &&
    buffer[0] === 0xD0 &&
    buffer[1] === 0xCF &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xE0
  ) {
    throw new Error('Legacy binary .xls format is not supported. Please re-save the file as .xlsx or .csv and upload again.');
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheet = wb.worksheets[0];
  if (!sheet) return { headers: [], records: [] };

  const headers = [];
  const colIdx = [];
  sheet.getRow(1).eachCell({ includeEmpty: false }, (cell, colNumber) => {
    headers.push(cellToStr(cell.value) || `Column ${colNumber}`);
    colIdx.push(colNumber);
  });
  const records = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj = {};
    let has = false;
    headers.forEach((h, i) => {
      const val = cellToStr(row.getCell(colIdx[i]).value);
      if (val) has = true;
      obj[h] = val;
    });
    if (has) records.push(obj);
  });
  return { headers, records };
}

function detectStaffMapping(headers = []) {
  const base = detectColumnMapping(headers);
  const norm = headers.map((h) => String(h || '').trim().toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' '));
  const out = { ...base };
  for (const [field, aliases] of Object.entries(STAFF_HEADER_ALIASES)) {
    if (out[field]) continue;
    const exact = norm.findIndex((nh) => aliases.includes(nh));
    if (exact >= 0) { out[field] = headers[exact]; continue; }
    const part = norm.findIndex((nh) => aliases.some((a) => nh && nh.includes(a)));
    if (part >= 0 && !Object.values(out).includes(headers[part])) out[field] = headers[part];
  }
  return out;
}

function sanitizeLeadForStaff(row, isSuperAdmin) {
  return {
    id: row.id,
    batchId: row.batch_id,
    fullName: row.full_name,
    phone: row.phone,
    alternateMobile: row.alternate_mobile || '',
    email: row.email || '',
    city: row.city || '',
    state: row.state || '',
    pincode: row.pincode || '',
    loanType: row.loan_type || 'General',
    loanAmount: row.loan_amount !== null && row.loan_amount !== undefined ? Number(row.loan_amount) : null,
    employmentType: row.employment_type || '',
    companyName: row.company_name || '',
    existingLoan: row.existing_loan || '',
    source: row.source || 'excel',
    status: String(row.status || 'new').toLowerCase(),
    remarks: row.remarks || '',
    doNotContact: Boolean(row.do_not_contact || String(row.status || '').toLowerCase() === 'do_not_contact'),
    nextFollowUpAt: row.next_follow_up_at || null,
    lastWhatsAppAt: row.last_whatsapp_at || null,
    lastWhatsAppTemplateId: row.last_whatsapp_template_id || null,
    lastWhatsAppTemplateName: row.last_whatsapp_template_name || null,
    whatsappSentCount: Number(row.whatsapp_sent_count || 0),
    callCount: Number(row.call_count || 0),
    lastCallOutcome: row.last_call_outcome || null,
    isHearted: Boolean(row.is_hearted),
    heartedAt: row.hearted_at || null,
    heartedBy: row.hearted_by || null,
    customerLeadId: row.customer_lead_id || null,
    isDirectCustomerEnquiry: Boolean(row.is_direct_customer_enquiry),
    callbackRequested: Boolean(row.callback_requested),
    callbackSlot: row.callback_slot || null,
    callbackNote: row.callback_note || null,
    callbackRequestedAt: row.callback_requested_at || null,
    assignedAdminId: row.assigned_admin_id || null,
    assignedAdminName: row.assigned_admin_name || null,
    assignedAt: row.assigned_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(isSuperAdmin ? { customFields: row.custom_fields || {}, convertedLeadId: row.converted_lead_id || null, lastCallAt: row.last_call_at || null } : {})
  };
}

function createStaffRouter(pool) {
  const router = express.Router();
  const auth = requireStaffAuth(pool);
  const loginLimiter = createSimpleRateLimiter({ maxRequests: 25, windowMs: 10 * 60 * 1000 });

  // ═══════════════════ AUTH & SESSIONS ═══════════════════
  router.post('/auth/login', loginLimiter, async (req, res) => {
    try {
      const phone = normalizeMobilePhone(req.body?.phone);
      const password = String(req.body?.password ?? '');
      const deviceId = String(req.body?.deviceId ?? '').slice(0, 120) || null;
      const deviceInfo = String(req.body?.deviceInfo ?? '').slice(0, 255) || null;

      if (phone.length !== 10 || !password) {
        return res.status(400).json({ error: 'Enter your 10-digit mobile number and password.' });
      }

      const uRes = await pool.query(
        `SELECT * FROM loan_solutions_users WHERE phone = $1 LIMIT 1;`,
        [phone]
      );
      if (uRes.rowCount === 0 || !verifyPassword(password, uRes.rows[0].password_hash)) {
        return res.status(401).json({ error: 'Invalid mobile number or password.' });
      }

      const user = uRes.rows[0];
      const fixedStaffRole = normalizeStaffRole(user.role);
      const staffRole = computeEffectiveStaffRole(user.role, user.active_role);
      if (!fixedStaffRole || !staffRole) {
        return res.status(403).json({ error: 'This app is for Loan Solutions Admin & Super Admin staff only.' });
      }
      if (user.is_active === false) {
        return res.status(403).json({ error: 'Your account has been deactivated. Contact Super Admin.' });
      }

      const rawRefresh = generateRandomToken(32);
      const refreshHash = hashToken(rawRefresh);
      const expiresAt = new Date(Date.now() + STAFF_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();

      const sessRes = await pool.query(
        `
          INSERT INTO loan_solutions_admin_sessions
            (admin_id, session_token_hash, refresh_token_hash, device_id, device_info, current_screen, session_status, expires_at)
          VALUES ($1, $2, $3, $4, $5, 'Dashboard', 'active', $6)
          RETURNING id, login_at;
        `,
        [user.id, hashToken(generateRandomToken(16)), refreshHash, deviceId, deviceInfo, expiresAt]
      );
      const sessionId = sessRes.rows[0].id;
      const token = signStaffAccessToken({ userId: user.id, sessionId, staffRole, phone: user.phone, name: user.full_name });

      await pool.query(
        `UPDATE loan_solutions_admin_sessions SET session_token_hash = $2 WHERE id = $1;`,
        [sessionId, hashToken(token)]
      );
      await pool.query(
        `UPDATE loan_solutions_users SET last_login_at = CURRENT_TIMESTAMP, last_active_at = CURRENT_TIMESTAMP, current_screen = 'Dashboard' WHERE id = $1;`,
        [user.id]
      );
      await pool.query(
        `INSERT INTO loan_solutions_admin_activity_logs (admin_id, session_id, event_type, screen_name, metadata) VALUES ($1, $2, 'LOGIN', 'Login', $3);`,
        [user.id, sessionId, JSON.stringify({ deviceInfo })]
      );
      await writeAuditLog(pool, {
        actorId: user.id,
        actorRole: staffRole,
        action: 'STAFF_LOGIN',
        entityType: 'session',
        entityId: String(sessionId),
        ipAddress: getClientIp(req)
      });

      emitStaffEvent('activity', { adminId: user.id, status: 'active', event: 'LOGIN' });
      res.json({
        success: true,
        token,
        refreshToken: rawRefresh,
        sessionId,
        user: sanitizeStaffUser({ ...user, last_login_at: sessRes.rows[0].login_at, last_active_at: new Date().toISOString() })
      });
    } catch (err) {
      console.error('[StaffAuth] Login error:', err.message);
      res.status(500).json({ error: 'Unable to login right now.' });
    }
  });

  router.post('/auth/refresh', async (req, res) => {
    try {
      const refreshToken = String(req.body?.refreshToken ?? '').trim();
      if (!refreshToken) return res.status(400).json({ error: 'Refresh token required.' });

      const rHash = hashToken(refreshToken);
      const sessRes = await pool.query(
        `
          SELECT s.id, s.admin_id, s.session_status, s.expires_at,
                 u.full_name, u.phone, u.email, u.role, u.active_role, u.employee_id, u.is_active, u.joining_date,
                 u.last_login_at, u.last_logout_at, u.last_active_at, u.current_screen
          FROM loan_solutions_admin_sessions s
          JOIN loan_solutions_users u ON u.id = s.admin_id
          WHERE s.refresh_token_hash = $1
          LIMIT 1;
        `,
        [rHash]
      );
      if (sessRes.rowCount === 0) return res.status(401).json({ error: 'Invalid refresh token.' });
      const row = sessRes.rows[0];
      if (row.is_active === false) return res.status(403).json({ error: 'Account deactivated.' });
      if (row.session_status !== 'active' || new Date(row.expires_at).getTime() <= Date.now()) {
        return res.status(401).json({ error: 'Session expired. Please login again.' });
      }
      const staffRole = computeEffectiveStaffRole(row.role, row.active_role);
      const token = signStaffAccessToken({ userId: row.admin_id, sessionId: row.id, staffRole, phone: row.phone, name: row.full_name });
      await pool.query(
        `UPDATE loan_solutions_admin_sessions SET session_token_hash = $2, last_active_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [row.id, hashToken(token)]
      );
      res.json({ success: true, token, user: sanitizeStaffUser({ ...row, id: row.admin_id }) });
    } catch (err) {
      console.error('[StaffAuth] Refresh error:', err.message);
      res.status(500).json({ error: 'Unable to refresh session.' });
    }
  });

  router.post('/auth/logout', auth, async (req, res) => {
    try {
      await pool.query(
        `UPDATE loan_solutions_admin_sessions SET session_status = 'logged_out', logout_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [req.staff.sessionId]
      );
      await pool.query(
        `UPDATE loan_solutions_users SET last_logout_at = CURRENT_TIMESTAMP, current_screen = NULL WHERE id = $1;`,
        [req.staff.userId]
      );
      await pool.query(
        `INSERT INTO loan_solutions_admin_activity_logs (admin_id, session_id, event_type, screen_name) VALUES ($1, $2, 'LOGOUT', 'Logout');`,
        [req.staff.userId, req.staff.sessionId]
      );
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'STAFF_LOGOUT',
        entityType: 'session',
        entityId: String(req.staff.sessionId),
        ipAddress: getClientIp(req)
      });
      emitStaffEvent('activity', { adminId: req.staff.userId, status: 'offline', event: 'LOGOUT' });
      res.json({ success: true });
    } catch (err) {
      console.error('[StaffAuth] Logout error:', err.message);
      res.status(500).json({ error: 'Logout failed.' });
    }
  });

  router.get('/auth/me', auth, async (req, res) => {
    const r = await pool.query(`SELECT * FROM loan_solutions_users WHERE id = $1 LIMIT 1;`, [req.staff.userId]);
    if (r.rowCount === 0) return res.status(404).json({ error: 'User not found.' });
    res.json({ user: sanitizeStaffUser(r.rows[0]), sessionId: req.staff.sessionId });
  });

  router.patch('/auth/profile', auth, async (req, res) => {
    try {
      // Strictly disallow self-role or self-status edits!
      const setClauses = ['updated_at = CURRENT_TIMESTAMP'];
      const params = [req.staff.userId];
      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'fullName')) {
        const name = String(req.body.fullName || '').trim().slice(0, 255);
        if (!name) return res.status(400).json({ error: 'Name cannot be empty.' });
        params.push(name);
        setClauses.push(`full_name = $${params.length}`);
      }
      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'email')) {
        const email = String(req.body.email || '').trim().toLowerCase();
        if (!isValidEmail(email)) return res.status(400).json({ error: 'Invalid email address.' });
        params.push(email);
        setClauses.push(`email = $${params.length}`);
      }
      const upd = await pool.query(
        `UPDATE loan_solutions_users SET ${setClauses.join(', ')} WHERE id = $1 RETURNING *;`,
        params
      );
      res.json({ success: true, user: sanitizeStaffUser(upd.rows[0]) });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Email is already in use.' });
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // Self-switch variable active_role ONLY for accounts whose FIXED role is SUPER_ADMIN
  router.post('/auth/switch-role', auth, async (req, res) => {
    try {
      if (req.staff.fixedStaffRole !== 'SUPER_ADMIN') {
        return res.status(403).json({ error: 'Only fixed Super Admin accounts can switch role view.' });
      }
      const rawTarget = String(req.body?.targetRole ?? req.body?.staffRole ?? '').trim().toUpperCase();
      const targetStaffRole =
        rawTarget === 'SUPER_ADMIN' ? 'SUPER_ADMIN' :
        rawTarget === 'ADMIN' || rawTarget === 'STAFF_ADMIN' ? 'ADMIN' :
        null;
      if (!targetStaffRole) {
        return res.status(400).json({ error: 'targetRole must be SUPER_ADMIN or ADMIN.' });
      }

      const nextActiveDbRole = targetStaffRole === 'SUPER_ADMIN' ? 'super_admin' : 'staff_admin';
      // Update ONLY the variable `active_role` column; fixed `role` is UNCHANGEABLE
      const upd = await pool.query(
        `UPDATE loan_solutions_users SET active_role = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *;`,
        [req.staff.userId, nextActiveDbRole]
      );
      await pool.query(
        `UPDATE loan_solutions_admin_sessions SET session_status = 'revoked', logout_at = CURRENT_TIMESTAMP WHERE admin_id = $1 AND session_status = 'active';`,
        [req.staff.userId]
      );
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'ROLE_VIEW_SWITCHED',
        entityType: 'user',
        entityId: String(req.staff.userId),
        oldValues: { activeRole: req.staff.activeRole, effectiveRole: req.staff.staffRole },
        newValues: { activeRole: nextActiveDbRole, effectiveRole: targetStaffRole, fixedRoleUnchanged: true },
        ipAddress: getClientIp(req)
      });
      emitStaffEvent('activity', { adminId: req.staff.userId, status: 'offline', event: 'ROLE_VIEW_SWITCHED' });

      res.json({
        success: true,
        requireRelogin: true,
        message: `Switched view to ${targetStaffRole}. Please login again to load updated screens.`,
        user: sanitizeStaffUser(upd.rows[0])
      });
    } catch (err) {
      console.error('[StaffAuth] Switch role error:', err.message);
      res.status(500).json({ error: 'Failed to switch role view.' });
    }
  });

  router.post('/auth/change-password', auth, async (req, res) => {
    try {
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');
      if (newPassword.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters.' });

      const r = await pool.query(`SELECT password_hash FROM loan_solutions_users WHERE id = $1 LIMIT 1;`, [req.staff.userId]);
      if (r.rowCount === 0 || !verifyPassword(currentPassword, r.rows[0].password_hash)) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
      await pool.query(
        `UPDATE loan_solutions_users SET password_hash = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [req.staff.userId, hashPassword(newPassword)]
      );
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'PASSWORD_CHANGED',
        entityType: 'user',
        entityId: String(req.staff.userId),
        ipAddress: getClientIp(req)
      });
      res.json({ success: true, message: 'Password updated successfully.' });
    } catch (err) {
      res.status(500).json({ error: 'Unable to change password.' });
    }
  });

  // ═══════════════════ ADMIN MANAGEMENT (SUPER ADMIN ONLY) ═══════════════════
  router.get('/admins', auth, requireSuperAdmin, async (req, res) => {
    try {
      const search = String(req.query.search || '').trim();
      const params = [];
      let where = `WHERE u.role IN ('staff_admin', 'super_admin', 'admin')`;
      if (search) {
        params.push(`%${search}%`);
        where += ` AND (u.full_name ILIKE $1 OR u.phone ILIKE $1 OR u.email ILIKE $1 OR COALESCE(u.employee_id,'') ILIKE $1)`;
      }
      const r = await pool.query(
        `
          SELECT u.*,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND c.is_archived = FALSE) AS assigned_leads,
            (SELECT COUNT(*)::int FROM loan_solutions_lead_followups f WHERE f.admin_id = u.id AND f.followup_status = 'completed') AS completed_followups,
            (SELECT COUNT(*)::int FROM loan_solutions_call_events ce WHERE ce.admin_id = u.id AND (ce.call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS calls_today
          FROM loan_solutions_users u
          ${where}
          ORDER BY CASE WHEN u.role IN ('super_admin','admin') THEN 0 ELSE 1 END, u.full_name ASC;
        `,
        params
      );
      res.json({
        admins: r.rows.map((row) => ({
          ...sanitizeStaffUser(row),
          assignedLeads: row.assigned_leads ?? 0,
          completedFollowups: row.completed_followups ?? 0,
          callsToday: row.calls_today ?? 0
        }))
      });
    } catch (err) {
      console.error('[StaffAdmins] List error:', err.message);
      res.status(500).json({ error: 'Failed to load admins.' });
    }
  });

  router.post('/admins', auth, requireSuperAdmin, async (req, res) => {
    try {
      const fullName = String(req.body?.fullName || '').trim().slice(0, 255);
      const phone = normalizeMobilePhone(req.body?.phone);
      const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 255);
      const password = String(req.body?.password || '');
      const employeeId = String(req.body?.employeeId || '').trim().slice(0, 40) || null;
      const joiningDate = String(req.body?.joiningDate || '').trim() || null;

      if (!fullName) return res.status(400).json({ error: 'Full name is required.' });
      if (phone.length !== 10) return res.status(400).json({ error: 'Valid 10-digit mobile number is required.' });
      if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required.' });
      if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });

      const finalEmpId = employeeId || `EMP-${String(Date.now()).slice(-5)}`;
      const ins = await pool.query(
        `
          INSERT INTO loan_solutions_users
            (full_name, phone, email, password_hash, role, active_role, employee_id, joining_date, is_verified, is_active, created_by_user_id)
          VALUES ($1, $2, $3, $4, 'staff_admin', 'staff_admin', $5, COALESCE($6::date, CURRENT_DATE), TRUE, TRUE, $7)
          RETURNING *;
        `,
        [fullName, phone, email, hashPassword(password), finalEmpId, joiningDate, req.staff.userId]
      );
      const admin = ins.rows[0];
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'ADMIN_CREATED',
        entityType: 'user',
        entityId: String(admin.id),
        newValues: { fullName, phone, email, employeeId: finalEmpId, role: 'ADMIN' },
        ipAddress: getClientIp(req)
      });
      res.status(201).json({ success: true, admin: sanitizeStaffUser(admin) });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Phone, email, or Employee ID already exists.' });
      console.error('[StaffAdmins] Create error:', err.message);
      res.status(500).json({ error: 'Failed to create admin.' });
    }
  });

  router.get('/admins/:id', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid admin ID.' });
    const r = await pool.query(
      `
        SELECT u.*,
          (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND c.is_archived = FALSE) AS assigned_leads,
          (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND LOWER(c.status) IN ('converted','lead')) AS converted_leads,
          (SELECT COUNT(*)::int FROM loan_solutions_call_events ce WHERE ce.admin_id = u.id) AS total_calls
        FROM loan_solutions_users u
        WHERE u.id = $1 AND u.role IN ('staff_admin','super_admin','admin') LIMIT 1;
      `,
      [id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: 'Admin not found.' });
    const row = r.rows[0];
    res.json({
      admin: {
        ...sanitizeStaffUser(row),
        assignedLeads: row.assigned_leads ?? 0,
        convertedLeads: row.converted_leads ?? 0,
        totalCalls: row.total_calls ?? 0
      }
    });
  });

  router.put('/admins/:id', auth, requireSuperAdmin, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid admin ID.' });
      const prevRes = await pool.query(`SELECT * FROM loan_solutions_users WHERE id = $1 LIMIT 1;`, [id]);
      if (prevRes.rowCount === 0) return res.status(404).json({ error: 'Admin not found.' });

      const fullName = String(req.body?.fullName ?? prevRes.rows[0].full_name).trim().slice(0, 255);
      const email = String(req.body?.email ?? prevRes.rows[0].email).trim().toLowerCase();
      const phone = normalizeMobilePhone(req.body?.phone ?? prevRes.rows[0].phone);
      const employeeId = req.body?.employeeId !== undefined ? String(req.body.employeeId || '').trim().slice(0, 40) || null : prevRes.rows[0].employee_id;

      if (!fullName || phone.length !== 10 || !isValidEmail(email)) {
        return res.status(400).json({ error: 'Valid name, phone, and email are required.' });
      }
      const upd = await pool.query(
        `
          UPDATE loan_solutions_users
          SET full_name = $2, phone = $3, email = $4, employee_id = $5, updated_at = CURRENT_TIMESTAMP
          WHERE id = $1 RETURNING *;
        `,
        [id, fullName, phone, email, employeeId]
      );
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'ADMIN_UPDATED',
        entityType: 'user',
        entityId: String(id),
        oldValues: { fullName: prevRes.rows[0].full_name, phone: prevRes.rows[0].phone, email: prevRes.rows[0].email },
        newValues: { fullName, phone, email, employeeId },
        ipAddress: getClientIp(req)
      });
      res.json({ success: true, admin: sanitizeStaffUser(upd.rows[0]) });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Phone, email, or Employee ID already in use.' });
      res.status(500).json({ error: 'Failed to update admin.' });
    }
  });

  router.patch('/admins/:id/status', auth, requireSuperAdmin, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id) || typeof req.body?.isActive !== 'boolean') {
        return res.status(400).json({ error: 'Valid admin ID and isActive boolean required.' });
      }
      if (!req.body.isActive && id === req.staff.userId) {
        return res.status(400).json({ error: 'Cannot deactivate your own Super Admin account.' });
      }
      const upd = await pool.query(
        `UPDATE loan_solutions_users SET is_active = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *;`,
        [id, req.body.isActive]
      );
      if (upd.rowCount === 0) return res.status(404).json({ error: 'Admin not found.' });

      if (!req.body.isActive) {
        await pool.query(
          `UPDATE loan_solutions_admin_sessions SET session_status = 'revoked', logout_at = CURRENT_TIMESTAMP WHERE admin_id = $1 AND session_status = 'active';`,
          [id]
        );
        emitStaffEvent('activity', { adminId: id, status: 'offline', event: 'DEACTIVATED' });
      }
      await createStaffNotification(pool, {
        userId: id,
        title: req.body.isActive ? 'Account Activated' : 'Account Deactivated',
        body: req.body.isActive ? 'Your staff account is active again.' : 'Your staff account was deactivated by Super Admin.',
        type: 'account'
      });
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: req.body.isActive ? 'ADMIN_ACTIVATED' : 'ADMIN_DEACTIVATED',
        entityType: 'user',
        entityId: String(id),
        ipAddress: getClientIp(req)
      });
      res.json({ success: true, admin: sanitizeStaffUser(upd.rows[0]) });
    } catch (err) {
      res.status(500).json({ error: 'Failed to change admin status.' });
    }
  });

  // Switch variable `active_role` ONLY (fixed `role` column is UNCHANGEABLE)
  router.patch('/admins/:id/role', auth, requireSuperAdmin, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      const rawRole = String(req.body?.staffRole ?? req.body?.role ?? '').trim().toUpperCase();
      const nextStaffRole =
        rawRole === 'SUPER_ADMIN' ? 'SUPER_ADMIN' :
        rawRole === 'ADMIN' || rawRole === 'STAFF_ADMIN' ? 'ADMIN' :
        null;

      if (!Number.isFinite(id) || !nextStaffRole) {
        return res.status(400).json({ error: 'Valid admin ID and staffRole (SUPER_ADMIN or ADMIN) required.' });
      }

      const prevRes = await pool.query(
        `SELECT * FROM loan_solutions_users WHERE id = $1 AND role IN ('staff_admin', 'super_admin', 'admin') LIMIT 1;`,
        [id]
      );
      if (prevRes.rowCount === 0) return res.status(404).json({ error: 'Staff user not found.' });
      const prev = prevRes.rows[0];
      const fixedStaffRole = normalizeStaffRole(prev.role);
      const prevEffectiveRole = computeEffectiveStaffRole(prev.role, prev.active_role);

      // Fixed ADMIN accounts can NEVER be escalated to SUPER_ADMIN
      if (fixedStaffRole !== 'SUPER_ADMIN') {
        return res.status(403).json({
          error: 'Fixed role is ADMIN and cannot be changed. Only fixed Super Admin accounts can switch between Super Admin and Admin view.'
        });
      }

      if (prevEffectiveRole === nextStaffRole) {
        return res.json({ success: true, requireRelogin: false, admin: sanitizeStaffUser(prev) });
      }

      const nextActiveDbRole = nextStaffRole === 'SUPER_ADMIN' ? 'super_admin' : 'staff_admin';
      // Update ONLY variable `active_role`; fixed `role` stays 'super_admin' permanently!
      const upd = await pool.query(
        `UPDATE loan_solutions_users SET active_role = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *;`,
        [id, nextActiveDbRole]
      );

      // Force re-login so the user's app loads the new role's navigation & screens
      await pool.query(
        `UPDATE loan_solutions_admin_sessions SET session_status = 'revoked', logout_at = CURRENT_TIMESTAMP WHERE admin_id = $1 AND session_status = 'active';`,
        [id]
      );
      await createStaffNotification(pool, {
        userId: id,
        title: `View Switched to ${nextStaffRole === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'}`,
        body: 'Your active role view was updated. Please login again to load your updated screens.',
        type: 'role_change'
      });
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'ACTIVE_ROLE_SWITCHED',
        entityType: 'user',
        entityId: String(id),
        oldValues: { fixedRole: prev.role, activeRole: prev.active_role, effectiveRole: prevEffectiveRole },
        newValues: { fixedRole: prev.role, activeRole: nextActiveDbRole, effectiveRole: nextStaffRole },
        ipAddress: getClientIp(req)
      });
      emitStaffEvent('activity', { adminId: id, status: 'offline', event: 'ACTIVE_ROLE_SWITCHED' });

      res.json({
        success: true,
        requireRelogin: true,
        message: 'Active role view updated. User must login again to load the new screens.',
        admin: sanitizeStaffUser(upd.rows[0])
      });
    } catch (err) {
      console.error('[StaffAdmins] Role change error:', err.message);
      res.status(500).json({ error: 'Failed to update active role view.' });
    }
  });

  router.post('/admins/:id/reset-password', auth, requireSuperAdmin, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      const newPassword = String(req.body?.newPassword || '');
      if (!Number.isFinite(id) || newPassword.length < 8) {
        return res.status(400).json({ error: 'Valid admin ID and 8+ character password required.' });
      }
      const r = await pool.query(
        `UPDATE loan_solutions_users SET password_hash = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id;`,
        [id, hashPassword(newPassword)]
      );
      if (r.rowCount === 0) return res.status(404).json({ error: 'Admin not found.' });
      await pool.query(
        `UPDATE loan_solutions_admin_sessions SET session_status = 'revoked' WHERE admin_id = $1 AND session_status = 'active';`,
        [id]
      );
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'ADMIN_PASSWORD_RESET',
        entityType: 'user',
        entityId: String(id),
        ipAddress: getClientIp(req)
      });
      res.json({ success: true, message: 'Password reset and active sessions revoked.' });
    } catch (err) {
      res.status(500).json({ error: 'Password reset failed.' });
    }
  });

  // ═══════════════════ ACTIVITY MONITORING & SSE ═══════════════════
  router.post('/activity/heartbeat', auth, async (req, res) => {
    try {
      const screenName = String(req.body?.screenName || 'Dashboard').trim().slice(0, 120);
      await pool.query(
        `
          UPDATE loan_solutions_admin_sessions
          SET last_heartbeat_at = CURRENT_TIMESTAMP, last_active_at = CURRENT_TIMESTAMP, current_screen = $2
          WHERE id = $1;
        `,
        [req.staff.sessionId, screenName]
      );
      await pool.query(
        `UPDATE loan_solutions_users SET last_active_at = CURRENT_TIMESTAMP, current_screen = $2 WHERE id = $1;`,
        [req.staff.userId, screenName]
      );
      emitStaffEvent('heartbeat', { adminId: req.staff.userId, screenName, status: 'active' });
      res.json({ ok: true, serverTime: new Date().toISOString() });
    } catch (err) {
      res.status(500).json({ error: 'Heartbeat failed.' });
    }
  });

  router.post('/activity/event', auth, async (req, res) => {
    try {
      const eventType = String(req.body?.eventType || 'SCREEN_VIEW').toUpperCase().slice(0, 40);
      const screenName = String(req.body?.screenName || '').trim().slice(0, 120) || null;
      const metadata = req.body?.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {};
      await pool.query(
        `INSERT INTO loan_solutions_admin_activity_logs (admin_id, session_id, event_type, screen_name, metadata) VALUES ($1, $2, $3, $4, $5);`,
        [req.staff.userId, req.staff.sessionId, eventType, screenName, JSON.stringify(metadata)]
      );
      if (eventType === 'SCREEN_VIEW' || eventType === 'APP_FOREGROUND') {
        await pool.query(
          `UPDATE loan_solutions_admin_sessions SET last_active_at = CURRENT_TIMESTAMP, last_heartbeat_at = CURRENT_TIMESTAMP, current_screen = COALESCE($2, current_screen) WHERE id = $1;`,
          [req.staff.sessionId, screenName]
        );
        await pool.query(
          `UPDATE loan_solutions_users SET last_active_at = CURRENT_TIMESTAMP, current_screen = COALESCE($2, current_screen) WHERE id = $1;`,
          [req.staff.userId, screenName]
        );
      }
      emitStaffEvent('activity', { adminId: req.staff.userId, eventType, screenName });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to log activity event.' });
    }
  });

  router.get('/superadmin/activity', auth, requireSuperAdmin, async (_req, res) => {
    try {
      const cfgRes = await pool.query(`SELECT heartbeat_interval_sec, inactive_threshold_sec, daily_call_target FROM loan_solutions_assignment_settings WHERE id = 1;`);
      const thresholdSec = cfgRes.rows[0]?.inactive_threshold_sec || 90;
      const dailyCallTarget = cfgRes.rows[0]?.daily_call_target || 50;

      const r = await pool.query(`
        SELECT u.id, u.full_name, u.employee_id, u.phone, u.role, u.is_active,
               u.last_login_at, u.last_logout_at, u.last_active_at, u.current_screen,
               s.id AS session_id, s.login_at AS session_login_at, s.last_heartbeat_at,
               s.session_status, s.current_screen AS session_screen,
               EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - s.last_heartbeat_at)) AS heartbeat_age_sec,
               (SELECT COUNT(*)::int FROM loan_solutions_call_events ce WHERE ce.admin_id = u.id AND (ce.call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS calls_today,
               (SELECT COUNT(*)::int FROM loan_solutions_whatsapp_logs w WHERE w.admin_id = u.id AND (w.launched_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS wa_shares_today,
               (SELECT COUNT(*)::int FROM loan_solutions_lead_status_history h WHERE h.changed_by = u.id AND (h.changed_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS updates_today,
               (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND c.is_archived = FALSE) AS assigned_leads,
               (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND c.is_archived = FALSE AND c.do_not_contact = FALSE AND LOWER(c.status) NOT IN ('converted','lead','not_interested','invalid','do_not_contact')) AS queue_remaining
        FROM loan_solutions_users u
        LEFT JOIN LATERAL (
          SELECT * FROM loan_solutions_admin_sessions s2
          WHERE s2.admin_id = u.id
          ORDER BY s2.login_at DESC, s2.id DESC
          LIMIT 1
        ) s ON TRUE
        WHERE u.role IN ('staff_admin', 'super_admin', 'admin')
        ORDER BY u.role = 'staff_admin' DESC, u.last_active_at DESC NULLS LAST;
      `);

      const list = r.rows.map((row) => ({
        id: row.id,
        fullName: row.full_name,
        employeeId: row.employee_id || null,
        phone: row.phone,
        staffRole: normalizeStaffRole(row.role),
        isActiveAccount: row.is_active !== false,
        status: row.is_active === false ? 'offline' : computeActivityState(row.last_heartbeat_at, row.session_status, thresholdSec, row.heartbeat_age_sec),
        sessionId: row.session_id || null,
        sessionStatus: row.session_status || 'none',
        sessionStart: row.session_login_at || null,
        lastHeartbeatAt: row.last_heartbeat_at || null,
        lastActiveAt: row.last_active_at || null,
        lastLoginAt: row.last_login_at || null,
        lastLogoutAt: row.last_logout_at || null,
        currentScreen: row.session_screen || row.current_screen || null,
        callsToday: row.calls_today ?? 0,
        waSharesToday: row.wa_shares_today ?? 0,
        leadsUpdatedToday: row.updates_today ?? 0,
        assignedLeads: row.assigned_leads ?? 0,
        queueRemaining: row.queue_remaining ?? 0
      }));

      res.json({ inactiveThresholdSec: thresholdSec, dailyCallTarget, admins: list, serverTime: new Date().toISOString() });
    } catch (err) {
      console.error('[Monitor] Error:', err.message);
      res.status(500).json({ error: 'Failed to load activity monitor.' });
    }
  });

  router.get('/superadmin/activity/:adminId', auth, requireSuperAdmin, async (req, res) => {
    const adminId = Number.parseInt(req.params.adminId, 10);
    if (!Number.isFinite(adminId)) return res.status(400).json({ error: 'Invalid admin ID.' });
    const logs = await pool.query(
      `SELECT id, session_id, event_type, screen_name, metadata, event_timestamp FROM loan_solutions_admin_activity_logs WHERE admin_id = $1 ORDER BY event_timestamp DESC LIMIT 100;`,
      [adminId]
    );
    res.json({ logs: logs.rows });
  });

  router.get('/superadmin/sessions', auth, requireSuperAdmin, async (_req, res) => {
    const r = await pool.query(`
      SELECT s.id, s.admin_id, u.full_name, u.employee_id, s.device_info, s.login_at, s.logout_at,
             s.last_heartbeat_at, s.last_active_at, s.current_screen, s.session_status, s.expires_at
      FROM loan_solutions_admin_sessions s
      JOIN loan_solutions_users u ON u.id = s.admin_id
      ORDER BY s.login_at DESC LIMIT 100;
    `);
    res.json({ sessions: r.rows });
  });

  router.post('/superadmin/sessions/:id/revoke', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid session ID.' });
    const r = await pool.query(
      `UPDATE loan_solutions_admin_sessions SET session_status = 'revoked', logout_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id, admin_id;`,
      [id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: 'Session not found.' });
    await writeAuditLog(pool, {
      actorId: req.staff.userId,
      actorRole: req.staff.staffRole,
      action: 'SESSION_REVOKED',
      entityType: 'session',
      entityId: String(id),
      ipAddress: getClientIp(req)
    });
    emitStaffEvent('activity', { adminId: r.rows[0].admin_id, status: 'offline', event: 'SESSION_REVOKED' });
    res.json({ success: true });
  });

  // SSE stream for real-time Super Admin dashboard updates
  router.get('/superadmin/stream', auth, requireSuperAdmin, (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive'
    });
    res.write(`data: ${JSON.stringify({ type: 'connected', ts: new Date().toISOString() })}\n\n`);
    const onEvent = (evt) => res.write(`data: ${JSON.stringify(evt)}\n\n`);
    staffEvents.on('event', onEvent);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => {
      clearInterval(ping);
      staffEvents.off('event', onEvent);
    });
  });

  // In-app notifications
  router.get('/notifications', auth, async (req, res) => {
    const r = await pool.query(
      `SELECT id, title, body, type, entity_id, is_read, created_at FROM loan_solutions_staff_notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50;`,
      [req.staff.userId]
    );
    const unread = r.rows.filter((x) => !x.is_read).length;
    res.json({ notifications: r.rows, unreadCount: unread });
  });

  router.patch('/notifications/read', auth, async (req, res) => {
    await pool.query(`UPDATE loan_solutions_staff_notifications SET is_read = TRUE WHERE user_id = $1;`, [req.staff.userId]);
    res.json({ success: true });
  });

  router.patch('/notifications/:id/read', auth, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid notification ID.' });
    await pool.query(`UPDATE loan_solutions_staff_notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2;`, [id, req.staff.userId]);
    res.json({ success: true });
  });

  // ═══════════════════ EXCEL / CSV IMPORT (SUPER ADMIN ONLY) ═══════════════════
  router.post('/leads/import/preview', auth, requireSuperAdmin, (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  }, async (req, res) => {
    if (!req.file?.buffer) return res.status(400).json({ error: 'Please select an .xlsx, .xls, or .csv file.' });
    try {
      const { headers, records } = await parseStaffSpreadsheet(req.file.buffer, req.file.originalname);
      if (headers.length === 0 || records.length === 0) return res.status(400).json({ error: 'Uploaded file contains no data rows.' });
      if (records.length > MAX_IMPORT_ROWS) return res.status(400).json({ error: `Max ${MAX_IMPORT_ROWS} rows per upload.` });

      const mapping = detectStaffMapping(headers);
      const previewId = generateRandomToken(12);
      savePreviewBuffer(previewId, { fileName: req.file.originalname, headers, records, uploadedBy: req.staff.userId });

      // Quick duplicate & validity preview
      const existingRes = await pool.query(`SELECT DISTINCT phone FROM loan_solutions_calling_data WHERE is_archived = FALSE;`);
      const existingPhones = new Set(existingRes.rows.map((r) => r.phone));
      const seen = new Set();
      let validCount = 0; let invalidCount = 0; let duplicateCount = 0;
      for (const rec of records) {
        const phone = mapping.phone ? normalizeMobilePhone(rec[mapping.phone]) : '';
        if (phone.length !== 10) { invalidCount += 1; continue; }
        if (existingPhones.has(phone) || seen.has(phone)) duplicateCount += 1;
        else validCount += 1;
        seen.add(phone);
      }

      res.json({
        previewId,
        fileName: req.file.originalname,
        headers,
        detectedMapping: mapping,
        totalRows: records.length,
        validRows: validCount,
        invalidRows: invalidCount,
        duplicateRows: duplicateCount,
        sampleRows: records.slice(0, 8)
      });
    } catch (err) {
      console.error('[StaffImport] Preview error:', err.message);
      res.status(500).json({ error: err.message || 'Unable to read spreadsheet.' });
    }
  });

  router.post('/leads/import/confirm', auth, requireSuperAdmin, async (req, res) => {
    try {
      const previewId = String(req.body?.previewId || '').trim();
      const duplicateStrategy = ['skip', 'update', 'create'].includes(req.body?.duplicateStrategy) ? req.body.duplicateStrategy : 'skip';
      const staged = previewCache.get(previewId);
      if (!staged) return res.status(400).json({ error: 'Preview expired. Please re-upload the file.' });
      if (staged.uploadedBy !== req.staff.userId) return res.status(403).json({ error: 'Not authorized for this upload.' });

      const mapping = req.body?.mapping && typeof req.body.mapping === 'object' ? req.body.mapping : detectStaffMapping(staged.headers);
      if (!mapping.phone) return res.status(400).json({ error: 'Mobile Number column mapping is required.' });

      previewCache.delete(previewId);
      const isLarge = staged.records.length > 500;

      const batchRes = await pool.query(
        `
          INSERT INTO loan_solutions_calling_batches
            (file_name, total_rows, import_status, uploaded_by, uploaded_by_id)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING *;
        `,
        [staged.fileName.slice(0, 255), staged.records.length, isLarge ? 'processing' : 'processing', req.staff.name, req.staff.userId]
      );
      const batchId = batchRes.rows[0].id;

      const runImportJob = async () => {
        const client = await pool.connect();
        let validRows = 0; let invalidRows = 0; let duplicateRows = 0; let importedRows = 0; let failedRows = 0;
        const errors = [];
        try {
          await client.query('BEGIN');
          const exRes = await client.query(`SELECT id, phone FROM loan_solutions_calling_data WHERE is_archived = FALSE;`);
          const phoneToId = new Map(exRes.rows.map((r) => [r.phone, r.id]));
          const seenInFile = new Set();

          for (let i = 0; i < staged.records.length; i += 1) {
            const rec = staged.records[i];
            const rowNumber = i + 2;
            const rawPhone = rec[mapping.phone] ?? '';
            const phone = normalizeMobilePhone(rawPhone);
            if (phone.length !== 10) {
              invalidRows += 1;
              failedRows += 1;
              errors.push([batchId, rowNumber, mapping.phone, 'Invalid 10-digit mobile number', String(rawPhone)]);
              continue;
            }
            validRows += 1;

            const existingId = phoneToId.get(phone);
            const isDup = Boolean(existingId) || seenInFile.has(phone);
            const val = (key) => (mapping[key] ? String(rec[mapping[key]] || '').trim() : '');
            const fullName = val('fullName').slice(0, 255) || 'Unknown';
            const altPhone = val('alternateMobile') ? normalizeMobilePhone(val('alternateMobile')) || null : null;
            const email = val('email').slice(0, 255) || null;
            const city = val('city').slice(0, 150) || null;
            const state = val('state').slice(0, 120) || null;
            const pincode = val('pincode').slice(0, 20) || null;
            const loanType = val('loanType').slice(0, 100) || 'General';
            const rawAmt = val('loanAmount');
            const cleanAmt = rawAmt.replace(/[^0-9.]/g, '');
            const loanAmount = !rawAmt.startsWith('-') && cleanAmt && Number.isFinite(Number(cleanAmt)) && Number(cleanAmt) > 0 ? Number(cleanAmt) : null;
            const employmentType = val('employmentType').slice(0, 80) || null;
            const companyName = val('companyName').slice(0, 150) || null;
            const existingLoan = val('existingLoan').slice(0, 150) || null;
            const source = val('source').slice(0, 100) || 'excel';
            const remarks = val('remarks').slice(0, 2000);

            if (isDup) {
              duplicateRows += 1;
              if (duplicateStrategy === 'skip') continue;
              if (duplicateStrategy === 'update' && existingId) {
                await client.query(
                  `
                    UPDATE loan_solutions_calling_data
                    SET full_name = COALESCE(NULLIF($2,'Unknown'), full_name),
                        loan_type = COALESCE(NULLIF($3,'General'), loan_type),
                        loan_amount = COALESCE($4, loan_amount),
                        city = COALESCE($5, city),
                        state = COALESCE($6, state),
                        remarks = CASE WHEN $7 <> '' THEN $7 ELSE remarks END,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = $1;
                  `,
                  [existingId, fullName, loanType, loanAmount, city, state, remarks]
                );
                importedRows += 1;
                continue;
              }
            }

            const ins = await client.query(
              `
                INSERT INTO loan_solutions_calling_data
                  (batch_id, full_name, phone, alternate_mobile, email, city, state, pincode,
                   loan_type, loan_amount, employment_type, company_name, existing_loan,
                   source, remarks, status, created_by)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'new',$16)
                RETURNING id;
              `,
              [batchId, fullName, phone, altPhone, email, city, state, pincode, loanType, loanAmount, employmentType, companyName, existingLoan, source, remarks, req.staff.name]
            );
            phoneToId.set(phone, ins.rows[0].id);
            seenInFile.add(phone);
            importedRows += 1;
          }

          if (errors.length > 0) {
            const chunk = errors.slice(0, 500);
            const ph = []; const prm = [];
            chunk.forEach((e, idx) => {
              const b = idx * 5;
              ph.push(`($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5})`);
              prm.push(...e);
            });
            await client.query(
              `INSERT INTO loan_solutions_lead_import_errors (batch_id, row_number, column_name, error_message, original_value) VALUES ${ph.join(',')};`,
              prm
            );
          }

          const skippedRows = Math.max(0, duplicateStrategy === 'skip' ? duplicateRows + invalidRows : invalidRows);
          await client.query(
            `
              UPDATE loan_solutions_calling_batches
              SET valid_rows = $2, invalid_rows = $3, duplicate_rows = $4, imported_rows = $5,
                  failed_rows = $6, skipped_rows = $7, import_status = 'completed', completed_at = CURRENT_TIMESTAMP
              WHERE id = $1;
            `,
            [batchId, validRows, invalidRows, duplicateRows, importedRows, failedRows, skippedRows]
          );

          await writeAuditLog(client, {
            actorId: req.staff.userId,
            actorRole: req.staff.staffRole,
            action: 'LEADS_IMPORTED',
            entityType: 'import_batch',
            entityId: String(batchId),
            newValues: { fileName: staged.fileName, totalRows: staged.records.length, importedRows, duplicateRows, invalidRows, duplicateStrategy },
            ipAddress: getClientIp(req)
          });

          await client.query('COMMIT');
          return { batchId, totalRows: staged.records.length, validRows, invalidRows, duplicateRows, importedRows, skippedRows, failedRows, importStatus: 'completed' };
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          await pool.query(`UPDATE loan_solutions_calling_batches SET import_status = 'failed' WHERE id = $1;`, [batchId]).catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      };

      if (isLarge) {
        setImmediate(() => { runImportJob().catch((e) => console.error('[StaffImport] Async error:', e.message)); });
        return res.status(202).json({ success: true, batchId, importStatus: 'processing', message: 'Large file import started in background.' });
      }
      const summary = await runImportJob();
      res.status(201).json({ success: true, ...summary });
    } catch (err) {
      console.error('[StaffImport] Confirm error:', err.message);
      res.status(500).json({ error: err.message || 'Import failed.' });
    }
  });

  router.get('/leads/import/history', auth, requireSuperAdmin, async (_req, res) => {
    const r = await pool.query(`SELECT * FROM loan_solutions_calling_batches ORDER BY created_at DESC, id DESC LIMIT 50;`);
    res.json({ batches: r.rows });
  });

  router.get('/leads/import/:id/errors.csv', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const r = await pool.query(
      `SELECT row_number, column_name, error_message, original_value FROM loan_solutions_lead_import_errors WHERE batch_id = $1 ORDER BY row_number ASC;`,
      [id]
    );
    const header = ['Row Number', 'Column', 'Error', 'Original Value'].map(sanitizeCsvCell).join(',');
    const lines = r.rows.map((e) => [e.row_number, e.column_name, e.error_message, e.original_value].map(sanitizeCsvCell).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="import-${id}-errors.csv"`);
    res.send(`\uFEFF${[header, ...lines].join('\r\n')}\r\n`);
  });

  router.get('/leads/import/:id/errors', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const r = await pool.query(`SELECT * FROM loan_solutions_lead_import_errors WHERE batch_id = $1 ORDER BY row_number ASC LIMIT 200;`, [id]);
    res.json({ errors: r.rows });
  });

  router.get('/leads/import/:id', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const r = await pool.query(`SELECT * FROM loan_solutions_calling_batches WHERE id = $1 LIMIT 1;`, [id]);
    if (r.rowCount === 0) return res.status(404).json({ error: 'Import batch not found.' });
    res.json({ batch: r.rows[0] });
  });

  // ═══════════════════ ASSIGNMENT (SUPER ADMIN ONLY) ═══════════════════
  router.get('/assignment-settings', auth, requireSuperAdmin, async (_req, res) => {
    const r = await pool.query(`SELECT * FROM loan_solutions_assignment_settings WHERE id = 1;`);
    res.json({ settings: r.rows[0] || {} });
  });

  router.put('/assignment-settings', auth, requireSuperAdmin, async (req, res) => {
    const body = req.body || {};
    const algo = ALLOWED_ALGORITHMS.has(body.algorithm) ? body.algorithm : 'workload';
    const maxLeads = Math.max(1, Math.min(100000, Number.parseInt(body.maximumLeadsPerAdmin, 10) || 500));
    const enabled = Boolean(body.autoAssignmentEnabled);
    const eligible = Array.isArray(body.eligibleAdminIds) ? body.eligibleAdminIds.map(Number).filter(Number.isFinite) : [];
    const excluded = Array.isArray(body.excludedAdminIds) ? body.excludedAdminIds.map(Number).filter(Number.isFinite) : [];
    const hb = Math.max(15, Math.min(300, Number.parseInt(body.heartbeatIntervalSec, 10) || 30));
    const thresh = Math.max(45, Math.min(900, Number.parseInt(body.inactiveThresholdSec, 10) || 90));

    const r = await pool.query(
      `
        UPDATE loan_solutions_assignment_settings
        SET algorithm = $1, maximum_leads_per_admin = $2, auto_assignment_enabled = $3,
            eligible_admin_ids = $4, excluded_admin_ids = $5,
            heartbeat_interval_sec = $6, inactive_threshold_sec = $7,
            updated_by = $8, updated_at = CURRENT_TIMESTAMP
        WHERE id = 1 RETURNING *;
      `,
      [algo, maxLeads, enabled, JSON.stringify(eligible), JSON.stringify(excluded), hb, thresh, req.staff.userId]
    );
    await writeAuditLog(pool, {
      actorId: req.staff.userId,
      actorRole: req.staff.staffRole,
      action: 'ASSIGNMENT_SETTINGS_UPDATED',
      entityType: 'settings',
      entityId: '1',
      newValues: { algo, maxLeads, enabled, hb, thresh },
      ipAddress: getClientIp(req)
    });
    res.json({ success: true, settings: r.rows[0] });
  });

  router.post('/leads/bulk-assign', auth, requireSuperAdmin, async (req, res) => {
    try {
      const leadIds = Array.isArray(req.body?.leadIds) ? [...new Set(req.body.leadIds.map(Number).filter(Number.isFinite))] : [];
      const allocations = Array.isArray(req.body?.allocations) ? req.body.allocations : [];
      const reason = String(req.body?.reason || '').trim().slice(0, 500) || null;
      const isReassign = Boolean(req.body?.isReassign);

      if (leadIds.length === 0) return res.status(400).json({ error: 'Select at least one lead.' });
      const totalAlloc = allocations.reduce((s, a) => s + (Number.parseInt(a.count, 10) || 0), 0);
      if (totalAlloc !== leadIds.length) {
        return res.status(400).json({ error: `Allocation total (${totalAlloc}) must equal selected leads (${leadIds.length}).` });
      }

      const pairs = [];
      let idx = 0;
      for (const a of allocations) {
        const count = Number.parseInt(a.count, 10) || 0;
        const adminId = Number.parseInt(a.adminId, 10);
        for (let k = 0; k < count && idx < leadIds.length; k += 1) {
          pairs.push({ leadId: leadIds[idx], adminId });
          idx += 1;
        }
      }
      const result = await applyAssignmentsTransactional(pool, {
        pairs,
        assignedBy: req.staff.userId,
        assignmentType: isReassign ? 'reassign' : 'bulk_manual',
        reason,
        ipAddress: getClientIp(req)
      });
      res.json({ success: true, ...result });
    } catch (err) {
      console.error('[Assign] Bulk error:', err.message);
      res.status(500).json({ error: 'Bulk assignment failed.' });
    }
  });

  router.post('/leads/auto-assign', auth, requireSuperAdmin, async (req, res) => {
    try {
      const requestedIds = Array.isArray(req.body?.leadIds) ? [...new Set(req.body.leadIds.map(Number).filter(Number.isFinite))] : [];
      const preview = Boolean(req.body?.preview);
      const cfgRes = await pool.query(`SELECT * FROM loan_solutions_assignment_settings WHERE id = 1;`);
      const cfg = cfgRes.rows[0] || {};
      const algorithm = ALLOWED_ALGORITHMS.has(req.body?.algorithm) ? req.body.algorithm : (cfg.algorithm || 'workload');

      const leadsRes = requestedIds.length > 0
        ? await pool.query(`SELECT id FROM loan_solutions_calling_data WHERE id = ANY($1::int[]) AND is_archived = FALSE ORDER BY id ASC;`, [requestedIds])
        : await pool.query(`SELECT id FROM loan_solutions_calling_data WHERE assigned_admin_id IS NULL AND is_archived = FALSE ORDER BY id ASC LIMIT 2000;`);
      const leadIds = leadsRes.rows.map((r) => r.id);

      const adminsRes = await pool.query(`
        SELECT u.id, u.full_name,
          (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND c.is_archived = FALSE) AS active_count
        FROM loan_solutions_users u
        WHERE u.role = 'staff_admin' AND u.is_active = TRUE
        ORDER BY u.id ASC;
      `);

      const plan = computeAutoDistribution({
        leadIds,
        admins: adminsRes.rows,
        algorithm,
        maxLeadsPerAdmin: cfg.maximum_leads_per_admin || 500,
        eligibleAdminIds: Array.isArray(cfg.eligible_admin_ids) ? cfg.eligible_admin_ids : [],
        excludedAdminIds: Array.isArray(cfg.excluded_admin_ids) ? cfg.excluded_admin_ids : [],
        roundRobinCursor: cfg.round_robin_cursor || 0
      });

      if (preview) {
        return res.json({ preview: true, ...plan, totalLeads: leadIds.length, unassignedCount: plan.unassigned.length });
      }
      const applied = await applyAssignmentsTransactional(pool, {
        pairs: plan.assignments,
        assignedBy: req.staff.userId,
        assignmentType: 'auto',
        reason: `Auto-assigned (${algorithm})`,
        ipAddress: getClientIp(req),
        nextCursor: plan.nextCursor
      });
      res.json({
        success: true,
        algorithm: plan.algorithm,
        summary: plan.summary,
        unassignedCount: plan.unassigned.length,
        ...applied
      });
    } catch (err) {
      console.error('[Assign] Auto error:', err.message);
      res.status(500).json({ error: 'Automatic assignment failed.' });
    }
  });

  router.get('/leads/assignments', auth, requireSuperAdmin, async (_req, res) => {
    const r = await pool.query(`
      SELECT a.*, c.full_name AS customer_name, c.phone, u.full_name AS admin_name,
             p.full_name AS previous_admin_name, b.full_name AS assigned_by_name
      FROM loan_solutions_lead_assignments a
      JOIN loan_solutions_calling_data c ON c.id = a.lead_id
      JOIN loan_solutions_users u ON u.id = a.admin_id
      LEFT JOIN loan_solutions_users p ON p.id = a.previous_admin_id
      LEFT JOIN loan_solutions_users b ON b.id = a.assigned_by
      ORDER BY a.assigned_at DESC LIMIT 100;
    `);
    res.json({ assignments: r.rows });
  });

  router.get('/leads/:id/assignments/history', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const r = await pool.query(
      `
        SELECT a.*, u.full_name AS admin_name, p.full_name AS previous_admin_name, b.full_name AS assigned_by_name
        FROM loan_solutions_lead_assignments a
        JOIN loan_solutions_users u ON u.id = a.admin_id
        LEFT JOIN loan_solutions_users p ON p.id = a.previous_admin_id
        LEFT JOIN loan_solutions_users b ON b.id = a.assigned_by
        WHERE a.lead_id = $1 ORDER BY a.assigned_at DESC;
      `,
      [id]
    );
    res.json({ history: r.rows });
  });

  router.post('/leads/:id/assign', auth, requireSuperAdmin, async (req, res) => {
    const leadId = Number.parseInt(req.params.id, 10);
    const adminId = Number.parseInt(req.body?.adminId, 10);
    const reason = String(req.body?.reason || '').trim().slice(0, 500) || null;
    if (!Number.isFinite(leadId) || !Number.isFinite(adminId)) {
      return res.status(400).json({ error: 'Valid leadId and adminId are required.' });
    }
    const adminChk = await pool.query(`SELECT id, is_active FROM loan_solutions_users WHERE id = $1 AND role IN ('staff_admin','super_admin','admin') LIMIT 1;`, [adminId]);
    if (adminChk.rowCount === 0 || adminChk.rows[0].is_active === false) {
      return res.status(400).json({ error: 'Selected admin is invalid or inactive.' });
    }
    const result = await applyAssignmentsTransactional(pool, {
      pairs: [{ leadId, adminId }],
      assignedBy: req.staff.userId,
      assignmentType: reason ? 'reassign' : 'manual',
      reason,
      ipAddress: getClientIp(req)
    });
    res.json({ success: true, ...result });
  });

  // Create single lead manually (ADMIN auto-assigns to self; SUPER_ADMIN can assign or leave unassigned)
  router.post('/leads', auth, async (req, res) => {
    const isSA = req.staff.staffRole === 'SUPER_ADMIN';
    const fullName = String(req.body?.fullName || '').trim().slice(0, 255);
    const phone = normalizeMobilePhone(req.body?.phone);
    const alternateMobile = req.body?.alternateMobile ? normalizeMobilePhone(req.body.alternateMobile) || null : null;
    const email = String(req.body?.email || '').trim().slice(0, 255) || null;
    const city = String(req.body?.city || '').trim().slice(0, 150) || null;
    const state = String(req.body?.state || '').trim().slice(0, 120) || null;
    const pincode = String(req.body?.pincode || '').trim().slice(0, 20) || null;
    const loanType = String(req.body?.loanType || 'General').trim().slice(0, 100) || 'General';
    const rawAmt = String(req.body?.loanAmount ?? '').trim();
    const cleanedAmt = rawAmt.replace(/[^0-9.]/g, '');
    if (rawAmt && (rawAmt.startsWith('-') || !cleanedAmt || !Number.isFinite(Number(cleanedAmt)) || Number(cleanedAmt) <= 0)) {
      return res.status(400).json({ error: 'Loan amount must be a valid positive number.' });
    }
    const loanAmount = rawAmt ? Number(cleanedAmt) : null;
    const employmentType = String(req.body?.employmentType || '').trim().slice(0, 80) || null;
    const companyName = String(req.body?.companyName || '').trim().slice(0, 150) || null;
    const existingLoan = String(req.body?.existingLoan || '').trim().slice(0, 150) || null;
    const remarks = String(req.body?.remarks || '').trim().slice(0, 2000);
    const allowDuplicate = Boolean(req.body?.allowDuplicate);

    if (!fullName) return res.status(400).json({ error: 'Customer name is required.' });
    if (phone.length !== 10) return res.status(400).json({ error: 'Valid 10-digit mobile number is required.' });
    if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Duplicate mobile check (never leak another admin's lead details to an ADMIN)
      if (!allowDuplicate) {
        const dupRes = await client.query(
          `SELECT id, full_name, status, assigned_admin_id FROM loan_solutions_calling_data WHERE phone = $1 AND is_archived = FALSE LIMIT 1;`,
          [phone]
        );
        if (dupRes.rowCount > 0) {
          await client.query('ROLLBACK');
          const d = dupRes.rows[0];
          const canSeeSummary = isSA || Number(d.assigned_admin_id) === req.staff.userId;
          return res.status(409).json({
            error: canSeeSummary
              ? `Lead #${d.id} (${d.full_name}) already exists with this mobile number.`
              : 'A lead with this mobile number already exists in the system.',
            duplicate: true,
            ...(canSeeSummary ? { existingLeadId: d.id } : {})
          });
        }
      }

      // Role-enforced assignment: ADMIN is strictly locked to self; SUPER_ADMIN can assign or leave unassigned
      let assignedAdminId = null;
      if (!isSA) {
        assignedAdminId = req.staff.userId;
      } else if (req.body?.assignedAdminId && Number.isFinite(Number(req.body.assignedAdminId))) {
        const targetId = Number(req.body.assignedAdminId);
        const admRes = await client.query(
          `SELECT id, is_active FROM loan_solutions_users WHERE id = $1 AND role IN ('staff_admin','super_admin','admin') LIMIT 1;`,
          [targetId]
        );
        if (admRes.rowCount === 0 || admRes.rows[0].is_active === false) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Selected admin is invalid or inactive.' });
        }
        assignedAdminId = targetId;
      }

      const source = String(req.body?.source || (isSA ? 'staff_app_superadmin' : 'staff_app_admin')).trim().slice(0, 100);
      const ins = await client.query(
        `
          INSERT INTO loan_solutions_calling_data
            (full_name, phone, alternate_mobile, email, city, state, pincode,
             loan_type, loan_amount, employment_type, company_name, existing_loan,
             source, remarks, status, assigned_admin_id, assigned_at, assigned_to, created_by)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'new',$15,$16,$17,$18)
          RETURNING *;
        `,
        [
          fullName, phone, alternateMobile, email, city, state, pincode,
          loanType, loanAmount, employmentType, companyName, existingLoan,
          source, remarks, assignedAdminId, assignedAdminId ? new Date().toISOString() : null,
          req.staff.name, req.staff.name
        ]
      );
      const created = ins.rows[0];

      if (assignedAdminId) {
        await client.query(
          `
            INSERT INTO loan_solutions_lead_assignments
              (lead_id, admin_id, previous_admin_id, assigned_by, assignment_type, assignment_status, reassignment_reason)
            VALUES ($1, $2, NULL, $3, $4, 'active', $5);
          `,
          [created.id, assignedAdminId, req.staff.userId, isSA ? 'manual' : 'self_created', isSA ? 'Created & assigned by Super Admin' : 'Created by Admin']
        );
      }

      if (remarks) {
        await client.query(
          `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, 'remark', $2, $3);`,
          [created.id, remarks, req.staff.name]
        );
      }

      await writeAuditLog(client, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'LEAD_CREATED_MANUAL',
        entityType: 'calling_lead',
        entityId: String(created.id),
        newValues: { fullName, phone, loanType, assignedAdminId, source },
        ipAddress: getClientIp(req)
      });

      await client.query('COMMIT');

      if (isSA && assignedAdminId && assignedAdminId !== req.staff.userId) {
        await createStaffNotification(pool, {
          userId: assignedAdminId,
          title: 'New Lead Assigned',
          body: `${fullName} (${loanType}) was created and assigned to you.`,
          type: 'assignment',
          entityId: String(created.id)
        });
      }

      res.status(201).json({ success: true, lead: sanitizeLeadForStaff(created, isSA) });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[StaffLeads] Create error:', err.message);
      res.status(500).json({ error: 'Failed to create lead.' });
    } finally {
      client.release();
    }
  });

  // Update lead details manually (SUPER ADMIN)
  router.put('/leads/:id', auth, requireSuperAdmin, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid lead ID.' });
      const prevRes = await pool.query(`SELECT * FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [id]);
      if (prevRes.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
      const p = prevRes.rows[0];

      const fullName = String(req.body?.fullName ?? p.full_name).trim().slice(0, 255);
      const phone = req.body?.phone !== undefined ? normalizeMobilePhone(req.body.phone) : p.phone;
      const alternateMobile = req.body?.alternateMobile !== undefined ? (normalizeMobilePhone(req.body.alternateMobile) || null) : p.alternate_mobile;
      const email = req.body?.email !== undefined ? (String(req.body.email || '').trim().slice(0, 255) || null) : p.email;
      const city = req.body?.city !== undefined ? (String(req.body.city || '').trim().slice(0, 150) || null) : p.city;
      const state = req.body?.state !== undefined ? (String(req.body.state || '').trim().slice(0, 120) || null) : p.state;
      const pincode = req.body?.pincode !== undefined ? (String(req.body.pincode || '').trim().slice(0, 20) || null) : p.pincode;
      const loanType = String(req.body?.loanType ?? p.loan_type ?? 'General').trim().slice(0, 100);
      let loanAmount = p.loan_amount;
      if (req.body?.loanAmount !== undefined) {
        const raw = String(req.body.loanAmount ?? '').trim();
        const cleaned = raw.replace(/[^0-9.]/g, '');
        loanAmount = !raw || raw.startsWith('-') || !cleaned || !Number.isFinite(Number(cleaned)) ? null : Number(cleaned);
      }
      const employmentType = req.body?.employmentType !== undefined ? (String(req.body.employmentType || '').trim().slice(0, 80) || null) : p.employment_type;
      const companyName = req.body?.companyName !== undefined ? (String(req.body.companyName || '').trim().slice(0, 150) || null) : p.company_name;
      const remarks = req.body?.remarks !== undefined ? String(req.body.remarks || '').trim().slice(0, 2000) : p.remarks;

      if (!fullName || phone.length !== 10) return res.status(400).json({ error: 'Valid name and 10-digit mobile required.' });

      const upd = await pool.query(
        `
          UPDATE loan_solutions_calling_data
          SET full_name=$2, phone=$3, alternate_mobile=$4, email=$5, city=$6, state=$7, pincode=$8,
              loan_type=$9, loan_amount=$10, employment_type=$11, company_name=$12, remarks=$13, updated_at=CURRENT_TIMESTAMP
          WHERE id=$1 RETURNING *;
        `,
        [id, fullName, phone, alternateMobile, email, city, state, pincode, loanType, loanAmount, employmentType, companyName, remarks]
      );
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'LEAD_UPDATED',
        entityType: 'calling_lead',
        entityId: String(id),
        newValues: { fullName, phone, loanType, city },
        ipAddress: getClientIp(req)
      });
      res.json({ success: true, lead: sanitizeLeadForStaff(upd.rows[0], true) });
    } catch (err) {
      console.error('[StaffLeads] Update error:', err.message);
      res.status(500).json({ error: 'Failed to update lead.' });
    }
  });

  // ═══════════════════ LEADS (ROLE-SCOPED) ═══════════════════
  router.get('/leads', auth, async (req, res) => {
    try {
      const isSA = req.staff.staffRole === 'SUPER_ADMIN';
      const { page, pageSize } = parsePaginationParams(req.query);
      const conditions = ['c.is_archived = FALSE'];
      const params = [];

      // CRITICAL: Admin strictly sees ONLY their own assigned leads!
      if (!isSA) {
        params.push(req.staff.userId);
        conditions.push(`c.assigned_admin_id = $${params.length}`);
      } else {
        if (req.query.assigned === 'unassigned') conditions.push('c.assigned_admin_id IS NULL');
        else if (req.query.assigned === 'assigned') conditions.push('c.assigned_admin_id IS NOT NULL');
        if (req.query.adminId && Number.isFinite(Number(req.query.adminId))) {
          params.push(Number(req.query.adminId));
          conditions.push(`c.assigned_admin_id = $${params.length}`);
        }
      }

      const status = String(req.query.status || '').trim().toLowerCase();
      if (status && STAFF_LEAD_STATUSES.has(status)) {
        params.push(status);
        conditions.push(`LOWER(c.status) = $${params.length}`);
      }
      const loanType = String(req.query.loanType || '').trim();
      if (loanType) {
        params.push(loanType);
        conditions.push(`c.loan_type = $${params.length}`);
      }
      const waStatus = String(req.query.waStatus || '').trim().toLowerCase();
      if (waStatus === 'sent') {
        conditions.push('COALESCE(c.whatsapp_sent_count, 0) > 0');
      } else if (waStatus === 'not_sent') {
        conditions.push('COALESCE(c.whatsapp_sent_count, 0) = 0');
      }
      if (String(req.query.hearted || '').toLowerCase() === 'true') {
        conditions.push('c.is_hearted = TRUE');
      }
      if (String(req.query.callback || '').toLowerCase() === 'true') {
        conditions.push('c.callback_requested = TRUE');
      }
      if (String(req.query.directEnquiry || '').toLowerCase() === 'true') {
        conditions.push('c.is_direct_customer_enquiry = TRUE');
      }
      const callStatus = String(req.query.callStatus || '').trim().toLowerCase();
      if (callStatus === 'called') {
        conditions.push('COALESCE(c.call_count, 0) > 0');
      } else if (callStatus === 'not_called') {
        conditions.push('COALESCE(c.call_count, 0) = 0');
      }
      const search = String(req.query.search || '').trim();
      if (search) {
        params.push(`%${search}%`);
        conditions.push(`(CAST(c.id AS TEXT) ILIKE $${params.length} OR c.full_name ILIKE $${params.length} OR c.phone ILIKE $${params.length} OR COALESCE(c.city,'') ILIKE $${params.length})`);
      }

      const whereClause = `WHERE ${conditions.join(' AND ')}`;
      const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM loan_solutions_calling_data c ${whereClause};`, params);
      const total = countRes.rows[0]?.total ?? 0;
      const pagination = buildPaginationMeta(page, pageSize, total);
      const offset = (pagination.page - 1) * pagination.pageSize;

      const listRes = await pool.query(
        `
          SELECT c.*, u.full_name AS assigned_admin_name
          FROM loan_solutions_calling_data c
          LEFT JOIN loan_solutions_users u ON u.id = c.assigned_admin_id
          ${whereClause}
          ORDER BY c.next_follow_up_at ASC NULLS LAST, c.updated_at DESC, c.id DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2};
        `,
        [...params, pagination.pageSize, offset]
      );
      res.json({ leads: listRes.rows.map((r) => sanitizeLeadForStaff(r, isSA)), pagination });
    } catch (err) {
      console.error('[StaffLeads] List error:', err.message);
      res.status(500).json({ error: 'Failed to load leads.' });
    }
  });

  router.get('/leads/queue', auth, async (req, res) => {
    try {
      const uid = req.staff.userId;
      const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
      const r = await pool.query(
        `
          SELECT c.*,
                 u.full_name AS assigned_admin_name,
                 (SELECT COUNT(*)::int FROM loan_solutions_call_events ce WHERE ce.lead_id = c.id) AS call_count
          FROM loan_solutions_calling_data c
          LEFT JOIN loan_solutions_users u ON u.id = c.assigned_admin_id
          WHERE c.assigned_admin_id = $1
            AND c.is_archived = FALSE
            AND c.do_not_contact = FALSE
            AND LOWER(c.status) NOT IN ('converted', 'lead', 'not_interested', 'invalid', 'do_not_contact')
          ORDER BY
            CASE
              WHEN c.next_follow_up_at IS NOT NULL AND c.next_follow_up_at <= CURRENT_TIMESTAMP THEN 0
              WHEN LOWER(c.status) = 'new' THEN 1
              WHEN LOWER(c.status) = 'follow_up' THEN 2
              WHEN LOWER(c.status) = 'pending' THEN 3
              ELSE 4
            END ASC,
            c.next_follow_up_at ASC NULLS LAST,
            c.updated_at ASC,
            c.id ASC
          LIMIT $2;
        `,
        [uid, limit]
      );
      const isSA = req.staff.staffRole === 'SUPER_ADMIN';
      res.json({
        queue: r.rows.map((row) => ({
          ...sanitizeLeadForStaff(row, isSA),
          callCount: Number(row.call_count || 0),
        })),
      });
    } catch (err) {
      console.error('[StaffLeads] Queue error:', err.message);
      res.status(500).json({ error: 'Failed to load calling queue.' });
    }
  });

  router.get('/leads/:id', auth, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid lead ID.' });
      const isSA = req.staff.staffRole === 'SUPER_ADMIN';

      const leadRes = await pool.query(
        `SELECT c.*, u.full_name AS assigned_admin_name FROM loan_solutions_calling_data c LEFT JOIN loan_solutions_users u ON u.id = c.assigned_admin_id WHERE c.id = $1 LIMIT 1;`,
        [id]
      );
      if (leadRes.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
      const lead = leadRes.rows[0];
      if (!isSA && Number(lead.assigned_admin_id) !== req.staff.userId) {
        return res.status(403).json({ error: 'You can only view your assigned leads.' });
      }

      const [notesRes, histRes, waRes, fuRes, callsRes] = await Promise.all([
        pool.query(`SELECT id, note_type, content, created_by, created_at FROM loan_solutions_calling_notes WHERE calling_id = $1 ORDER BY created_at DESC LIMIT 50;`, [id]),
        pool.query(`SELECT h.*, u.full_name AS changed_by_name FROM loan_solutions_lead_status_history h LEFT JOIN loan_solutions_users u ON u.id = h.changed_by WHERE h.lead_id = $1 ORDER BY h.changed_at DESC LIMIT 50;`, [id]),
        pool.query(
          `
            SELECT w.id, w.template_id, w.template_version,
                   COALESCE(w.template_name, t.template_name, 'Custom Message') AS template_name,
                   w.message_snapshot, w.launch_status, w.launched_at,
                   u.full_name AS admin_name
            FROM loan_solutions_whatsapp_logs w
            LEFT JOIN loan_solutions_whatsapp_templates t ON t.id = w.template_id
            LEFT JOIN loan_solutions_users u ON u.id = w.admin_id
            WHERE w.lead_id = $1
            ORDER BY w.launched_at DESC LIMIT 30;
          `,
          [id]
        ),
        pool.query(`SELECT id, scheduled_date, scheduled_time, scheduled_at, followup_status, notes, completed_at FROM loan_solutions_lead_followups WHERE lead_id = $1 ORDER BY scheduled_at DESC LIMIT 30;`, [id]),
        pool.query(`SELECT id, call_outcome, outcome_notes, outcome_recorded_at ${isSA ? ', call_initiated_at' : ''} FROM loan_solutions_call_events WHERE lead_id = $1 ORDER BY id DESC LIMIT 30;`, [id])
      ]);

      res.json({
        lead: sanitizeLeadForStaff(lead, isSA),
        notes: notesRes.rows,
        statusHistory: histRes.rows,
        whatsappLogs: waRes.rows,
        followUps: fuRes.rows,
        callEvents: callsRes.rows
      });
    } catch (err) {
      console.error('[StaffLeads] Detail error:', err.message);
      res.status(500).json({ error: 'Failed to load lead details.' });
    }
  });

  router.patch('/leads/:id/status', auth, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      const newStatus = String(req.body?.status || '').trim().toLowerCase();
      const reason = String(req.body?.reason || '').trim().slice(0, 1000);
      const loanType = req.body?.loanType ? String(req.body.loanType).trim().slice(0, 100) : null;
      const isSA = req.staff.staffRole === 'SUPER_ADMIN';

      if (!Number.isFinite(id) || !STAFF_LEAD_STATUSES.has(newStatus)) {
        return res.status(400).json({ error: 'Valid lead ID and status required.' });
      }
      if (['not_interested', 'invalid', 'do_not_contact', 'rejected'].includes(newStatus) && !reason) {
        return res.status(400).json({ error: 'A reason/remark is mandatory for this status.' });
      }

      const prevRes = await pool.query(`SELECT * FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [id]);
      if (prevRes.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
      const prev = prevRes.rows[0];
      if (!isSA && Number(prev.assigned_admin_id) !== req.staff.userId) {
        return res.status(403).json({ error: 'You can only update your assigned leads.' });
      }
      if (!isSA && prev.do_not_contact && newStatus !== 'do_not_contact') {
        return res.status(403).json({ error: 'Do Not Contact lead requires Super Admin correction.' });
      }

      const dncFlag = newStatus === 'do_not_contact';
      const upd = await pool.query(
        `
          UPDATE loan_solutions_calling_data
          SET status = $2,
              do_not_contact = $3,
              loan_type = COALESCE($4, loan_type),
              remarks = CASE WHEN $5 <> '' THEN $5 ELSE remarks END,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1 RETURNING *;
        `,
        [id, newStatus, dncFlag, loanType, reason]
      );
      await pool.query(
        `INSERT INTO loan_solutions_lead_status_history (lead_id, changed_by, previous_status, new_status, reason) VALUES ($1, $2, $3, $4, $5);`,
        [id, req.staff.userId, prev.status, newStatus, reason || null]
      );
      if (reason) {
        await pool.query(
          `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, 'status_change', $2, $3);`,
          [id, `${String(prev.status).toUpperCase()} → ${newStatus.toUpperCase()}: ${reason}`, req.staff.name]
        );
      }
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'LEAD_STATUS_CHANGED',
        entityType: 'calling_lead',
        entityId: String(id),
        oldValues: { status: prev.status },
        newValues: { status: newStatus, reason },
        ipAddress: getClientIp(req)
      });
      res.json({ success: true, lead: sanitizeLeadForStaff(upd.rows[0], isSA) });
    } catch (err) {
      console.error('[StaffLeads] Status error:', err.message);
      res.status(500).json({ error: 'Failed to update lead status.' });
    }
  });

  router.patch('/leads/:id/heart', auth, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid lead ID.' });
      const isSA = req.staff.staffRole === 'SUPER_ADMIN';

      const prevRes = await pool.query(`SELECT * FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [id]);
      if (prevRes.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
      const prev = prevRes.rows[0];
      if (!isSA && Number(prev.assigned_admin_id) !== req.staff.userId) {
        return res.status(403).json({ error: 'You can only heart your assigned leads.' });
      }

      const nextHeart = req.body?.isHearted !== undefined ? Boolean(req.body.isHearted) : !Boolean(prev.is_hearted);
      const upd = await pool.query(
        `
          UPDATE loan_solutions_calling_data
          SET is_hearted = $2,
              hearted_at = CASE WHEN $2 THEN CURRENT_TIMESTAMP ELSE NULL END,
              hearted_by = CASE WHEN $2 THEN $3::integer ELSE NULL END,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1 RETURNING *;
        `,
        [id, nextHeart, req.staff.userId]
      );

      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: nextHeart ? 'LEAD_HEARTED' : 'LEAD_UNHEARTED',
        entityType: 'calling_lead',
        entityId: String(id),
        newValues: { isHearted: nextHeart },
        ipAddress: getClientIp(req)
      });
      emitStaffEvent('lead_heart', { leadId: id, isHearted: nextHeart, by: req.staff.userId });

      res.json({ success: true, lead: sanitizeLeadForStaff(upd.rows[0], isSA) });
    } catch (err) {
      console.error('[StaffLeads] Heart toggle error:', err.message);
      res.status(500).json({ error: 'Failed to update heart status.' });
    }
  });

  router.patch('/leads/:id/details', auth, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid lead ID.' });
      const isSA = req.staff.staffRole === 'SUPER_ADMIN';
      const prevRes = await pool.query(`SELECT * FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [id]);
      if (prevRes.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
      const prev = prevRes.rows[0];
      if (!isSA && Number(prev.assigned_admin_id) !== req.staff.userId) {
        return res.status(403).json({ error: 'You can only edit your assigned leads.' });
      }

      const loanType = req.body?.loanType !== undefined ? String(req.body.loanType).trim().slice(0, 80) : prev.loan_type;
      const loanAmount = req.body?.loanAmount !== undefined && String(req.body.loanAmount).trim() !== ''
        ? (Number.isFinite(Number(req.body.loanAmount)) ? Number(req.body.loanAmount) : prev.loan_amount)
        : prev.loan_amount;
      const city = req.body?.city !== undefined ? String(req.body.city).trim().slice(0, 100) : prev.city;
      const employmentType = req.body?.employmentType !== undefined ? String(req.body.employmentType).trim().slice(0, 80) : prev.employment_type;
      const companyName = req.body?.companyName !== undefined ? String(req.body.companyName).trim().slice(0, 150) : prev.company_name;
      const alternateMobile = req.body?.alternateMobile !== undefined ? String(req.body.alternateMobile).trim().slice(0, 20) : prev.alternate_mobile;

      const upd = await pool.query(
        `
          UPDATE loan_solutions_calling_data
          SET loan_type = $2,
              loan_amount = $3,
              city = $4,
              employment_type = $5,
              company_name = $6,
              alternate_mobile = $7,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1 RETURNING *;
        `,
        [id, loanType, loanAmount, city, employmentType, companyName, alternateMobile]
      );
      await pool.query(
        `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, 'note', $2, $3);`,
        [id, `Details updated (${loanType}${loanAmount ? `, ₹${loanAmount}` : ''}${city ? `, ${city}` : ''})`, req.staff.name]
      );
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'LEAD_DETAILS_UPDATED',
        entityType: 'calling_lead',
        entityId: String(id),
        oldValues: { loanType: prev.loan_type, loanAmount: prev.loan_amount, city: prev.city },
        newValues: { loanType, loanAmount, city, employmentType },
        ipAddress: getClientIp(req)
      });
      res.json({ success: true, lead: sanitizeLeadForStaff(upd.rows[0], isSA) });
    } catch (err) {
      console.error('[StaffLeads] Details update error:', err.message);
      res.status(500).json({ error: 'Failed to update lead details.' });
    }
  });

  function buildDefaultDocs(loanType) {
    const base = [
      { docKey: 'pan_card', docLabel: 'PAN Card' },
      { docKey: 'aadhaar_card', docLabel: 'Aadhaar Card' },
      { docKey: 'bank_statement_6m', docLabel: '6 Months Bank Statement' },
      { docKey: 'income_proof', docLabel: 'Last 3 Months Salary Slips / 2 Yrs ITR' },
      { docKey: 'photo', docLabel: 'Passport Size Photograph' },
    ];
    const lt = String(loanType || '').toLowerCase();
    if (lt.includes('home') || lt.includes('property') || lt.includes('lap')) {
      base.push({ docKey: 'property_papers', docLabel: 'Property Chain / Allotment Papers' });
    }
    if (lt.includes('business')) {
      base.push({ docKey: 'gst_udyam', docLabel: 'GST / Udyam Registration & Business Proof' });
    }
    return base;
  }

  router.get('/leads/:id/documents', auth, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid lead ID.' });
      const isSA = req.staff.staffRole === 'SUPER_ADMIN';
      const leadRes = await pool.query(`SELECT id, loan_type, assigned_admin_id FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [id]);
      if (leadRes.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
      const lead = leadRes.rows[0];
      if (!isSA && Number(lead.assigned_admin_id) !== req.staff.userId) {
        return res.status(403).json({ error: 'Not authorized for this lead.' });
      }
      const saved = await pool.query(`SELECT doc_key, doc_label, doc_status, updated_at FROM loan_solutions_lead_documents WHERE lead_id = $1;`, [id]);
      const map = new Map(saved.rows.map((r) => [r.doc_key, r]));
      const defaults = buildDefaultDocs(lead.loan_type);
      const documents = defaults.map((d) => {
        const s = map.get(d.docKey);
        return {
          docKey: d.docKey,
          docLabel: s?.doc_label || d.docLabel,
          docStatus: s?.doc_status || 'pending',
          updatedAt: s?.updated_at || null,
        };
      });
      res.json({ documents });
    } catch (err) {
      console.error('[StaffLeads] Get docs error:', err.message);
      res.status(500).json({ error: 'Failed to load documents.' });
    }
  });

  router.patch('/leads/:id/documents', auth, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      const docKey = String(req.body?.docKey || '').trim().slice(0, 60);
      const docLabel = String(req.body?.docLabel || docKey).trim().slice(0, 120);
      const docStatus = String(req.body?.docStatus || 'pending').trim().toLowerCase();
      if (!Number.isFinite(id) || !docKey || !['pending', 'received', 'verified'].includes(docStatus)) {
        return res.status(400).json({ error: 'Valid leadId, docKey, and docStatus (pending|received|verified) required.' });
      }
      const isSA = req.staff.staffRole === 'SUPER_ADMIN';
      const leadRes = await pool.query(`SELECT id, assigned_admin_id FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [id]);
      if (leadRes.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
      if (!isSA && Number(leadRes.rows[0].assigned_admin_id) !== req.staff.userId) {
        return res.status(403).json({ error: 'Not authorized for this lead.' });
      }
      const up = await pool.query(
        `
          INSERT INTO loan_solutions_lead_documents (lead_id, doc_key, doc_label, doc_status, updated_by, updated_at)
          VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
          ON CONFLICT (lead_id, doc_key)
          DO UPDATE SET doc_status = EXCLUDED.doc_status, updated_by = EXCLUDED.updated_by, updated_at = CURRENT_TIMESTAMP
          RETURNING doc_key, doc_label, doc_status, updated_at;
        `,
        [id, docKey, docLabel, docStatus, req.staff.userId]
      );
      res.json({ success: true, document: { docKey: up.rows[0].doc_key, docLabel: up.rows[0].doc_label, docStatus: up.rows[0].doc_status, updatedAt: up.rows[0].updated_at } });
    } catch (err) {
      console.error('[StaffLeads] Patch doc error:', err.message);
      res.status(500).json({ error: 'Failed to update document status.' });
    }
  });

  router.post('/leads/:id/notes', auth, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const content = String(req.body?.content || '').trim().slice(0, 2000);
    if (!Number.isFinite(id) || !content) return res.status(400).json({ error: 'Note text is required.' });
    const prev = await pool.query(`SELECT assigned_admin_id FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [id]);
    if (prev.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
    if (req.staff.staffRole !== 'SUPER_ADMIN' && Number(prev.rows[0].assigned_admin_id) !== req.staff.userId) {
      return res.status(403).json({ error: 'Not authorized for this lead.' });
    }
    const ins = await pool.query(
      `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, 'remark', $2, $3) RETURNING *;`,
      [id, content, req.staff.name]
    );
    await pool.query(`UPDATE loan_solutions_calling_data SET remarks = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`, [id, content]);
    res.status(201).json({ success: true, note: ins.rows[0] });
  });

  return router;
}

module.exports = { createStaffRouter };

