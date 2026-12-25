const crypto = require('crypto');
const EventEmitter = require('events');
const { signToken, verifyToken } = require('../middleware/adminAuth');
const { getSigningSecret, normalizeMobilePhone } = require('../middleware/mobileAuth');

const STAFF_ACCESS_TTL_SECONDS = 12 * 60 * 60; // 12 hours
const STAFF_REFRESH_TTL_DAYS = 14;

const staffEvents = new EventEmitter();
staffEvents.setMaxListeners(100);

function emitStaffEvent(type, payload = {}) {
  staffEvents.emit('event', {
    type,
    ts: new Date().toISOString(),
    ...payload
  });
}

function normalizeStaffRole(dbRole) {
  const r = String(dbRole || '').toLowerCase();
  if (r === 'super_admin' || r === 'admin') return 'SUPER_ADMIN';
  if (r === 'staff_admin') return 'ADMIN';
  return null;
}

/**
 * Two-column role enforcement:
 * - Fixed column (`role`) is unchangeable:
 *     - 'user'        -> null (never enters staff app)
 *     - 'staff_admin' -> ALWAYS 'ADMIN' (never escalated even if active_role changes)
 *     - 'super_admin' -> uses variable `active_role` ('ADMIN' if active_role === 'staff_admin', else 'SUPER_ADMIN')
 */
function computeEffectiveStaffRole(fixedDbRole, activeDbRole) {
  const fixed = normalizeStaffRole(fixedDbRole);
  if (!fixed) return null;
  if (fixed === 'ADMIN') return 'ADMIN';
  const active = String(activeDbRole || '').toLowerCase();
  return active === 'staff_admin' ? 'ADMIN' : 'SUPER_ADMIN';
}

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw || '')).digest('hex');
}

function generateRandomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function signStaffAccessToken({ userId, sessionId, staffRole, phone, name }, secret = getSigningSecret()) {
  return signToken(
    {
      typ: 'staff',
      sub: Number(userId),
      sid: Number(sessionId),
      staffRole,
      phone: normalizeMobilePhone(phone),
      name: String(name || '').trim()
    },
    secret,
    STAFF_ACCESS_TTL_SECONDS
  );
}

function sanitizeStaffUser(row) {
  if (!row) return null;
  const fixedStaffRole = normalizeStaffRole(row.role);
  const staffRole = computeEffectiveStaffRole(row.role, row.active_role);
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    role: row.role,
    fixedRole: row.role,
    fixedStaffRole,
    activeRole: staffRole === 'SUPER_ADMIN' ? 'super_admin' : staffRole === 'ADMIN' ? 'staff_admin' : null,
    staffRole,
    canSwitchRole: fixedStaffRole === 'SUPER_ADMIN',
    employeeId: row.employee_id || null,
    joiningDate: row.joining_date || null,
    isActive: row.is_active !== false,
    lastLoginAt: row.last_login_at || null,
    lastLogoutAt: row.last_logout_at || null,
    lastActiveAt: row.last_active_at || null,
    currentScreen: row.current_screen || null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null
  };
}

// Strict redaction for ADMIN call history — NEVER exposes internal audit timestamps, session ID, or idempotency key
function sanitizeCallEventForAdmin(row) {
  return {
    id: row.id,
    leadId: row.lead_id,
    customerName: row.customer_name || row.full_name || '',
    mobileNumber: row.mobile_number || row.phone || '',
    loanType: row.loan_type || '',
    callOutcome: row.call_outcome || null,
    outcomeNotes: row.outcome_notes || '',
    outcomeRecordedAt: row.outcome_recorded_at || null,
    statusLabel: row.call_outcome ? 'OUTCOME_RECORDED' : 'DIALLER_OPENED'
  };
}

function getClientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '')
    .split(',')[0]
    .trim()
    .slice(0, 80);
}

