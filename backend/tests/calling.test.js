const test = require('node:test');
const assert = require('node:assert/strict');
const { signToken } = require('../middleware/adminAuth');

const {
  detectColumnMapping,
  parseCsvText,
  mapAndValidateRecords,
  validateCallingUpdate
} = require('../services/callingImport');
const {
  buildCallingFollowUpHtml,
  buildCallingActionKeyboard,
  buildCallingLoanTypeKeyboard
} = require('../services/leadTemplates');
const {
  extractCallingIdFromReplyPrompt,
  createTelegramBot
} = require('../services/telegramBot');
const { requireCallingAdminAuth, signMobileToken } = require('../middleware/mobileAuth');
const { seedAdminUser } = require('../services/seedAdmin');

test('detectColumnMapping recognizes common Excel header names', () => {
  const mapping = detectColumnMapping([
    'Customer Name',
    'Mobile Number',
    'Loan Type',
    'Amount',
    'City',
    'Comments'
  ]);
  assert.equal(mapping.fullName, 'Customer Name');
  assert.equal(mapping.phone, 'Mobile Number');
  assert.equal(mapping.loanType, 'Loan Type');
  assert.equal(mapping.loanAmount, 'Amount');
  assert.equal(mapping.city, 'City');
  assert.equal(mapping.remarks, 'Comments');
});

test('parseCsvText handles BOM, quoted commas, and trims blanks', () => {
  const csv = '\uFEFFName,Mobile Number,Remarks\r\n"Sharma, Raj",+91 9876543210,"Interested, call back"\r\n,,\r\n';
  const parsed = parseCsvText(csv);
  assert.deepEqual(parsed.headers, ['Name', 'Mobile Number', 'Remarks']);
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.records[0].Name, 'Sharma, Raj');
  assert.equal(parsed.records[0].Remarks, 'Interested, call back');
});

test('mapAndValidateRecords normalizes 10-digit phones, deduplicates, and skips invalid rows', () => {
  const mapping = { phone: 'Mobile', fullName: 'Name', loanAmount: 'Amount' };
  const records = [
    { Mobile: '+91 98765 43210', Name: 'Asha', Amount: '1500000' },
    { Mobile: '9876543210', Name: 'Asha Duplicate', Amount: '100000' },
    { Mobile: '9999988888', Name: 'Already In DB', Amount: '50000' },
    { Mobile: '12345', Name: 'Bad Phone', Amount: '50000' },
    { Mobile: '8888877777', Name: 'Negative Amt', Amount: '-2000' }
  ];
  const existing = new Set(['9999988888']);
  const out = mapAndValidateRecords(records, mapping, existing);

  assert.equal(out.valid.length, 2);
  assert.equal(out.valid[0].phone, '9876543210');
  assert.equal(out.valid[0].loanAmount, 1500000);
  assert.equal(out.valid[1].phone, '8888877777');
  assert.equal(out.valid[1].loanAmount, null);
  assert.equal(out.duplicateRows, 2);
  assert.equal(out.skippedRows, 1);
  assert.equal(out.skippedReasons.length, 1);
});

test('validateCallingUpdate enforces mandatory remark and follow-up date/time', () => {
  const missingRemark = validateCallingUpdate({ status: 'rejected', remarks: '  ' });
  assert.ok(missingRemark.errors.some((e) => /remark is required/i.test(e)));

  const missingFollowUp = validateCallingUpdate({ status: 'follow_up', remarks: 'Call at 5pm' });
  assert.ok(missingFollowUp.errors.some((e) => /follow-up date/i.test(e)));

  const negAmount = validateCallingUpdate({ status: 'new', loanAmount: '-5000' });
  assert.ok(negAmount.errors.some((e) => /positive number/i.test(e)));

  const validFollowUp = validateCallingUpdate({
    status: 'follow_up',
    loanType: 'Home Loan',
    remarks: 'Asked to call tomorrow',
    nextFollowUpAt: '2026-12-26T05:30:00.000Z'
  });
  assert.equal(validFollowUp.errors.length, 0);
  assert.equal(validFollowUp.updates.status, 'follow_up');
  assert.equal(validFollowUp.updates.loan_type, 'Home Loan');
});

