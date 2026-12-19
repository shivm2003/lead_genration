const {
  LOAN_TYPE_SHORT_MAP,
  escapeHtml,
  formatTimestampIST,
  formatStatusLabel,
  normalizeLeadForDisplay,
  buildFollowUpReminderHtml,
  buildLeadActionKeyboard,
  buildStatusPickerKeyboard,
  buildLoanTypePickerKeyboard
} = require('./leadTemplates');
const { ALLOWED_STATUSES, invalidateStatsCache } = require('./leadQueries');
const {
  getTelegramConfig,
  sendTelegramMessage,
  editTelegramMessage,
  editTelegramReplyMarkup,
  answerCallbackQuery,
  getTelegramUpdates
} = require('./telegram');

const LEAD_SELECT_COLS = `
  id, full_name, email, phone, loan_amount, purpose, address, pincode,
  employment, promo_code, status, priority, assigned_to, lender_partner,
  cibil_score, monthly_income, next_follow_up_at, next_action, remarks,
  created_at, updated_at
`;

function isAuthorizedChat(chatId, allowedChatIds = []) {
  if (!chatId) return false;
  return allowedChatIds.includes(String(chatId).trim());
}

function getActorLabel(from) {
  if (!from) return 'Telegram';
  if (from.username) return `Telegram (@${from.username})`;
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ').trim();
  return name ? `Telegram (${name})` : 'Telegram';
}

// Compute quick reschedule timestamp (IST-aware for "tomorrow 11:00 AM IST")
function computeQuickFollowUpDate(code, now = new Date()) {
  if (code === '2h') {
    const d = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    return d;
  }
  if (code === 'tmrw') {
    const istDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
    const [y, m, day] = istDateStr.split('-').map(Number);
    // 11:00 AM IST = 05:30 UTC of the next calendar day
    const next = new Date(Date.UTC(y, m - 1, day + 1, 5, 30, 0, 0));
    return next;
  }
  if (code === '7d') {
    const d = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    return d;
  }
  return null;
}

