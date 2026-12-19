const https = require('https');
const http = require('http');

const DEFAULT_API_BASE_URL = 'https://api.telegram.org';
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_ATTEMPTS = 8;
const DEFAULT_RETRY_INTERVAL_MS = 30000;
const DEFAULT_FOLLOWUP_INTERVAL_MS = 30000;

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getAllowedChatIds(env = process.env) {
  const primary = String(env.TELEGRAM_CHAT_ID ?? '').trim();
  const extra = String(env.TELEGRAM_ALLOWED_CHAT_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return Array.from(new Set([primary, ...extra].filter(Boolean)));
}

function getTelegramConfig(env = process.env) {
  const token = String(env.TELEGRAM_BOT_TOKEN ?? '').trim();
  const chatId = String(env.TELEGRAM_CHAT_ID ?? '').trim();
  const apiBaseUrl = String(env.TELEGRAM_API_BASE_URL ?? DEFAULT_API_BASE_URL)
    .trim()
    .replace(/\/+$/, '');

  const missing = [];
  if (!token) missing.push('TELEGRAM_BOT_TOKEN');
  if (!chatId) missing.push('TELEGRAM_CHAT_ID');

  const pollingRaw = String(env.TELEGRAM_POLLING_ENABLED ?? 'true').trim().toLowerCase();
  const pollingEnabled = pollingRaw !== 'false' && pollingRaw !== '0' && pollingRaw !== 'no';

  return {
    configured: missing.length === 0,
    missing,
    token,
    chatId,
    allowedChatIds: getAllowedChatIds(env),
    pollingEnabled,
    apiBaseUrl,
    timeoutMs: parsePositiveInt(env.TELEGRAM_TIMEOUT_MS, DEFAULT_TIMEOUT_MS),
    maxAttempts: parsePositiveInt(env.TELEGRAM_MAX_ATTEMPTS, DEFAULT_MAX_ATTEMPTS),
    retryIntervalMs: parsePositiveInt(env.TELEGRAM_RETRY_INTERVAL_MS, DEFAULT_RETRY_INTERVAL_MS),
    followUpIntervalMs: parsePositiveInt(env.TELEGRAM_FOLLOWUP_INTERVAL_MS, DEFAULT_FOLLOWUP_INTERVAL_MS)
  };
}

function redactSecret(message, secret) {
  const text = String(message ?? 'Unknown error');
  if (!secret) return text;
  return text.split(secret).join('[REDACTED]');
}

function classifyTelegramFailure(statusCode, body, fallbackMessage) {
  const description =
    (body && typeof body.description === 'string' && body.description) ||
    fallbackMessage ||
    `Telegram API returned HTTP ${statusCode}`;

  if (statusCode === 429) {
    const retryAfterSec = parsePositiveInt(body?.parameters?.retry_after, 30);
    return {
      ok: false,
      retryable: true,
      retryAfterSec,
      statusCode,
      error: `Rate limited (429): ${description}`
    };
  }

  if (statusCode >= 500 || statusCode === 0) {
    return {
      ok: false,
      retryable: true,
      statusCode,
      error: description
    };
  }

  if (statusCode === 401 || statusCode === 403) {
    return {
      ok: false,
      retryable: true,
      isConfigError: true,
      retryAfterSec: 300,
      statusCode,
      error: `Auth/permission error (${statusCode}): ${description}`
    };
  }

  return {
    ok: false,
    retryable: false,
    statusCode,
    error: `Permanent error (${statusCode}): ${description}`
  };
}

function defaultHttpPostJson(urlString, payload, timeoutMs) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(urlString);
    } catch (err) {
      reject(err);
      return;
    }

    const transport = parsedUrl.protocol === 'http:' ? http : https;
    const bodyString = JSON.stringify(payload);

    const req = transport.request(
      {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (parsedUrl.protocol === 'http:' ? 80 : 443),
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bodyString)
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode || 0,
            rawBody: Buffer.concat(chunks).toString('utf8')
          });
        });
      }
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });

    req.on('error', (err) => {
      reject(err);
    });

    req.write(bodyString);
    req.end();
  });
}