function requireStaffAuth(pool) {
  return async (req, res, next) => {
    const secret = getSigningSecret();
    if (!secret) {
      return res.status(503).json({ error: 'Authentication is not configured on the server.' });
    }

    const authHeader = String(req.headers.authorization ?? '');
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const token = authHeader.slice(7).trim();
    const payload = verifyToken(token, secret);
    if (!payload || payload.typ !== 'staff' || !Number.isFinite(Number(payload.sub)) || !Number.isFinite(Number(payload.sid))) {
      return res.status(401).json({ error: 'Invalid or expired staff session. Please login again.' });
    }

    try {
      const check = await pool.query(
        `
          SELECT s.id AS session_id, s.session_status, s.expires_at,
                 (s.expires_at <= CURRENT_TIMESTAMP) AS is_expired,
                 u.id AS user_id, u.full_name, u.phone, u.email, u.role, u.active_role, u.employee_id, u.is_active
          FROM loan_solutions_admin_sessions s
          JOIN loan_solutions_users u ON u.id = s.admin_id
          WHERE s.id = $1 AND s.admin_id = $2
          LIMIT 1;
        `,
        [Number(payload.sid), Number(payload.sub)]
      );

      if (check.rowCount === 0) {
        return res.status(401).json({ error: 'Session not found. Please login again.' });
      }

      const row = check.rows[0];
      if (row.is_active === false) {
        return res.status(403).json({ error: 'Your account has been deactivated by Super Admin.' });
      }
      if (row.session_status !== 'active') {
        return res.status(401).json({ error: `Session ${row.session_status}. Please login again.` });
      }
      if (row.is_expired) {
        await pool.query(
          `UPDATE loan_solutions_admin_sessions SET session_status = 'expired' WHERE id = $1;`,
          [row.session_id]
        ).catch(() => {});
        return res.status(401).json({ error: 'Session expired. Please login again.' });
      }

      const fixedStaffRole = normalizeStaffRole(row.role);
      const staffRole = computeEffectiveStaffRole(row.role, row.active_role);
      if (!fixedStaffRole || !staffRole) {
        return res.status(403).json({ error: 'Access restricted to staff accounts.' });
      }

      req.staff = {
        userId: Number(row.user_id),
        sessionId: Number(row.session_id),
        staffRole,
        fixedStaffRole,
        canSwitchRole: fixedStaffRole === 'SUPER_ADMIN',
        dbRole: row.role,
        activeRole: row.active_role || null,
        name: row.full_name,
        phone: row.phone,
        email: row.email,
        employeeId: row.employee_id || null
      };
      next();
    } catch (err) {
      console.error('[StaffAuth] Middleware error:', err.message);
      res.status(500).json({ error: 'Unable to verify session.' });
    }
  };
}

function requireSuperAdmin(req, res, next) {
  if (!req.staff || req.staff.staffRole !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Super Admin permission required.' });
  }
  next();
}

async function writeAuditLog(db, {
  actorId = null,
  actorRole = null,
  action,
  entityType,
  entityId = null,
  oldValues = null,
  newValues = null,
  ipAddress = null
}) {
  try {
    await db.query(
      `
        INSERT INTO loan_solutions_system_audit_logs
          (actor_id, actor_role, action, entity_type, entity_id, old_values, new_values, ip_address)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8);
      `,
      [
        actorId,
        actorRole,
        String(action || '').slice(0, 80),
        String(entityType || '').slice(0, 60),
        entityId !== null && entityId !== undefined ? String(entityId).slice(0, 60) : null,
        oldValues ? JSON.stringify(oldValues) : null,
        newValues ? JSON.stringify(newValues) : null,
        ipAddress || null
      ]
    );
  } catch (err) {
    console.warn('[AuditLog] Failed to record audit entry:', err.message);
  }
}

async function createStaffNotification(db, { userId, title, body, type = 'info', entityId = null }) {
  try {
    await db.query(
      `
        INSERT INTO loan_solutions_staff_notifications (user_id, title, body, type, entity_id)
        VALUES ($1, $2, $3, $4, $5);
      `,
      [userId, String(title || '').slice(0, 180), String(body || ''), String(type).slice(0, 40), entityId ? String(entityId) : null]
    );
    emitStaffEvent('notification', { userId, title, type });
  } catch (err) {
    console.warn('[StaffNotif] Failed to insert notification:', err.message);
  }
}

function renderWhatsAppTemplate(templateBody, vars = {}) {
  const safeVars = {
    customer_name: vars.customerName || 'Customer',
    admin_name: vars.adminName || 'Loan Solutions Team',
    loan_type: vars.loanType || 'Loan',
    loan_amount: vars.loanAmount ? `₹${new Intl.NumberFormat('en-IN').format(Number(vars.loanAmount))}` : 'your required amount',
    company_name: vars.companyName || 'Loan Solutions',
    contact_number: vars.contactNumber || ''
  };

  return String(templateBody || '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_match, key) => {
    const k = String(key || '').toLowerCase();
    return Object.prototype.hasOwnProperty.call(safeVars, k) ? safeVars[k] : '';
  });
}

function computeActivityState(lastHeartbeatAt, sessionStatus, inactiveThresholdSec = 90, heartbeatAgeSec = null) {
  if (!sessionStatus || sessionStatus !== 'active') return 'offline';
  let ageSec = null;
  if (heartbeatAgeSec !== null && heartbeatAgeSec !== undefined && Number.isFinite(Number(heartbeatAgeSec))) {
    ageSec = Math.max(0, Number(heartbeatAgeSec));
  } else {
    if (!lastHeartbeatAt) return 'offline';
    ageSec = (Date.now() - new Date(lastHeartbeatAt).getTime()) / 1000;
  }
  if (ageSec <= inactiveThresholdSec) return 'active';
  if (ageSec <= inactiveThresholdSec * 4) return 'recently_inactive';
  return 'offline';
}

module.exports = {
  STAFF_ACCESS_TTL_SECONDS,
  STAFF_REFRESH_TTL_DAYS,
  staffEvents,
  emitStaffEvent,
  normalizeStaffRole,
  computeEffectiveStaffRole,
  hashToken,
  generateRandomToken,
  signStaffAccessToken,
  sanitizeStaffUser,
  sanitizeCallEventForAdmin,
  getClientIp,
  requireStaffAuth,
  requireSuperAdmin,
  writeAuditLog,
  createStaffNotification,
  renderWhatsAppTemplate,
  computeActivityState
};