test('calling Telegram card escapes HTML and all c*: callback_data fit 64 bytes', () => {
  const html = buildCallingFollowUpHtml({
    id: 42,
    full_name: 'Kiran & <Co>',
    phone: '9876543210',
    loan_type: 'Business Loan',
    loan_amount: 1200000,
    city: 'Pune',
    status: 'follow_up',
    remarks: 'Send checklist & terms',
    next_follow_up_at: '2026-12-26T05:30:00.000Z'
  });
  assert.match(html, /CALLING FOLLOW-UP — #C-42/);
  assert.match(html, /Kiran &amp; &lt;Co&gt;/);
  assert.match(html, /₹12,00,000/);
  assert.match(html, /Business Loan/);
  assert.match(html, /Send checklist &amp; terms/);

  const kbList = [
    buildCallingActionKeyboard({ id: 999999999, phone: '9876543210' }),
    buildCallingLoanTypeKeyboard(999999999)
  ];
  for (const kb of kbList) {
    for (const row of kb.inline_keyboard) {
      for (const btn of row) {
        if (btn.callback_data) {
          assert.ok(btn.callback_data.startsWith('c'), `Expected c* prefix: ${btn.callback_data}`);
          assert.ok(
            Buffer.byteLength(btn.callback_data, 'utf8') <= 64,
            `callback_data too long: ${btn.callback_data}`
          );
        }
      }
    }
  }
});

test('requireCallingAdminAuth allows admin & mobile_admin and rejects mobile_user with 403', () => {
  const secret = process.env.JWT_SECRET || 'test-jwt-secret-key';
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;

  const makeMockRes = () => {
    const out = { statusCode: 200, body: null };
    out.status = (c) => {
      out.statusCode = c;
      return out;
    };
    out.json = (b) => {
      out.body = b;
      return out;
    };
    return out;
  };

  try {
    const userTok = signMobileToken({ id: 10, phone: '9000000001', full_name: 'Normal User', role: 'user' });
    const reqUser = { headers: { authorization: `Bearer ${userTok}` } };
    const resUser = makeMockRes();
    let userNext = false;
    requireCallingAdminAuth(reqUser, resUser, () => { userNext = true; });
    assert.equal(userNext, false);
    assert.equal(resUser.statusCode, 403);

    const mobileAdminTok = signMobileToken({ id: 1, phone: '9198496753', full_name: 'Shivam Mishra', role: 'admin' });
    const reqAdmin = { headers: { authorization: `Bearer ${mobileAdminTok}` } };
    const resAdmin = makeMockRes();
    let adminNext = false;
    requireCallingAdminAuth(reqAdmin, resAdmin, () => { adminNext = true; });
    assert.equal(adminNext, true);
    assert.equal(reqAdmin.callingAdmin.role, 'mobile_admin');

    const webAdminTok = signToken({ role: 'admin' }, secret, 3600);
    const reqWeb = { headers: { authorization: `Bearer ${webAdminTok}` } };
    const resWeb = makeMockRes();
    let webNext = false;
    requireCallingAdminAuth(reqWeb, resWeb, () => { webNext = true; });
    assert.equal(webNext, true);
    assert.equal(reqWeb.callingAdmin.role, 'admin');
  } finally {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  }
});

test('seedAdminUser creates admin with role=admin and skips gracefully without password', async () => {
  const skipped = await seedAdminUser({ query: async () => ({ rows: [] }) }, {});
  assert.equal(skipped.seeded, false);

  const calls = [];
  const mockPool = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (/SELECT id/i.test(sql)) return { rowCount: 0, rows: [] };
      return { rowCount: 1, rows: [{ id: 7, phone: '9198496753', full_name: 'Shivam Mishra', role: 'admin' }] };
    }
  };
  const seeded = await seedAdminUser(mockPool, {
    MOBILE_ADMIN_PHONE: '9198496753',
    MOBILE_ADMIN_NAME: 'Shivam Mishra',
    MOBILE_ADMIN_EMAIL: 'admin@example.com',
    MOBILE_ADMIN_PASSWORD: 'UnitTestOnlyPassword!1'
  });
  assert.equal(seeded.seeded, true);
  assert.equal(seeded.created, true);
  assert.match(calls[1].sql, /INSERT INTO loan_solutions_users/);
  assert.equal(calls[1].params[1], '9198496753');
});

