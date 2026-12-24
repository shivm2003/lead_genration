const express = require('express');
const multer = require('multer');
const { requireCallingAdminAuth } = require('../middleware/mobileAuth');
const {
  MAX_IMPORT_ROWS,
  MAX_IMPORT_FILE_BYTES,
  CALLING_STATUSES,
  CALLING_STATUS_LABELS,
  detectColumnMapping,
  parseCallingSpreadsheet,
  mapAndValidateRecords,
  validateCallingUpdate,
  buildSampleTemplateBuffer,
  buildCallingExport
} = require('../services/callingImport');
const { parsePaginationParams, buildPaginationMeta, invalidateStatsCache } = require('../services/leadQueries');
const { deliverLeadNotification } = require('../services/leadNotifier');
const { formatTimestampIST } = require('../services/leadTemplates');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMPORT_FILE_BYTES },
  fileFilter: (_req, file, cb) => {
    const name = String(file.originalname || '').toLowerCase();
    if (name.endsWith('.xlsx') || name.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only .xlsx or .csv files are supported.'));
    }
  }
});

function buildCallingFilterClause(query = {}) {
  const conditions = [];
  const params = [];
  let idx = 1;

  const search = String(query.search ?? '').trim();
  const status = String(query.status ?? '').trim().toLowerCase();
  const loanType = String(query.loanType ?? '').trim();
  const batchId = Number.parseInt(String(query.batchId ?? ''), 10);
  const dueBucket = String(query.dueBucket ?? '').trim().toLowerCase();

  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(
      CAST(c.id AS TEXT) ILIKE $${idx}
      OR c.full_name ILIKE $${idx}
      OR c.phone ILIKE $${idx}
      OR COALESCE(c.city, '') ILIKE $${idx}
      OR COALESCE(c.remarks, '') ILIKE $${idx}
    )`);
    idx += 1;
  }

  if (status && CALLING_STATUSES.has(status)) {
    params.push(status);
    conditions.push(`c.status = $${idx}`);
    idx += 1;
  }

  if (loanType) {
    params.push(loanType);
    conditions.push(`c.loan_type = $${idx}`);
    idx += 1;
  }

  if (Number.isFinite(batchId) && batchId > 0) {
    params.push(batchId);
    conditions.push(`c.batch_id = $${idx}`);
    idx += 1;
  }

  if (dueBucket === 'due' || dueBucket === 'overdue') {
    conditions.push(`c.status = 'follow_up' AND c.next_follow_up_at IS NOT NULL AND c.next_follow_up_at <= CURRENT_TIMESTAMP`);
  } else if (dueBucket === 'today') {
    conditions.push(`c.status = 'follow_up' AND c.next_follow_up_at IS NOT NULL AND (c.next_follow_up_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date`);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params
  };
}

function createCallingRouter(pool) {
  const router = express.Router();

  // Sample Excel template download
  router.get('/admin/calling/template.xlsx', requireCallingAdminAuth, async (_req, res) => {
    try {
      const buf = await buildSampleTemplateBuffer();
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="calling-data-template.xlsx"');
      res.send(buf);
    } catch (err) {
      console.error('[Calling] Template error:', err.message);
      res.status(500).json({ error: 'Failed to generate template.' });
    }
  });

  // Upload Excel / CSV calling data (supports ?preview=true)
  router.post('/admin/calling/import', requireCallingAdminAuth, (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || 'Invalid file upload.' });
      }
      next();
    });
  }, async (req, res) => {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Please select an .xlsx or .csv file.' });
    }

    try {
      const { headers, records } = await parseCallingSpreadsheet(req.file.buffer, req.file.originalname);
      if (headers.length === 0 || records.length === 0) {
        return res.status(400).json({ error: 'The uploaded file has no data rows.' });
      }
      if (records.length > MAX_IMPORT_ROWS) {
        return res.status(400).json({ error: `Max ${MAX_IMPORT_ROWS.toLocaleString('en-IN')} rows allowed per upload.` });
      }

      const autoMapping = detectColumnMapping(headers);
      let mapping = autoMapping;
      if (req.body?.mapping) {
        try {
          const custom = typeof req.body.mapping === 'string' ? JSON.parse(req.body.mapping) : req.body.mapping;
          mapping = { ...autoMapping, ...custom };
        } catch {
          mapping = autoMapping;
        }
      }

      const previewMode = String(req.query.preview ?? '').toLowerCase() === 'true';
      if (previewMode) {
        return res.json({
          fileName: req.file.originalname,
          headers,
          detectedMapping: mapping,
          totalRows: records.length,
          sampleRows: records.slice(0, 8)
        });
      }

      if (!mapping.phone) {
        return res.status(400).json({
          error: 'Could not detect the Mobile Number column. Please map it before importing.',
          headers,
          detectedMapping: mapping
        });
      }

      const skipDuplicates = String(req.body?.skipDuplicates ?? 'true').toLowerCase() !== 'false';
      let existingPhones = new Set();
      if (skipDuplicates) {
        const exRes = await pool.query(`SELECT DISTINCT phone FROM loan_solutions_calling_data;`);
        existingPhones = new Set(exRes.rows.map((r) => r.phone));
      }

      const { valid, duplicateRows, skippedRows, skippedReasons } = mapAndValidateRecords(
        records,
        mapping,
        existingPhones
      );

      if (valid.length === 0) {
        return res.status(400).json({
          error: 'No valid new rows found to import.',
          totalRows: records.length,
          duplicateRows,
          skippedRows,
          skippedReasons
        });
      }

      const uploader = req.callingAdmin.name || 'Shivam Mishra';
      const client = await pool.connect();
      let batch;

      try {
        await client.query('BEGIN');
        const batchRes = await client.query(
          `
            INSERT INTO loan_solutions_calling_batches
              (file_name, total_rows, imported_rows, skipped_rows, duplicate_rows, uploaded_by)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id, file_name, total_rows, imported_rows, skipped_rows, duplicate_rows, uploaded_by, created_at;
          `,
          [req.file.originalname.slice(0, 255), records.length, valid.length, skippedRows, duplicateRows, uploader]
        );
        batch = batchRes.rows[0];

        // Chunked batch insert (500 rows per query)
        const CHUNK = 500;
        for (let i = 0; i < valid.length; i += CHUNK) {
          const slice = valid.slice(i, i + CHUNK);
          const valuePlaceholders = [];
          const params = [];
          slice.forEach((row, idx) => {
            const base = idx * 10;
            valuePlaceholders.push(
              `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10})`
            );
            params.push(
              batch.id,
              row.fullName,
              row.phone,
              row.loanType,
              row.loanAmount,
              row.city,
              row.pincode,
              row.remarks,
              uploader,
              uploader
            );
          });
          await client.query(
            `
              INSERT INTO loan_solutions_calling_data
                (batch_id, full_name, phone, loan_type, loan_amount, city, pincode, remarks, assigned_to, created_by)
              VALUES ${valuePlaceholders.join(', ')};
            `,
            params
          );
        }

        await client.query('COMMIT');
      } catch (dbErr) {
        await client.query('ROLLBACK').catch(() => {});
        throw dbErr;
      } finally {
        client.release();
      }

      res.status(201).json({
        success: true,
        batch,
        summary: {
          totalRows: records.length,
          importedRows: valid.length,
          duplicateRows,
          skippedRows,
          skippedReasons
        }
      });
    } catch (err) {
      console.error('[Calling] Import error:', err.message);
      res.status(500).json({ error: err.message || 'Failed to import calling data.' });
    }
  });

  // Uploaded batches list
  router.get('/admin/calling/batches', requireCallingAdminAuth, async (_req, res) => {
    try {
      const result = await pool.query(`
        SELECT id, file_name, total_rows, imported_rows, skipped_rows, duplicate_rows, uploaded_by, created_at
        FROM loan_solutions_calling_batches
        ORDER BY created_at DESC, id DESC
        LIMIT 50;
      `);
      res.json({ batches: result.rows });
    } catch (err) {
      console.error('[Calling] Batches error:', err.message);
      res.status(500).json({ error: 'Failed to load upload batches.' });
    }
  });

  // KPI Stats
  router.get('/admin/calling/stats', requireCallingAdminAuth, async (_req, res) => {
    try {
      const r = await pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'new')::int AS new_count,
          COUNT(*) FILTER (WHERE status = 'no_answer')::int AS no_answer,
          COUNT(*) FILTER (WHERE status = 'follow_up')::int AS follow_up,
          COUNT(*) FILTER (WHERE status = 'follow_up' AND next_follow_up_at IS NOT NULL AND next_follow_up_at <= CURRENT_TIMESTAMP)::int AS due_now,
          COUNT(*) FILTER (WHERE status = 'lead')::int AS leads,
          COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected,
          COUNT(*) FILTER (WHERE status = 'not_interested')::int AS not_interested
        FROM loan_solutions_calling_data;
      `);
      const s = r.rows[0] || {};
      res.json({
        stats: {
          total: s.total ?? 0,
          new: s.new_count ?? 0,
          noAnswer: s.no_answer ?? 0,
          followUp: s.follow_up ?? 0,
          dueNow: s.due_now ?? 0,
          leads: s.leads ?? 0,
          rejected: s.rejected ?? 0,
          notInterested: s.not_interested ?? 0
        }
      });
    } catch (err) {
      console.error('[Calling] Stats error:', err.message);
      res.status(500).json({ error: 'Failed to load calling stats.' });
    }
  });

  // Paginated calling data list (strict 50/page)
  router.get('/admin/calling', requireCallingAdminAuth, async (req, res) => {
    try {
      const { page, pageSize } = parsePaginationParams(req.query);
      const { whereClause, params } = buildCallingFilterClause(req.query);

      const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total FROM loan_solutions_calling_data c ${whereClause};`,
        params
      );
      const total = countRes.rows[0]?.total ?? 0;
      const pagination = buildPaginationMeta(page, pageSize, total);
      const effectiveOffset = (pagination.page - 1) * pagination.pageSize;

      const listRes = await pool.query(
        `
          SELECT c.id, c.batch_id, c.full_name, c.phone, c.loan_type, c.loan_amount,
                 c.city, c.pincode, c.status, c.remarks, c.next_follow_up_at,
                 c.converted_lead_id, c.assigned_to, c.created_at, c.updated_at
          FROM loan_solutions_calling_data c
          ${whereClause}
          ORDER BY
            CASE WHEN c.status = 'follow_up' AND c.next_follow_up_at <= CURRENT_TIMESTAMP THEN 0
                 WHEN c.status = 'follow_up' THEN 1
                 WHEN c.status = 'new' THEN 2
                 ELSE 3 END,
            c.next_follow_up_at ASC NULLS LAST,
            c.created_at DESC,
            c.id DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2};
        `,
        [...params, pagination.pageSize, effectiveOffset]
      );

      res.json({ rows: listRes.rows, pagination });
    } catch (err) {
      console.error('[Calling] List error:', err.message);
      res.status(500).json({ error: 'Failed to load calling data.' });
    }
  });

  // Single calling row + note timeline
  router.get('/admin/calling/:id', requireCallingAdminAuth, async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID.' });

      const [rowRes, notesRes] = await Promise.all([
        pool.query(`SELECT * FROM loan_solutions_calling_data WHERE id = $1 LIMIT 1;`, [id]),
        pool.query(
          `SELECT id, calling_id, note_type, content, created_by, created_at FROM loan_solutions_calling_notes WHERE calling_id = $1 ORDER BY created_at DESC, id DESC LIMIT 100;`,
          [id]
        )
      ]);
      if (rowRes.rowCount === 0) return res.status(404).json({ error: 'Calling record not found.' });

      res.json({ row: rowRes.rows[0], notes: notesRes.rows });
    } catch (err) {
      console.error('[Calling] Detail error:', err.message);
      res.status(500).json({ error: 'Failed to load calling record.' });
    }
  });

  // Update calling status + mandatory remark + loan type + follow-up + auto-convert to real Lead!
  router.patch('/admin/calling/:id', requireCallingAdminAuth, async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'Invalid ID.' });

    const { updates, errors } = validateCallingUpdate(req.body || {});
    if (errors.length > 0) return res.status(400).json({ error: errors.join(' ') });

    const actor = String(req.body?.updatedBy || req.callingAdmin.name || 'Shivam Mishra').trim().slice(0, 100);
    const client = await pool.connect();
    let newlyCreatedLead = null;

    try {
      await client.query('BEGIN');
      const prevRes = await client.query(`SELECT * FROM loan_solutions_calling_data WHERE id = $1 FOR UPDATE;`, [id]);
      if (prevRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Calling record not found.' });
      }
      const prev = prevRes.rows[0];

      const setClauses = ['updated_at = CURRENT_TIMESTAMP'];
      const params = [id];
      for (const [k, v] of Object.entries(updates)) {
        params.push(v);
        setClauses.push(`${k} = $${params.length}`);
      }

      // Re-arm follow-up reminder whenever follow_up time changes
      if (Object.prototype.hasOwnProperty.call(updates, 'next_follow_up_at')) {
        const prevTs = prev.next_follow_up_at ? new Date(prev.next_follow_up_at).getTime() : null;
        const nextTs = updates.next_follow_up_at ? new Date(updates.next_follow_up_at).getTime() : null;
        if (prevTs !== nextTs) {
          setClauses.push('follow_up_reminded_for = NULL', 'follow_up_reminded_at = NULL');
        }
      }

      const finalLoanType = updates.loan_type || prev.loan_type || 'General';
      const finalName = updates.full_name || prev.full_name;
      const finalAmount = Object.prototype.hasOwnProperty.call(updates, 'loan_amount')
        ? updates.loan_amount
        : prev.loan_amount;
      const finalCity = Object.prototype.hasOwnProperty.call(updates, 'city') ? updates.city : prev.city;
      const finalPincode = Object.prototype.hasOwnProperty.call(updates, 'pincode') ? updates.pincode : prev.pincode;
      const finalRemarks = updates.remarks ?? prev.remarks ?? '';

      let convertedLeadId = prev.converted_lead_id;

      // Auto-convert to real Lead when marked as 'lead'
      if (updates.status === 'lead' && !convertedLeadId) {
        const leadRes = await client.query(
          `
            INSERT INTO leads (
              full_name, email, phone, loan_amount, purpose, address, pincode,
              status, remarks, assigned_to, source, telegram_next_retry_at
            )
            VALUES ($1, '', $2, $3, $4, $5, $6, 'qualified', $7, $8, 'calling_data', CURRENT_TIMESTAMP)
            RETURNING id, full_name, email, phone, loan_amount, purpose, address, pincode,
                      employment, promo_code, status, remarks, created_at, telegram_attempts;
          `,
          [
            finalName,
            prev.phone,
            finalAmount || 0,
            finalLoanType,
            finalCity || '',
            finalPincode || '',
            finalRemarks,
            actor
          ]
        );
        newlyCreatedLead = leadRes.rows[0];
        convertedLeadId = newlyCreatedLead.id;
        params.push(convertedLeadId);
        setClauses.push(`converted_lead_id = $${params.length}`);
      } else if (convertedLeadId) {
        // Keep converted lead's loan type & remarks synced!
        await client.query(
          `UPDATE leads SET purpose = $2, remarks = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1;`,
          [convertedLeadId, finalLoanType, finalRemarks]
        );
      }

      const updRes = await client.query(
        `UPDATE loan_solutions_calling_data SET ${setClauses.join(', ')} WHERE id = $1 RETURNING *;`,
        params
      );
      const updated = updRes.rows[0];

      // Audit note
      const logParts = [];
      if (updates.status !== prev.status) {
        logParts.push(`Status: ${CALLING_STATUS_LABELS[prev.status] || prev.status} → ${CALLING_STATUS_LABELS[updates.status] || updates.status}`);
      }
      if (updates.loan_type && updates.loan_type !== prev.loan_type) {
        logParts.push(`Loan Type: ${prev.loan_type} → ${updates.loan_type}`);
      }
      if (updates.status === 'follow_up' && updates.next_follow_up_at) {
        logParts.push(`Follow-Up: ${formatTimestampIST(updates.next_follow_up_at)}`);
      }
      if (newlyCreatedLead) {
        logParts.push(`Converted to Lead #${newlyCreatedLead.id}`);
      }
      if (finalRemarks) {
        logParts.push(`Remark: ${finalRemarks}`);
      }

      await client.query(
        `INSERT INTO loan_solutions_calling_notes (calling_id, note_type, content, created_by) VALUES ($1, $2, $3, $4);`,
        [id, newlyCreatedLead ? 'converted' : updates.status === 'follow_up' ? 'follow_up' : 'remark', logParts.join(' · '), actor]
      );

      await client.query('COMMIT');
      if (newlyCreatedLead || convertedLeadId) invalidateStatsCache();

      // Send Telegram alert for newly converted lead outside DB transaction
      if (newlyCreatedLead) {
        try {
          await deliverLeadNotification(pool, newlyCreatedLead);
        } catch (err) {
          console.warn(`[Calling] Telegram alert failed for converted lead #${newlyCreatedLead.id}:`, err.message);
        }
      }

      res.json({
        success: true,
        row: updated,
        convertedLeadId: convertedLeadId || null,
        newlyConverted: Boolean(newlyCreatedLead)
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[Calling] Update error:', err.message);
      res.status(500).json({ error: 'Failed to update calling record.' });
    } finally {
      client.release();
    }
  });

  // Export filtered calling data to CSV / Excel
  router.post('/admin/calling/export', requireCallingAdminAuth, async (req, res) => {
    try {
      const format = String(req.body?.format ?? 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
      const { whereClause, params } = buildCallingFilterClause(req.body?.filters || {});
      const result = await pool.query(
        `SELECT * FROM loan_solutions_calling_data c ${whereClause} ORDER BY c.created_at DESC, c.id DESC LIMIT 10000;`,
        params
      );

      const dateStamp = new Date().toISOString().slice(0, 10);
      const filename = `calling-data-${dateStamp}.${format}`;
      const output = await buildCallingExport(result.rows, format);

      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Type', format === 'csv'
        ? 'text/csv; charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.send(output);
    } catch (err) {
      console.error('[Calling] Export error:', err.message);
      res.status(500).json({ error: 'Failed to export calling data.' });
    }
  });

  return router;
}

module.exports = { createCallingRouter };

