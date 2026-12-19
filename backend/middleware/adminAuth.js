const crypto = require('crypto');

const TOKEN_TTL_SECONDS = 12 * 60 * 60; // 12 hours

function getAuthConfig(env = process.env) {
  const adminPassword = String(env.ADMIN_PASSWORD ?? '');
  const signingSecret = String(env.JWT_SECRET ?? '').trim();
  const missing = [];
  if (!adminPassword) missing.push('ADMIN_PASSWORD');
  if (!signingSecret) missing.push('JWT_SECRET');

  return {
    configured: missing.length === 0,
    missing,
    adminPassword,
    signingSecret
  };
}

function timingSafeMatch(input, expected) {
  const a = Buffer.from(String(input ?? ''), 'utf8');
  const b = Buffer.from(String(expected ?? ''), 'utf8');
  if (a.length !== b.length) {
    // Still run a dummy comparison to avoid leaking length trivially
    const dummy = Buffer.alloc(b.length);
    crypto.timingSafeEqual(dummy, b);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input) {
  const normalized = String(input ?? '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signToken(payload, secret, ttlSeconds = TOKEN_TTL_SECONDS) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const nowSec = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: nowSec,
      exp: nowSec + ttlSeconds
    })
  );
  const signingInput = `${header}.${body}`;
  const signature = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${signingInput}.${signature}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== 'string' || !secret) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const signingInput = `${header}.${body}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  if (!timingSafeMatch(signature, expectedSig)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(body));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function requireAdminAuth(req, res, next) {
  const config = getAuthConfig();
  if (!config.configured) {
    return res.status(503).json({
      error: 'Admin access is not configured on the server.'
    });
  }

  const authHeader = String(req.headers.authorization ?? '');
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token, config.signingSecret);
  if (!payload || payload.role !== 'admin') {
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }

  req.admin = payload;
  next();
}

module.exports = {
  TOKEN_TTL_SECONDS,
  getAuthConfig,
  timingSafeMatch,
  signToken,
  verifyToken,
  requireAdminAuth
};

