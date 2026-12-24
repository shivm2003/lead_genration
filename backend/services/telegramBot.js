const {
  LOAN_TYPE_SHORT_MAP,
  escapeHtml,
  formatTimestampIST,
  formatStatusLabel,
  formatCallingStatusLabel,
  normalizeLeadForDisplay,
  buildFollowUpReminderHtml,
  buildLeadActionKeyboard,
  buildStatusPickerKeyboard,
  buildLoanTypePickerKeyboard,
  buildCallingFollowUpHtml,
  buildCallingActionKeyboard,
  buildCallingLoanTypeKeyboard
} = require('./leadTemplates');
const { ALLOWED_STATUSES, invalidateStatsCache } = require('./leadQueries');
const { deliverLeadNotification } = require('./leadNotifier');
const {
  getTelegramConfig,
  sendTelegramMessage,
  editTelegramMessage,
  editTelegramReplyMarkup,
  answerCallbackQuery,
  getTelegramUpdates
} = require('./telegram');

const CALLING_ALLOWED_STATUSES = new Set([
  'new',
  'no_answer',
  'follow_up',
  'lead',
  'rejected',
  'not_interested'
]);

const CALLING_ACTIONS = new Set(['cst', 'cltmenu', 'clt', 'cfu', 'crem', 'cback']);

const CALLING_SELECT_COLS = `
  id, batch_id, full_name, phone, loan_type, loan_amount, city, pincode,
  status, remarks, next_follow_up_at, converted_lead_id, assigned_to,
  created_at, updated_at
`;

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

