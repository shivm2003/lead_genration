const express = require('express');
const ExcelJS = require('exceljs');
const { normalizeMobilePhone } = require('../middleware/mobileAuth');
const {
  emitStaffEvent,
  sanitizeCallEventForAdmin,
  getClientIp,
  requireStaffAuth,
  requireSuperAdmin,
  writeAuditLog,
  renderWhatsAppTemplate
} = require('../services/staffAuth');
const { sanitizeCsvCell } = require('../services/leadExport');
const { formatTimestampIST } = require('../services/leadTemplates');

const CALL_OUTCOMES = new Set([
  'CONNECTED',
  'NOT_ANSWERED',
  'BUSY',
  'SWITCHED_OFF',
  'INVALID_NUMBER',
  'CALL_BACK_REQUIRED',
  'CUSTOMER_INTERESTED',
  'CUSTOMER_NOT_INTERESTED'
]);

const DEFAULT_WA_TEMPLATES = [
  {
    name: 'First Introduction',
    category: 'First Introduction',
    loanType: 'All',
    body: 'Hello {{customer_name}},\n\nGreetings from {{company_name}}! We are here to assist you with your {{loan_type}} requirements.\n\nFor quick assistance, please contact {{admin_name}} ({{contact_number}}).\n\nThank you,\nLoan Solutions'
  },
  {
    name: 'Home Loan Options',
    category: 'Home Loan',
    loanType: 'Home Loan',
    body: 'Hello {{customer_name}},\n\nThank you for your interest in a Home Loan of {{loan_amount}}. Our team at {{company_name}} partners with leading banks to offer competitive interest rates.\n\nReply here to check eligibility.\nRegards, {{admin_name}}'
  },
  {
    name: 'Follow-Up Reminder',
    category: 'Follow-up',
    loanType: 'All',
    body: 'Hello {{customer_name}},\n\nThis is a friendly follow-up from {{company_name}} regarding your {{loan_type}} enquiry. Please let us know a convenient time to connect.\n\nRegards, {{admin_name}}'
  },
  {
    name: 'Document Checklist',
    category: 'Document Reminder',
    loanType: 'All',
    body: 'Hello {{customer_name}},\n\nTo proceed with your {{loan_type}} application, kindly keep ready: PAN, Aadhaar, last 3 months salary slips / ITR, and 6 months bank statement.\n\nContact {{admin_name}} for support.\nThank you, {{company_name}}'
  }
];

async function seedDefaultWhatsAppTemplates(pool) {
  const cnt = await pool.query(`SELECT COUNT(*)::int AS c FROM loan_solutions_whatsapp_templates;`);
  if ((cnt.rows[0]?.c || 0) > 0) return;
  for (const t of DEFAULT_WA_TEMPLATES) {
    const ins = await pool.query(
      `
        INSERT INTO loan_solutions_whatsapp_templates (template_name, category, loan_type, message_body, version, is_active)
        VALUES ($1, $2, $3, $4, 1, TRUE) RETURNING id;
      `,
      [t.name, t.category, t.loanType, t.body]
    );
    await pool.query(
      `
        INSERT INTO loan_solutions_whatsapp_template_versions (template_id, version, template_name, category, loan_type, message_body)
        VALUES ($1, 1, $2, $3, $4, $5);
      `,
      [ins.rows[0].id, t.name, t.category, t.loanType, t.body]
    );
  }
}

function getDateRangeFilter(query = {}) {
  const preset = String(query.range || '30d').toLowerCase();
  const nowIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const addDays = (base, delta) => {
    const d = new Date(`${base}T00:00:00+05:30`);
    d.setDate(d.getDate() + delta);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
  };
  if (preset === 'today') return { from: nowIst, to: nowIst };
  if (preset === 'yesterday') { const y = addDays(nowIst, -1); return { from: y, to: y }; }
  if (preset === '7d') return { from: addDays(nowIst, -6), to: nowIst };
  if (preset === 'custom' && query.dateFrom && query.dateTo) {
    return { from: String(query.dateFrom).slice(0, 10), to: String(query.dateTo).slice(0, 10) };
  }
  return { from: addDays(nowIst, -29), to: nowIst };
}

