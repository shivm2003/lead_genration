const { normalizeMobilePhone, hashPassword } = require('../middleware/mobileAuth');

async function seedAdminUser(pool, env = process.env) {
  const adminName = String(env.MOBILE_ADMIN_NAME || 'Shivam Mishra').trim();
  const adminPhone = normalizeMobilePhone(env.MOBILE_ADMIN_PHONE || '9198496753');
  const adminEmail = String(env.MOBILE_ADMIN_EMAIL || 'loansolutions2026@gmail.com').trim().toLowerCase();
  const adminPassword = String(env.ADMIN_PASSWORD || '');

  if (!adminPassword) {
    console.warn('[SeedAdmin] ADMIN_PASSWORD not set; skipping admin user seed.');
    return { seeded: false, reason: 'missing_password' };
  }

  if (adminPhone.length !== 10) {
    console.warn('[SeedAdmin] Invalid MOBILE_ADMIN_PHONE; skipping admin user seed.');
    return { seeded: false, reason: 'invalid_phone' };
  }

  const passwordHash = hashPassword(adminPassword);

  const existing = await pool.query(
    `SELECT id, phone, email FROM loan_solutions_users WHERE phone = $1 OR LOWER(email) = $2 LIMIT 1;`,
    [adminPhone, adminEmail]
  );

  if (existing.rowCount > 0) {
    const id = existing.rows[0].id;
    await pool.query(
      `
        UPDATE loan_solutions_users
        SET full_name = $2,
            phone = $3,
            email = $4,
            password_hash = $5,
            role = 'super_admin',
            active_role = COALESCE(active_role, 'super_admin'),
            employee_id = COALESCE(employee_id, 'SA-001'),
            joining_date = COALESCE(joining_date, CURRENT_DATE),
            is_verified = TRUE,
            is_active = TRUE,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $1;
      `,
      [id, adminName, adminPhone, adminEmail, passwordHash]
    );
    console.log(`[SeedAdmin] Super Admin user '${adminName}' (${adminPhone}) synced from .env`);
    return { seeded: true, updated: true, id };
  }

  const inserted = await pool.query(
    `
      INSERT INTO loan_solutions_users (full_name, phone, email, password_hash, role, active_role, employee_id, joining_date, is_verified, is_active)
      VALUES ($1, $2, $3, $4, 'super_admin', 'super_admin', 'SA-001', CURRENT_DATE, TRUE, TRUE)
      RETURNING id;
    `,
    [adminName, adminPhone, adminEmail, passwordHash]
  );
  console.log(`[SeedAdmin] Super Admin user '${adminName}' (${adminPhone}) created`);
  return { seeded: true, created: true, id: inserted.rows[0].id };
}

module.exports = { seedAdminUser };

