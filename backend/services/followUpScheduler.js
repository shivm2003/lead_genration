const { buildFollowUpReminderHtml, buildLeadActionKeyboard } = require('./leadTemplates');
const { getTelegramConfig, sendTelegramMessage } = require('./telegram');

const BATCH_SIZE = 10;

function createFollowUpScheduler(pool, options = {}) {
  let isProcessing = false;
  let timer = null;

  async function processDueFollowUps() {
    if (isProcessing) return { skipped: true, sent: 0 };
    const config = options.config || getTelegramConfig(options.env);
    if (!config.configured) return { skipped: true, sent: 0 };

    isProcessing = true;
    let sent = 0;

    try {
      const claimResult = await pool.query(
        `
          WITH due AS (
            SELECT id
            FROM leads
            WHERE next_follow_up_at IS NOT NULL
              AND next_follow_up_at <= CURRENT_TIMESTAMP
              AND LOWER(COALESCE(status, 'pending')) NOT IN ('disbursed', 'rejected', 'not_interested', 'closed')
              AND follow_up_reminded_for IS DISTINCT FROM next_follow_up_at
            ORDER BY next_follow_up_at ASC, id ASC
            LIMIT $1
            FOR UPDATE SKIP LOCKED
          )
          UPDATE leads l
          SET follow_up_reminded_for = l.next_follow_up_at
          FROM due
          WHERE l.id = due.id
          RETURNING l.id, l.full_name, l.email, l.phone, l.loan_amount, l.purpose,
                    l.address, l.pincode, l.employment, l.promo_code, l.status,
                    l.priority, l.assigned_to, l.lender_partner, l.cibil_score,
                    l.monthly_income, l.next_follow_up_at, l.next_action, l.remarks,
                    l.created_at;
        `,
        [BATCH_SIZE]
      );

      const sendFn = options.sendFn || sendTelegramMessage;

      for (const lead of claimResult.rows) {
        const text = buildFollowUpReminderHtml(lead);
        const replyMarkup = buildLeadActionKeyboard(lead);
        const result = await sendFn(text, { config, replyMarkup });

        if (result.ok) {
          await pool.query(
            `UPDATE leads SET follow_up_reminded_at = CURRENT_TIMESTAMP WHERE id = $1;`,
            [lead.id]
          );
          sent += 1;
          console.log(`[FollowUp] Sent Telegram reminder for lead #${lead.id}`);
        } else if (result.retryable) {
          // Clear claim so the next scheduler tick retries
          await pool.query(
            `UPDATE leads SET follow_up_reminded_for = NULL WHERE id = $1;`,
            [lead.id]
          );
          console.warn(`[FollowUp] Failed reminder for lead #${lead.id} (will retry): ${result.error}`);
        } else {
          console.error(`[FollowUp] CRITICAL permanent reminder failure for lead #${lead.id}: ${result.error}`);
        }
      }

      return { skipped: false, sent };
    } catch (err) {
      console.error('[FollowUp] Scheduler query error:', err.message);
      return { skipped: false, sent, error: err.message };
    } finally {
      isProcessing = false;
    }
  }

  function start() {
    if (timer) return;
    const config = options.config || getTelegramConfig(options.env);
    timer = setInterval(() => {
      processDueFollowUps().catch((err) => {
        console.error('[FollowUp] Unhandled tick error:', err.message);
      });
    }, config.followUpIntervalMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    console.log(`[FollowUp] Reminder scheduler started (interval=${config.followUpIntervalMs}ms)`);
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    start,
    stop,
    processDueFollowUps
  };
}

module.exports = {
  createFollowUpScheduler
};

