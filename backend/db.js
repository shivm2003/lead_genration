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
      remarks TEXT,
      priority VARCHAR(20) DEFAULT 'medium',
      assigned_to VARCHAR(100),
      next_follow_up_at TIMESTAMP,
      follow_up_reminded_at TIMESTAMP,
      follow_up_reminded_for TIMESTAMP,
      next_action VARCHAR(255),
      lender_partner VARCHAR(120),
      cibil_score SMALLINT,
      monthly_income NUMERIC,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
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
    ADD COLUMN IF NOT EXISTS remarks TEXT,
    ADD COLUMN IF NOT EXISTS priority VARCHAR(20) DEFAULT 'medium',
    ADD COLUMN IF NOT EXISTS assigned_to VARCHAR(100),
    ADD COLUMN IF NOT EXISTS next_follow_up_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS follow_up_reminded_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS follow_up_reminded_for TIMESTAMP,
    ADD COLUMN IF NOT EXISTS next_action VARCHAR(255),
    ADD COLUMN IF NOT EXISTS lender_partner VARCHAR(120),
    ADD COLUMN IF NOT EXISTS cibil_score SMALLINT,
    ADD COLUMN IF NOT EXISTS monthly_income NUMERIC,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS telegram_sent_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS telegram_message_id BIGINT,
    ADD COLUMN IF NOT EXISTS telegram_attempts INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS telegram_next_retry_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS telegram_last_error TEXT,
    ADD COLUMN IF NOT EXISTS telegram_failed_permanently BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS source VARCHAR(30) DEFAULT 'web';
  `;

  const loanSolutionsTablesText = `
    CREATE TABLE IF NOT EXISTS loan_solutions_users (
      id SERIAL PRIMARY KEY,
      full_name VARCHAR(255) NOT NULL,
      phone VARCHAR(20) NOT NULL UNIQUE,
      email VARCHAR(255) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      dob VARCHAR(20),
      gender VARCHAR(20),
      marital_status VARCHAR(30),
      nationality VARCHAR(40) DEFAULT 'Indian',
      employment_type VARCHAR(60),
      monthly_income NUMERIC,
      company_name VARCHAR(150),
      designation VARCHAR(120),
      is_verified BOOLEAN NOT NULL DEFAULT TRUE,
      notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      role VARCHAR(20) NOT NULL DEFAULT 'user',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      last_active_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    ALTER TABLE loan_solutions_users
    ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user',
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMP;

    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL;

    CREATE TABLE IF NOT EXISTS loan_solutions_password_resets (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      phone VARCHAR(20) NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TIMESTAMP NOT NULL,
      used_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_applications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
      lead_id INTEGER NOT NULL UNIQUE REFERENCES leads(id) ON DELETE CASCADE,
      reference_no VARCHAR(40) NOT NULL UNIQUE,
      dob VARCHAR(20),
      gender VARCHAR(20),
      marital_status VARCHAR(30),
      nationality VARCHAR(40),
      company_name VARCHAR(150),
      designation VARCHAR(120),
      property_type VARCHAR(80),
      property_value NUMERIC,
      has_existing_emi BOOLEAN DEFAULT FALSE,
      existing_emi_amount NUMERIC,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_referrals (
      id SERIAL PRIMARY KEY,
      referrer_user_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
      friend_name VARCHAR(255) NOT NULL,
      friend_phone VARCHAR(20) NOT NULL,
      loan_type VARCHAR(100) NOT NULL,
      loan_amount NUMERIC NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'in_progress',
      payout_note VARCHAR(120),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_app_invitations (
      id SERIAL PRIMARY KEY,
      referrer_user_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      friend_email VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_calling_batches (
      id SERIAL PRIMARY KEY,
      file_name VARCHAR(255) NOT NULL,
      total_rows INTEGER NOT NULL DEFAULT 0,
      imported_rows INTEGER NOT NULL DEFAULT 0,
      skipped_rows INTEGER NOT NULL DEFAULT 0,
      duplicate_rows INTEGER NOT NULL DEFAULT 0,
      uploaded_by VARCHAR(100) NOT NULL DEFAULT 'Shivam Mishra',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_calling_data (
      id SERIAL PRIMARY KEY,
      batch_id INTEGER REFERENCES loan_solutions_calling_batches(id) ON DELETE SET NULL,
      full_name VARCHAR(255) NOT NULL,
      phone VARCHAR(20) NOT NULL,
      loan_type VARCHAR(100) NOT NULL DEFAULT 'General',
      loan_amount NUMERIC,
      city VARCHAR(150),
      pincode VARCHAR(20),
      status VARCHAR(30) NOT NULL DEFAULT 'new',
      remarks TEXT NOT NULL DEFAULT '',
      next_follow_up_at TIMESTAMP,
      follow_up_reminded_at TIMESTAMP,
      follow_up_reminded_for TIMESTAMP,
      converted_lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
      assigned_to VARCHAR(100) DEFAULT 'Shivam Mishra',
      created_by VARCHAR(100) DEFAULT 'Shivam Mishra',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_calling_notes (
      id SERIAL PRIMARY KEY,
      calling_id INTEGER NOT NULL REFERENCES loan_solutions_calling_data(id) ON DELETE CASCADE,
      note_type VARCHAR(30) NOT NULL DEFAULT 'remark',
      content TEXT NOT NULL,
      created_by VARCHAR(100) DEFAULT 'Shivam Mishra',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const notesTableText = `
    CREATE TABLE IF NOT EXISTS lead_notes (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      note_type VARCHAR(30) NOT NULL DEFAULT 'remark',
      content TEXT NOT NULL,
      is_completed BOOLEAN NOT NULL DEFAULT FALSE,
      due_at TIMESTAMP,
      created_by VARCHAR(100) DEFAULT 'Admin',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const indexText = `
    CREATE INDEX IF NOT EXISTS idx_leads_telegram_pending
      ON leads (telegram_next_retry_at)
      WHERE telegram_sent_at IS NULL AND telegram_failed_permanently = FALSE;

    CREATE INDEX IF NOT EXISTS idx_leads_created_at_id
      ON leads (created_at DESC, id DESC);

    CREATE INDEX IF NOT EXISTS idx_leads_status_norm
      ON leads (LOWER(COALESCE(status, 'pending')));

    CREATE INDEX IF NOT EXISTS idx_leads_purpose
      ON leads (purpose);

    CREATE INDEX IF NOT EXISTS idx_leads_priority
      ON leads (LOWER(COALESCE(priority, 'medium')));

    CREATE INDEX IF NOT EXISTS idx_leads_assigned_to
      ON leads (assigned_to);

    CREATE INDEX IF NOT EXISTS idx_leads_follow_up
      ON leads (next_follow_up_at)
      WHERE next_follow_up_at IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_leads_follow_up_due_reminder
      ON leads (next_follow_up_at)
      WHERE next_follow_up_at IS NOT NULL AND follow_up_reminded_for IS DISTINCT FROM next_follow_up_at;

    CREATE INDEX IF NOT EXISTS idx_lead_notes_lead_created
      ON lead_notes (lead_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_leads_user_id
      ON leads (user_id)
      WHERE user_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_leads_phone_col
      ON leads (phone);

    CREATE INDEX IF NOT EXISTS idx_ls_referrals_user
      ON loan_solutions_referrals (referrer_user_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_apps_user
      ON loan_solutions_applications (user_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_users_active
      ON loan_solutions_users (is_active, last_active_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_resets_phone
      ON loan_solutions_password_resets (phone, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_calling_status
      ON loan_solutions_calling_data (status);

    CREATE INDEX IF NOT EXISTS idx_ls_calling_phone
      ON loan_solutions_calling_data (phone);

    CREATE INDEX IF NOT EXISTS idx_ls_calling_batch
      ON loan_solutions_calling_data (batch_id);

    CREATE INDEX IF NOT EXISTS idx_ls_calling_created
      ON loan_solutions_calling_data (created_at DESC, id DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_calling_followup_due
      ON loan_solutions_calling_data (next_follow_up_at)
      WHERE next_follow_up_at IS NOT NULL
        AND status = 'follow_up'
        AND follow_up_reminded_for IS DISTINCT FROM next_follow_up_at;

    CREATE INDEX IF NOT EXISTS idx_ls_calling_notes_cid
      ON loan_solutions_calling_notes (calling_id, created_at DESC);
  `;

  try {
    await pool.query(queryText);
    await pool.query(alterText);
    await pool.query(notesTableText);
    await pool.query(loanSolutionsTablesText);
    await pool.query(indexText);

    console.log(
      "Database initialized: 'leads', 'lead_notes', 'loan_solutions_*' tables and indexes are ready."
    );
  } catch (err) {
    console.error("Error initializing database:", err);
  }
};

module.exports = {
  pool,
  initializeDatabase
};
