const net = require('net');
const dns = require('dns');
const { Pool } = require('pg');
require('dotenv').config();

// Ensure Node.js prioritizes IPv4 to prevent Happy Eyeballs ETIMEDOUT on IPv6
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}
if (net.setDefaultAutoSelectFamily) {
  net.setDefaultAutoSelectFamily(false);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

const initializeDatabase = async () => {
  const queryText = `
    CREATE TABLE IF NOT EXISTS leads (
      id SERIAL PRIMARY KEY,
      full_name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      phone VARCHAR(50) NOT NULL,
      loan_amount NUMERIC NOT NULL,
      purpose VARCHAR(255) NOT NULL,
      pincode VARCHAR(20),
      address VARCHAR(255),
      employment VARCHAR(100),
      promo_code VARCHAR(100),
      status VARCHAR(50) DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      telegram_sent_at TIMESTAMP,
      telegram_message_id BIGINT,
      telegram_attempts INTEGER DEFAULT 0,
      telegram_next_retry_at TIMESTAMP,
      telegram_last_error TEXT,
      telegram_failed_permanently BOOLEAN DEFAULT FALSE
    );
  `;

  const alterText = `
    ALTER TABLE leads 
    ADD COLUMN IF NOT EXISTS pincode VARCHAR(20),
    ADD COLUMN IF NOT EXISTS address VARCHAR(255),
    ADD COLUMN IF NOT EXISTS employment VARCHAR(100),
    ADD COLUMN IF NOT EXISTS promo_code VARCHAR(100),
    ADD COLUMN IF NOT EXISTS telegram_sent_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS telegram_message_id BIGINT,
    ADD COLUMN IF NOT EXISTS telegram_attempts INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS telegram_next_retry_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS telegram_last_error TEXT,
    ADD COLUMN IF NOT EXISTS telegram_failed_permanently BOOLEAN DEFAULT FALSE;
  `;

  const indexText = `
    CREATE INDEX IF NOT EXISTS idx_leads_telegram_pending
    ON leads (telegram_next_retry_at)
    WHERE telegram_sent_at IS NULL AND telegram_failed_permanently = FALSE;
  `;

  try {
    await pool.query(queryText);
    await pool.query(alterText);
    await pool.query(indexText);

    console.log(
      "Database initialized: 'leads' table is ready with updated schema."
    );
  } catch (err) {
    console.error("Error initializing database:", err);
  }
};

module.exports = {
  pool,
  initializeDatabase
};