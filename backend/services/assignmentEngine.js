const { writeAuditLog, createStaffNotification, emitStaffEvent } = require('./staffAuth');

const ALLOWED_ALGORITHMS = new Set(['round_robin', 'equal', 'workload', 'capacity']);

/**
 * Pure deterministic distribution planner (easily unit-testable).
 * Never silently discards leads — overflow stays in `unassigned`.
 */
function computeAutoDistribution({
  leadIds = [],
  admins = [], // [{ id, fullName, activeCount }]
  algorithm = 'workload',
  maxLeadsPerAdmin = 500,
  excludedAdminIds = [],
  eligibleAdminIds = [],
  roundRobinCursor = 0
}) {
  const excl = new Set((excludedAdminIds || []).map(Number));
  const eligSet = Array.isArray(eligibleAdminIds) && eligibleAdminIds.length > 0
    ? new Set(eligibleAdminIds.map(Number))
    : null;

  const pool = admins
    .filter((a) => !excl.has(Number(a.id)) && (!eligSet || eligSet.has(Number(a.id))))
    .map((a) => ({
      id: Number(a.id),
      fullName: a.fullName || a.full_name || `Admin #${a.id}`,
      activeCount: Number(a.activeCount || a.active_count || 0),
      assignedHere: 0
    }));

  const algo = ALLOWED_ALGORITHMS.has(algorithm) ? algorithm : 'workload';
  const assignments = []; // [{ leadId, adminId }]
  const unassigned = [];

  if (pool.length === 0) {
    return {
      algorithm: algo,
      assignments: [],
      unassigned: [...leadIds],
      summary: [],
      nextCursor: roundRobinCursor
    };
  }

  let cursor = Number.isFinite(Number(roundRobinCursor)) ? Math.max(0, Number(roundRobinCursor)) : 0;

  for (const leadId of leadIds) {
    const candidates = pool.filter((a) => a.activeCount + a.assignedHere < maxLeadsPerAdmin);
    if (candidates.length === 0) {
      unassigned.push(leadId);
      continue;
    }

    let chosen = null;
    if (algo === 'round_robin') {
      for (let i = 0; i < pool.length; i += 1) {
        const idx = (cursor + i) % pool.length;
        const candidate = pool[idx];
        if (candidate.activeCount + candidate.assignedHere < maxLeadsPerAdmin) {
          chosen = candidate;
          cursor = (idx + 1) % pool.length;
          break;
        }
      }
    } else if (algo === 'equal') {
      candidates.sort((a, b) => a.assignedHere - b.assignedHere || a.id - b.id);
      chosen = candidates[0];
    } else if (algo === 'capacity') {
      candidates.sort((a, b) => (maxLeadsPerAdmin - (b.activeCount + b.assignedHere)) - (maxLeadsPerAdmin - (a.activeCount + a.assignedHere)) || a.id - b.id);
      chosen = candidates[0];
    } else {
      // 'workload' (default): lowest total active + assignedHere wins
      candidates.sort((a, b) => (a.activeCount + a.assignedHere) - (b.activeCount + b.assignedHere) || a.id - b.id);
      chosen = candidates[0];
    }

    if (!chosen) {
      unassigned.push(leadId);
    } else {
      chosen.assignedHere += 1;
      assignments.push({ leadId: Number(leadId), adminId: chosen.id });
    }
  }

  return {
    algorithm: algo,
    assignments,
    unassigned,
    summary: pool.map((a) => ({
      adminId: a.id,
      fullName: a.fullName,
      previousCount: a.activeCount,
      newlyAssigned: a.assignedHere,
      totalAfter: a.activeCount + a.assignedHere
    })),
    nextCursor: cursor
  };
}