function createStaffOpsRouter(pool) {
  const router = express.Router();
  const auth = requireStaffAuth(pool);

  // ═══════════════════ CALLING & AUDIT LOGS ═══════════════════
  router.post('/calls/initiate', auth, async (req, res) => {
    try {
      const leadId = Number.parseInt(req.body?.leadId, 10);
      const idempotencyKey = String(req.body?.idempotencyKey || '').trim().slice(0, 120) || null;
      if (!Number.isFinite(leadId)) return res.status(400).json({ error: 'Valid leadId is required.' });

      const leadRes = await pool.query(`SELECT id, phone, full_name, assigned_admin_id, do_not_contact, status FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [leadId]);
      if (leadRes.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
      const lead = leadRes.rows[0];
      if (req.staff.staffRole !== 'SUPER_ADMIN' && Number(lead.assigned_admin_id) !== req.staff.userId) {
        return res.status(403).json({ error: 'Not authorized to call this lead.' });
      }
      if (lead.do_not_contact || String(lead.status || '').toLowerCase() === 'do_not_contact') {
        return res.status(403).json({ error: 'Customer is marked Do Not Contact.' });
      }

      const phone = normalizeMobilePhone(lead.phone);
      if (phone.length !== 10) return res.status(400).json({ error: 'Invalid customer mobile number.' });

      if (idempotencyKey) {
        const dup = await pool.query(`SELECT id, mobile_number FROM loan_solutions_call_events WHERE idempotency_key = $1 LIMIT 1;`, [idempotencyKey]);
        if (dup.rowCount > 0) {
          return res.json({
            success: true,
            callEventId: dup.rows[0].id,
            dialUrl: `tel:+91${dup.rows[0].mobile_number}`,
            deduplicated: true
          });
        }
      }

      // Server-side UTC timestamp recorded automatically via DEFAULT CURRENT_TIMESTAMP
      const ins = await pool.query(
        `
          INSERT INTO loan_solutions_call_events (lead_id, admin_id, session_id, mobile_number, idempotency_key)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING id;
        `,
        [leadId, req.staff.userId, req.staff.sessionId, phone, idempotencyKey]
      );
      const callEventId = ins.rows[0].id;
      const callUpd = await pool.query(
        `
          UPDATE loan_solutions_calling_data
          SET last_call_at = CURRENT_TIMESTAMP,
              last_call_outcome = COALESCE(NULLIF(last_call_outcome, ''), 'DIALLER_OPENED'),
              call_count = COALESCE(call_count, 0) + 1,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
          RETURNING call_count, last_call_outcome;
        `,
        [leadId]
      );
      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'CALL_INITIATED',
        entityType: 'call_event',
        entityId: String(callEventId),
        newValues: { leadId, note: 'Dialler launch only (not verified call connection)' },
        ipAddress: getClientIp(req)
      });
      emitStaffEvent('call', { adminId: req.staff.userId, leadId, callEventId });

      // CRITICAL: Do NOT return internal audit timestamp to ADMIN!
      res.status(201).json({
        success: true,
        callEventId,
        dialUrl: `tel:+91${phone}`,
        customerName: lead.full_name,
        status: 'CALL_INITIATED',
        leadCallSummary: {
          callCount: Number(callUpd.rows[0]?.call_count || 1),
          lastCallOutcome: callUpd.rows[0]?.last_call_outcome || 'DIALLER_OPENED'
        }
      });
    } catch (err) {
      console.error('[StaffCalls] Initiate error:', err.message);
      res.status(500).json({ error: 'Unable to initiate call event.' });
    }
  });

  router.post('/calls/:id/outcome', auth, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      const outcome = String(req.body?.outcome || '').trim().toUpperCase();
      const notes = String(req.body?.notes || '').trim().slice(0, 1500);
      if (!Number.isFinite(id) || !CALL_OUTCOMES.has(outcome)) {
        return res.status(400).json({ error: 'Valid call event ID and outcome are required.' });
      }
      const evRes = await pool.query(`SELECT id, admin_id, lead_id FROM loan_solutions_call_events WHERE id = $1 LIMIT 1;`, [id]);
      if (evRes.rowCount === 0) return res.status(404).json({ error: 'Call event not found.' });
      if (req.staff.staffRole !== 'SUPER_ADMIN' && Number(evRes.rows[0].admin_id) !== req.staff.userId) {
        return res.status(403).json({ error: 'Not authorized to update this call event.' });
      }

      const upd = await pool.query(
        `UPDATE loan_solutions_call_events SET call_outcome = $2, outcome_notes = $3, outcome_recorded_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id, lead_id, call_outcome, outcome_notes, outcome_recorded_at;`,
        [id, outcome, notes]
      );
      const leadCallUpd = await pool.query(
        `UPDATE loan_solutions_calling_data SET last_call_outcome = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING call_count, last_call_outcome;`,
        [evRes.rows[0].lead_id, outcome]
      );
      if (notes) {
        await pool.query(
          `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, 'call_outcome', $2, $3);`,
          [evRes.rows[0].lead_id, `Call Outcome (${outcome.replace(/_/g, ' ')}): ${notes}`, req.staff.name]
        );
      }
      res.json({
        success: true,
        call: upd.rows[0],
        leadCallSummary: {
          callCount: Number(leadCallUpd.rows[0]?.call_count || 1),
          lastCallOutcome: leadCallUpd.rows[0]?.last_call_outcome || outcome
        }
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to save call outcome.' });
    }
  });

  // ADMIN personal call history — internal audit timestamp STRICTLY redacted!
  router.get('/calls/my-history', auth, async (req, res) => {
    const r = await pool.query(
      `
        SELECT ce.id, ce.lead_id, ce.mobile_number, ce.call_outcome, ce.outcome_notes, ce.outcome_recorded_at,
               c.full_name AS customer_name, c.loan_type
        FROM loan_solutions_call_events ce
        JOIN loan_solutions_calling_data c ON c.id = ce.lead_id
        WHERE ce.admin_id = $1
        ORDER BY ce.id DESC LIMIT 100;
      `,
      [req.staff.userId]
    );
    res.json({ calls: r.rows.map(sanitizeCallEventForAdmin) });
  });

  function buildCallAuditFilter(query = {}) {
    const conds = []; const params = [];
    if (query.adminId && Number.isFinite(Number(query.adminId))) {
      params.push(Number(query.adminId));
      conds.push(`ce.admin_id = $${params.length}`);
    }
    if (query.leadId && Number.isFinite(Number(query.leadId))) {
      params.push(Number(query.leadId));
      conds.push(`ce.lead_id = $${params.length}`);
    }
    if (query.outcome && CALL_OUTCOMES.has(String(query.outcome).toUpperCase())) {
      params.push(String(query.outcome).toUpperCase());
      conds.push(`ce.call_outcome = $${params.length}`);
    }
    if (query.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(String(query.dateFrom))) {
      params.push(String(query.dateFrom));
      conds.push(`(ce.call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date >= $${params.length}::date`);
    }
    if (query.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(String(query.dateTo))) {
      params.push(String(query.dateTo));
      conds.push(`(ce.call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date <= $${params.length}::date`);
    }
    if (query.search) {
      params.push(`%${String(query.search).trim()}%`);
      conds.push(`(ce.mobile_number ILIKE $${params.length} OR c.full_name ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`);
    }
    return { where: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
  }

  router.get('/superadmin/calls/export.csv', auth, requireSuperAdmin, async (req, res) => {
    const { where, params } = buildCallAuditFilter(req.query);
    const r = await pool.query(`
      SELECT ce.id, ce.lead_id, c.full_name AS customer_name, ce.mobile_number,
             u.full_name AS admin_name, ce.call_initiated_at, ce.call_outcome, ce.outcome_notes, ce.outcome_recorded_at
      FROM loan_solutions_call_events ce
      JOIN loan_solutions_calling_data c ON c.id = ce.lead_id
      JOIN loan_solutions_users u ON u.id = ce.admin_id
      ${where}
      ORDER BY ce.call_initiated_at DESC LIMIT 5000;
    `, params);
    const header = ['Event ID', 'Lead ID', 'Customer', 'Mobile', 'Admin', 'Initiated At (IST)', 'Initiated At (UTC)', 'Outcome (Admin-Entered)', 'Notes'].map(sanitizeCsvCell).join(',');
    const lines = r.rows.map((x) => [
      x.id, x.lead_id, x.customer_name, x.mobile_number, x.admin_name,
      formatTimestampIST(x.call_initiated_at), new Date(x.call_initiated_at).toISOString(),
      x.call_outcome || 'DIALLER_OPENED', x.outcome_notes || ''
    ].map(sanitizeCsvCell).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="call-audit-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(`\uFEFF${[header, ...lines].join('\r\n')}\r\n`);
  });

  router.get('/superadmin/calls/export.xlsx', auth, requireSuperAdmin, async (req, res) => {
    const { where, params } = buildCallAuditFilter(req.query);
    const r = await pool.query(`
      SELECT ce.id, ce.lead_id, c.full_name AS customer_name, ce.mobile_number,
             u.full_name AS admin_name, ce.call_initiated_at, ce.call_outcome, ce.outcome_notes
      FROM loan_solutions_call_events ce
      JOIN loan_solutions_calling_data c ON c.id = ce.lead_id
      JOIN loan_solutions_users u ON u.id = ce.admin_id
      ${where}
      ORDER BY ce.call_initiated_at DESC LIMIT 5000;
    `, params);
    const wb = new ExcelJS.Workbook();
    const sh = wb.addWorksheet('Call Audit');
    sh.columns = [
      { header: 'Event ID', key: 'id', width: 10 },
      { header: 'Lead ID', key: 'lead_id', width: 10 },
      { header: 'Customer', key: 'customer_name', width: 22 },
      { header: 'Mobile', key: 'mobile_number', width: 15 },
      { header: 'Admin', key: 'admin_name', width: 20 },
      { header: 'Initiated (IST)', key: 'ist', width: 24 },
      { header: 'Initiated (UTC)', key: 'utc', width: 26 },
      { header: 'Outcome (Admin-Entered)', key: 'outcome', width: 22 },
      { header: 'Notes', key: 'outcome_notes', width: 32 }
    ];
    r.rows.forEach((x) => sh.addRow({
      ...x,
      ist: formatTimestampIST(x.call_initiated_at),
      utc: new Date(x.call_initiated_at).toISOString(),
      outcome: x.call_outcome || 'DIALLER_OPENED'
    }));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="call-audit-${new Date().toISOString().slice(0, 10)}.xlsx"`);
    res.send(Buffer.from(await wb.xlsx.writeBuffer()));
  });

  router.get('/superadmin/calls', auth, requireSuperAdmin, async (req, res) => {
    const { where, params } = buildCallAuditFilter(req.query);
    const r = await pool.query(
      `
        SELECT ce.*, c.full_name AS customer_name, c.loan_type, u.full_name AS admin_name, u.employee_id
        FROM loan_solutions_call_events ce
        JOIN loan_solutions_calling_data c ON c.id = ce.lead_id
        JOIN loan_solutions_users u ON u.id = ce.admin_id
        ${where}
        ORDER BY ce.call_initiated_at DESC LIMIT 200;
      `,
      params
    );
    res.json({
      note: 'tel: link initiation records dialler launch only — not verified network call connection or duration.',
      calls: r.rows
    });
  });

  router.get('/superadmin/calls/:id', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const r = await pool.query(
      `SELECT ce.*, c.full_name AS customer_name, u.full_name AS admin_name FROM loan_solutions_call_events ce JOIN loan_solutions_calling_data c ON c.id = ce.lead_id JOIN loan_solutions_users u ON u.id = ce.admin_id WHERE ce.id = $1 LIMIT 1;`,
      [id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: 'Call event not found.' });
    res.json({ call: r.rows[0] });
  });

  // ═══════════════════ WHATSAPP TEMPLATES & ACTIVITY ═══════════════════
  router.get('/whatsapp/templates', auth, async (req, res) => {
    const isSA = req.staff.staffRole === 'SUPER_ADMIN';
    const conds = ['is_archived = FALSE'];
    if (!isSA) conds.push('is_active = TRUE');
    const r = await pool.query(`SELECT * FROM loan_solutions_whatsapp_templates WHERE ${conds.join(' AND ')} ORDER BY updated_at DESC, id DESC;`);
    res.json({ templates: r.rows });
  });

  router.post('/whatsapp/templates', auth, requireSuperAdmin, async (req, res) => {
    const name = String(req.body?.templateName || '').trim().slice(0, 150);
    const category = String(req.body?.category || 'General').trim().slice(0, 80);
    const loanType = String(req.body?.loanType || 'All').trim().slice(0, 100);
    const body = String(req.body?.messageBody || '').trim();
    if (!name || !body) return res.status(400).json({ error: 'Template name and message body are required.' });

    const ins = await pool.query(
      `INSERT INTO loan_solutions_whatsapp_templates (template_name, category, loan_type, message_body, version, is_active, created_by) VALUES ($1,$2,$3,$4,1,TRUE,$5) RETURNING *;`,
      [name, category, loanType, body, req.staff.userId]
    );
    await pool.query(
      `INSERT INTO loan_solutions_whatsapp_template_versions (template_id, version, template_name, category, loan_type, message_body, edited_by) VALUES ($1,1,$2,$3,$4,$5,$6);`,
      [ins.rows[0].id, name, category, loanType, body, req.staff.userId]
    );
    await writeAuditLog(pool, { actorId: req.staff.userId, actorRole: req.staff.staffRole, action: 'WA_TEMPLATE_CREATED', entityType: 'wa_template', entityId: String(ins.rows[0].id), ipAddress: getClientIp(req) });
    res.status(201).json({ success: true, template: ins.rows[0] });
  });

  router.put('/whatsapp/templates/:id', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const prev = await pool.query(`SELECT * FROM loan_solutions_whatsapp_templates WHERE id = $1 LIMIT 1;`, [id]);
    if (prev.rowCount === 0) return res.status(404).json({ error: 'Template not found.' });
    const name = String(req.body?.templateName ?? prev.rows[0].template_name).trim().slice(0, 150);
    const category = String(req.body?.category ?? prev.rows[0].category).trim().slice(0, 80);
    const loanType = String(req.body?.loanType ?? prev.rows[0].loan_type).trim().slice(0, 100);
    const body = String(req.body?.messageBody ?? prev.rows[0].message_body).trim();
    const nextVer = Number(prev.rows[0].version || 1) + 1;

    const upd = await pool.query(
      `UPDATE loan_solutions_whatsapp_templates SET template_name=$2, category=$3, loan_type=$4, message_body=$5, version=$6, updated_at=CURRENT_TIMESTAMP WHERE id=$1 RETURNING *;`,
      [id, name, category, loanType, body, nextVer]
    );
    await pool.query(
      `INSERT INTO loan_solutions_whatsapp_template_versions (template_id, version, template_name, category, loan_type, message_body, edited_by) VALUES ($1,$2,$3,$4,$5,$6,$7);`,
      [id, nextVer, name, category, loanType, body, req.staff.userId]
    );
    await writeAuditLog(pool, { actorId: req.staff.userId, actorRole: req.staff.staffRole, action: 'WA_TEMPLATE_UPDATED', entityType: 'wa_template', entityId: String(id), newValues: { version: nextVer }, ipAddress: getClientIp(req) });
    res.json({ success: true, template: upd.rows[0] });
  });

  router.patch('/whatsapp/templates/:id/status', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const isActive = Boolean(req.body?.isActive);
    const upd = await pool.query(`UPDATE loan_solutions_whatsapp_templates SET is_active = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *;`, [id, isActive]);
    if (upd.rowCount === 0) return res.status(404).json({ error: 'Template not found.' });
    res.json({ success: true, template: upd.rows[0] });
  });

  router.post('/whatsapp/templates/:id/duplicate', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const prev = await pool.query(`SELECT * FROM loan_solutions_whatsapp_templates WHERE id = $1 LIMIT 1;`, [id]);
    if (prev.rowCount === 0) return res.status(404).json({ error: 'Template not found.' });
    const p = prev.rows[0];
    const ins = await pool.query(
      `INSERT INTO loan_solutions_whatsapp_templates (template_name, category, loan_type, message_body, version, is_active, created_by) VALUES ($1,$2,$3,$4,1,TRUE,$5) RETURNING *;`,
      [`${p.template_name} (Copy)`, p.category, p.loan_type, p.message_body, req.staff.userId]
    );
    res.status(201).json({ success: true, template: ins.rows[0] });
  });

  router.get('/whatsapp/templates/:id/versions', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const r = await pool.query(`SELECT * FROM loan_solutions_whatsapp_template_versions WHERE template_id = $1 ORDER BY version DESC;`, [id]);
    res.json({ versions: r.rows });
  });

  router.delete('/whatsapp/templates/:id', auth, requireSuperAdmin, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    await pool.query(`UPDATE loan_solutions_whatsapp_templates SET is_archived = TRUE, is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`, [id]);
    res.json({ success: true });
  });

  router.post('/whatsapp/prepare-message', auth, async (req, res) => {
    const leadId = Number.parseInt(req.body?.leadId, 10);
    const templateId = Number.parseInt(req.body?.templateId, 10);
    const leadRes = await pool.query(`SELECT * FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [leadId]);
    if (leadRes.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
    const lead = leadRes.rows[0];
    if (req.staff.staffRole !== 'SUPER_ADMIN' && Number(lead.assigned_admin_id) !== req.staff.userId) {
      return res.status(403).json({ error: 'Not authorized for this lead.' });
    }
    const tRes = await pool.query(`SELECT * FROM loan_solutions_whatsapp_templates WHERE id = $1 AND is_active = TRUE AND is_archived = FALSE LIMIT 1;`, [templateId]);
    if (tRes.rowCount === 0) return res.status(404).json({ error: 'Active template not found.' });

    const rendered = renderWhatsAppTemplate(tRes.rows[0].message_body, {
      customerName: lead.full_name,
      adminName: req.staff.name,
      loanType: lead.loan_type,
      loanAmount: lead.loan_amount,
      companyName: 'Loan Solutions',
      contactNumber: req.staff.phone
    });
    const digits = normalizeMobilePhone(lead.phone);
    res.json({
      success: true,
      templateId: tRes.rows[0].id,
      templateVersion: tRes.rows[0].version,
      message: rendered,
      waUrl: `https://wa.me/91${digits}?text=${encodeURIComponent(rendered)}`
    });
  });

  router.post('/whatsapp/activity', auth, async (req, res) => {
    const leadId = Number.parseInt(req.body?.leadId, 10);
    const templateId = req.body?.templateId ? Number.parseInt(req.body.templateId, 10) : null;
    const templateVersion = req.body?.templateVersion ? Number.parseInt(req.body.templateVersion, 10) : null;
    const messageSnapshot = String(req.body?.message || '').trim().slice(0, 4000);
    if (!Number.isFinite(leadId) || !messageSnapshot) return res.status(400).json({ error: 'leadId and message required.' });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const leadRes = await client.query(
        `SELECT id, full_name, phone, assigned_admin_id, do_not_contact, status FROM loan_solutions_calling_data WHERE id = $1 FOR UPDATE;`,
        [leadId]
      );
      if (leadRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Lead not found.' });
      }
      const lead = leadRes.rows[0];
      if (req.staff.staffRole !== 'SUPER_ADMIN' && Number(lead.assigned_admin_id) !== req.staff.userId) {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'Not authorized for this lead.' });
      }
      if (lead.do_not_contact || String(lead.status).toLowerCase() === 'do_not_contact') {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'Customer is marked Do Not Contact.' });
      }

      let resolvedTemplateName = 'Custom Message';
      let resolvedTemplateId = templateId;
      let resolvedTemplateVersion = templateVersion;
      if (Number.isFinite(templateId)) {
        const tRes = await client.query(
          `SELECT id, template_name, version FROM loan_solutions_whatsapp_templates WHERE id = $1 LIMIT 1;`,
          [templateId]
        );
        if (tRes.rowCount > 0) {
          resolvedTemplateName = tRes.rows[0].template_name || 'Custom Message';
          resolvedTemplateVersion = resolvedTemplateVersion || tRes.rows[0].version;
        } else {
          resolvedTemplateId = null;
        }
      }

      const ins = await client.query(
        `
          INSERT INTO loan_solutions_whatsapp_logs
            (lead_id, admin_id, template_id, template_version, template_name, message_snapshot, launch_status)
          VALUES ($1, $2, $3, $4, $5, $6, 'OPENED_WHATSAPP')
          RETURNING *;
        `,
        [leadId, req.staff.userId, resolvedTemplateId, resolvedTemplateVersion, resolvedTemplateName, messageSnapshot]
      );

      const updLead = await client.query(
        `
          UPDATE loan_solutions_calling_data
          SET
            last_whatsapp_at = CURRENT_TIMESTAMP,
            last_whatsapp_template_id = $2,
            last_whatsapp_template_name = $3,
            whatsapp_sent_count = COALESCE(whatsapp_sent_count, 0) + 1,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
          RETURNING last_whatsapp_at, last_whatsapp_template_id, last_whatsapp_template_name, whatsapp_sent_count;
        `,
        [leadId, resolvedTemplateId, resolvedTemplateName]
      );

      await client.query(
        `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, 'whatsapp', $2, $3);`,
        [leadId, `WhatsApp shared using template: ${resolvedTemplateName}`, req.staff.name]
      );

      await client.query('COMMIT');

      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'WHATSAPP_SHARED',
        entityType: 'lead',
        entityId: String(leadId),
        newValues: {
          templateId: resolvedTemplateId,
          templateName: resolvedTemplateName,
          templateVersion: resolvedTemplateVersion
        },
        ipAddress: getClientIp(req)
      });

      emitStaffEvent('whatsapp', {
        adminId: req.staff.userId,
        adminName: req.staff.name,
        leadId,
        templateId: resolvedTemplateId,
        templateName: resolvedTemplateName
      });

      const summaryRow = updLead.rows[0] || {};
      const digits = normalizeMobilePhone(lead.phone);
      res.status(201).json({
        success: true,
        log: ins.rows[0],
        leadSummary: {
          lastWhatsAppAt: summaryRow.last_whatsapp_at,
          lastWhatsAppTemplateId: summaryRow.last_whatsapp_template_id,
          lastWhatsAppTemplateName: summaryRow.last_whatsapp_template_name,
          whatsappSentCount: Number(summaryRow.whatsapp_sent_count || 1)
        },
        waUrl: `https://wa.me/91${digits}?text=${encodeURIComponent(messageSnapshot)}`,
        note: 'Opening WhatsApp does not verify delivery or read receipt.'
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[WhatsApp] Activity error:', err.message);
      res.status(500).json({ error: 'Failed to log WhatsApp activity.' });
    } finally {
      client.release();
    }
  });

  function buildWhatsAppLogsFilter(query) {
    const conds = [];
    const params = [];
    if (query.adminId && Number.isFinite(Number(query.adminId))) {
      params.push(Number(query.adminId));
      conds.push(`w.admin_id = $${params.length}`);
    }
    if (query.templateId && Number.isFinite(Number(query.templateId))) {
      params.push(Number(query.templateId));
      conds.push(`w.template_id = $${params.length}`);
    }
    if (query.leadId && Number.isFinite(Number(query.leadId))) {
      params.push(Number(query.leadId));
      conds.push(`w.lead_id = $${params.length}`);
    }
    if (query.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(String(query.dateFrom))) {
      params.push(`${query.dateFrom}T00:00:00+05:30`);
      conds.push(`w.launched_at >= $${params.length}::timestamptz`);
    }
    if (query.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(String(query.dateTo))) {
      params.push(`${query.dateTo}T23:59:59+05:30`);
      conds.push(`w.launched_at <= $${params.length}::timestamptz`);
    }
    const search = String(query.search || '').trim();
    if (search) {
      params.push(`%${search}%`);
      conds.push(
        `(CAST(w.lead_id AS TEXT) ILIKE $${params.length} OR c.full_name ILIKE $${params.length} OR c.phone ILIKE $${params.length} OR COALESCE(w.template_name, t.template_name, 'Custom Message') ILIKE $${params.length})`
      );
    }
    return { where: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
  }

  router.get('/superadmin/whatsapp-logs', auth, requireSuperAdmin, async (req, res) => {
    try {
      const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
      const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 50));
      const { where, params } = buildWhatsAppLogsFilter(req.query);

      const countRes = await pool.query(
        `
          SELECT COUNT(*)::int AS total
          FROM loan_solutions_whatsapp_logs w
          JOIN loan_solutions_calling_data c ON c.id = w.lead_id
          LEFT JOIN loan_solutions_whatsapp_templates t ON t.id = w.template_id
          ${where};
        `,
        params
      );
      const total = countRes.rows[0]?.total ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const safePage = Math.min(page, totalPages);
      const offset = (safePage - 1) * pageSize;

      const listRes = await pool.query(
        `
          SELECT
            w.id,
            w.lead_id,
            c.full_name AS customer_name,
            c.phone,
            c.loan_type,
            c.status AS lead_status,
            w.admin_id,
            u.full_name AS admin_name,
            u.employee_id,
            w.template_id,
            COALESCE(w.template_name, t.template_name, 'Custom Message') AS template_name,
            w.template_version,
            w.message_snapshot,
            w.launch_status,
            w.launched_at
          FROM loan_solutions_whatsapp_logs w
          JOIN loan_solutions_calling_data c ON c.id = w.lead_id
          JOIN loan_solutions_users u ON u.id = w.admin_id
          LEFT JOIN loan_solutions_whatsapp_templates t ON t.id = w.template_id
          ${where}
          ORDER BY w.launched_at DESC, w.id DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2};
        `,
        [...params, pageSize, offset]
      );

      res.json({
        note: 'Opening WhatsApp (OPENED_WHATSAPP) logs deep-link launch only — not verified delivery or read receipt.',
        logs: listRes.rows,
        pagination: { page: safePage, pageSize, total, totalPages }
      });
    } catch (err) {
      console.error('[SuperAdmin] WhatsApp logs error:', err.message);
      res.status(500).json({ error: 'Failed to load WhatsApp activity logs.' });
    }
  });

  router.get('/superadmin/whatsapp-logs/export.csv', auth, requireSuperAdmin, async (req, res) => {
    try {
      const { where, params } = buildWhatsAppLogsFilter(req.query);
      const r = await pool.query(
        `
          SELECT
            w.id, w.lead_id, c.full_name AS customer_name, c.phone, c.loan_type,
            u.full_name AS admin_name,
            COALESCE(w.template_name, t.template_name, 'Custom Message') AS template_name,
            w.template_version, w.launch_status, w.launched_at, w.message_snapshot
          FROM loan_solutions_whatsapp_logs w
          JOIN loan_solutions_calling_data c ON c.id = w.lead_id
          JOIN loan_solutions_users u ON u.id = w.admin_id
          LEFT JOIN loan_solutions_whatsapp_templates t ON t.id = w.template_id
          ${where}
          ORDER BY w.launched_at DESC, w.id DESC
          LIMIT 5000;
        `,
        params
      );
      const header = ['Log ID', 'Lead ID', 'Customer', 'Mobile', 'Loan Type', 'Sent By Admin', 'Template Used', 'Version', 'Launch Status', 'Launched (IST)', 'Message Snapshot'].join(',');
      const lines = r.rows.map((x) => [
        x.id,
        x.lead_id,
        x.customer_name,
        x.phone,
        x.loan_type,
        x.admin_name,
        x.template_name,
        x.template_version || '',
        x.launch_status,
        formatTimestampIST(x.launched_at),
        x.message_snapshot
      ].map(sanitizeCsvCell).join(','));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="whatsapp-activity-${new Date().toISOString().slice(0, 10)}.csv"`);
      res.send(`\uFEFF${[header, ...lines].join('\r\n')}\r\n`);
    } catch (err) {
      console.error('[SuperAdmin] WhatsApp logs export error:', err.message);
      res.status(500).json({ error: 'Failed to export WhatsApp logs.' });
    }
  });

  // ═══════════════════ FOLLOW-UPS ═══════════════════
  router.get('/followups', auth, async (req, res) => {
    const isSA = req.staff.staffRole === 'SUPER_ADMIN';
    const bucket = String(req.query.bucket || 'all').toLowerCase();
    const conds = []; const params = [];
    if (!isSA) {
      params.push(req.staff.userId);
      conds.push(`f.admin_id = $${params.length}`);
    } else if (req.query.adminId && Number.isFinite(Number(req.query.adminId))) {
      params.push(Number(req.query.adminId));
      conds.push(`f.admin_id = $${params.length}`);
    }
    if (bucket === 'completed') conds.push(`f.followup_status = 'completed'`);
    else if (bucket === 'overdue') conds.push(`f.followup_status = 'pending' AND f.scheduled_at < CURRENT_TIMESTAMP`);
    else if (bucket === 'today') conds.push(`f.followup_status = 'pending' AND (f.scheduled_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date`);
    else if (bucket === 'upcoming') conds.push(`f.followup_status = 'pending' AND f.scheduled_at >= CURRENT_TIMESTAMP`);

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const r = await pool.query(
      `
        SELECT f.*, c.full_name AS customer_name, c.phone, c.loan_type, c.status AS lead_status, u.full_name AS admin_name
        FROM loan_solutions_lead_followups f
        JOIN loan_solutions_calling_data c ON c.id = f.lead_id
        JOIN loan_solutions_users u ON u.id = f.admin_id
        ${where}
        ORDER BY f.followup_status = 'pending' DESC, f.scheduled_at ASC LIMIT 200;
      `,
      params
    );
    res.json({ followUps: r.rows });
  });

  router.post('/followups', auth, async (req, res) => {
    const leadId = Number.parseInt(req.body?.leadId, 10);
    const scheduledDate = String(req.body?.scheduledDate || '').trim();
    const scheduledTime = String(req.body?.scheduledTime || '11:00').trim();
    const notes = String(req.body?.notes || '').trim().slice(0, 1000);
    if (!Number.isFinite(leadId) || !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate) || !/^\d{2}:\d{2}$/.test(scheduledTime)) {
      return res.status(400).json({ error: 'Valid leadId, date (YYYY-MM-DD), and time (HH:mm) required.' });
    }
    const leadRes = await pool.query(`SELECT assigned_admin_id FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [leadId]);
    if (leadRes.rowCount === 0) return res.status(404).json({ error: 'Lead not found.' });
    if (req.staff.staffRole !== 'SUPER_ADMIN' && Number(leadRes.rows[0].assigned_admin_id) !== req.staff.userId) {
      return res.status(403).json({ error: 'Not authorized for this lead.' });
    }
    const scheduledAt = new Date(`${scheduledDate}T${scheduledTime}:00+05:30`);
    if (Number.isNaN(scheduledAt.getTime())) return res.status(400).json({ error: 'Invalid date/time.' });

    const ins = await pool.query(
      `INSERT INTO loan_solutions_lead_followups (lead_id, admin_id, scheduled_at, scheduled_date, scheduled_time, notes) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *;`,
      [leadId, req.staff.userId, scheduledAt.toISOString(), scheduledDate, scheduledTime, notes]
    );
    await pool.query(
      `UPDATE loan_solutions_calling_data SET status = 'follow_up', next_follow_up_at = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
      [leadId, scheduledAt.toISOString()]
    );
    res.status(201).json({ success: true, followUp: ins.rows[0] });
  });

  router.patch('/followups/:id/complete', auth, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const fRes = await pool.query(`SELECT * FROM loan_solutions_lead_followups WHERE id = $1 LIMIT 1;`, [id]);
    if (fRes.rowCount === 0) return res.status(404).json({ error: 'Follow-up not found.' });
    if (req.staff.staffRole !== 'SUPER_ADMIN' && Number(fRes.rows[0].admin_id) !== req.staff.userId) {
      return res.status(403).json({ error: 'Not authorized.' });
    }
    const upd = await pool.query(`UPDATE loan_solutions_lead_followups SET followup_status = 'completed', completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *;`, [id]);
    res.json({ success: true, followUp: upd.rows[0] });
  });

  router.put('/followups/:id', auth, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const fRes = await pool.query(`SELECT * FROM loan_solutions_lead_followups WHERE id = $1 LIMIT 1;`, [id]);
    if (fRes.rowCount === 0) return res.status(404).json({ error: 'Follow-up not found.' });
    if (req.staff.staffRole !== 'SUPER_ADMIN' && Number(fRes.rows[0].admin_id) !== req.staff.userId) {
      return res.status(403).json({ error: 'Not authorized.' });
    }
    const sd = String(req.body?.scheduledDate || fRes.rows[0].scheduled_date);
    const st = String(req.body?.scheduledTime || fRes.rows[0].scheduled_time);
    const notes = String(req.body?.notes ?? fRes.rows[0].notes ?? '').slice(0, 1000);
    const dt = new Date(`${sd}T${st}:00+05:30`);
    const upd = await pool.query(
      `UPDATE loan_solutions_lead_followups SET scheduled_date=$2, scheduled_time=$3, scheduled_at=$4, notes=$5, updated_at=CURRENT_TIMESTAMP WHERE id=$1 RETURNING *;`,
      [id, sd, st, dt.toISOString(), notes]
    );
    await pool.query(`UPDATE loan_solutions_calling_data SET next_follow_up_at=$2, updated_at=CURRENT_TIMESTAMP WHERE id=$1;`, [fRes.rows[0].lead_id, dt.toISOString()]);
    res.json({ success: true, followUp: upd.rows[0] });
  });

  // ═══════════════════ ANALYTICS & EXCEL REPORTS ═══════════════════
  router.get('/analytics/superadmin', auth, requireSuperAdmin, async (req, res) => {
    try {
      const range = getDateRangeFilter(req.query);
      const [kpiRes, statusRes, adminCompRes, callsDailyRes, allocDailyRes, convTrendRes, fuCompRes, ageingRes, cfgRes, cbListRes] = await Promise.all([
        pool.query(`
          SELECT
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE is_archived = FALSE) AS total_leads,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE is_archived = FALSE AND LOWER(status) = 'new') AS new_leads,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE is_archived = FALSE AND assigned_admin_id IS NOT NULL) AS assigned_leads,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE is_archived = FALSE AND assigned_admin_id IS NULL) AS unassigned_leads,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE is_archived = FALSE AND LOWER(status) = 'interested') AS interested_leads,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE is_archived = FALSE AND LOWER(status) IN ('converted','lead')) AS converted_leads,
            (SELECT COUNT(*)::int FROM loan_solutions_users WHERE role = 'staff_admin' AND is_active = TRUE) AS active_admins,
            (SELECT COUNT(*)::int FROM loan_solutions_users WHERE role = 'staff_admin' AND is_active = FALSE) AS inactive_admins,
            (SELECT COUNT(*)::int FROM loan_solutions_users) AS total_users,
            (SELECT COUNT(*)::int FROM loan_solutions_users WHERE role = 'user') AS customer_users,
            (SELECT COUNT(*)::int FROM loan_solutions_users WHERE role = 'staff_admin') AS admin_users,
            (SELECT COUNT(*)::int FROM loan_solutions_users WHERE role IN ('super_admin', 'admin')) AS superadmin_users,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE is_archived = FALSE AND (callback_requested = TRUE OR is_direct_customer_enquiry = TRUE)) AS customer_callbacks_count,
            (SELECT COUNT(*)::int FROM loan_solutions_call_events WHERE (call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS calls_today,
            (SELECT COUNT(*)::int FROM loan_solutions_whatsapp_logs WHERE (launched_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS wa_shares_today,
            (SELECT COUNT(DISTINCT lead_id)::int FROM loan_solutions_lead_documents WHERE doc_status = 'received') AS docs_awaiting_verification,
            (SELECT COUNT(DISTINCT ce.lead_id)::int FROM loan_solutions_call_events ce JOIN loan_solutions_calling_data c ON c.id = ce.lead_id WHERE c.is_archived = FALSE) AS called_leads,
            (SELECT COUNT(*)::int FROM loan_solutions_lead_followups WHERE followup_status = 'pending' AND (scheduled_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS followups_today;
        `),
        pool.query(`SELECT LOWER(status) AS status, COUNT(*)::int AS count FROM loan_solutions_calling_data WHERE is_archived = FALSE GROUP BY LOWER(status) ORDER BY count DESC;`),
        pool.query(`
          SELECT u.id, u.full_name, u.employee_id,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND c.is_archived = FALSE) AS assigned,
            (SELECT COUNT(*)::int FROM loan_solutions_call_events ce WHERE ce.admin_id = u.id AND (ce.call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date) AS calls_initiated,
            (SELECT COUNT(*)::int FROM loan_solutions_call_events ce WHERE ce.admin_id = u.id AND (ce.call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS calls_today,
            (SELECT COUNT(*)::int FROM loan_solutions_whatsapp_logs w WHERE w.admin_id = u.id AND (w.launched_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS wa_shares_today,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND c.is_archived = FALSE AND c.do_not_contact = FALSE AND LOWER(c.status) NOT IN ('converted','lead','not_interested','invalid','do_not_contact')) AS queue_remaining,
            (SELECT COUNT(*)::int FROM loan_solutions_lead_followups f WHERE f.admin_id = u.id AND f.followup_status = 'completed') AS followups_completed,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND LOWER(c.status) = 'interested') AS interested,
            (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND LOWER(c.status) IN ('converted','lead')) AS converted
          FROM loan_solutions_users u
          WHERE u.role IN ('staff_admin','super_admin','admin')
          ORDER BY assigned DESC, u.full_name ASC;
        `, [range.from, range.to]),
        pool.query(`
          SELECT (call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date AS day, COUNT(*)::int AS count
          FROM loan_solutions_call_events
          WHERE (call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date
          GROUP BY day ORDER BY day ASC;
        `, [range.from, range.to]),
        pool.query(`
          SELECT (assigned_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date AS day, COUNT(*)::int AS count
          FROM loan_solutions_lead_assignments
          WHERE (assigned_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date
          GROUP BY day ORDER BY day ASC;
        `, [range.from, range.to]),
        pool.query(`
          SELECT (updated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date AS day, COUNT(*)::int AS count
          FROM loan_solutions_calling_data
          WHERE LOWER(status) IN ('converted','lead')
            AND (updated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date
          GROUP BY day ORDER BY day ASC;
        `, [range.from, range.to]),
        pool.query(`
          SELECT
            COUNT(*) FILTER (WHERE followup_status = 'completed')::int AS completed,
            COUNT(*) FILTER (WHERE followup_status = 'pending' AND scheduled_at >= CURRENT_TIMESTAMP)::int AS upcoming,
            COUNT(*) FILTER (WHERE followup_status = 'pending' AND scheduled_at < CURRENT_TIMESTAMP)::int AS overdue
          FROM loan_solutions_lead_followups;
        `),
        pool.query(`
          SELECT
            COUNT(*) FILTER (WHERE EXTRACT(DAY FROM (CURRENT_TIMESTAMP - created_at)) <= 3)::int AS d0_3,
            COUNT(*) FILTER (WHERE EXTRACT(DAY FROM (CURRENT_TIMESTAMP - created_at)) BETWEEN 4 AND 7)::int AS d4_7,
            COUNT(*) FILTER (WHERE EXTRACT(DAY FROM (CURRENT_TIMESTAMP - created_at)) BETWEEN 8 AND 14)::int AS d8_14,
            COUNT(*) FILTER (WHERE EXTRACT(DAY FROM (CURRENT_TIMESTAMP - created_at)) >= 15)::int AS d15_plus
          FROM loan_solutions_calling_data
          WHERE is_archived = FALSE AND LOWER(status) NOT IN ('converted','lead','rejected','invalid');
        `),
        pool.query(`SELECT daily_call_target FROM loan_solutions_assignment_settings WHERE id = 1;`),
        pool.query(`
          SELECT c.id, c.full_name, c.phone, c.loan_type, c.loan_amount, c.status,
                 c.customer_lead_id, c.is_direct_customer_enquiry, c.callback_requested,
                 c.callback_slot, c.callback_note, c.callback_requested_at,
                 c.assigned_admin_id, u.full_name AS assigned_admin_name
          FROM loan_solutions_calling_data c
          LEFT JOIN loan_solutions_users u ON u.id = c.assigned_admin_id
          WHERE c.is_archived = FALSE AND (c.callback_requested = TRUE OR c.is_direct_customer_enquiry = TRUE)
          ORDER BY c.callback_requested DESC, c.callback_requested_at DESC NULLS LAST, c.updated_at DESC
          LIMIT 15;
        `)
      ]);

      const k = kpiRes.rows[0] || {};
      const fu = fuCompRes.rows[0] || { completed: 0, upcoming: 0, overdue: 0 };
      const ag = ageingRes.rows[0] || { d0_3: 0, d4_7: 0, d8_14: 0, d15_plus: 0 };
      const dailyCallTarget = cfgRes.rows[0]?.daily_call_target || 50;
      res.json({
        range,
        note: 'Call initiation counts reflect dialler launches only, not verified connected conversations.',
        userCounts: {
          totalUsers: k.total_users ?? 0,
          customerUsers: k.customer_users ?? 0,
          adminUsers: k.admin_users ?? 0,
          superAdminUsers: k.superadmin_users ?? 0,
          activeAdmins: k.active_admins ?? 0,
          inactiveAdmins: k.inactive_admins ?? 0
        },
        customerCallbacks: cbListRes.rows.map((row) => ({
          id: row.id,
          fullName: row.full_name,
          phone: row.phone,
          loanType: row.loan_type,
          loanAmount: row.loan_amount !== null ? Number(row.loan_amount) : null,
          status: row.status,
          customerLeadId: row.customer_lead_id || null,
          isDirectCustomerEnquiry: Boolean(row.is_direct_customer_enquiry),
          callbackRequested: Boolean(row.callback_requested),
          callbackSlot: row.callback_slot || null,
          callbackNote: row.callback_note || null,
          callbackRequestedAt: row.callback_requested_at || null,
          assignedAdminId: row.assigned_admin_id || null,
          assignedAdminName: row.assigned_admin_name || null
        })),
        kpis: {
          totalLeads: k.total_leads ?? 0,
          newLeads: k.new_leads ?? 0,
          assignedLeads: k.assigned_leads ?? 0,
          unassignedLeads: k.unassigned_leads ?? 0,
          activeAdmins: k.active_admins ?? 0,
          inactiveAdmins: k.inactive_admins ?? 0,
          customerCallbacksCount: k.customer_callbacks_count ?? 0,
          callsInitiatedToday: k.calls_today ?? 0,
          waSharesToday: k.wa_shares_today ?? 0,
          docsAwaitingVerification: k.docs_awaiting_verification ?? 0,
          dailyCallTarget,
          followUpsDueToday: k.followups_today ?? 0,
          interestedLeads: k.interested_leads ?? 0,
          convertedLeads: k.converted_leads ?? 0
        },
        funnel: {
          total: k.total_leads ?? 0,
          assigned: k.assigned_leads ?? 0,
          called: k.called_leads ?? 0,
          interested: k.interested_leads ?? 0,
          converted: k.converted_leads ?? 0
        },
        statusDistribution: statusRes.rows,
        adminComparison: adminCompRes.rows.map((a) => ({
          ...a,
          conversionRate: a.assigned > 0 ? Number(((a.converted / a.assigned) * 100).toFixed(1)) : 0
        })),
        dailyCalls: callsDailyRes.rows,
        dailyAllocation: allocDailyRes.rows,
        conversionTrend: convTrendRes.rows,
        followUpCompletion: fu,
        leadAgeing: [
          { label: '0-3d', value: ag.d0_3 ?? 0 },
          { label: '4-7d', value: ag.d4_7 ?? 0 },
          { label: '8-14d', value: ag.d8_14 ?? 0 },
          { label: '15+d', value: ag.d15_plus ?? 0 }
        ]
      });
    } catch (err) {
      console.error('[Analytics] SA error:', err.message);
      res.status(500).json({ error: 'Failed to load analytics.' });
    }
  });

  router.get('/analytics/admin', auth, async (req, res) => {
    const uid = req.staff.userId;
    const [r, calledRes, streakRes, cfgRes] = await Promise.all([
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE assigned_admin_id = $1 AND is_archived = FALSE) AS assigned,
          (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE assigned_admin_id = $1 AND is_archived = FALSE AND LOWER(status) = 'new') AS new_count,
          (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE assigned_admin_id = $1 AND is_archived = FALSE AND LOWER(status) = 'pending') AS pending_count,
          (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE assigned_admin_id = $1 AND is_archived = FALSE AND LOWER(status) = 'interested') AS interested,
          (SELECT COUNT(*)::int FROM loan_solutions_calling_data WHERE assigned_admin_id = $1 AND is_archived = FALSE AND LOWER(status) IN ('converted','lead')) AS converted,
          (SELECT COUNT(*)::int FROM loan_solutions_call_events WHERE admin_id = $1 AND (call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS calls_today,
          (SELECT COUNT(*)::int FROM loan_solutions_call_events WHERE admin_id = $1) AS total_calls,
          (SELECT COUNT(*)::int FROM loan_solutions_lead_followups WHERE admin_id = $1 AND followup_status = 'completed') AS followups_completed,
          (SELECT COUNT(*)::int FROM loan_solutions_lead_followups WHERE admin_id = $1 AND followup_status = 'pending') AS followups_pending;
      `, [uid]),
      pool.query(`
        SELECT COUNT(DISTINCT ce.lead_id)::int AS called_leads
        FROM loan_solutions_call_events ce
        JOIN loan_solutions_calling_data c ON c.id = ce.lead_id
        WHERE c.assigned_admin_id = $1 AND c.is_archived = FALSE;
      `, [uid]),
      pool.query(`
        SELECT COUNT(DISTINCT (call_initiated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date)::int AS active_days
        FROM loan_solutions_call_events
        WHERE admin_id = $1 AND call_initiated_at >= CURRENT_TIMESTAMP - INTERVAL '14 days';
      `, [uid]),
      pool.query(`SELECT daily_call_target FROM loan_solutions_assignment_settings WHERE id = 1;`)
    ]);
    const k = r.rows[0] || {};
    const assigned = k.assigned ?? 0;
    const interested = k.interested ?? 0;
    const converted = k.converted ?? 0;
    const dailyCallTarget = cfgRes.rows[0]?.daily_call_target || 50;
    res.json({
      stats: {
        totalAssigned: assigned,
        newLeads: k.new_count ?? 0,
        pendingLeads: k.pending_count ?? 0,
        interestedLeads: interested,
        convertedLeads: converted,
        callsInitiatedToday: k.calls_today ?? 0,
        dailyCallTarget,
        totalCallsInitiated: k.total_calls ?? 0,
        followUpsCompleted: k.followups_completed ?? 0,
        followUpsPending: k.followups_pending ?? 0,
        activeDays14d: streakRes.rows[0]?.active_days ?? 0,
        conversionRate: assigned > 0 ? Number(((converted / assigned) * 100).toFixed(1)) : 0,
        funnel: {
          assigned,
          called: calledRes.rows[0]?.called_leads ?? 0,
          interested,
          converted
        }
      }
    });
  });

  router.get('/analytics/conversions', auth, requireSuperAdmin, async (_req, res) => {
    const r = await pool.query(`
      SELECT (updated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date AS day, COUNT(*)::int AS count
      FROM loan_solutions_calling_data WHERE LOWER(status) IN ('converted','lead')
      GROUP BY day ORDER BY day DESC LIMIT 30;
    `);
    res.json({ conversions: r.rows });
  });

  router.get('/analytics/lead-distribution', auth, requireSuperAdmin, async (_req, res) => {
    const r = await pool.query(`
      SELECT COALESCE(u.full_name, 'Unassigned') AS label, COUNT(*)::int AS count
      FROM loan_solutions_calling_data c LEFT JOIN loan_solutions_users u ON u.id = c.assigned_admin_id
      WHERE c.is_archived = FALSE GROUP BY label ORDER BY count DESC;
    `);
    res.json({ distribution: r.rows });
  });

  router.get('/superadmin/reports/export.xlsx', auth, requireSuperAdmin, async (req, res) => {
    const wb = new ExcelJS.Workbook();
    const s1 = wb.addWorksheet('Leads');
    const leads = await pool.query(`SELECT c.id, c.full_name, c.phone, c.city, c.loan_type, c.loan_amount, c.status, u.full_name AS admin_name, c.remarks, c.created_at FROM loan_solutions_calling_data c LEFT JOIN loan_solutions_users u ON u.id = c.assigned_admin_id WHERE c.is_archived = FALSE ORDER BY c.id DESC LIMIT 5000;`);
    s1.columns = [
      { header: 'ID', key: 'id', width: 8 }, { header: 'Customer', key: 'full_name', width: 22 },
      { header: 'Mobile', key: 'phone', width: 14 }, { header: 'City', key: 'city', width: 15 },
      { header: 'Loan Type', key: 'loan_type', width: 18 }, { header: 'Amount', key: 'loan_amount', width: 14 },
      { header: 'Status', key: 'status', width: 14 }, { header: 'Assigned Admin', key: 'admin_name', width: 20 },
      { header: 'Remarks', key: 'remarks', width: 32 }
    ];
    leads.rows.forEach((r) => s1.addRow(r));

    const s2 = wb.addWorksheet('Call Audit');
    const calls = await pool.query(`SELECT ce.id, ce.lead_id, u.full_name AS admin_name, ce.mobile_number, ce.call_initiated_at, ce.call_outcome, ce.outcome_notes FROM loan_solutions_call_events ce JOIN loan_solutions_users u ON u.id = ce.admin_id ORDER BY ce.call_initiated_at DESC LIMIT 5000;`);
    s2.columns = [
      { header: 'Event ID', key: 'id', width: 10 }, { header: 'Lead ID', key: 'lead_id', width: 10 },
      { header: 'Admin', key: 'admin_name', width: 20 }, { header: 'Mobile', key: 'mobile_number', width: 14 },
      { header: 'Initiated At (IST)', key: 'initiated_ist', width: 24 }, { header: 'Outcome', key: 'call_outcome', width: 18 },
      { header: 'Notes', key: 'outcome_notes', width: 28 }
    ];
    calls.rows.forEach((r) => s2.addRow({ ...r, initiated_ist: formatTimestampIST(r.call_initiated_at) }));

    await writeAuditLog(pool, { actorId: req.staff.userId, actorRole: req.staff.staffRole, action: 'REPORT_EXPORTED', entityType: 'report', entityId: 'xlsx', ipAddress: getClientIp(req) });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="loan-solutions-staff-report-${new Date().toISOString().slice(0, 10)}.xlsx"`);
    res.send(Buffer.from(await wb.xlsx.writeBuffer()));
  });

  // ═══════════════════ AUDIT LOGS & SETTINGS ═══════════════════
  router.get('/audit-logs', auth, requireSuperAdmin, async (req, res) => {
    const conds = []; const params = [];
    const action = String(req.query.action || '').trim();
    if (action) {
      params.push(`%${action}%`);
      conds.push(`l.action ILIKE $${params.length}`);
    }
    if (req.query.actorId && Number.isFinite(Number(req.query.actorId))) {
      params.push(Number(req.query.actorId));
      conds.push(`l.actor_id = $${params.length}`);
    }
    if (req.query.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.dateFrom))) {
      params.push(String(req.query.dateFrom));
      conds.push(`(l.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date >= $${params.length}::date`);
    }
    if (req.query.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.dateTo))) {
      params.push(String(req.query.dateTo));
      conds.push(`(l.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date <= $${params.length}::date`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const r = await pool.query(
      `SELECT l.*, u.full_name AS actor_name FROM loan_solutions_system_audit_logs l LEFT JOIN loan_solutions_users u ON u.id = l.actor_id ${where} ORDER BY l.created_at DESC LIMIT 200;`,
      params
    );
    res.json({ logs: r.rows });
  });

  router.get('/settings', auth, requireSuperAdmin, async (_req, res) => {
    const r = await pool.query(`SELECT * FROM loan_solutions_assignment_settings WHERE id = 1;`);
    res.json({ settings: r.rows[0] || {} });
  });

  router.put('/settings', auth, requireSuperAdmin, async (req, res) => {
    const hb = Math.max(15, Math.min(300, Number.parseInt(req.body?.heartbeatIntervalSec, 10) || 30));
    const thresh = Math.max(45, Math.min(900, Number.parseInt(req.body?.inactiveThresholdSec, 10) || 90));
    const maxLeads = Math.max(1, Math.min(100000, Number.parseInt(req.body?.maximumLeadsPerAdmin, 10) || 500));
    const retention = Math.max(30, Math.min(3650, Number.parseInt(req.body?.dataRetentionDays, 10) || 365));
    const dailyCallTarget = Math.max(5, Math.min(500, Number.parseInt(req.body?.dailyCallTarget, 10) || 50));
    const notifEnabled = req.body?.notificationsEnabled !== false;
    const waCompany = String(req.body?.whatsappCompanyName || 'Loan Solutions').trim().slice(0, 120) || 'Loan Solutions';
    const r = await pool.query(
      `
        UPDATE loan_solutions_assignment_settings
        SET heartbeat_interval_sec=$1, inactive_threshold_sec=$2, maximum_leads_per_admin=$3,
            data_retention_days=$4, notifications_enabled=$5, whatsapp_company_name=$6,
            daily_call_target=$7, updated_by=$8, updated_at=CURRENT_TIMESTAMP
        WHERE id=1 RETURNING *;
      `,
      [hb, thresh, maxLeads, retention, notifEnabled, waCompany, dailyCallTarget, req.staff.userId]
    );
    await writeAuditLog(pool, {
      actorId: req.staff.userId,
      actorRole: req.staff.staffRole,
      action: 'SETTINGS_UPDATED',
      entityType: 'settings',
      entityId: '1',
      newValues: { hb, thresh, maxLeads, retention, notifEnabled, waCompany, dailyCallTarget },
      ipAddress: getClientIp(req)
    });
    res.json({ success: true, settings: r.rows[0] });
  });

  router.post('/superadmin/notifications/broadcast', auth, requireSuperAdmin, async (req, res) => {
    try {
      const targetAdminId = req.body?.targetAdminId ? Number.parseInt(req.body.targetAdminId, 10) : null;
      const title = String(req.body?.title || '').trim().slice(0, 180);
      const body = String(req.body?.body || '').trim().slice(0, 1000);
      if (!title || !body) return res.status(400).json({ error: 'Alert title and message are required.' });

      let recipients = [];
      if (Number.isFinite(targetAdminId)) {
        const uRes = await pool.query(`SELECT id FROM loan_solutions_users WHERE id = $1 AND is_active = TRUE LIMIT 1;`, [targetAdminId]);
        if (uRes.rowCount === 0) return res.status(404).json({ error: 'Target active admin not found.' });
        recipients = [targetAdminId];
      } else {
        const uRes = await pool.query(`SELECT id FROM loan_solutions_users WHERE role = 'staff_admin' AND is_active = TRUE;`);
        recipients = uRes.rows.map((u) => u.id);
      }

      if (recipients.length === 0) {
        return res.status(400).json({ error: 'No active admins found to notify.' });
      }

      await pool.query(
        `INSERT INTO loan_solutions_staff_notifications (user_id, title, body, type) SELECT UNNEST($1::int[]), $2, $3, 'broadcast';`,
        [recipients, title, body]
      );

      await writeAuditLog(pool, {
        actorId: req.staff.userId,
        actorRole: req.staff.staffRole,
        action: 'BROADCAST_ALERT_SENT',
        entityType: 'notification',
        entityId: targetAdminId ? String(targetAdminId) : 'all_admins',
        newValues: { title, recipientCount: recipients.length },
        ipAddress: getClientIp(req)
      });

      emitStaffEvent('notification', { targetAdminId: targetAdminId || 'all', title, recipientCount: recipients.length });
      res.status(201).json({ success: true, recipientCount: recipients.length });
    } catch (err) {
      console.error('[SuperAdmin] Broadcast alert error:', err.message);
      res.status(500).json({ error: 'Failed to send alert.' });
    }
  });

  router.get('/superadmin/users', auth, requireSuperAdmin, async (req, res) => {
    try {
      const roleFilter = String(req.query.role || 'all').trim().toLowerCase();
      const search = String(req.query.search || '').trim();
      const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
      const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 50));

      const conds = [];
      const params = [];
      if (roleFilter === 'user') {
        conds.push(`u.role = 'user'`);
      } else if (roleFilter === 'staff_admin') {
        conds.push(`u.role = 'staff_admin'`);
      } else if (roleFilter === 'super_admin') {
        conds.push(`u.role IN ('super_admin', 'admin')`);
      }
      if (search) {
        params.push(`%${search}%`);
        conds.push(`(u.full_name ILIKE $${params.length} OR u.phone ILIKE $${params.length} OR u.email ILIKE $${params.length} OR COALESCE(u.employee_id,'') ILIKE $${params.length})`);
      }
      const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

      const [cntRes, sumRes] = await Promise.all([
        pool.query(`SELECT COUNT(*)::int AS total FROM loan_solutions_users u ${where};`, params),
        pool.query(`
          SELECT
            COUNT(*)::int AS total_users,
            COUNT(*) FILTER (WHERE role = 'user')::int AS customer_users,
            COUNT(*) FILTER (WHERE role = 'staff_admin')::int AS admin_users,
            COUNT(*) FILTER (WHERE role IN ('super_admin', 'admin'))::int AS superadmin_users
          FROM loan_solutions_users;
        `)
      ]);

      const total = cntRes.rows[0]?.total ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const safePage = Math.min(page, totalPages);
      const offset = (safePage - 1) * pageSize;

      const listRes = await pool.query(
        `
          SELECT u.id, u.full_name, u.phone, u.email, u.role, u.active_role,
                 u.employee_id, u.is_active, u.created_at, u.last_login_at, u.last_active_at,
                 (SELECT COUNT(*)::int FROM leads l WHERE l.user_id = u.id) AS applications_count,
                 (SELECT COUNT(*)::int FROM loan_solutions_calling_data c WHERE c.assigned_admin_id = u.id AND c.is_archived = FALSE) AS assigned_leads_count
          FROM loan_solutions_users u
          ${where}
          ORDER BY u.created_at DESC, u.id DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2};
        `,
        [...params, pageSize, offset]
      );

      const s = sumRes.rows[0] || {};
      res.json({
        summary: {
          totalUsers: s.total_users ?? 0,
          customerUsers: s.customer_users ?? 0,
          adminUsers: s.admin_users ?? 0,
          superAdminUsers: s.superadmin_users ?? 0
        },
        users: listRes.rows,
        pagination: { page: safePage, pageSize, total, totalPages }
      });
    } catch (err) {
      console.error('[SuperAdmin] Users directory error:', err.message);
      res.status(500).json({ error: 'Failed to load users directory.' });
    }
  });

  router.get('/superadmin/documents', auth, requireSuperAdmin, async (req, res) => {
    try {
      const status = String(req.query.status || 'received').trim().toLowerCase();
      const adminId = req.query.adminId && Number.isFinite(Number(req.query.adminId)) ? Number(req.query.adminId) : null;
      const search = String(req.query.search || '').trim();

      const conds = ['c.is_archived = FALSE'];
      const params = [];
      if (status && status !== 'all' && ['pending', 'received', 'verified'].includes(status)) {
        params.push(status);
        conds.push(`d.doc_status = $${params.length}`);
      }
      if (adminId) {
        params.push(adminId);
        conds.push(`c.assigned_admin_id = $${params.length}`);
      }
      if (search) {
        params.push(`%${search}%`);
        conds.push(`(CAST(c.id AS TEXT) ILIKE $${params.length} OR c.full_name ILIKE $${params.length} OR c.phone ILIKE $${params.length})`);
      }

      const where = `WHERE ${conds.join(' AND ')}`;
      const r = await pool.query(
        `
          SELECT d.id, d.lead_id, d.doc_key, d.doc_label, d.doc_status, d.updated_at,
                 c.full_name AS customer_name, c.phone, c.loan_type, c.loan_amount,
                 u.full_name AS admin_name
          FROM loan_solutions_lead_documents d
          JOIN loan_solutions_calling_data c ON c.id = d.lead_id
          LEFT JOIN loan_solutions_users u ON u.id = c.assigned_admin_id
          ${where}
          ORDER BY d.doc_status = 'received' DESC, d.updated_at DESC
          LIMIT 250;
        `,
        params
      );

      res.json({ documents: r.rows });
    } catch (err) {
      console.error('[SuperAdmin] Documents queue error:', err.message);
      res.status(500).json({ error: 'Failed to load document verification queue.' });
    }
  });

  return router;
}

module.exports = { createStaffOpsRouter, seedDefaultWhatsAppTemplates };

