const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeMobilePhone,
  isValidEmail,
  hashPassword,
  verifyPassword,
  hashResetCode,
  signMobileToken,
  sanitizeUser,
  createMobileActivityGuard
} = require('../middleware/mobileAuth');
const { verifyToken } = require('../middleware/adminAuth');
const {
  formatRefNo,
  getMobileStatusBadge,
  buildTrackingPayload
} = require('../services/mobileTracking');

test('normalizeMobilePhone handles +91, spaces, and rejects short numbers', () => {
  assert.equal(normalizeMobilePhone('+91 98765 43210'), '9876543210');
  assert.equal(normalizeMobilePhone('09876543210'), '9876543210');
  assert.equal(normalizeMobilePhone('9876543210'), '9876543210');
  assert.equal(normalizeMobilePhone('12345'), '');
});

test('hashPassword and verifyPassword use salted scrypt securely', () => {
  const h1 = hashPassword('MyPass123!');
  const h2 = hashPassword('MyPass123!');
  assert.notEqual(h1, h2); // random per-user salt
  assert.equal(verifyPassword('MyPass123!', h1), true);
  assert.equal(verifyPassword('WrongPass!', h1), false);
  assert.equal(verifyPassword('', h1), false);
});

test('mobile JWT is strictly isolated from admin role', () => {
  const secret = 'unit-test-secret';
  const token = signMobileToken({ id: 42, phone: '9876543210' }, secret);
  const payload = verifyToken(token, secret);
  assert.equal(payload.role, 'mobile_user');
  assert.equal(payload.sub, 42);
  assert.equal(payload.phone, '9876543210');
  assert.notEqual(payload.role, 'admin');
});

test('hashResetCode is deterministic for same phone/code and varies by code', () => {
  const a = hashResetCode('+91 9876543210', '123456', 'sec');
  const b = hashResetCode('9876543210', '123456', 'sec');
  const c = hashResetCode('9876543210', '654321', 'sec');
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('isValidEmail validates basic email formats', () => {
  assert.equal(isValidEmail('user@example.com'), true);
  assert.equal(isValidEmail('bad-email'), false);
});

test('buildTrackingPayload maps pipeline statuses accurately', () => {
  const ref = formatRefNo(28, '2026-12-24T00:00:00Z');
  assert.equal(ref, 'LS2026000028');

  const qual = buildTrackingPayload({
    id: 28,
    purpose: 'Home Loan',
    loan_amount: 2500000,
    status: 'qualified',
    lender_partner: 'HDFC Bank',
    created_at: '2026-12-24T04:00:00Z',
    updated_at: '2026-12-24T06:00:00Z'
  });
  assert.equal(qual.refNo, 'LS2026000028');
  assert.equal(qual.steps[0].state, 'done');
  assert.equal(qual.steps[1].state, 'done');
  assert.equal(qual.steps[2].state, 'current');
  assert.equal(qual.steps[3].state, 'pending');
  assert.match(qual.timeline[2].desc, /HDFC Bank/);

  assert.equal(getMobileStatusBadge('disbursed').label, 'Disbursed');
  assert.equal(getMobileStatusBadge('approved').key, 'approved');
  assert.equal(getMobileStatusBadge('rejected').key, 'rejected');
});

test('sanitizeUser and activity guard handle is_active and last_active_at cleanly', async () => {
  const ts = '2026-12-24T18:00:00.000Z';
  const s = sanitizeUser({ id: 5, full_name: 'Asha', phone: '9876543210', email: 'a@b.com', is_active: false, last_active_at: ts });
  assert.equal(s.isActive, false);
  assert.equal(s.lastActiveAt, ts);

  const makeRes = () => {
    const out = { statusCode: 200, body: null };
    out.status = (c) => { out.statusCode = c; return out; };
    out.json = (b) => { out.body = b; return out; };
    return out;
  };

  // Deactivated user blocked with 403
  const guardInactive = createMobileActivityGuard({
    query: async () => ({ rowCount: 1, rows: [{ is_active: false, last_active_at: ts }] })
  });
  const res403 = makeRes();
  let called = false;
  await guardInactive({ mobileUser: { id: 5 } }, res403, () => { called = true; });
  assert.equal(called, false);
  assert.equal(res403.statusCode, 403);

  // Active user with stale timestamp updates last_active_at
  const writes = [];
  const guardStale = createMobileActivityGuard({
    query: async (sql) => {
      if (/SELECT/i.test(sql)) {
        return { rowCount: 1, rows: [{ is_active: true, last_active_at: new Date(Date.now() - 120000).toISOString() }] };
      }
      writes.push(sql);
      return { rowCount: 1, rows: [] };
    }
  });
  const resOk = makeRes();
  let okCalled = false;
  await guardStale({ mobileUser: { id: 5 } }, resOk, () => { okCalled = true; });
  assert.equal(okCalled, true);
  assert.equal(writes.length, 1);
  assert.match(writes[0], /UPDATE loan_solutions_users SET last_active_at/);

  // Active user with recent timestamp (<60s) skips extra DB write
  const recentWrites = [];
  const guardRecent = createMobileActivityGuard({
    query: async (sql) => {
      if (/SELECT/i.test(sql)) {
        return { rowCount: 1, rows: [{ is_active: true, last_active_at: new Date().toISOString() }] };
      }
      recentWrites.push(sql);
      return { rowCount: 1, rows: [] };
    }
  });
  let recentCalled = false;
  await guardRecent({ mobileUser: { id: 5 } }, makeRes(), () => { recentCalled = true; });
  assert.equal(recentCalled, true);
  assert.equal(recentWrites.length, 0);
});
