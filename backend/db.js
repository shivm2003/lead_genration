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
      active_role VARCHAR(20),
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      last_active_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    ALTER TABLE loan_solutions_users
    ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user',
    ADD COLUMN IF NOT EXISTS active_role VARCHAR(20),
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS employee_id VARCHAR(40),
    ADD COLUMN IF NOT EXISTS joining_date DATE,
    ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS last_logout_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS current_screen VARCHAR(120),
    ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER;

    UPDATE loan_solutions_users
    SET active_role = CASE
      WHEN role IN ('super_admin', 'admin') THEN 'super_admin'
      WHEN role = 'staff_admin' THEN 'staff_admin'
      ELSE NULL
    END
    WHERE active_role IS NULL;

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

    -- Staff App Extensions on existing calling tables (zero collision with EverythingRental)
    ALTER TABLE loan_solutions_calling_batches
    ADD COLUMN IF NOT EXISTS valid_rows INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS invalid_rows INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS failed_rows INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS import_status VARCHAR(30) NOT NULL DEFAULT 'completed',
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS uploaded_by_id INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL;

    ALTER TABLE loan_solutions_calling_data
    ADD COLUMN IF NOT EXISTS alternate_mobile VARCHAR(20),
    ADD COLUMN IF NOT EXISTS email VARCHAR(255),
    ADD COLUMN IF NOT EXISTS state VARCHAR(120),
    ADD COLUMN IF NOT EXISTS employment_type VARCHAR(80),
    ADD COLUMN IF NOT EXISTS company_name VARCHAR(150),
    ADD COLUMN IF NOT EXISTS existing_loan VARCHAR(150),
    ADD COLUMN IF NOT EXISTS source VARCHAR(100) DEFAULT 'excel',
    ADD COLUMN IF NOT EXISTS custom_fields JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS assigned_admin_id INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS do_not_contact BOOLEAN NOT NULL DEFAULT FALSE;

    -- Staff App Sessions (login/logout, heartbeat, screen monitoring, revocation)
    CREATE TABLE IF NOT EXISTS loan_solutions_admin_sessions (
      id SERIAL PRIMARY KEY,
      admin_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      session_token_hash TEXT NOT NULL,
      refresh_token_hash TEXT,
      device_id VARCHAR(120),
      device_info VARCHAR(255),
      login_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      logout_at TIMESTAMP,
      last_heartbeat_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_active_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      current_screen VARCHAR(120) DEFAULT 'Dashboard',
      session_status VARCHAR(30) NOT NULL DEFAULT 'active',
      expires_at TIMESTAMP NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_admin_activity_logs (
      id SERIAL PRIMARY KEY,
      admin_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      session_id INTEGER REFERENCES loan_solutions_admin_sessions(id) ON DELETE SET NULL,
      event_type VARCHAR(40) NOT NULL,
      screen_name VARCHAR(120),
      metadata JSONB DEFAULT '{}'::jsonb,
      event_timestamp TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_lead_assignments (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER NOT NULL REFERENCES loan_solutions_calling_data(id) ON DELETE CASCADE,
      admin_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      previous_admin_id INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
      assigned_by INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
      assignment_type VARCHAR(30) NOT NULL DEFAULT 'manual',
      assignment_status VARCHAR(20) NOT NULL DEFAULT 'active',
      assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      unassigned_at TIMESTAMP,
      reassignment_reason TEXT
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_lead_import_errors (
      id SERIAL PRIMARY KEY,
      batch_id INTEGER NOT NULL REFERENCES loan_solutions_calling_batches(id) ON DELETE CASCADE,
      row_number INTEGER NOT NULL,
      column_name VARCHAR(100),
      error_message TEXT NOT NULL,
      original_value TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_call_events (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER NOT NULL REFERENCES loan_solutions_calling_data(id) ON DELETE CASCADE,
      admin_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      session_id INTEGER REFERENCES loan_solutions_admin_sessions(id) ON DELETE SET NULL,
      mobile_number VARCHAR(20) NOT NULL,
      call_initiated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      call_outcome VARCHAR(40),
      outcome_notes TEXT,
      outcome_recorded_at TIMESTAMP,
      idempotency_key VARCHAR(120) UNIQUE,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_whatsapp_templates (
      id SERIAL PRIMARY KEY,
      template_name VARCHAR(150) NOT NULL,
      category VARCHAR(80) NOT NULL,
      loan_type VARCHAR(100) DEFAULT 'All',
      message_body TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      is_archived BOOLEAN NOT NULL DEFAULT FALSE,
      created_by INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_whatsapp_template_versions (
      id SERIAL PRIMARY KEY,
      template_id INTEGER NOT NULL REFERENCES loan_solutions_whatsapp_templates(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      template_name VARCHAR(150) NOT NULL,
      category VARCHAR(80) NOT NULL,
      loan_type VARCHAR(100),
      message_body TEXT NOT NULL,
      edited_by INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_whatsapp_logs (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER NOT NULL REFERENCES loan_solutions_calling_data(id) ON DELETE CASCADE,
      admin_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      template_id INTEGER REFERENCES loan_solutions_whatsapp_templates(id) ON DELETE SET NULL,
      template_version INTEGER,
      template_name VARCHAR(150),
      message_snapshot TEXT NOT NULL,
      launch_status VARCHAR(40) NOT NULL DEFAULT 'OPENED_WHATSAPP',
      launched_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    ALTER TABLE loan_solutions_whatsapp_logs
    ADD COLUMN IF NOT EXISTS template_name VARCHAR(150);

    ALTER TABLE loan_solutions_calling_data
    ADD COLUMN IF NOT EXISTS last_whatsapp_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS last_whatsapp_template_id INTEGER REFERENCES loan_solutions_whatsapp_templates(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS last_whatsapp_template_name VARCHAR(150),
    ADD COLUMN IF NOT EXISTS whatsapp_sent_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS is_hearted BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS hearted_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS hearted_by INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS customer_lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_direct_customer_enquiry BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS callback_requested BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS callback_slot VARCHAR(60),
    ADD COLUMN IF NOT EXISTS callback_note TEXT,
    ADD COLUMN IF NOT EXISTS callback_requested_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS last_call_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS last_call_outcome VARCHAR(60),
    ADD COLUMN IF NOT EXISTS call_count INTEGER NOT NULL DEFAULT 0;

    UPDATE loan_solutions_calling_data c
    SET
      last_call_at = agg.last_at,
      last_call_outcome = agg.last_outcome,
      call_count = agg.cnt
    FROM (
      SELECT DISTINCT ON (ce.lead_id)
        ce.lead_id,
        ce.call_initiated_at AS last_at,
        COALESCE(NULLIF(ce.call_outcome, ''), 'DIALLER_OPENED') AS last_outcome,
        COUNT(*) OVER (PARTITION BY ce.lead_id)::int AS cnt
      FROM loan_solutions_call_events ce
      ORDER BY ce.lead_id, ce.call_initiated_at DESC, ce.id DESC
    ) agg
    WHERE c.id = agg.lead_id AND COALESCE(c.call_count, 0) = 0;

    UPDATE loan_solutions_whatsapp_logs w
    SET template_name = COALESCE(t.template_name, 'Custom Message')
    FROM loan_solutions_whatsapp_templates t
    WHERE w.template_id = t.id AND w.template_name IS NULL;

    UPDATE loan_solutions_whatsapp_logs
    SET template_name = 'Custom Message'
    WHERE template_id IS NULL AND template_name IS NULL;

    UPDATE loan_solutions_calling_data c
    SET
      last_whatsapp_at = agg.last_launched_at,
      last_whatsapp_template_id = agg.last_template_id,
      last_whatsapp_template_name = agg.last_template_name,
      whatsapp_sent_count = agg.cnt
    FROM (
      SELECT DISTINCT ON (w.lead_id)
        w.lead_id,
        w.launched_at AS last_launched_at,
        w.template_id AS last_template_id,
        COALESCE(w.template_name, t.template_name, 'Custom Message') AS last_template_name,
        COUNT(*) OVER (PARTITION BY w.lead_id)::int AS cnt
      FROM loan_solutions_whatsapp_logs w
      LEFT JOIN loan_solutions_whatsapp_templates t ON t.id = w.template_id
      ORDER BY w.lead_id, w.launched_at DESC, w.id DESC
    ) agg
    WHERE c.id = agg.lead_id AND COALESCE(c.whatsapp_sent_count, 0) = 0;

    CREATE TABLE IF NOT EXISTS loan_solutions_lead_followups (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER NOT NULL REFERENCES loan_solutions_calling_data(id) ON DELETE CASCADE,
      admin_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      scheduled_at TIMESTAMP NOT NULL,
      scheduled_date VARCHAR(20) NOT NULL,
      scheduled_time VARCHAR(20) NOT NULL,
      followup_status VARCHAR(20) NOT NULL DEFAULT 'pending',
      notes TEXT,
      completed_at TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_lead_status_history (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER NOT NULL REFERENCES loan_solutions_calling_data(id) ON DELETE CASCADE,
      changed_by INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
      previous_status VARCHAR(40),
      new_status VARCHAR(40) NOT NULL,
      reason TEXT,
      changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_system_audit_logs (
      id SERIAL PRIMARY KEY,
      actor_id INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
      actor_role VARCHAR(30),
      action VARCHAR(80) NOT NULL,
      entity_type VARCHAR(60) NOT NULL,
      entity_id VARCHAR(60),
      old_values JSONB,
      new_values JSONB,
      ip_address VARCHAR(80),
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_assignment_settings (
      id INTEGER PRIMARY KEY,
      algorithm VARCHAR(30) NOT NULL DEFAULT 'workload',
      maximum_leads_per_admin INTEGER NOT NULL DEFAULT 500,
      auto_assignment_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      eligible_admin_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      excluded_admin_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      round_robin_cursor INTEGER NOT NULL DEFAULT 0,
      heartbeat_interval_sec INTEGER NOT NULL DEFAULT 30,
      inactive_threshold_sec INTEGER NOT NULL DEFAULT 90,
      updated_by INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    INSERT INTO loan_solutions_assignment_settings (id) VALUES (1)
    ON CONFLICT (id) DO NOTHING;

    ALTER TABLE loan_solutions_assignment_settings
    ADD COLUMN IF NOT EXISTS data_retention_days INTEGER NOT NULL DEFAULT 365,
    ADD COLUMN IF NOT EXISTS notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS whatsapp_company_name VARCHAR(120) NOT NULL DEFAULT 'Loan Solutions',
    ADD COLUMN IF NOT EXISTS daily_call_target INTEGER NOT NULL DEFAULT 50;

    CREATE TABLE IF NOT EXISTS loan_solutions_staff_notifications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      title VARCHAR(180) NOT NULL,
      body TEXT NOT NULL,
      type VARCHAR(40) NOT NULL DEFAULT 'info',
      entity_id VARCHAR(60),
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_lead_documents (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER NOT NULL REFERENCES loan_solutions_calling_data(id) ON DELETE CASCADE,
      doc_key VARCHAR(60) NOT NULL,
      doc_label VARCHAR(120) NOT NULL,
      doc_status VARCHAR(20) NOT NULL DEFAULT 'pending',
      updated_by INTEGER REFERENCES loan_solutions_users(id) ON DELETE SET NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (lead_id, doc_key)
    );

    CREATE TABLE IF NOT EXISTS loan_solutions_customer_notifications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES loan_solutions_users(id) ON DELETE CASCADE,
      lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
      title VARCHAR(180) NOT NULL,
      body TEXT NOT NULL,
      type VARCHAR(40) NOT NULL DEFAULT 'info',
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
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

    CREATE UNIQUE INDEX IF NOT EXISTS idx_ls_users_employee_id
      ON loan_solutions_users (employee_id)
      WHERE employee_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_ls_calling_assigned_admin
      ON loan_solutions_calling_data (assigned_admin_id, status)
      WHERE is_archived = FALSE;

    CREATE INDEX IF NOT EXISTS idx_ls_sessions_admin_status
      ON loan_solutions_admin_sessions (admin_id, session_status, last_heartbeat_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_activity_admin_ts
      ON loan_solutions_admin_activity_logs (admin_id, event_timestamp DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_assign_lead_ts
      ON loan_solutions_lead_assignments (lead_id, assigned_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_assign_admin_status
      ON loan_solutions_lead_assignments (admin_id, assignment_status);

    CREATE INDEX IF NOT EXISTS idx_ls_call_events_admin_ts
      ON loan_solutions_call_events (admin_id, call_initiated_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_call_events_lead_ts
      ON loan_solutions_call_events (lead_id, call_initiated_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_wa_logs_lead_ts
      ON loan_solutions_whatsapp_logs (lead_id, launched_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_wa_logs_launched_at
      ON loan_solutions_whatsapp_logs (launched_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_calling_hearted
      ON loan_solutions_calling_data (is_hearted, assigned_admin_id)
      WHERE is_hearted = TRUE;

    CREATE INDEX IF NOT EXISTS idx_ls_calling_callbacks
      ON loan_solutions_calling_data (callback_requested, callback_requested_at DESC)
      WHERE callback_requested = TRUE;

    CREATE INDEX IF NOT EXISTS idx_ls_calling_call_count
      ON loan_solutions_calling_data (call_count, assigned_admin_id);

    CREATE INDEX IF NOT EXISTS idx_ls_followups_admin_status
      ON loan_solutions_lead_followups (admin_id, followup_status, scheduled_at ASC);

    CREATE INDEX IF NOT EXISTS idx_ls_status_hist_lead
      ON loan_solutions_lead_status_history (lead_id, changed_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_audit_created
      ON loan_solutions_system_audit_logs (created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_staff_notif_user
      ON loan_solutions_staff_notifications (user_id, is_read, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_ls_cust_notif_user
      ON loan_solutions_customer_notifications (user_id, is_read, created_at DESC);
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