function extractCallingIdFromReplyPrompt(replyText) {
  const match = String(replyText || '').match(/for Calling #(\d+):/i);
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
    '<i>Tip: Every lead alert &amp; calling follow-up reminder has 1-tap buttons to mark lead, reject, change loan type, add remark, or reschedule right here.</i>'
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
  const deliverLeadFn = options.deliverLeadFn || deliverLeadNotification;

  async function fetchLeadById(leadId) {
    const res = await pool.query(`SELECT ${LEAD_SELECT_COLS} FROM leads WHERE id = $1;`, [leadId]);
    return res.rowCount > 0 ? res.rows[0] : null;
  }

  async function fetchCallingById(callingId) {
    const res = await pool.query(
      `SELECT ${CALLING_SELECT_COLS} FROM loan_solutions_calling_data WHERE id = $1;`,
      [callingId]
    );
    return res.rowCount > 0 ? res.rows[0] : null;
  }

  async function refreshCardMessage(chatId, messageId, lead, config) {
    const text = buildFollowUpReminderHtml(lead, { isCard: true });
    const replyMarkup = buildLeadActionKeyboard(lead);
    await editMsgFn(chatId, messageId, text, { config, replyMarkup });
  }

  async function refreshCallingCardMessage(chatId, messageId, row, config) {
    const text = buildCallingFollowUpHtml(row, { isCard: true });
    const replyMarkup = buildCallingActionKeyboard(row);
    await editMsgFn(chatId, messageId, text, { config, replyMarkup });
  }

  async function handleCallingCallback(query, parts, config, actor) {
    const chatId = query?.message?.chat?.id;
    const messageId = query?.message?.message_id;
    const action = parts[0];
    const callingId = Number.parseInt(parts[1], 10);

    if (!Number.isFinite(callingId) || callingId <= 0) {
      await answerCbFn(query.id, 'Invalid calling action.', { config });
      return;
    }

    if (action === 'cltmenu') {
      await editMarkupFn(chatId, messageId, buildCallingLoanTypeKeyboard(callingId), { config });
      await answerCbFn(query.id, 'Choose loan type', { config });
      return;
    }

    if (action === 'cback') {
      const row = await fetchCallingById(callingId);
      if (row) {
        await editMarkupFn(chatId, messageId, buildCallingActionKeyboard(row), { config });
      }
      await answerCbFn(query.id, '', { config });
      return;
    }

    if (action === 'cst') {
      const newStatus = String(parts[2] || '').toLowerCase();
      if (!CALLING_ALLOWED_STATUSES.has(newStatus)) {
        await answerCbFn(query.id, 'Unknown calling status.', { config, showAlert: true });
        return;
      }

      if (newStatus === 'lead') {
        const client = typeof pool.connect === 'function' ? await pool.connect() : null;
        const db = client || pool;
        let updatedRow = null;
        let newlyCreatedLead = null;

        try {
          if (client) await client.query('BEGIN');
          const prevRes = await db.query(
            `SELECT ${CALLING_SELECT_COLS} FROM loan_solutions_calling_data WHERE id = $1${client ? ' FOR UPDATE' : ''};`,
            [callingId]
          );
          if (prevRes.rowCount === 0) {
            if (client) await client.query('ROLLBACK');
            await answerCbFn(query.id, `Calling #C-${callingId} not found.`, { config, showAlert: true });
            return;
          }
          const prev = prevRes.rows[0];
          let convertedLeadId = prev.converted_lead_id;

          if (!convertedLeadId) {
            const leadRes = await db.query(
              `
                INSERT INTO leads (
                  full_name, email, phone, loan_amount, purpose, address, pincode,
                  status, remarks, assigned_to, source, telegram_next_retry_at
                )
                VALUES ($1, '', $2, $3, $4, $5, $6, 'qualified', $7, $8, 'calling_data', CURRENT_TIMESTAMP)
                RETURNING id, full_name, email, phone, loan_amount, purpose, address, pincode,
                          employment, promo_code, status, remarks, created_at, telegram_attempts;
              `,
              [
                prev.full_name,
                prev.phone,
                prev.loan_amount || 0,
                prev.loan_type || 'General',
                prev.city || '',
                prev.pincode || '',
                prev.remarks || '',
                actor
              ]
            );
            newlyCreatedLead = leadRes.rows[0];
            convertedLeadId = newlyCreatedLead.id;
          } else {
            await db.query(
              `UPDATE leads SET purpose = $2, remarks = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
              [convertedLeadId, prev.loan_type || 'General', prev.remarks || '']
            );
          }

          const updRes = await db.query(
            `
              UPDATE loan_solutions_calling_data
              SET status = 'lead', converted_lead_id = $2, updated_at = CURRENT_TIMESTAMP
              WHERE id = $1
              RETURNING ${CALLING_SELECT_COLS};
            `,
            [callingId, convertedLeadId]
          );
          updatedRow = updRes.rows[0];

          const noteText = newlyCreatedLead
            ? `Status: ${formatCallingStatusLabel(prev.status)} → Lead · Converted to Lead #${convertedLeadId}`
            : `Status: ${formatCallingStatusLabel(prev.status)} → Lead (Linked Lead #${convertedLeadId})`;
          await db.query(
            `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, $2, $3, $4);`,
            [callingId, newlyCreatedLead ? 'converted' : 'status_change', noteText, actor]
          );

          if (client) await client.query('COMMIT');
        } catch (err) {
          if (client) await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          if (client && typeof client.release === 'function') client.release();
        }

        invalidateStatsCache();
        if (newlyCreatedLead) {
          try {
            await deliverLeadFn(pool, newlyCreatedLead);
          } catch (err) {
            console.warn(`[TelegramBot] Alert failed for converted lead #${newlyCreatedLead.id}:`, err.message);
          }
        }

        await answerCbFn(
          query.id,
          newlyCreatedLead
            ? `✅ Converted to Lead #${newlyCreatedLead.id}!`
            : `✅ Calling #C-${callingId} → Lead`,
          { config }
        );
        await refreshCallingCardMessage(chatId, messageId, updatedRow, config);
        return;
      }

      const prevRes = await pool.query(`SELECT status FROM loan_solutions_calling_data WHERE id = $1;`, [callingId]);
      if (prevRes.rowCount === 0) {
        await answerCbFn(query.id, `Calling #C-${callingId} not found.`, { config, showAlert: true });
        return;
      }
      const prevStatus = String(prevRes.rows[0].status || 'new').toLowerCase();

      const updatedRes = await pool.query(
        `UPDATE loan_solutions_calling_data SET status = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING ${CALLING_SELECT_COLS};`,
        [callingId, newStatus]
      );
      const row = updatedRes.rows[0];

      if (prevStatus !== newStatus) {
        await pool.query(
          `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, 'status_change', $2, $3);`,
          [callingId, `Status: ${formatCallingStatusLabel(prevStatus)} → ${formatCallingStatusLabel(newStatus)}`, actor]
        );
      }

      await answerCbFn(query.id, `✅ Calling #C-${callingId} → ${formatCallingStatusLabel(newStatus)}`, { config });
      await refreshCallingCardMessage(chatId, messageId, row, config);
      return;
    }

    if (action === 'clt') {
      const shortCode = String(parts[2] || '').toLowerCase();
      const loanType = LOAN_TYPE_SHORT_MAP[shortCode];
      if (!loanType) {
        await answerCbFn(query.id, 'Unknown loan type.', { config, showAlert: true });
        return;
      }

      const prevRes = await pool.query(
        `SELECT loan_type, converted_lead_id FROM loan_solutions_calling_data WHERE id = $1;`,
        [callingId]
      );
      if (prevRes.rowCount === 0) {
        await answerCbFn(query.id, `Calling #C-${callingId} not found.`, { config, showAlert: true });
        return;
      }
      const prevType = prevRes.rows[0].loan_type || 'General';
      const convertedLeadId = prevRes.rows[0].converted_lead_id;

      const updatedRes = await pool.query(
        `UPDATE loan_solutions_calling_data SET loan_type = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING ${CALLING_SELECT_COLS};`,
        [callingId, loanType]
      );
      const row = updatedRes.rows[0];

      if (convertedLeadId) {
        await pool.query(
          `UPDATE leads SET purpose = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
          [convertedLeadId, loanType]
        );
        invalidateStatsCache();
      }

      if (prevType !== loanType) {
        await pool.query(
          `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, 'status_change', $2, $3);`,
          [callingId, `Loan Type: ${prevType} → ${loanType}`, actor]
        );
      }

      await answerCbFn(query.id, `✅ Calling #C-${callingId} → ${loanType}`, { config });
      await refreshCallingCardMessage(chatId, messageId, row, config);
      return;
    }

    if (action === 'cfu') {
      const code = parts[2];
      const nextDate = computeQuickFollowUpDate(code);
      if (!nextDate) {
        await answerCbFn(query.id, 'Invalid follow-up option.', { config });
        return;
      }

      const updatedRes = await pool.query(
        `
          UPDATE loan_solutions_calling_data
          SET status = 'follow_up',
              next_follow_up_at = $2,
              follow_up_reminded_for = NULL,
              follow_up_reminded_at = NULL,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
          RETURNING ${CALLING_SELECT_COLS};
        `,
        [callingId, nextDate.toISOString()]
      );
      if (updatedRes.rowCount === 0) {
        await answerCbFn(query.id, `Calling #C-${callingId} not found.`, { config, showAlert: true });
        return;
      }
      const row = updatedRes.rows[0];

      await pool.query(
        `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, 'follow_up', $2, $3);`,
        [callingId, `Follow-up rescheduled to ${formatTimestampIST(nextDate)}`, actor]
      );

      await answerCbFn(query.id, `⏰ Scheduled: ${formatTimestampIST(nextDate)}`, { config });
      await refreshCallingCardMessage(chatId, messageId, row, config);
      return;
    }

    if (action === 'crem') {
      await answerCbFn(query.id, 'Reply with your remark.', { config });
      await sendFn(
        `📝 Reply to this message with your remark for Calling #${callingId}:`,
        {
          config,
          chatId,
          replyMarkup: { force_reply: true, selective: true }
        }
      );
    }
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

    if (CALLING_ACTIONS.has(action)) {
      await handleCallingCallback(query, parts, config, actor);
      return;
    }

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

    // 1. Check ForceReply remark prompt for Calling data
    const replyCallingId = extractCallingIdFromReplyPrompt(msg?.reply_to_message?.text);
    if (replyCallingId && !text.startsWith('/')) {
      const callingRow = await fetchCallingById(replyCallingId);
      if (!callingRow) {
        await sendFn(`⚠️ Calling #C-${replyCallingId} not found.`, { config, chatId });
        return;
      }
      const trimmedRemark = text.slice(0, 4000);
      await pool.query(
        `UPDATE loan_solutions_calling_data SET remarks = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
        [replyCallingId, trimmedRemark]
      );
      if (callingRow.converted_lead_id) {
        await pool.query(
          `UPDATE leads SET remarks = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
          [callingRow.converted_lead_id, trimmedRemark]
        );
        invalidateStatsCache();
      }
      await pool.query(
        `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, 'remark', $2, $3);`,
        [replyCallingId, trimmedRemark, actor]
      );
      await sendFn(
        `✅ Remark saved for <b>Calling #C-${replyCallingId}</b>:\n<i>${escapeHtml(trimmedRemark)}</i>`,
        { config, chatId }
      );
      return;
    }

    // 2. Check ForceReply remark prompt for Leads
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
  extractCallingIdFromReplyPrompt,
  createTelegramBot
};

