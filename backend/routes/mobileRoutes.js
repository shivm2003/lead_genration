const crypto = require('crypto');
const express = require('express');
const { emitStaffEvent } = require('../services/staffAuth');
const {
  normalizeMobilePhone,
  isValidEmail,
  hashPassword,
  verifyPassword,
  hashResetCode,
  getSigningSecret,
  signMobileToken,
  sanitizeUser,
  requireMobileAuth,
  requireCallingAdminAuth,
  createMobileActivityGuard,
  createSimpleRateLimiter
} = require('../middleware/mobileAuth');
const {
  parsePaginationParams,
  buildPaginationMeta
} = require('../services/leadQueries');
const {
  formatRefNo,
  formatDateTimePartsIST,
  getMobileStatusBadge,
  getIconForLoanType,
  buildTrackingPayload
} = require('../services/mobileTracking');
const { deliverLeadNotification } = require('../services/leadNotifier');
const { invalidateStatsCache } = require('../services/leadQueries');
const { sendTelegramMessage } = require('../services/telegram');
const { escapeHtml } = require('../services/leadTemplates');

const USER_SELECT_COLS = `
  id, full_name, phone, email, role, is_active, last_active_at, dob, gender, marital_status, nationality,
  employment_type, monthly_income, company_name, designation,
  is_verified, notifications_enabled, created_at
`;