async function applyAssignmentsTransactional(pool, {
  pairs, // [{ leadId, adminId }]
  assignedBy,
  actorRole = 'SUPER_ADMIN',
  assignmentType = 'manual',
  reason = null,
  ipAddress = null,
  nextCursor = null
}) {
  if (!pairs || pairs.length === 0) {
    return { assignedCount: 0, affectedAdmins: [] };
  }

  const client = await pool.connect();
  const perAdminCount = new Map();

  try {
    await client.query('BEGIN');

    const leadIds = pairs.map((p) => Number(p.leadId));
    // Row-level lock prevents concurrent double-assignment race conditions
    const existingRes = await client.query(
      `
        SELECT id, assigned_admin_id, do_not_contact, is_archived
        FROM loan_solutions_calling_data
        WHERE id = ANY($1::int[])
        FOR UPDATE;
      `,
      [leadIds]
    );
    const existingMap = new Map(existingRes.rows.map((r) => [Number(r.id), r]));

    for (const { leadId, adminId } of pairs) {
      const lead = existingMap.get(Number(leadId));
      if (!lead || lead.is_archived) continue;

      const prevAdminId = lead.assigned_admin_id ? Number(lead.assigned_admin_id) : null;
      if (prevAdminId && prevAdminId !== Number(adminId)) {
        await client.query(
          `
            UPDATE loan_solutions_lead_assignments
            SET assignment_status = 'reassigned', unassigned_at = CURRENT_TIMESTAMP
            WHERE lead_id = $1 AND assignment_status = 'active';
          `,
          [leadId]
        );
      } else if (prevAdminId === Number(adminId)) {
        continue; // already assigned to same admin
      }

      await client.query(
        `
          UPDATE loan_solutions_calling_data
          SET assigned_admin_id = $2,
              assigned_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1;
        `,
        [leadId, adminId]
      );

      await client.query(
        `
          INSERT INTO loan_solutions_lead_assignments
            (lead_id, admin_id, previous_admin_id, assigned_by, assignment_type, assignment_status, reassignment_reason)
          VALUES ($1, $2, $3, $4, $5, 'active', $6);
        `,
        [leadId, adminId, prevAdminId, assignedBy, assignmentType, reason || null]
      );

      perAdminCount.set(Number(adminId), (perAdminCount.get(Number(adminId)) || 0) + 1);
    }

    if (nextCursor !== null && Number.isFinite(Number(nextCursor))) {
      await client.query(
        `UPDATE loan_solutions_assignment_settings SET round_robin_cursor = $1, updated_at = CURRENT_TIMESTAMP WHERE id = 1;`,
        [Number(nextCursor)]
      );
    }

    const totalAssigned = Array.from(perAdminCount.values()).reduce((sum, n) => sum + n, 0);
    await writeAuditLog(client, {
      actorId: assignedBy,
      actorRole,
      action: assignmentType === 'reassign' ? 'LEAD_REASSIGNED' : `LEAD_ASSIGN_${assignmentType.toUpperCase()}`,
      entityType: 'lead_assignments',
      entityId: leadIds.length === 1 ? String(leadIds[0]) : `batch:${leadIds.length}`,
      newValues: { totalAssigned, breakdown: Object.fromEntries(perAdminCount), reason },
      ipAddress
    });

    await client.query('COMMIT');

    for (const [adminId, count] of perAdminCount.entries()) {
      await createStaffNotification(pool, {
        userId: adminId,
        title: count === 1 ? 'New Lead Assigned' : `${count} New Leads Assigned`,
        body: assignmentType === 'reassign'
          ? `${count} lead(s) reassigned to you${reason ? `: ${reason}` : '.'}`
          : `${count} new calling lead(s) have been assigned to you.`,
        type: assignmentType === 'reassign' ? 'reassignment' : 'assignment'
      });
    }

    emitStaffEvent('assignment', { totalAssigned });
    return {
      assignedCount: totalAssigned,
      affectedAdmins: Array.from(perAdminCount.entries()).map(([adminId, count]) => ({ adminId, count }))
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  ALLOWED_ALGORITHMS,
  computeAutoDistribution,
  applyAssignmentsTransactional
};

