const crypto = require('crypto');
const { signToken, verifyToken, timingSafeMatch } = require('./adminAuth');

const MOBILE_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const SCRYPT_KEYLEN = 64;

function normalizeMobilePhone(input) {
  const digits = String(input ?? '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length > 10) return digits.slice(-10);
  return '';
}

function isValidEmail(input) {
  const email = String(input ?? '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derivedHex = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex');
    return timingSafeMatch(derivedHex, keyHex);
  } catch {
    return false;
  }
}

function hashResetCode(phone, code, secret = '') {
  return crypto
    .createHmac('sha256', String(secret || 'ls_reset_fallback'))
    .update(`${normalizeMobilePhone(phone)}:${String(code ?? '').trim()}`)
    .digest('hex');
}

function getSigningSecret(env = process.env) {
  return String(env.JWT_SECRET ?? '').trim();
}

function isLegacyOrSuperAdmin(role) {
  const r = String(role || '').toLowerCase();
  return r === 'admin' || r === 'super_admin';
}

function signMobileToken(user, secret = getSigningSecret()) {
  const isAdmin = isLegacyOrSuperAdmin(user.role);
  return signToken(
    {
      role: isAdmin ? 'mobile_admin' : 'mobile_user',
      sub: Number(user.id),
      phone: normalizeMobilePhone(user.phone),
      name: String(user.full_name || '').trim()
    },
    secret,
    MOBILE_TOKEN_TTL_SECONDS
  );
}

function sanitizeUser(row) {
  if (!row) return null;
  const r = String(row.role || '').toLowerCase();
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    role: r === 'admin' || r === 'super_admin' ? 'admin' : r === 'staff_admin' ? 'staff_admin' : 'user',
    staffRole: r === 'admin' || r === 'super_admin' ? 'SUPER_ADMIN' : r === 'staff_admin' ? 'ADMIN' : null,
    employeeId: row.employee_id || null,
    dob: row.dob || '',
    gender: row.gender || '',
    maritalStatus: row.marital_status || '',
    nationality: row.nationality || 'Indian',
    employmentType: row.employment_type || '',
    monthlyIncome: row.monthly_income !== null && row.monthly_income !== undefined ? String(row.monthly_income) : '',
    companyName: row.company_name || '',
    designation: row.designation || '',
    verified: Boolean(row.is_verified),
    isActive: row.is_active !== false,
    lastActiveAt: row.last_active_at || null,
    notificationsEnabled: row.notifications_enabled !== false,
    createdAt: row.created_at
  };
}

function requireMobileAuth(req, res, next) {
  const secret = getSigningSecret();
  if (!secret) {
    return res.status(503).json({ error: 'Authentication is not configured on the server.' });
  }

  const authHeader = String(req.headers.authorization ?? '');
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Please sign in to continue.' });
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token, secret);
  if (
    !payload ||
    (payload.role !== 'mobile_user' && payload.role !== 'mobile_admin') ||
    !Number.isFinite(Number(payload.sub))
  ) {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }

  req.mobileUser = {
    id: Number(payload.sub),
    phone: normalizeMobilePhone(payload.phone),
    role: payload.role === 'mobile_admin' ? 'admin' : 'user',
    name: payload.name || ''
  };
  next();
}

// Accepts either web /leads admin token (role='admin') or mobile admin token (role='mobile_admin')
function requireCallingAdminAuth(req, res, next) {
  const secret = getSigningSecret();
  if (!secret) {
    return res.status(503).json({ error: 'Authentication is not configured on the server.' });
  }

  const authHeader = String(req.headers.authorization ?? '');
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Admin authentication required.' });
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token, secret);
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }

  if (payload.role !== 'admin' && payload.role !== 'mobile_admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }

  req.callingAdmin = {
    role: payload.role,
    id: payload.sub || null,
    name: payload.name || 'Shivam Mishra'
  };
  next();
}

// Checks user is still active in DB and throttles last_active_at updates (max 1 write / 60s)
function createMobileActivityGuard(pool) {
  return async (req, res, next) => {
    try {
      const userId = req.mobileUser?.id;
      if (!userId) return next();

      const result = await pool.query(
        `SELECT is_active, last_active_at FROM loan_solutions_users WHERE id = $1 LIMIT 1;`,
        [userId]
      );
      if (result.rowCount === 0) {
        return res.status(401).json({ error: 'Account not found. Please sign in again.' });
      }
      const row = result.rows[0];
      if (row.is_active === false) {
        return res.status(403).json({ error: 'Your account has been deactivated. Please contact support.' });
      }

      const lastTs = row.last_active_at ? new Date(row.last_active_at).getTime() : 0;
      if (!lastTs || Date.now() - lastTs > 60 * 1000) {
        await pool.query(
          `UPDATE loan_solutions_users SET last_active_at = CURRENT_TIMESTAMP WHERE id = $1;`,
          [userId]
        );
      }
      next();
    } catch (err) {
      console.error('[MobileAuth] Activity guard error:', err.message);
      res.status(500).json({ error: 'Unable to verify account status.' });
    }
  };
}

// Lightweight in-memory rate limiter for auth routes
function createSimpleRateLimiter({ maxRequests = 15, windowMs = 10 * 60 * 1000 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 5000) {
        for (const [k, v] of hits.entries()) {
          if (now > v.resetAt) hits.delete(k);
        }
      }
      return next();
    }

    if (entry.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many attempts. Please try again in a few minutes.' });
    }
    entry.count += 1;
    next();
  };
}

module.exports = {
  MOBILE_TOKEN_TTL_SECONDS,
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
};