function createMobileRouter(pool) {
  const router = express.Router();
  const authLimiter = createSimpleRateLimiter({ maxRequests: 20, windowMs: 10 * 60 * 1000 });
  const resetLimiter = createSimpleRateLimiter({ maxRequests: 6, windowMs: 15 * 60 * 1000 });

  // POST /api/auth/register
  router.post('/auth/register', authLimiter, async (req, res) => {
    try {
      const fullName = String(req.body?.fullName ?? '').trim().slice(0, 255);
      const phone = normalizeMobilePhone(req.body?.phone);
      const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 255);
      const password = String(req.body?.password ?? '');

      if (!fullName) return res.status(400).json({ error: 'Full name is required.' });
      if (phone.length !== 10) return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
      if (!isValidEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
      if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters long.' });

      const existing = await pool.query(
        `SELECT id, phone, email FROM loan_solutions_users WHERE phone = $1 OR LOWER(email) = $2 LIMIT 1;`,
        [phone, email]
      );
      if (existing.rowCount > 0) {
        const conflict = existing.rows[0].phone === phone ? 'mobile number' : 'email address';
        return res.status(409).json({ error: `An account with this ${conflict} already exists. Please login.` });
      }

      const passwordHash = hashPassword(password);
      const inserted = await pool.query(
        `
          INSERT INTO loan_solutions_users (full_name, phone, email, password_hash, is_active, last_active_at)
          VALUES ($1, $2, $3, $4, TRUE, CURRENT_TIMESTAMP)
          RETURNING ${USER_SELECT_COLS};
        `,
        [fullName, phone, email, passwordHash]
      );

      const userRow = inserted.rows[0];
      const token = signMobileToken(userRow);
      res.status(201).json({
        success: true,
        token,
        user: sanitizeUser(userRow)
      });
    } catch (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'An account with this mobile number or email already exists.' });
      }
      console.error('[MobileAuth] Register error:', error.message);
      res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  // POST /api/auth/login
  router.post('/auth/login', authLimiter, async (req, res) => {
    try {
      const phone = normalizeMobilePhone(req.body?.phone);
      const password = String(req.body?.password ?? '');

      if (phone.length !== 10 || !password) {
        return res.status(400).json({ error: 'Please enter your 10-digit mobile number and password.' });
      }

      const result = await pool.query(
        `SELECT ${USER_SELECT_COLS}, password_hash FROM loan_solutions_users WHERE phone = $1 LIMIT 1;`,
        [phone]
      );
      if (result.rowCount === 0 || !verifyPassword(password, result.rows[0].password_hash)) {
        return res.status(401).json({ error: 'Invalid mobile number or password.' });
      }

      if (result.rows[0].is_active === false) {
        return res.status(403).json({ error: 'Your account has been deactivated. Please contact support.' });
      }

      const touchRes = await pool.query(
        `UPDATE loan_solutions_users SET last_active_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING ${USER_SELECT_COLS};`,
        [result.rows[0].id]
      );
      const userRow = touchRes.rows[0] || result.rows[0];
      const token = signMobileToken(userRow);
      res.json({
        success: true,
        token,
        user: sanitizeUser(userRow)
      });
    } catch (error) {
      console.error('[MobileAuth] Login error:', error.message);
      res.status(500).json({ error: 'Unable to login right now.' });
    }
  });

  // POST /api/auth/forgot-password
  router.post('/auth/forgot-password', resetLimiter, async (req, res) => {
    try {
      const phone = normalizeMobilePhone(req.body?.phone);
      if (phone.length !== 10) {
        return res.status(400).json({ error: 'Please enter your registered 10-digit mobile number.' });
      }

      const userRes = await pool.query(
        `SELECT id, full_name, phone FROM loan_solutions_users WHERE phone = $1 LIMIT 1;`,
        [phone]
      );

      // Always return generic message to avoid account enumeration
      const genericMsg = 'If this mobile number is registered, a 6-digit reset code has been generated. Contact support or check your verification channel.';

      if (userRes.rowCount === 0) {
        return res.json({ success: true, message: genericMsg });
      }

      const user = userRes.rows[0];
      const code = String(crypto.randomInt(100000, 999999));
      const codeHash = hashResetCode(phone, code, getSigningSecret());
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

      await pool.query(
        `
          INSERT INTO loan_solutions_password_resets (user_id, phone, code_hash, expires_at)
          VALUES ($1, $2, $3, $4);
        `,
        [user.id, phone, codeHash, expiresAt]
      );

      // Notify authorized admin Telegram chat so support can share OTP until SMS gateway is added
      try {
        await sendTelegramMessage(
          [
            '🔐 <b>Mobile Password Reset Request</b>',
            '━━━━━━━━━━━━━━━━━━',
            `👤 <b>User:</b> ${escapeHtml(user.full_name)}`,
            `📱 <b>Mobile:</b> <code>+91 ${escapeHtml(phone)}</code>`,
            `🔑 <b>6-Digit OTP:</b> <code>${code}</code>`,
            '<i>Expires in 10 minutes. Share only after verifying the caller.</i>'
          ].join('\n')
        );
      } catch (err) {
        console.warn('[MobileAuth] Reset OTP Telegram alert failed:', err.message);
      }

      res.json({ success: true, message: genericMsg });
    } catch (error) {
      console.error('[MobileAuth] Forgot password error:', error.message);
      res.status(500).json({ error: 'Unable to process reset request right now.' });
    }
  });

  // POST /api/auth/reset-password
  router.post('/auth/reset-password', resetLimiter, async (req, res) => {
    try {
      const phone = normalizeMobilePhone(req.body?.phone);
      const code = String(req.body?.code ?? '').trim();
      const newPassword = String(req.body?.newPassword ?? '');

      if (phone.length !== 10 || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Please enter your 10-digit mobile number and 6-digit reset code.' });
      }
      if (newPassword.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      }

      const resetRes = await pool.query(
        `
          SELECT id, user_id, code_hash, attempts, expires_at, used_at
          FROM loan_solutions_password_resets
          WHERE phone = $1 AND used_at IS NULL
          ORDER BY created_at DESC
          LIMIT 1;
        `,
        [phone]
      );

      if (resetRes.rowCount === 0) {
        return res.status(400).json({ error: 'No active reset code found. Please request a new code.' });
      }

      const row = resetRes.rows[0];
      if (new Date(row.expires_at).getTime() < Date.now()) {
        return res.status(400).json({ error: 'Reset code has expired. Please request a new code.' });
      }
      if (row.attempts >= 5) {
        return res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
      }

      const expectedHash = hashResetCode(phone, code, getSigningSecret());
      const matched =
        expectedHash.length === row.code_hash.length &&
        crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(row.code_hash));

      if (!matched) {
        await pool.query(
          `UPDATE loan_solutions_password_resets SET attempts = attempts + 1 WHERE id = $1;`,
          [row.id]
        );
        return res.status(400).json({ error: 'Invalid reset code. Please check and try again.' });
      }

      const newHash = hashPassword(newPassword);
      await pool.query(
        `UPDATE loan_solutions_users SET password_hash = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [row.user_id, newHash]
      );
      await pool.query(
        `UPDATE loan_solutions_password_resets SET used_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [row.id]
      );

      res.json({ success: true, message: 'Password updated successfully. You can now login.' });
    } catch (error) {
      console.error('[MobileAuth] Reset password error:', error.message);
      res.status(500).json({ error: 'Unable to reset password right now.' });
    }
  });

  // Enforce active status & refresh last_active_at on every /api/mobile/* call
  router.use('/mobile', requireMobileAuth, createMobileActivityGuard(pool));

  // GET /api/admin/users (App Users list with last active timestamp & active/deactivated status)
  router.get('/admin/users', requireCallingAdminAuth, async (req, res) => {
    try {
      const { page, pageSize } = parsePaginationParams(req.query);
      const search = String(req.query.search ?? '').trim();
      const status = String(req.query.status ?? '').trim().toLowerCase();

      const conditions = [];
      const params = [];
      if (search) {
        params.push(`%${search}%`);
        conditions.push(`(full_name ILIKE $${params.length} OR phone ILIKE $${params.length} OR email ILIKE $${params.length})`);
      }
      if (status === 'active') conditions.push('is_active = TRUE');
      else if (status === 'inactive' || status === 'deactivated') conditions.push('is_active = FALSE');

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const [countRes, statsRes] = await Promise.all([
        pool.query(`SELECT COUNT(*)::int AS total FROM loan_solutions_users ${whereClause};`, params),
        pool.query(`
          SELECT
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active,
            COUNT(*) FILTER (WHERE is_active = FALSE)::int AS inactive
          FROM loan_solutions_users;
        `)
      ]);

      const total = countRes.rows[0]?.total ?? 0;
      const pagination = buildPaginationMeta(page, pageSize, total);
      const offset = (pagination.page - 1) * pagination.pageSize;

      const listRes = await pool.query(
        `
          SELECT ${USER_SELECT_COLS}, updated_at
          FROM loan_solutions_users
          ${whereClause}
          ORDER BY last_active_at DESC NULLS LAST, created_at DESC, id DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2};
        `,
        [...params, pagination.pageSize, offset]
      );

      res.json({
        users: listRes.rows.map((r) => ({ ...sanitizeUser(r), updatedAt: r.updated_at })),
        stats: statsRes.rows[0] || { total: 0, active: 0, inactive: 0 },
        pagination
      });
    } catch (error) {
      console.error('[AdminUsers] List error:', error.message);
      res.status(500).json({ error: 'Failed to load app users.' });
    }
  });

  // PATCH /api/admin/users/:id/status (Activate or Deactivate app user)
  router.patch('/admin/users/:id/status', requireCallingAdminAuth, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      if (typeof req.body?.isActive !== 'boolean') {
        return res.status(400).json({ error: 'isActive boolean is required.' });
      }
      const isActive = req.body.isActive;

      const existing = await pool.query(
        `SELECT id, phone, role FROM loan_solutions_users WHERE id = $1 LIMIT 1;`,
        [id]
      );
      if (existing.rowCount === 0) {
        return res.status(404).json({ error: 'User not found.' });
      }

      const primaryAdminPhone = normalizeMobilePhone(process.env.MOBILE_ADMIN_PHONE || '9198496753');
      if (!isActive && (Number(req.callingAdmin?.id) === id || existing.rows[0].phone === primaryAdminPhone)) {
        return res.status(400).json({ error: 'Primary admin account cannot be deactivated.' });
      }

      const updated = await pool.query(
        `UPDATE loan_solutions_users SET is_active = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING ${USER_SELECT_COLS}, updated_at;`,
        [id, isActive]
      );
      res.json({
        success: true,
        user: { ...sanitizeUser(updated.rows[0]), updatedAt: updated.rows[0].updated_at }
      });
    } catch (error) {
      console.error('[AdminUsers] Status error:', error.message);
      res.status(500).json({ error: 'Failed to update user status.' });
    }
  });

  // GET /api/mobile/me
  router.get('/mobile/me', requireMobileAuth, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT ${USER_SELECT_COLS} FROM loan_solutions_users WHERE id = $1 LIMIT 1;`,
        [req.mobileUser.id]
      );
      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Account not found.' });
      }
      res.json({ user: sanitizeUser(result.rows[0]) });
    } catch (error) {
      console.error('[MobileAPI] GET /me error:', error.message);
      res.status(500).json({ error: 'Failed to load profile.' });
    }
  });

  // PATCH /api/mobile/me
  router.patch('/mobile/me', requireMobileAuth, async (req, res) => {
    try {
      const setClauses = ['updated_at = CURRENT_TIMESTAMP'];
      const params = [req.mobileUser.id];

      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'fullName')) {
        const name = String(req.body.fullName ?? '').trim().slice(0, 255);
        if (!name) return res.status(400).json({ error: 'Full name cannot be empty.' });
        params.push(name);
        setClauses.push(`full_name = $${params.length}`);
      }
      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'email')) {
        const email = String(req.body.email ?? '').trim().toLowerCase().slice(0, 255);
        if (!isValidEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
        params.push(email);
        setClauses.push(`email = $${params.length}`);
      }
      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'phone')) {
        const phone = normalizeMobilePhone(req.body.phone);
        if (phone.length !== 10) return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
        params.push(phone);
        setClauses.push(`phone = $${params.length}`);
      }
      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'notificationsEnabled')) {
        params.push(Boolean(req.body.notificationsEnabled));
        setClauses.push(`notifications_enabled = $${params.length}`);
      }

      const result = await pool.query(
        `UPDATE loan_solutions_users SET ${setClauses.join(', ')} WHERE id = $1 RETURNING ${USER_SELECT_COLS};`,
        params
      );
      if (result.rowCount === 0) return res.status(404).json({ error: 'Account not found.' });

      const userRow = result.rows[0];
      const token = signMobileToken(userRow);
      res.json({ success: true, user: sanitizeUser(userRow), token });
    } catch (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'That mobile number or email is already linked to another account.' });
      }
      console.error('[MobileAPI] PATCH /me error:', error.message);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // GET /api/mobile/applications (user's own enquiries + referral leads)
  router.get('/mobile/applications', requireMobileAuth, async (req, res) => {
    try {
      const userId = req.mobileUser.id;
      const userPhone = req.mobileUser.phone;

      const [appsRes, refsRes] = await Promise.all([
        pool.query(
          `
            SELECT l.id, l.purpose, l.loan_amount, l.status, l.lender_partner, l.created_at, l.updated_at,
                   a.reference_no
            FROM leads l
            LEFT JOIN loan_solutions_applications a ON a.lead_id = l.id
            WHERE (l.user_id = $1 OR RIGHT(REGEXP_REPLACE(l.phone, '[^0-9]', '', 'g'), 10) = $2)
              AND COALESCE(l.source, 'web') <> 'mobile_referral'
            ORDER BY l.created_at DESC, l.id DESC
            LIMIT 50;
          `,
          [userId, userPhone]
        ),
        pool.query(
          `
            SELECT r.id, r.lead_id, r.friend_name, r.friend_phone, r.loan_type, r.loan_amount,
                   r.status AS referral_status, r.payout_note, r.created_at,
                   l.status AS lead_status
            FROM loan_solutions_referrals r
            LEFT JOIN leads l ON l.id = r.lead_id
            WHERE r.referrer_user_id = $1
            ORDER BY r.created_at DESC, r.id DESC
            LIMIT 50;
          `,
          [userId]
        )
      ]);

      const applications = appsRes.rows.map((row) => {
        const badge = getMobileStatusBadge(row.status);
        const dt = formatDateTimePartsIST(row.created_at);
        const amt = Number(row.loan_amount);
        return {
          leadId: row.id,
          id: formatRefNo(row.id, row.created_at, row.reference_no),
          loanType: String(row.purpose || '').toLowerCase() === 'general' ? 'General Enquiry' : (row.purpose || 'General Enquiry'),
          icon: getIconForLoanType(row.purpose),
          status: badge.label,
          statusKey: badge.key,
          date: dt.date,
          time: dt.time,
          amount: Number.isFinite(amt) && amt > 0
            ? `₹ ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amt)}`
            : 'N/A'
        };
      });

      const referrals = refsRes.rows.map((row) => {
        const leadStatus = String(row.lead_status || '').toLowerCase();
        const isConverted = leadStatus === 'disbursed' || row.referral_status === 'converted';
        const isClosed = ['rejected', 'not_interested', 'closed'].includes(leadStatus);
        const amt = Number(row.loan_amount);
        let amtLabel = '';
        if (Number.isFinite(amt) && amt >= 100000) {
          amtLabel = `₹${(amt / 100000).toFixed(amt % 100000 === 0 ? 0 : 1)} Lakh`;
        } else if (Number.isFinite(amt) && amt > 0) {
          amtLabel = `₹${new Intl.NumberFormat('en-IN').format(amt)}`;
        }
        return {
          id: `REF${String(row.id).padStart(4, '0')}`,
          name: row.friend_name,
          loanType: row.loan_type,
          amount: amtLabel,
          status: isConverted ? 'Converted' : isClosed ? 'Closed' : 'In Progress',
          payoutNote: isConverted ? (row.payout_note || 'You Earned\nup to 1% Payout') : ''
        };
      });

      res.json({ applications, referrals });
    } catch (error) {
      console.error('[MobileAPI] GET /applications error:', error.message);
      res.status(500).json({ error: 'Failed to load applications.' });
    }
  });

  // GET /api/mobile/applications/:id (accepts numeric leadId or LS2026... reference_no)
  router.get('/mobile/applications/:id', requireMobileAuth, async (req, res) => {
    try {
      const rawId = String(req.params.id ?? '').trim();
      const userId = req.mobileUser.id;
      const userPhone = req.mobileUser.phone;

      const isNumeric = /^\d+$/.test(rawId);
      const query = isNumeric
        ? `
            SELECT l.id, l.purpose, l.loan_amount, l.status, l.lender_partner, l.employment,
                   l.created_at, l.updated_at, a.reference_no, (a.id IS NOT NULL) AS has_app_details
            FROM leads l
            LEFT JOIN loan_solutions_applications a ON a.lead_id = l.id
            WHERE l.id = $1
              AND (l.user_id = $2 OR RIGHT(REGEXP_REPLACE(l.phone, '[^0-9]', '', 'g'), 10) = $3)
            LIMIT 1;
          `
        : `
            SELECT l.id, l.purpose, l.loan_amount, l.status, l.lender_partner, l.employment,
                   l.created_at, l.updated_at, a.reference_no, (a.id IS NOT NULL) AS has_app_details
            FROM leads l
            LEFT JOIN loan_solutions_applications a ON a.lead_id = l.id
            WHERE a.reference_no = $1
              AND (l.user_id = $2 OR RIGHT(REGEXP_REPLACE(l.phone, '[^0-9]', '', 'g'), 10) = $3)
            LIMIT 1;
          `;

      const leadRes = await pool.query(query, [isNumeric ? Number(rawId) : rawId, userId, userPhone]);
      if (leadRes.rowCount === 0) {
        return res.status(404).json({ error: 'Application not found.' });
      }

      const lead = leadRes.rows[0];
      res.json({ tracking: buildTrackingPayload(lead) });
    } catch (error) {
      console.error('[MobileAPI] GET /applications/:id error:', error.message);
      res.status(500).json({ error: 'Failed to load tracking details.' });
    }
  });

  // POST /api/mobile/applications (creates leads + loan_solutions_applications atomically + Telegram alert)
  router.post('/mobile/applications', requireMobileAuth, async (req, res) => {
    const client = await pool.connect();
    try {
      const b = req.body || {};
      const fullName = String(b.fullName ?? '').trim().slice(0, 255);
      const phone = normalizeMobilePhone(b.phone || req.mobileUser.phone);
      const email = String(b.email ?? '').trim().toLowerCase().slice(0, 255);
      const loanType = String(b.loanType ?? b.purpose ?? '').trim().slice(0, 120);
      const rawAmt = String(b.amount ?? b.loanAmount ?? '').trim();
      const cleanedAmt = rawAmt.replace(/[^0-9.]/g, '');
      const loanAmount = Number(cleanedAmt);

      if (!fullName || phone.length !== 10 || !loanType || rawAmt.startsWith('-') || !cleanedAmt || !Number.isFinite(loanAmount) || loanAmount <= 0) {
        return res.status(400).json({ error: 'Name, valid 10-digit mobile, loan type, and loan amount are required.' });
      }

      const employment = String(b.employmentType ?? b.employment ?? '').trim().slice(0, 100);
      const monthlyIncome = b.monthlyIncome ? Number(String(b.monthlyIncome).replace(/[^0-9.]/g, '')) || null : null;
      const propertyValue = b.propertyValue ? Number(String(b.propertyValue).replace(/[^0-9.]/g, '')) || null : null;
      const existingEmi = b.hasExistingEmi && b.existingEmiAmount
        ? Number(String(b.existingEmiAmount).replace(/[^0-9.]/g, '')) || null
        : null;

      await client.query('BEGIN');

      const leadInsert = await client.query(
        `
          INSERT INTO leads (
            full_name, email, phone, loan_amount, purpose, address, pincode, employment,
            monthly_income, user_id, source, telegram_next_retry_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'mobile_app', CURRENT_TIMESTAMP)
          RETURNING id, full_name, email, phone, loan_amount, purpose, address, pincode,
                    employment, promo_code, status, created_at, telegram_attempts;
        `,
        [
          fullName,
          email || '',
          phone,
          loanAmount,
          loanType,
          String(b.city ?? '').trim().slice(0, 255),
          String(b.pincode ?? '').trim().slice(0, 20),
          employment,
          monthlyIncome,
          req.mobileUser.id
        ]
      );

      const savedLead = leadInsert.rows[0];
      const refNo = formatRefNo(savedLead.id, savedLead.created_at);

      await client.query(
        `
          INSERT INTO loan_solutions_applications (
            user_id, lead_id, reference_no, dob, gender, marital_status, nationality,
            company_name, designation, property_type, property_value, has_existing_emi, existing_emi_amount
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13);
        `,
        [
          req.mobileUser.id,
          savedLead.id,
          refNo,
          String(b.dob ?? '').trim().slice(0, 20) || null,
          String(b.gender ?? '').trim().slice(0, 20) || null,
          String(b.maritalStatus ?? '').trim().slice(0, 30) || null,
          String(b.nationality ?? 'Indian').trim().slice(0, 40) || 'Indian',
          String(b.companyName ?? '').trim().slice(0, 150) || null,
          String(b.designation ?? '').trim().slice(0, 120) || null,
          String(b.propertyType ?? '').trim().slice(0, 80) || null,
          propertyValue,
          Boolean(b.hasExistingEmi),
          existingEmi
        ]
      );

      const exCall = await client.query(
        `SELECT id FROM loan_solutions_calling_data WHERE customer_lead_id = $1 OR (RIGHT(REGEXP_REPLACE(phone, '[^0-9]', '', 'g'), 10) = $2 AND is_archived = FALSE) ORDER BY updated_at DESC LIMIT 1;`,
        [savedLead.id, phone]
      );
      if (exCall.rowCount > 0) {
        await client.query(
          `UPDATE loan_solutions_calling_data SET customer_lead_id = COALESCE(customer_lead_id, $2), is_direct_customer_enquiry = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
          [exCall.rows[0].id, savedLead.id]
        );
      } else {
        await client.query(
          `
            INSERT INTO loan_solutions_calling_data (
              full_name, phone, email, city, loan_type, loan_amount, employment_type,
              source, status, customer_lead_id, is_direct_customer_enquiry
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, 'customer_app', 'new', $8, TRUE);
          `,
          [fullName, phone, email || null, String(b.city ?? '').trim().slice(0, 100) || null, loanType, loanAmount, employment || null, savedLead.id]
        );
      }

      await client.query('COMMIT');
      invalidateStatsCache();

      // Send Telegram alert outside DB transaction
      try {
        await deliverLeadNotification(pool, savedLead);
      } catch (err) {
        console.warn(`[MobileAPI] Telegram notify failed for lead #${savedLead.id}:`, err.message);
      }

      res.status(201).json({
        success: true,
        leadId: savedLead.id,
        refNo,
        loanCategory: loanType
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[MobileAPI] POST /applications error:', error.message);
      res.status(500).json({ error: 'Unable to submit application right now.' });
    } finally {
      client.release();
    }
  });

  // POST /api/mobile/referrals (creates leads + loan_solutions_referrals atomically + Telegram alert)
  router.post('/mobile/referrals', requireMobileAuth, async (req, res) => {
    const client = await pool.connect();
    try {
      const friendName = String(req.body?.friendName ?? '').trim().slice(0, 255);
      const friendPhone = normalizeMobilePhone(req.body?.friendPhone);
      const loanType = String(req.body?.loanType ?? '').trim().slice(0, 100);
      const rawAmt = String(req.body?.loanAmount ?? '').trim();
      const cleanedAmt = rawAmt.replace(/[^0-9.]/g, '');
      const loanAmount = Number(cleanedAmt);

      if (!friendName || friendPhone.length !== 10 || !loanType || rawAmt.startsWith('-') || !cleanedAmt || !Number.isFinite(loanAmount) || loanAmount <= 0) {
        return res.status(400).json({ error: 'Friend name, 10-digit mobile, loan type, and loan amount are required.' });
      }

      await client.query('BEGIN');

      const leadInsert = await client.query(
        `
          INSERT INTO leads (
            full_name, email, phone, loan_amount, purpose, address, pincode, employment, promo_code,
            user_id, source, telegram_next_retry_at
          )
          VALUES ($1, '', $2, $3, $4, '', '', '', 'REFERRAL', $5, 'mobile_referral', CURRENT_TIMESTAMP)
          RETURNING id, full_name, email, phone, loan_amount, purpose, address, pincode,
                    employment, promo_code, status, created_at, telegram_attempts;
        `,
        [friendName, friendPhone, loanAmount, loanType, req.mobileUser.id]
      );

      const savedLead = leadInsert.rows[0];
      const refInsert = await client.query(
        `
          INSERT INTO loan_solutions_referrals (referrer_user_id, lead_id, friend_name, friend_phone, loan_type, loan_amount)
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING id, status, created_at;
        `,
        [req.mobileUser.id, savedLead.id, friendName, friendPhone, loanType, loanAmount]
      );

      await client.query('COMMIT');
      invalidateStatsCache();

      try {
        await deliverLeadNotification(pool, savedLead);
      } catch (err) {
        console.warn(`[MobileAPI] Telegram notify failed for referral lead #${savedLead.id}:`, err.message);
      }

      res.status(201).json({
        success: true,
        referralId: refInsert.rows[0].id,
        leadId: savedLead.id
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[MobileAPI] POST /referrals error:', error.message);
      res.status(500).json({ error: 'Unable to submit referral right now.' });
    } finally {
      client.release();
    }
  });

  // POST /api/mobile/app-invite
  router.post('/mobile/app-invite', requireMobileAuth, async (req, res) => {
    try {
      const friendEmail = String(req.body?.friendEmail ?? '').trim().toLowerCase().slice(0, 255);
      if (!isValidEmail(friendEmail)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }

      const result = await pool.query(
        `INSERT INTO loan_solutions_app_invitations (referrer_user_id, friend_email) VALUES ($1, $2) RETURNING id, created_at;`,
        [req.mobileUser.id, friendEmail]
      );
      res.status(201).json({ success: true, inviteId: result.rows[0].id });
    } catch (error) {
      console.error('[MobileAPI] POST /app-invite error:', error.message);
      res.status(500).json({ error: 'Unable to record invitation right now.' });
    }
  });

  // POST /api/mobile/applications/:id/callback
  router.post('/mobile/applications/:id/callback', requireMobileAuth, async (req, res) => {
    try {
      const rawId = String(req.params.id ?? '').trim();
      const preferredSlot = String(req.body?.preferredSlot ?? 'Morning 10–1').trim().slice(0, 60);
      const note = String(req.body?.note ?? '').trim().slice(0, 400);
      const userId = req.mobileUser.id;
      const userPhone = req.mobileUser.phone;
      const isNumeric = /^\d+$/.test(rawId);

      const leadRes = await pool.query(
        isNumeric
          ? `SELECT l.id, l.full_name, l.email, l.phone, l.loan_amount, l.purpose, l.address, l.employment, a.reference_no FROM leads l LEFT JOIN loan_solutions_applications a ON a.lead_id = l.id WHERE l.id = $1 AND (l.user_id = $2 OR RIGHT(REGEXP_REPLACE(l.phone, '[^0-9]', '', 'g'), 10) = $3) LIMIT 1;`
          : `SELECT l.id, l.full_name, l.email, l.phone, l.loan_amount, l.purpose, l.address, l.employment, a.reference_no FROM leads l LEFT JOIN loan_solutions_applications a ON a.lead_id = l.id WHERE a.reference_no = $1 AND (l.user_id = $2 OR RIGHT(REGEXP_REPLACE(l.phone, '[^0-9]', '', 'g'), 10) = $3) LIMIT 1;`,
        [isNumeric ? Number(rawId) : rawId, userId, userPhone]
      );
      if (leadRes.rowCount === 0) {
        return res.status(404).json({ error: 'Application not found.' });
      }
      const lead = leadRes.rows[0];

      await pool.query(
        `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'callback_request', $2, $3);`,
        [lead.id, `Customer callback requested (${preferredSlot})${note ? `: ${note}` : ''}`, req.mobileUser.fullName || 'Customer']
      );

      await pool.query(
        `INSERT INTO loan_solutions_customer_notifications (user_id, lead_id, title, body, type) VALUES ($1, $2, $3, $4, 'callback');`,
        [
          userId,
          lead.id,
          'Callback Request Confirmed',
          `Our loan advisor will reach out regarding your ${lead.purpose || 'loan'} enquiry (${preferredSlot}).`
        ]
      );

      // Sync callback into loan_solutions_calling_data so Super Admin can see & assign it
      const normPhone = normalizeMobilePhone(lead.phone || userPhone);
      const staffMatch = await pool.query(
        `SELECT id, assigned_admin_id FROM loan_solutions_calling_data WHERE customer_lead_id = $1 OR (RIGHT(REGEXP_REPLACE(phone, '[^0-9]', '', 'g'), 10) = $2 AND is_archived = FALSE) ORDER BY updated_at DESC LIMIT 1;`,
        [lead.id, normPhone]
      );
      let callingLeadId = null;
      if (staffMatch.rowCount > 0) {
        callingLeadId = staffMatch.rows[0].id;
        await pool.query(
          `
            UPDATE loan_solutions_calling_data
            SET customer_lead_id = COALESCE(customer_lead_id, $2),
                is_direct_customer_enquiry = TRUE,
                callback_requested = TRUE,
                callback_slot = $3,
                callback_note = CASE WHEN $4 <> '' THEN $4 ELSE callback_note END,
                callback_requested_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $1;
          `,
          [callingLeadId, lead.id, preferredSlot, note]
        );
        if (staffMatch.rows[0].assigned_admin_id) {
          await pool.query(
            `INSERT INTO loan_solutions_staff_notifications (user_id, title, body, type, entity_id) VALUES ($1, $2, $3, 'callback', $4);`,
            [
              staffMatch.rows[0].assigned_admin_id,
              `Callback Requested: ${lead.full_name}`,
              `Customer requested a callback (${preferredSlot})${note ? ` — ${note}` : ''}.`,
              String(callingLeadId)
            ]
          );
        }
      } else {
        const insCall = await pool.query(
          `
            INSERT INTO loan_solutions_calling_data (
              full_name, phone, email, city, loan_type, loan_amount, employment_type,
              source, status, customer_lead_id, is_direct_customer_enquiry,
              callback_requested, callback_slot, callback_note, callback_requested_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, 'customer_app', 'new', $8, TRUE, TRUE, $9, $10, CURRENT_TIMESTAMP)
            RETURNING id;
          `,
          [
            lead.full_name || req.mobileUser.fullName || 'Customer',
            normPhone,
            lead.email || null,
            lead.address || null,
            lead.purpose || 'General',
            lead.loan_amount || null,
            lead.employment || null,
            lead.id,
            preferredSlot,
            note || null
          ]
        );
        callingLeadId = insCall.rows[0]?.id || null;
      }

      emitStaffEvent('customer_callback', { callingLeadId, customerLeadId: lead.id, preferredSlot });

      res.status(201).json({ success: true, message: `Callback scheduled (${preferredSlot}).` });
    } catch (error) {
      console.error('[MobileAPI] POST /callback error:', error.message);
      res.status(500).json({ error: 'Unable to submit callback request.' });
    }
  });

  // GET /api/mobile/notifications
  router.get('/mobile/notifications', requireMobileAuth, async (req, res) => {
    try {
      const r = await pool.query(
        `SELECT id, lead_id, title, body, type, is_read, created_at FROM loan_solutions_customer_notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50;`,
        [req.mobileUser.id]
      );
      const unreadCount = r.rows.filter((x) => !x.is_read).length;
      res.json({ notifications: r.rows, unreadCount });
    } catch (error) {
      console.error('[MobileAPI] GET /notifications error:', error.message);
      res.status(500).json({ error: 'Failed to load notifications.' });
    }
  });

  // PATCH /api/mobile/notifications/read
  router.patch('/mobile/notifications/read', requireMobileAuth, async (req, res) => {
    try {
      await pool.query(`UPDATE loan_solutions_customer_notifications SET is_read = TRUE WHERE user_id = $1;`, [req.mobileUser.id]);
      res.json({ success: true });
    } catch (error) {
      console.error('[MobileAPI] PATCH /notifications/read error:', error.message);
      res.status(500).json({ error: 'Failed to mark notifications read.' });
    }
  });

  return router;
}

module.exports = { createMobileRouter };