async function callTelegramApi(method, payload = {}, options = {}) {
  const config = options.config || getTelegramConfig(options.env);
  if (!config.token) {
    return {
      ok: false,
      retryable: true,
      isConfigError: true,
      retryAfterSec: 300,
      statusCode: 0,
      error: 'Missing Telegram env var: TELEGRAM_BOT_TOKEN'
    };
  }

  const endpoint = `${config.apiBaseUrl}/bot${config.token}/${method}`;
  const httpPost = options.httpPost || defaultHttpPostJson;
  const timeoutMs = options.timeoutMs || config.timeoutMs;

  try {
    const response = await httpPost(endpoint, payload, timeoutMs);
    let parsedBody = null;
    try {
      parsedBody = response.rawBody ? JSON.parse(response.rawBody) : null;
    } catch {
      parsedBody = null;
    }

    if (response.statusCode === 200 && parsedBody?.ok === true) {
      return {
        ok: true,
        statusCode: 200,
        result: parsedBody.result
      };
    }

    const classified = classifyTelegramFailure(
      response.statusCode,
      parsedBody,
      parsedBody?.description || `HTTP ${response.statusCode}`
    );
    classified.error = redactSecret(classified.error, config.token);
    return classified;
  } catch (err) {
    return {
      ok: false,
      retryable: true,
      statusCode: 0,
      error: redactSecret(err?.message || `Network error calling ${method}`, config.token)
    };
  }
}

async function sendTelegramMessage(text, options = {}) {
  const config = options.config || getTelegramConfig(options.env);
  if (!config.configured && !options.chatId) {
    return {
      ok: false,
      retryable: true,
      isConfigError: true,
      retryAfterSec: 300,
      statusCode: 0,
      error: `Missing Telegram env vars: ${config.missing.join(', ')}`
    };
  }

  const payload = {
    chat_id: options.chatId || config.chatId,
    text,
    parse_mode: options.parseMode || 'HTML',
    disable_web_page_preview: true
  };

  if (options.replyMarkup) {
    payload.reply_markup = options.replyMarkup;
  }

  const res = await callTelegramApi('sendMessage', payload, { ...options, config });
  if (res.ok) {
    return {
      ok: true,
      statusCode: 200,
      messageId: res.result?.message_id ?? null
    };
  }
  return res;
}

async function editTelegramMessage(chatId, messageId, text, options = {}) {
  const payload = {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: options.parseMode || 'HTML',
    disable_web_page_preview: true
  };
  if (options.replyMarkup) {
    payload.reply_markup = options.replyMarkup;
  }
  return callTelegramApi('editMessageText', payload, options);
}

async function editTelegramReplyMarkup(chatId, messageId, replyMarkup, options = {}) {
  return callTelegramApi(
    'editMessageReplyMarkup',
    { chat_id: chatId, message_id: messageId, reply_markup: replyMarkup },
    options
  );
}

async function answerCallbackQuery(callbackQueryId, text = '', options = {}) {
  return callTelegramApi(
    'answerCallbackQuery',
    {
      callback_query_id: callbackQueryId,
      text: String(text || '').slice(0, 190),
      show_alert: Boolean(options.showAlert)
    },
    options
  );
}

async function getTelegramUpdates(offset, options = {}) {
  const pollTimeoutSec = options.pollTimeoutSec ?? 25;
  return callTelegramApi(
    'getUpdates',
    {
      offset,
      timeout: pollTimeoutSec,
      allowed_updates: ['message', 'callback_query']
    },
    {
      ...options,
      timeoutMs: (pollTimeoutSec + 10) * 1000
    }
  );
}

module.exports = {
  getAllowedChatIds,
  getTelegramConfig,
  redactSecret,
  classifyTelegramFailure,
  callTelegramApi,
  sendTelegramMessage,
  editTelegramMessage,
  editTelegramReplyMarkup,
  answerCallbackQuery,
  getTelegramUpdates
};
