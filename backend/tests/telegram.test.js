const test = require('node:test');
const assert = require('node:assert/strict');

const {
  escapeHtml,
  formatIndianAmount,
  normalizePhoneForWhatsApp,
  normalizeLeadForDisplay,
  buildTelegramLeadHtml,
  buildLeadShareTemplates,
  TELEGRAM_MAX_LENGTH
} = require('../services/leadTemplates');
const {
  redactSecret,
  classifyTelegramFailure,
  sendTelegramMessage
} = require('../services/telegram');
const { computeBackoffSeconds } = require('../services/leadNotifier');
const {
  timingSafeMatch,
  signToken,
  verifyToken
} = require('../middleware/adminAuth');

test('escapeHtml escapes HTML entities safely', () => {
  assert.equal(escapeHtml('A & B <script>"x"</script>'), 'A &amp; B &lt;script&gt;"x"&lt;/script&gt;');
});

test('formatIndianAmount formats INR values with Indian grouping', () => {
  assert.equal(formatIndianAmount(500000), '₹5,00,000');
  assert.equal(formatIndianAmount('12,50,000'), '₹12,50,000');
});

test('normalizePhoneForWhatsApp prefixes 91 for 10-digit Indian numbers', () => {
  assert.equal(normalizePhoneForWhatsApp('98765 43210'), '919876543210');
  assert.equal(normalizePhoneForWhatsApp('+91 9876543210'), '919876543210');
  assert.equal(normalizePhoneForWhatsApp('09876543210'), '919876543210');
});

test('buildTelegramLeadHtml formats Quick Lead without placeholders', () => {
  const html = buildTelegramLeadHtml({
    id: 42,
    full_name: 'Quick Lead',
    email: 'pending@user.com',
    phone: '9876543210',
    loan_amount: 500000,
    purpose: 'General',
    pincode: '000000',
    created_at: '2026-12-19T09:30:00Z'
  });

  assert.match(html, /New Quick Lead \(#42\)/);
  assert.match(html, /₹5,00,000/);
  assert.match(html, /https:\/\/wa\.me\/919876543210/);
  assert.doesNotMatch(html, /pending@user\.com/);
  assert.doesNotMatch(html, /000000/);
});

test('buildTelegramLeadHtml escapes user fields and caps length', () => {
  const longCity = 'A'.repeat(5000);
  const html = buildTelegramLeadHtml({
    id: 99,
    full_name: 'Ramesh <Admin> & Co',
    email: 'ramesh@example.com',
    phone: '+91 9876543210',
    loan_amount: 250000,
    purpose: 'Business Loan',
    address: longCity,
    pincode: '400001',
    employment: 'Self-Employed',
    promo_code: 'SAVE&WIN',
    created_at: '2026-12-19T09:30:00Z'
  });

  assert.match(html, /Ramesh &lt;Admin&gt; &amp; Co/);
  assert.match(html, /SAVE&amp;WIN/);
  assert.ok(html.length <= TELEGRAM_MAX_LENGTH);
});

test('buildLeadShareTemplates creates all 3 share variants', () => {
  const lead = {
    id: 101,
    full_name: 'Rahul Sharma',
    email: 'rahul@gmail.com',
    phone: '+91 98765 43210',
    loan_amount: 500000,
    purpose: 'Home Loan',
    address: 'Mumbai',
    pincode: '400001',
    employment: 'Salaried',
    promo_code: 'SAVE2026',
    status: 'pending',
    created_at: '2026-12-19T09:30:00Z'
  };

  const templates = buildLeadShareTemplates(lead);
  assert.match(templates.standard, /SAVE2026/);
  assert.match(templates.standard, /Rahul Sharma/);
  assert.doesNotMatch(templates.partner, /SAVE2026/); // partner brief excludes internal promo code
  assert.match(templates.partner, /Lead Ref: #101/);
  assert.match(templates.applicant, /Hello Rahul Sharma/);
  assert.match(templates.applicant, /Ref #101/);

  const info = normalizeLeadForDisplay(lead);
  assert.equal(info.isQuickLead, false);
  assert.equal(info.location, 'Mumbai - 400001');
});

test('redactSecret strips bot token from errors', () => {
  const token = '123456:FAKE_SECRET_TOKEN';
  assert.equal(
    redactSecret(`POST https://api.telegram.org/bot${token}/sendMessage failed`, token),
    'POST https://api.telegram.org/bot[REDACTED]/sendMessage failed'
  );
});

test('classifyTelegramFailure handles 429, 500, 403, and 400', () => {
  const r429 = classifyTelegramFailure(429, { description: 'Too Many Requests', parameters: { retry_after: 45 } });
  assert.equal(r429.retryable, true);
  assert.equal(r429.retryAfterSec, 45);

  const r500 = classifyTelegramFailure(500, { description: 'Internal error' });
  assert.equal(r500.retryable, true);

  const r403 = classifyTelegramFailure(403, { description: 'Forbidden: bot was blocked' });
  assert.equal(r403.retryable, true);
  assert.equal(r403.isConfigError, true);

  const r400 = classifyTelegramFailure(400, { description: 'Bad Request: message is empty' });
  assert.equal(r400.retryable, false);
});

test('sendTelegramMessage handles success and redacts token on network error', async () => {
  const config = {
    configured: true,
    missing: [],
    token: '999:SUPER_SECRET',
    chatId: '6543226262',
    apiBaseUrl: 'https://api.telegram.org',
    timeoutMs: 2000,
    maxAttempts: 5
  };

  const okResult = await sendTelegramMessage('<b>Hello</b>', {
    config,
    httpPost: async (url, payload) => {
      assert.equal(payload.chat_id, '6543226262');
      assert.equal(payload.parse_mode, 'HTML');
      assert.match(url, /\/sendMessage$/);
      return {
        statusCode: 200,
        rawBody: JSON.stringify({ ok: true, result: { message_id: 777 } })
      };
    }
  });
  assert.equal(okResult.ok, true);
  assert.equal(okResult.messageId, 777);

  const failResult = await sendTelegramMessage('<b>Hello</b>', {
    config,
    httpPost: async (url) => {
      throw new Error(`Failed calling ${url}`);
    }
  });
  assert.equal(failResult.ok, false);
  assert.equal(failResult.retryable, true);
  assert.doesNotMatch(failResult.error, /SUPER_SECRET/);
  assert.match(failResult.error, /\[REDACTED\]/);
});

test('computeBackoffSeconds applies exponential backoff and honors retryAfterSec', () => {
  assert.equal(computeBackoffSeconds(1), 15);
  assert.equal(computeBackoffSeconds(2), 30);
  assert.equal(computeBackoffSeconds(3), 60);
  assert.equal(computeBackoffSeconds(1, 120), 120);
  assert.equal(computeBackoffSeconds(20), 3600);
});

test('adminAuth signs, verifies, rejects tampering and expiry', () => {
  const secret = 'test-signing-secret';
  const token = signToken({ role: 'admin' }, secret, 60);
  const payload = verifyToken(token, secret);
  assert.equal(payload?.role, 'admin');

  assert.equal(verifyToken(token + 'x', secret), null);
  assert.equal(verifyToken(token, 'wrong-secret'), null);

  const expired = signToken({ role: 'admin' }, secret, -5);
  assert.equal(verifyToken(expired, secret), null);

  assert.equal(timingSafeMatch('abc', 'abc'), true);
  assert.equal(timingSafeMatch('abc', 'abd'), false);
  assert.equal(timingSafeMatch('abc', 'abcd'), false);
});