// Parse "YYYY-MM-DD HH:mm" strictly in IST (+05:30)
function parseIstDateTimeInput(dateStr, timeStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return null;
  if (!/^\d{2}:\d{2}$/.test(String(timeStr || ''))) return null;
  const iso = `${dateStr}T${timeStr}:00+05:30`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function extractLeadIdFromReplyPrompt(replyText) {
  const match = String(replyText || '').match(/for Lead #(\d+):/i);
  return match ? Number.parseInt(match[1], 10) : null;
}

function buildHelpMessage() {
  return [
    '🤖 <b>Loansolutions CRM Bot Commands</b>',
    '━━━━━━━━━━━━━━━━━━',
    '• <code>/due</code> — Show overdue &amp; today’s follow-ups',
    '• <code>/lead 24</code> — Open interactive card for Lead #24',
    '• <code>/remark 24 Spoke, interested</code> — Add remark',
    '• <code>/status 24 qualified</code> — Update status',
    '• <code>/followup 24 2026-12-20 15:30</code> — Set follow-up (IST)',
    '• <code>/todo 24 Collect PAN &amp; Aadhaar</code> — Add to-do task',
    '• <code>/help</code> — Show this help guide',
    '',
    '<i>Tip: Every lead alert &amp; follow-up reminder has 1-tap buttons to update status, loan type, remark, or reschedule right here.</i>'
  ].join('\n');
}

function createTelegramBot(pool, options = {}) {
  let running = false;
  let offset = 0;
  let sleepTimer = null;

  const sendFn = options.sendFn || sendTelegramMessage;
  const editMsgFn = options.editMsgFn || editTelegramMessage;
  const editMarkupFn = options.editMarkupFn || editTelegramReplyMarkup;
  const answerCbFn = options.answerCbFn || answerCallbackQuery;
  const getUpdatesFn = options.getUpdatesFn || getTelegramUpdates;

  async function fetchLeadById(leadId) {
    const res = await pool.query(`SELECT ${LEAD_SELECT_COLS} FROM leads WHERE id = $1;`, [leadId]);
    return res.rowCount > 0 ? res.rows[0] : null;
  }

  async function refreshCardMessage(chatId, messageId, lead, config) {
    const text = buildFollowUpReminderHtml(lead, { isCard: true });
    const replyMarkup = buildLeadActionKeyboard(lead);
    await editMsgFn(chatId, messageId, text, { config, replyMarkup });
  }

  async function handleCallbackQuery(query, config) {
    const chatId = query?.message?.chat?.id;
    const messageId = query?.message?.message_id;
    const data = String(query?.data || '');
    const actor = getActorLabel(query?.from);

    if (!isAuthorizedChat(chatId, config.allowedChatIds)) {
      return;
    }

    const parts = data.split(':');
    const action = parts[0];
    const leadId = Number.parseInt(parts[1], 10);

    if (!Number.isFinite(leadId) || leadId <= 0) {
      await answerCbFn(query.id, 'Invalid lead action.', { config });
      return;
    }

    if (action === 'stmenu') {
      await editMarkupFn(chatId, messageId, buildStatusPickerKeyboard(leadId), { config });
      await answerCbFn(query.id, 'Choose new status', { config });
      return;
    }

    if (action === 'ltmenu') {
      await editMarkupFn(chatId, messageId, buildLoanTypePickerKeyboard(leadId), { config });
      await answerCbFn(query.id, 'Choose loan type', { config });
      return;
    }

    if (action === 'back') {
      const lead = await fetchLeadById(leadId);
      if (lead) {
        await editMarkupFn(chatId, messageId, buildLeadActionKeyboard(lead), { config });
      }
      await answerCbFn(query.id, '', { config });
      return;
    }

    if (action === 'st') {
      const newStatus = String(parts[2] || '').toLowerCase();
      if (!ALLOWED_STATUSES.has(newStatus)) {
        await answerCbFn(query.id, 'Unknown status.', { config, showAlert: true });
        return;
      }

      const prevRes = await pool.query(`SELECT status FROM leads WHERE id = $1;`, [leadId]);
      if (prevRes.rowCount === 0) {
        await answerCbFn(query.id, `Lead #${leadId} not found.`, { config, showAlert: true });
        return;
      }
      const prevStatus = String(prevRes.rows[0].status || 'pending').toLowerCase();

      const updatedRes = await pool.query(
        `UPDATE leads SET status = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING ${LEAD_SELECT_COLS};`,
        [leadId, newStatus]
      );
      const lead = updatedRes.rows[0];

      if (prevStatus !== newStatus) {
        await pool.query(
          `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'status_change', $2, $3);`,
          [leadId, `Status changed from ${formatStatusLabel(prevStatus)} to ${formatStatusLabel(newStatus)}`, actor]
        );
      }
      invalidateStatsCache();

      await answerCbFn(query.id, `✅ Lead #${leadId} → ${formatStatusLabel(newStatus)}`, { config });
      await refreshCardMessage(chatId, messageId, lead, config);
      return;
    }

    if (action === 'lt') {
      const shortCode = String(parts[2] || '').toLowerCase();
      const loanType = LOAN_TYPE_SHORT_MAP[shortCode];
      if (!loanType) {
        await answerCbFn(query.id, 'Unknown loan type.', { config, showAlert: true });
        return;
      }

      const prevRes = await pool.query(`SELECT purpose FROM leads WHERE id = $1;`, [leadId]);
      if (prevRes.rowCount === 0) {
        await answerCbFn(query.id, `Lead #${leadId} not found.`, { config, showAlert: true });
        return;
      }
      const prevPurpose = prevRes.rows[0].purpose || 'General';

      const updatedRes = await pool.query(
        `UPDATE leads SET purpose = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING ${LEAD_SELECT_COLS};`,
        [leadId, loanType]
      );
      const lead = updatedRes.rows[0];

      if (prevPurpose !== loanType) {
        await pool.query(
          `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'status_change', $2, $3);`,
          [leadId, `Loan type changed from ${prevPurpose} to ${loanType}`, actor]
        );
      }
      invalidateStatsCache();

      await answerCbFn(query.id, `✅ Lead #${leadId} → ${loanType}`, { config });
      await refreshCardMessage(chatId, messageId, lead, config);
      return;
    }

    if (action === 'fu') {
      const code = parts[2];
      const nextDate = computeQuickFollowUpDate(code);
      if (!nextDate) {
        await answerCbFn(query.id, 'Invalid follow-up option.', { config });
        return;
      }

      const updatedRes = await pool.query(
        `
          UPDATE leads
          SET next_follow_up_at = $2,
              follow_up_reminded_for = NULL,
              follow_up_reminded_at = NULL,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
          RETURNING ${LEAD_SELECT_COLS};
        `,
        [leadId, nextDate.toISOString()]
      );
      if (updatedRes.rowCount === 0) {
        await answerCbFn(query.id, `Lead #${leadId} not found.`, { config, showAlert: true });
        return;
      }
      const lead = updatedRes.rows[0];

      await pool.query(
        `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'status_change', $2, $3);`,
        [leadId, `Follow-up rescheduled to ${formatTimestampIST(nextDate)}`, actor]
      );
      invalidateStatsCache();

      await answerCbFn(query.id, `⏰ Scheduled: ${formatTimestampIST(nextDate)}`, { config });
      await refreshCardMessage(chatId, messageId, lead, config);
      return;
    }

    if (action === 'rem') {
      await answerCbFn(query.id, 'Reply with your remark.', { config });
      await sendFn(
        `📝 Reply to this message with your remark for Lead #${leadId}:`,
        {
          config,
          chatId,
          replyMarkup: { force_reply: true, selective: true }
        }
      );
    }
  }

  async function handleMessage(msg, config) {
    const chatId = msg?.chat?.id;
    const text = String(msg?.text || '').trim();
    const actor = getActorLabel(msg?.from);

    if (!text || !isAuthorizedChat(chatId, config.allowedChatIds)) {
      return;
    }

    // 1. Check ForceReply remark prompt
    const replyLeadId = extractLeadIdFromReplyPrompt(msg?.reply_to_message?.text);
    if (replyLeadId && !text.startsWith('/')) {
      const lead = await fetchLeadById(replyLeadId);
      if (!lead) {
        await sendFn(`⚠️ Lead #${replyLeadId} not found.`, { config, chatId });
        return;
      }
      await pool.query(
        `UPDATE leads SET remarks = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [replyLeadId, text.slice(0, 4000)]
      );
      await pool.query(
        `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'remark', $2, $3);`,
        [replyLeadId, text.slice(0, 4000), actor]
      );
      invalidateStatsCache();
      await sendFn(
        `✅ Remark saved for <b>Lead #${replyLeadId}</b>:\n<i>${escapeHtml(text)}</i>`,
        { config, chatId }
      );
      return;
    }

    if (!text.startsWith('/')) return;

    const [rawCmd, ...args] = text.split(/\s+/);
    const cmd = rawCmd.split('@')[0].toLowerCase();

    if (cmd === '/start' || cmd === '/help') {
      await sendFn(buildHelpMessage(), { config, chatId });
      return;
    }

    if (cmd === '/due') {
      const res = await pool.query(
        `
          SELECT ${LEAD_SELECT_COLS}
          FROM leads
          WHERE next_follow_up_at IS NOT NULL
            AND LOWER(COALESCE(status, 'pending')) NOT IN ('disbursed', 'rejected', 'not_interested', 'closed')
            AND (next_follow_up_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date
          ORDER BY next_follow_up_at ASC
          LIMIT 10;
        `
      );
      if (res.rowCount === 0) {
        await sendFn('🎉 No overdue or due-today follow-ups right now!', { config, chatId });
        return;
      }
      const lines = ['📅 <b>Overdue &amp; Today’s Follow-Ups</b>', '━━━━━━━━━━━━━━━━━━'];
      res.rows.forEach((lead) => {
        const d = normalizeLeadForDisplay(lead);
        const isOverdue = new Date(lead.next_follow_up_at).getTime() < Date.now();
        lines.push(
          `${isOverdue ? '🔴' : '🟡'} <b>#${d.id}</b> · ${escapeHtml(d.displayName)} — ${escapeHtml(d.amountFormatted)} (${escapeHtml(d.purpose)})\n   <code>/lead ${d.id}</code> · ${escapeHtml(d.nextFollowUpFormatted)}`
        );
      });
      await sendFn(lines.join('\n'), { config, chatId });
      return;
    }

    if (cmd === '/lead') {
      const leadId = Number.parseInt(args[0], 10);
      if (!Number.isFinite(leadId) || leadId <= 0) {
        await sendFn('Usage: <code>/lead 24</code>', { config, chatId });
        return;
      }
      const lead = await fetchLeadById(leadId);
      if (!lead) {
        await sendFn(`⚠️ Lead #${leadId} not found.`, { config, chatId });
        return;
      }
      await sendFn(buildFollowUpReminderHtml(lead, { isCard: true }), {
        config,
        chatId,
        replyMarkup: buildLeadActionKeyboard(lead)
      });
      return;
    }

    if (cmd === '/remark') {
      const leadId = Number.parseInt(args[0], 10);
      const content = args.slice(1).join(' ').trim();
      if (!Number.isFinite(leadId) || !content) {
        await sendFn('Usage: <code>/remark 24 Customer asked to call tomorrow</code>', { config, chatId });
        return;
      }
      const lead = await fetchLeadById(leadId);
      if (!lead) {
        await sendFn(`⚠️ Lead #${leadId} not found.`, { config, chatId });
        return;
      }
      await pool.query(
        `UPDATE leads SET remarks = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [leadId, content.slice(0, 4000)]
      );
      await pool.query(
        `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'remark', $2, $3);`,
        [leadId, content.slice(0, 4000), actor]
      );
      invalidateStatsCache();
      await sendFn(`✅ Remark saved for <b>Lead #${leadId}</b>.`, { config, chatId });
      return;
    }

    if (cmd === '/todo') {
      const leadId = Number.parseInt(args[0], 10);
      const content = args.slice(1).join(' ').trim();
      if (!Number.isFinite(leadId) || !content) {
        await sendFn('Usage: <code>/todo 24 Collect PAN card</code>', { config, chatId });
        return;
      }
      const lead = await fetchLeadById(leadId);
      if (!lead) {
        await sendFn(`⚠️ Lead #${leadId} not found.`, { config, chatId });
        return;
      }
      await pool.query(
        `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'todo', $2, $3);`,
        [leadId, content.slice(0, 4000), actor]
      );
      await sendFn(`✅ To-Do added to <b>Lead #${leadId}</b>: <i>${escapeHtml(content)}</i>`, { config, chatId });
      return;
    }

    if (cmd === '/status') {
      const leadId = Number.parseInt(args[0], 10);
      const newStatus = String(args[1] || '').toLowerCase();
      if (!Number.isFinite(leadId) || !ALLOWED_STATUSES.has(newStatus)) {
        await sendFn(
          `Usage: <code>/status 24 qualified</code>\nAllowed: <code>${Array.from(ALLOWED_STATUSES).join(', ')}</code>`,
          { config, chatId }
        );
        return;
      }
      const lead = await fetchLeadById(leadId);
      if (!lead) {
        await sendFn(`⚠️ Lead #${leadId} not found.`, { config, chatId });
        return;
      }
      await pool.query(
        `UPDATE leads SET status = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [leadId, newStatus]
      );
      await pool.query(
        `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'status_change', $2, $3);`,
        [leadId, `Status changed from ${formatStatusLabel(lead.status)} to ${formatStatusLabel(newStatus)}`, actor]
      );
      invalidateStatsCache();
      await sendFn(`✅ <b>Lead #${leadId}</b> status → <b>${escapeHtml(formatStatusLabel(newStatus))}</b>`, { config, chatId });
      return;
    }

    if (cmd === '/followup') {
      const leadId = Number.parseInt(args[0], 10);
      const parsed = parseIstDateTimeInput(args[1], args[2]);
      if (!Number.isFinite(leadId) || !parsed) {
        await sendFn('Usage (IST): <code>/followup 24 2026-12-20 15:30</code>', { config, chatId });
        return;
      }
      const lead = await fetchLeadById(leadId);
      if (!lead) {
        await sendFn(`⚠️ Lead #${leadId} not found.`, { config, chatId });
        return;
      }
      await pool.query(
        `
          UPDATE leads
          SET next_follow_up_at = $2,
              follow_up_reminded_for = NULL,
              follow_up_reminded_at = NULL,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1;
        `,
        [leadId, parsed.toISOString()]
      );
      await pool.query(
        `INSERT INTO lead_notes (lead_id, note_type, content, created_by) VALUES ($1, 'status_change', $2, $3);`,
        [leadId, `Follow-up scheduled for ${formatTimestampIST(parsed)}`, actor]
      );
      invalidateStatsCache();
      await sendFn(
        `⏰ <b>Lead #${leadId}</b> follow-up set to <b>${escapeHtml(formatTimestampIST(parsed))}</b>.\nI'll remind you here automatically when it's due!`,
        { config, chatId }
      );
    }
  }

  async function processUpdate(update, config) {
    try {
      if (update?.callback_query) {
        await handleCallbackQuery(update.callback_query, config);
      } else if (update?.message) {
        await handleMessage(update.message, config);
      }
    } catch (err) {
      console.error('[TelegramBot] Update handler error:', err.message);
    }
  }

  function scheduleNextPoll(delayMs) {
    if (!running) return;
    sleepTimer = setTimeout(pollLoop, delayMs);
    if (typeof sleepTimer.unref === 'function') {
      sleepTimer.unref();
    }
  }

  async function pollLoop() {
    if (!running) return;
    const config = options.config || getTelegramConfig(options.env);
    if (!config.configured || !config.pollingEnabled) {
      return;
    }

    const res = await getUpdatesFn(offset, { config, pollTimeoutSec: 25 });
    if (!running) return;

    if (res.ok && Array.isArray(res.result)) {
      for (const update of res.result) {
        if (typeof update.update_id === 'number' && update.update_id >= offset) {
          offset = update.update_id + 1;
        }
        await processUpdate(update, config);
      }
      scheduleNextPoll(200);
      return;
    }

    if (res.statusCode === 409) {
      console.warn('[TelegramBot] 409 Conflict: another server instance is polling this bot token. Retrying in 15s.');
      scheduleNextPoll(15000);
      return;
    }

    console.warn(`[TelegramBot] Poll error (retrying in 10s): ${res.error}`);
    scheduleNextPoll(10000);
  }

  function start() {
    const config = options.config || getTelegramConfig(options.env);
    if (!config.configured || !config.pollingEnabled) {
      console.log('[TelegramBot] Two-way polling disabled or not configured.');
      return;
    }
    if (running) return;
    running = true;
    console.log(`[TelegramBot] Two-way polling started for ${config.allowedChatIds.length} authorized chat(s)`);
    pollLoop().catch((err) => console.error('[TelegramBot] Fatal loop error:', err.message));
  }

  function stop() {
    running = false;
    if (sleepTimer) {
      clearTimeout(sleepTimer);
      sleepTimer = null;
    }
  }

  return {
    start,
    stop,
    processUpdate
  };
}

module.exports = {
  isAuthorizedChat,
  computeQuickFollowUpDate,
  parseIstDateTimeInput,
  extractLeadIdFromReplyPrompt,
  createTelegramBot
};

