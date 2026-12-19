const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildFollowUpReminderHtml,
  buildLeadActionKeyboard,
  buildStatusPickerKeyboard,
  buildLoanTypePickerKeyboard
} = require('../services/leadTemplates');
const {
  isAuthorizedChat,
  computeQuickFollowUpDate,
  parseIstDateTimeInput,
  extractLeadIdFromReplyPrompt,
  createTelegramBot
} = require('../services/telegramBot');

test('buildFollowUpReminderHtml renders rich card and escapes HTML', () => {
  const html = buildFollowUpReminderHtml({
    id: 24,
    full_name: 'Rahul & <Team>',
    phone: '9876543210',
    loan_amount: 500000,
    purpose: 'Home Loan',
    status: 'follow_up',
    priority: 'urgent',
    assigned_to: 'Shivam',
    lender_partner: 'HDFC Bank',
    next_action: 'Collect bank statement <3mo>',
    remarks: 'Ready to proceed & verified',
    next_follow_up_at: '2026-12-20T05:30:00Z'
  });

  assert.match(html, /FOLLOW-UP REMINDER — Lead #24/);
  assert.match(html, /Rahul &amp; &lt;Team&gt;/);
  assert.match(html, /₹5,00,000/);
  assert.match(html, /Collect bank statement &lt;3mo&gt;/);
  assert.match(html, /Ready to proceed &amp; verified/);
  assert.match(html, /HDFC Bank/);
  assert.match(html, /Shivam/);
  assert.match(html, /11:00 am IST/i);
});

test('all inline keyboard callback_data stay within Telegram 64-byte limit', () => {
  const kbList = [
    buildLeadActionKeyboard({ id: 999999999, phone: '9876543210' }),
    buildStatusPickerKeyboard(999999999),
    buildLoanTypePickerKeyboard(999999999)
  ];

  for (const kb of kbList) {
    assert.ok(kb && Array.isArray(kb.inline_keyboard));
    for (const row of kb.inline_keyboard) {
      for (const btn of row) {
        if (btn.callback_data) {
          assert.ok(
            Buffer.byteLength(btn.callback_data, 'utf8') <= 64,
            `callback_data too long: ${btn.callback_data}`
          );
        }
      }
    }
  }
});

test('isAuthorizedChat strictly allows only configured chat IDs', () => {
  assert.equal(isAuthorizedChat(6543226262, ['6543226262']), true);
  assert.equal(isAuthorizedChat('6543226262', ['6543226262', '8910579012']), true);
  assert.equal(isAuthorizedChat('123456', ['6543226262']), false);
  assert.equal(isAuthorizedChat(null, ['6543226262']), false);
});

test('computeQuickFollowUpDate computes IST tomorrow 11:00 AM cleanly', () => {
  // 2026-12-19 10:00 UTC = 2026-12-19 15:30 IST
  const base = new Date('2026-12-19T10:00:00Z');
  const twoH = computeQuickFollowUpDate('2h', base);
  assert.equal(twoH.toISOString(), '2026-12-19T12:00:00.000Z');

  const tmrw = computeQuickFollowUpDate('tmrw', base);
  // Tomorrow 11:00 AM IST = 2026-12-20 05:30 UTC
  assert.equal(tmrw.toISOString(), '2026-12-20T05:30:00.000Z');

  const week = computeQuickFollowUpDate('7d', base);
  assert.equal(week.toISOString(), '2026-12-26T10:00:00.000Z');
});

test('parseIstDateTimeInput parses YYYY-MM-DD HH:mm as IST (+05:30)', () => {
  const parsed = parseIstDateTimeInput('2026-12-20', '15:30');
  assert.equal(parsed.toISOString(), '2026-12-20T10:00:00.000Z');
  assert.equal(parseIstDateTimeInput('20-12-2026', '15:30'), null);
  assert.equal(parseIstDateTimeInput('2026-12-20', '99:99'), null);
});

test('extractLeadIdFromReplyPrompt parses lead ID from ForceReply message', () => {
  assert.equal(extractLeadIdFromReplyPrompt('📝 Reply to this message with your remark for Lead #24:'), 24);
  assert.equal(extractLeadIdFromReplyPrompt('Random message'), null);
});

test('telegramBot ignores unauthorized chats and processes authorized ForceReply remark', async () => {
  const queries = [];
  const sent = [];

  const mockPool = {
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (/SELECT/i.test(sql)) {
        return {
          rowCount: 1,
          rows: [{ id: 24, full_name: 'Rahul', phone: '9876543210', loan_amount: 500000, purpose: 'Home Loan', status: 'follow_up' }]
        };
      }
      return { rowCount: 1, rows: [] };
    }
  };

  const bot = createTelegramBot(mockPool, {
    config: { configured: true, allowedChatIds: ['6543226262'], pollingEnabled: true },
    sendFn: async (text, opts) => {
      sent.push({ text, chatId: opts.chatId });
      return { ok: true };
    }
  });

  // Unauthorized chat must be completely ignored
  await bot.processUpdate(
    { message: { chat: { id: 11111 }, text: '/status 24 closed' } },
    { configured: true, allowedChatIds: ['6543226262'], pollingEnabled: true }
  );
  assert.equal(queries.length, 0);
  assert.equal(sent.length, 0);

  // Authorized ForceReply remark updates DB + inserts lead_notes
  await bot.processUpdate(
    {
      message: {
        chat: { id: 6543226262 },
        from: { username: 'shivam' },
        text: 'Customer confirmed documents ready',
        reply_to_message: { text: '📝 Reply to this message with your remark for Lead #24:' }
      }
    },
    { configured: true, allowedChatIds: ['6543226262'], pollingEnabled: true }
  );
  assert.equal(queries.length, 3); // SELECT + UPDATE leads + INSERT lead_notes
  assert.match(queries[1].sql, /UPDATE leads SET remarks/);
  assert.match(queries[2].sql, /INSERT INTO lead_notes/);
  assert.equal(queries[2].params[2], 'Telegram (@shivam)');
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /Remark saved for <b>Lead #24<\/b>/);
});

