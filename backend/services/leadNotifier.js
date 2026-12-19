const { buildTelegramLeadHtml, buildLeadActionKeyboard } = require('./leadTemplates');
const { getTelegramConfig, sendTelegramMessage } = require('./telegram');

const MAX_BACKOFF_SECONDS = 3600;
const BASE_BACKOFF_SECONDS = 15;
const CLAIM_LEASE_MINUTES = 2;
const BATCH_SIZE = 10;

function computeBackoffSeconds(attemptNumber, retryAfterSec = 0) {
  const safeAttempt = Math.max(1, Number(attemptNumber) || 1);
  const exponential = Math.min(BASE_BACKOFF_SECONDS * Math.pow(2, safeAttempt - 1), MAX_BACKOFF_SECONDS);
  return Math.max(exponential, Number(retryAfterSec) || 0);
}

async function deliverLeadNotification(pool, lead, options = {}) {
  if (!lead || !lead.id) {
    return { ok: false, error: 'Missing lead id for Telegram notification' };
  }

  const config = options.config || getTelegramConfig(options.env);
  const sendFn = options.sendFn || sendTelegramMessage;
  const text = buildTelegramLeadHtml(lead);
  const replyMarkup = buildLeadActionKeyboard(lead);
  const result = await sendFn(text, { config, replyMarkup });
  const nextAttempt = (Number(lead.telegram_attempts) || 0) + 1;

  if (result.ok) {
    await pool.query(
      `
        UPDATE leads
        SET telegram_sent_at = CURRENT_TIMESTAMP,
            telegram_message_id = $2,
            telegram_attempts = telegram_attempts + 1,
            telegram_last_error = NULL,
            telegram_next_retry_at = NULL,
            telegram_failed_permanently = FALSE
        WHERE id = $1;
      `,
      [lead.id, result.messageId]
    );
    console.log(`[Telegram] Delivered lead #${lead.id} (message_id=${result.messageId ?? 'n/a'})`);
    return { ok: true, messageId: result.messageId };
  }

  const safeError = String(result.error || 'Unknown Telegram error').slice(0, 1000);
  const maxAttempts = config.maxAttempts || 8;
  const shouldStopRetrying =
    !result.retryable || (!result.isConfigError && nextAttempt >= maxAttempts);

  if (shouldStopRetrying) {
    await pool.query(
      `
        UPDATE leads
        SET telegram_attempts = telegram_attempts + 1,
            telegram_last_error = $2,
            telegram_next_retry_at = NULL,
            telegram_failed_permanently = TRUE
        WHERE id = $1;
      `,
      [lead.id, safeError]
    );
    console.error(
      `[Telegram] CRITICAL permanent failure for lead #${lead.id} after ${nextAttempt} attempt(s): ${safeError}`
    );
    return { ok: false, permanent: true, error: safeError };
  }

  const delaySec = computeBackoffSeconds(nextAttempt, result.retryAfterSec);
  await pool.query(
    `
      UPDATE leads
      SET telegram_attempts = telegram_attempts + 1,
          telegram_last_error = $2,
          telegram_next_retry_at = CURRENT_TIMESTAMP + make_interval(secs => $3)
      WHERE id = $1;
    `,
    [lead.id, safeError, delaySec]
  );
  console.warn(
    `[Telegram] Lead #${lead.id} attempt ${nextAttempt} failed; retrying in ${delaySec}s: ${safeError}`
  );
  return { ok: false, retryInSec: delaySec, error: safeError };
}

function createNotificationWorker(pool, options = {}) {
  let isProcessing = false;
  let timer = null;

  async function processPendingNotifications() {
    if (isProcessing) return { skipped: true, processed: 0 };
    isProcessing = true;
    let processed = 0;

    try {
      const claimResult = await pool.query(
        `
          WITH due AS (
            SELECT id
            FROM leads
            WHERE telegram_sent_at IS NULL
              AND telegram_failed_permanently = FALSE
              AND telegram_next_retry_at IS NOT NULL
              AND telegram_next_retry_at <= CURRENT_TIMESTAMP
            ORDER BY telegram_next_retry_at ASC, id ASC
            LIMIT $1
            FOR UPDATE SKIP LOCKED
          )
          UPDATE leads l
          SET telegram_next_retry_at = CURRENT_TIMESTAMP + make_interval(mins => $2)
          FROM due
          WHERE l.id = due.id
          RETURNING l.id, l.full_name, l.email, l.phone, l.loan_amount, l.purpose,
                    l.address, l.pincode, l.employment, l.promo_code, l.status,
                    l.created_at, l.telegram_attempts;
        `,
        [BATCH_SIZE, CLAIM_LEASE_MINUTES]
      );

      for (const lead of claimResult.rows) {
        try {
          await deliverLeadNotification(pool, lead, options);
          processed += 1;
        } catch (err) {
          console.error(`[Telegram] Worker error updating lead #${lead.id}:`, err.message);
        }
      }
      return { skipped: false, processed };
    } catch (err) {
      console.error('[Telegram] Worker query error:', err.message);
      return { skipped: false, processed, error: err.message };
    } finally {
      isProcessing = false;
    }
  }

  function start() {
    if (timer) return;
    const config = options.config || getTelegramConfig(options.env);
    timer = setInterval(() => {
      processPendingNotifications().catch((err) => {
        console.error('[Telegram] Unhandled retry tick error:', err.message);
      });
    }, config.retryIntervalMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    console.log(`[Telegram] Retry worker started (interval=${config.retryIntervalMs}ms)`);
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
    processPendingNotifications
  };
}

module.exports = {
  computeBackoffSeconds,
  deliverLeadNotification,
  createNotificationWorker
};

