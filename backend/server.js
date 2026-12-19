const express = require('express');
const path = require('path');
const https = require('https');
const cors = require('cors');
require('dotenv').config();

const { pool, initializeDatabase } = require('./db');
const { getTelegramConfig } = require('./services/telegram');
const { deliverLeadNotification, createNotificationWorker } = require('./services/leadNotifier');
const {
  getAuthConfig,
  timingSafeMatch,
  signToken,
  requireAdminAuth
} = require('./middleware/adminAuth');

const app = express();
const PORT = process.env.PORT || 3000;
const ALLOWED_STATUSES = new Set(['pending', 'contacted', 'qualified', 'closed']);

app.use(cors());
app.use(express.json());

const notificationWorker = createNotificationWorker(pool);

// Route: API Status
app.get('/api/status', (req, res) => {
  const tgConfig = getTelegramConfig();
  res.json({
    status: 'ok',
    message: 'Loansolutions API is running',
    telegramConfigured: tgConfig.configured
  });
});

// Route: Health Check (for keep-alive)
app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

// Route: Admin Login for /leads dashboard
app.post('/api/admin/login', (req, res) => {
  const authConfig = getAuthConfig();
  if (!authConfig.configured) {
    return res.status(503).json({
      error: `Admin access is not configured on the server (missing ${authConfig.missing.join(', ')}).`
    });
  }

  const { password } = req.body || {};
  if (!password || !timingSafeMatch(String(password), authConfig.adminPassword)) {
    return res.status(401).json({ error: 'Invalid admin password.' });
  }

  const token = signToken({ role: 'admin' }, authConfig.signingSecret);
  res.json({ success: true, token });
});

