const https = require('https');
const http = require('http');

const DEFAULT_API_BASE_URL = 'https://api.telegram.org';
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_ATTEMPTS = 8;
const DEFAULT_RETRY_INTERVAL_MS = 30000;

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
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

  return {
    configured: missing.length === 0,
    missing,
    token,
    chatId,
    apiBaseUrl,
    timeoutMs: parsePositiveInt(env.TELEGRAM_TIMEOUT_MS, DEFAULT_TIMEOUT_MS),
    maxAttempts: parsePositiveInt(env.TELEGRAM_MAX_ATTEMPTS, DEFAULT_MAX_ATTEMPTS),
    retryIntervalMs: parsePositiveInt(env.TELEGRAM_RETRY_INTERVAL_MS, DEFAULT_RETRY_INTERVAL_MS)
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

  // 401/403 usually indicate token rotation or recipient hasn't tapped /start yet.
  // Keep these retryable with slow backoff so leads are not permanently dropped.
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

async function sendTelegramMessage(text, options = {}) {
  const config = options.config || getTelegramConfig(options.env);
  if (!config.configured) {
    return {
      ok: false,
      retryable: true,
      isConfigError: true,
      retryAfterSec: 300,
      statusCode: 0,
      error: `Missing Telegram env vars: ${config.missing.join(', ')}`
    };
  }

  const endpoint = `${config.apiBaseUrl}/bot${config.token}/sendMessage`;
  const payload = {
    chat_id: config.chatId,
    text,
    parse_mode: options.parseMode || 'HTML',
    disable_web_page_preview: true
  };

  const httpPost = options.httpPost || defaultHttpPostJson;

  try {
    const response = await httpPost(endpoint, payload, config.timeoutMs);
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
        messageId: parsedBody.result?.message_id ?? null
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
      error: redactSecret(err?.message || 'Network error sending Telegram message', config.token)
    };
  }
}

module.exports = {
  getTelegramConfig,
  redactSecret,
  classifyTelegramFailure,
  sendTelegramMessage
};

