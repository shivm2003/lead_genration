const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeMobilePhone,
  isValidEmail,
  hashPassword,
  verifyPassword,
  hashResetCode,
  signMobileToken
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