// Route: Create a new lead
app.post('/api/leads', async (req, res) => {
  try {
    const { fullName, email, phone, loanAmount, purpose, city, pincode, employment, promoCode } = req.body;

    // Validate required fields (email and promoCode are optional)
    if (!fullName || !phone || !loanAmount || !purpose || !pincode) {
      return res.status(400).json({ error: 'Name, phone, loan amount, loan type, and pincode are required.' });
    }

    // Clean loan amount: remove commas, ₹ currency symbols, spaces
    const cleanAmount = String(loanAmount).replace(/[^0-9.]/g, '');
    if (!cleanAmount || isNaN(Number(cleanAmount)) || Number(cleanAmount) <= 0) {
      return res.status(400).json({ error: 'Please enter a valid numeric loan amount.' });
    }

    const insertQuery = `
      INSERT INTO leads (
        full_name, email, phone, loan_amount, purpose, address, pincode, employment, promo_code,
        telegram_next_retry_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)
      RETURNING id, full_name, email, phone, loan_amount, purpose, address, pincode,
                employment, promo_code, status, created_at, telegram_attempts;
    `;

    const values = [
      String(fullName).trim(),
      email ? String(email).trim() : '',
      String(phone).trim(),
      Number(cleanAmount),
      String(purpose).trim(),
      city ? String(city).trim() : '',
      String(pincode).trim(),
      employment ? String(employment).trim() : '',
      promoCode ? String(promoCode).trim() : ''
    ];

    const result = await pool.query(insertQuery, values);
    const savedLead = result.rows[0];

    // Immediate Telegram send attempt (non-fatal: DB outbox worker retries any failure)
    try {
      await deliverLeadNotification(pool, savedLead);
    } catch (notifyErr) {
      console.error(`[Telegram] Immediate delivery error for lead #${savedLead.id}:`, notifyErr.message);
    }

    res.status(201).json({
      success: true,
      message: 'Lead created successfully',
      leadId: savedLead.id,
      createdAt: savedLead.created_at
    });
  } catch (error) {
    console.error('Error creating lead:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// Route: List leads (Admin protected)
app.get('/api/leads', requireAdminAuth, async (req, res) => {
  try {
    const search = String(req.query.search ?? '').trim();
    const status = String(req.query.status ?? '').trim().toLowerCase();
    const purpose = String(req.query.purpose ?? '').trim();
    const telegramStatus = String(req.query.telegramStatus ?? '').trim().toLowerCase();

    const rawLimit = Number.parseInt(String(req.query.limit ?? '50'), 10);
    const rawOffset = Number.parseInt(String(req.query.offset ?? '0'), 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;
    const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

    const conditions = [];
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(`(
        CAST(id AS TEXT) ILIKE $${idx}
        OR full_name ILIKE $${idx}
        OR phone ILIKE $${idx}
        OR email ILIKE $${idx}
        OR COALESCE(pincode, '') ILIKE $${idx}
        OR COALESCE(address, '') ILIKE $${idx}
        OR COALESCE(promo_code, '') ILIKE $${idx}
      )`);
    }

    if (status && ALLOWED_STATUSES.has(status)) {
      params.push(status);
      conditions.push(`LOWER(COALESCE(status, 'pending')) = $${params.length}`);
    }

    if (purpose) {
      params.push(purpose);
      conditions.push(`purpose = $${params.length}`);
    }

    if (telegramStatus === 'sent') {
      conditions.push(`telegram_sent_at IS NOT NULL`);
    } else if (telegramStatus === 'failed') {
      conditions.push(`telegram_sent_at IS NULL AND telegram_failed_permanently = TRUE`);
    } else if (telegramStatus === 'pending') {
      conditions.push(`telegram_sent_at IS NULL AND telegram_failed_permanently = FALSE AND telegram_next_retry_at IS NOT NULL`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const listQuery = `
      SELECT id, full_name, email, phone, loan_amount, purpose, address, pincode,
             employment, promo_code, status, created_at,
             telegram_sent_at, telegram_message_id, telegram_attempts,
             telegram_next_retry_at, telegram_last_error, telegram_failed_permanently
      FROM leads
      ${whereClause}
      ORDER BY created_at DESC, id DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2};
    `;

    const countQuery = `SELECT COUNT(*)::int AS total FROM leads ${whereClause};`;

    const statsQuery = `
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(status, 'pending')) = 'pending')::int AS pending,
        COUNT(*) FILTER (WHERE LOWER(full_name) = 'quick lead' AND LOWER(purpose) = 'general')::int AS quick_leads,
        COUNT(*) FILTER (WHERE telegram_sent_at IS NOT NULL)::int AS telegram_sent,
        COUNT(*) FILTER (WHERE telegram_sent_at IS NULL AND telegram_failed_permanently = FALSE AND telegram_next_retry_at IS NOT NULL)::int AS telegram_pending,
        COUNT(*) FILTER (WHERE telegram_sent_at IS NULL AND telegram_failed_permanently = TRUE)::int AS telegram_failed
      FROM leads;
    `;

    const [listRes, countRes, statsRes] = await Promise.all([
      pool.query(listQuery, [...params, limit, offset]),
      pool.query(countQuery, params),
      pool.query(statsQuery)
    ]);

    const s = statsRes.rows[0] || {};
    res.json({
      leads: listRes.rows,
      total: countRes.rows[0]?.total ?? 0,
      stats: {
        total: s.total ?? 0,
        pending: s.pending ?? 0,
        quickLeads: s.quick_leads ?? 0,
        telegramSent: s.telegram_sent ?? 0,
        telegramPending: s.telegram_pending ?? 0,
        telegramFailed: s.telegram_failed ?? 0
      }
    });
  } catch (error) {
    console.error('Error listing leads:', error);
    res.status(500).json({ error: 'Failed to load leads.' });
  }
});

// Route: Update lead workflow status (Admin protected)
app.patch('/api/leads/:id/status', requireAdminAuth, async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const status = String(req.body?.status ?? '').trim().toLowerCase();

    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid lead ID.' });
    }
    if (!ALLOWED_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Invalid lead status.' });
    }

    const result = await pool.query(
      `
        UPDATE leads
        SET status = $2
        WHERE id = $1
        RETURNING id, status;
      `,
      [id, status]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Lead not found.' });
    }

    res.json({ success: true, lead: result.rows[0] });
  } catch (error) {
    console.error('Error updating lead status:', error);
    res.status(500).json({ error: 'Failed to update lead status.' });
  }
});

// Route: Send or resend a lead notification to Telegram (Admin protected)
app.post('/api/leads/:id/resend-telegram', requireAdminAuth, async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid lead ID.' });
    }

    const existing = await pool.query(
      `
        SELECT id, full_name, email, phone, loan_amount, purpose, address, pincode,
               employment, promo_code, status, created_at, telegram_attempts
        FROM leads
        WHERE id = $1;
      `,
      [id]
    );

    if (existing.rowCount === 0) {
      return res.status(404).json({ error: 'Lead not found.' });
    }

    await pool.query(
      `
        UPDATE leads
        SET telegram_failed_permanently = FALSE,
            telegram_next_retry_at = CURRENT_TIMESTAMP
        WHERE id = $1;
      `,
      [id]
    );

    const delivery = await deliverLeadNotification(pool, existing.rows[0]);

    const refreshed = await pool.query(
      `
        SELECT id, full_name, email, phone, loan_amount, purpose, address, pincode,
               employment, promo_code, status, created_at,
               telegram_sent_at, telegram_message_id, telegram_attempts,
               telegram_next_retry_at, telegram_last_error, telegram_failed_permanently
        FROM leads
        WHERE id = $1;
      `,
      [id]
    );

    res.status(delivery.ok ? 200 : 502).json({
      success: delivery.ok,
      delivery,
      lead: refreshed.rows[0]
    });
  } catch (error) {
    console.error('Error resending Telegram notification:', error);
    res.status(500).json({ error: 'Failed to resend Telegram notification.' });
  }
});

// Serve static frontend files in production
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// Catch-all route for React Router (must be AFTER API routes)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
});

let keepAliveTimer = null;

async function startServer() {
  const tgConfig = getTelegramConfig();
  const authConfig = getAuthConfig();

  console.log(
    tgConfig.configured
      ? '[Telegram] Notifications configured'
      : `[Telegram] NOT configured (missing: ${tgConfig.missing.join(', ')})`
  );
  console.log(
    authConfig.configured
      ? '[AdminAuth] /leads dashboard auth configured'
      : `[AdminAuth] NOT configured (missing: ${authConfig.missing.join(', ')})`
  );

  await initializeDatabase();
  notificationWorker.start();

  const server = app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);

    // Keep the server alive by pinging the /health endpoint every 5 minutes
    const KEEP_ALIVE_URL = process.env.KEEP_ALIVE_URL || 'https://lead-genration-1.onrender.com/health';
    keepAliveTimer = setInterval(() => {
      https.get(KEEP_ALIVE_URL, (res) => {
        console.log(`Keep-alive ping sent to ${KEEP_ALIVE_URL}. Status: ${res.statusCode}`);
      }).on('error', (err) => {
        console.error(`Error during keep-alive ping: ${err.message}`);
      });
    }, 5 * 60 * 1000);
    if (typeof keepAliveTimer.unref === 'function') {
      keepAliveTimer.unref();
    }
  });

  const shutdown = () => {
    console.log('Shutting down gracefully...');
    notificationWorker.stop();
    if (keepAliveTimer) clearInterval(keepAliveTimer);
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