test('telegramBot handles Calling ForceReply remark and cst:lead atomic conversion', async () => {
  assert.equal(extractCallingIdFromReplyPrompt('📝 Reply to this message with your remark for Calling #42:'), 42);
  assert.equal(extractCallingIdFromReplyPrompt('for Lead #24:'), null);

  const queries = [];
  const sent = [];
  const delivered = [];
  const edited = [];

  const mockPool = {
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (/FROM loan_solutions_calling_data/i.test(sql)) {
        return {
          rowCount: 1,
          rows: [{ id: 42, full_name: 'Ramesh', phone: '9876543210', loan_type: 'Home Loan', status: 'follow_up', converted_lead_id: 99 }]
        };
      }
      return { rowCount: 1, rows: [] };
    },
    connect: async () => ({
      release: () => {},
      query: async (sql, params) => {
        queries.push({ sql, params });
        if (/SELECT[\s\S]+FROM loan_solutions_calling_data/i.test(sql)) {
          return {
            rowCount: 1,
            rows: [{ id: 43, full_name: 'Suresh', phone: '9123456789', loan_type: 'Personal Loan', loan_amount: 400000, status: 'follow_up', remarks: 'Wants loan', converted_lead_id: null }]
          };
        }
        if (/INSERT INTO leads/i.test(sql)) {
          return {
            rowCount: 1,
            rows: [{ id: 105, full_name: 'Suresh', phone: '9123456789', loan_amount: 400000, purpose: 'Personal Loan', status: 'qualified' }]
          };
        }
        if (/UPDATE loan_solutions_calling_data/i.test(sql)) {
          return {
            rowCount: 1,
            rows: [{ id: 43, full_name: 'Suresh', phone: '9123456789', loan_type: 'Personal Loan', status: 'lead', converted_lead_id: 105 }]
          };
        }
        return { rowCount: 1, rows: [] };
      }
    })
  };

  const cfg = { configured: true, allowedChatIds: ['6543226262'], pollingEnabled: true };
  const bot = createTelegramBot(mockPool, {
    config: cfg,
    sendFn: async (text, opts) => { sent.push({ text, opts }); return { ok: true }; },
    editMsgFn: async (chatId, msgId, text) => { edited.push({ chatId, msgId, text }); return { ok: true }; },
    answerCbFn: async () => ({ ok: true }),
    deliverLeadFn: async (_pool, lead) => { delivered.push(lead); return { ok: true }; }
  });

  // Calling ForceReply remark updates calling row + synced lead + calling notes
  await bot.processUpdate({
    message: {
      chat: { id: 6543226262 },
      from: { username: 'shivam' },
      text: 'Shared EMI quote',
      reply_to_message: { text: '📝 Reply to this message with your remark for Calling #42:' }
    }
  }, cfg);
  assert.ok(queries.some((q) => /UPDATE loan_solutions_calling_data SET remarks/.test(q.sql)));
  assert.ok(queries.some((q) => /UPDATE leads SET remarks/.test(q.sql) && q.params[0] === 99));
  assert.ok(queries.some((q) => /INSERT INTO loan_solutions_calling_notes/.test(q.sql)));
  assert.match(sent[0].text, /Calling #C-42/);

  // cst:43:lead atomically creates Lead #105 and triggers deliverLeadFn
  await bot.processUpdate({
    callback_query: {
      id: 'cb1',
      from: { username: 'shivam' },
      data: 'cst:43:lead',
      message: { message_id: 77, chat: { id: 6543226262 } }
    }
  }, cfg);
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].id, 105);
  assert.equal(edited.length, 1);
  assert.match(edited[0].text, /Converted Lead:<\/b> #105/);
});
