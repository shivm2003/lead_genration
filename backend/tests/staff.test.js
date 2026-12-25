const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeStaffRole,
  computeEffectiveStaffRole,
  sanitizeCallEventForAdmin,
  computeActivityState,
  renderWhatsAppTemplate,
  requireSuperAdmin
} = require('../services/staffAuth');
const { computeAutoDistribution } = require('../services/assignmentEngine');

test('normalizeStaffRole maps DB roles cleanly to SUPER_ADMIN, ADMIN, or null', () => {
  assert.equal(normalizeStaffRole('super_admin'), 'SUPER_ADMIN');
  assert.equal(normalizeStaffRole('admin'), 'SUPER_ADMIN');
  assert.equal(normalizeStaffRole('staff_admin'), 'ADMIN');
  assert.equal(normalizeStaffRole('user'), null);
  assert.equal(normalizeStaffRole(''), null);
});

test('computeEffectiveStaffRole enforces unchangeable fixed role + variable active_role', () => {
  // Both fixed & variable = staff_admin -> ADMIN
  assert.equal(computeEffectiveStaffRole('staff_admin', 'staff_admin'), 'ADMIN');
  // Fixed = staff_admin even if active_role tampered to super_admin -> STILL ADMIN!
  assert.equal(computeEffectiveStaffRole('staff_admin', 'super_admin'), 'ADMIN');
  // Fixed = super_admin + variable = staff_admin -> ADMIN interface & permissions!
  assert.equal(computeEffectiveStaffRole('super_admin', 'staff_admin'), 'ADMIN');
  // Fixed = super_admin + variable = super_admin -> SUPER_ADMIN!
  assert.equal(computeEffectiveStaffRole('super_admin', 'super_admin'), 'SUPER_ADMIN');
  // Customer role always null
  assert.equal(computeEffectiveStaffRole('user', 'super_admin'), null);
});

test('sanitizeCallEventForAdmin strictly hides internal audit timestamp, session_id & idempotency_key', () => {
  const sanitized = sanitizeCallEventForAdmin({
    id: 101,
    lead_id: 55,
    customer_name: 'Ravi Kumar',
    mobile_number: '9876543210',
    call_initiated_at: '2026-12-25T05:00:00.000Z',
    session_id: 9,
    idempotency_key: 'secret-key',
    call_outcome: 'CONNECTED',
    outcome_notes: 'Asked for docs'
  });

  assert.equal(sanitized.call_initiated_at, undefined);
  assert.equal(sanitized.callInitiatedAt, undefined);
  assert.equal(sanitized.session_id, undefined);
  assert.equal(sanitized.idempotency_key, undefined);
  assert.equal(sanitized.callOutcome, 'CONNECTED');
  assert.equal(sanitized.statusLabel, 'OUTCOME_RECORDED');
});

test('computeActivityState accurately classifies active, recently_inactive, and offline', () => {
  const now = Date.now();
  assert.equal(computeActivityState(new Date(now - 20_000).toISOString(), 'active', 90), 'active');
  assert.equal(computeActivityState(new Date(now - 120_000).toISOString(), 'active', 90), 'recently_inactive');
  assert.equal(computeActivityState(new Date(now - 500_000).toISOString(), 'active', 90), 'offline');
  assert.equal(computeActivityState(new Date().toISOString(), 'logged_out', 90), 'offline');
  assert.equal(computeActivityState(new Date().toISOString(), 'revoked', 90), 'offline');
});

test('renderWhatsAppTemplate substitutes all dynamic variables safely', () => {
  const out = renderWhatsAppTemplate(
    'Hello {{customer_name}}, {{admin_name}} from {{company_name}} ({{contact_number}}) re: {{loan_type}} of {{loan_amount}}.',
    {
      customerName: 'Asha',
      adminName: 'Rahul',
      companyName: 'Loan Solutions',
      contactNumber: '9123456789',
      loanType: 'Home Loan',
      loanAmount: 2500000
    }
  );
  assert.match(out, /Hello Asha, Rahul from Loan Solutions \(9123456789\) re: Home Loan of ₹25,00,000\./);
});

test('computeAutoDistribution supports workload, round_robin, equal, capacity & respects caps/exclusions', () => {
  const admins = [
    { id: 1, fullName: 'Rahul', activeCount: 10 },
    { id: 2, fullName: 'Amit', activeCount: 2 },
    { id: 3, fullName: 'Excluded', activeCount: 0 }
  ];

  const wl = computeAutoDistribution({
    leadIds: [101, 102, 103, 104],
    admins,
    algorithm: 'workload',
    maxLeadsPerAdmin: 12,
    excludedAdminIds: [3]
  });
  assert.equal(wl.assignments.length, 4);
  assert.equal(wl.unassigned.length, 0);
  // Amit (2) should receive all 4 because even 2+4=6 < Rahul (10)
  assert.equal(wl.assignments.filter((a) => a.adminId === 2).length, 4);

  const rr = computeAutoDistribution({
    leadIds: [1, 2, 3, 4],
    admins: [{ id: 1, fullName: 'A', activeCount: 0 }, { id: 2, fullName: 'B', activeCount: 0 }],
    algorithm: 'round_robin',
    roundRobinCursor: 0
  });
  assert.deepEqual(rr.assignments.map((x) => x.adminId), [1, 2, 1, 2]);
  assert.equal(rr.nextCursor, 0);

  // Capacity overflow leaves remaining leads unassigned rather than dropping them
  const capped = computeAutoDistribution({
    leadIds: [1, 2, 3, 4, 5],
    admins: [{ id: 1, fullName: 'A', activeCount: 0 }],
    algorithm: 'capacity',
    maxLeadsPerAdmin: 3
  });
  assert.equal(capped.assignments.length, 3);
  assert.deepEqual(capped.unassigned, [4, 5]);
});

test('requireSuperAdmin rejects ADMIN with 403 and allows SUPER_ADMIN', () => {
  const res = { code: 200, status(c) { this.code = c; return this; }, json() { return this; } };
  let called = false;
  requireSuperAdmin({ staff: { staffRole: 'ADMIN' } }, res, () => { called = true; });
  assert.equal(called, false);
  assert.equal(res.code, 403);

  let ok = false;
  requireSuperAdmin({ staff: { staffRole: 'SUPER_ADMIN' } }, res, () => { ok = true; });
  assert.equal(ok, true);
});

