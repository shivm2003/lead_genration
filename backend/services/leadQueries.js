const PAGE_SIZE = 50;
const STATS_CACHE_TTL_MS = 30 * 1000;

const ALLOWED_STATUSES = new Set([
  'pending',
  'contacted',
  'follow_up',
  'docs_pending',
  'qualified',
  'approved',
  'disbursed',
  'rejected',
  'not_interested',
  'closed'
]);

const ALLOWED_PRIORITIES = new Set(['low', 'medium', 'high', 'urgent']);

const ALLOWED_NOTE_TYPES = new Set([
  'remark',
  'call',
  'whatsapp',
  'document',
  'todo',
  'status_change'
]);

const STATUS_LABELS = {
  pending: 'New',
  contacted: 'Contacted',
  follow_up: 'Follow-Up',
  docs_pending: 'Docs Pending',
  qualified: 'Qualified',
  approved: 'Approved',
  disbursed: 'Disbursed',
  rejected: 'Rejected',
  not_interested: 'Not Interested',
  closed: 'Closed'
};

function parsePaginationParams(query = {}) {
  const rawLimit = Number.parseInt(String(query.limit ?? PAGE_SIZE), 10);
  const pageSize = Number.isFinite(rawLimit)
    ? Math.min(Math.max(rawLimit, 1), PAGE_SIZE)
    : PAGE_SIZE;

  const rawPage = Number.parseInt(String(query.page ?? ''), 10);
  if (Number.isFinite(rawPage) && rawPage > 0) {
    return {
      page: rawPage,
      pageSize,
      offset: (rawPage - 1) * pageSize
    };
  }

  const rawOffset = Number.parseInt(String(query.offset ?? '0'), 10);
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const page = Math.floor(offset / pageSize) + 1;
  return { page, pageSize, offset };
}

function buildPaginationMeta(page, pageSize, total) {
  const safeTotal = Math.max(0, Number(total) || 0);
  const totalPages = Math.max(1, Math.ceil(safeTotal / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const from = safeTotal === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = safeTotal === 0 ? 0 : Math.min(safePage * pageSize, safeTotal);

  return {
    page: safePage,
    pageSize,
    total: safeTotal,
    totalPages,
    hasNext: safePage < totalPages,
    hasPrev: safePage > 1,
    from,
    to
  };
}

function isValidIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? '').trim());
}

function buildLeadFilterClause(filters = {}, startIndex = 1) {
  const conditions = [];
  const params = [];
  let idx = startIndex;

  const search = String(filters.search ?? '').trim();
  const status = String(filters.status ?? '').trim().toLowerCase();
  const purpose = String(filters.purpose ?? '').trim();
  const priority = String(filters.priority ?? '').trim().toLowerCase();
  const assignedTo = String(filters.assignedTo ?? '').trim();
  const telegramStatus = String(filters.telegramStatus ?? '').trim().toLowerCase();
  const followUpBucket = String(filters.followUpBucket ?? '').trim().toLowerCase();
  const dateFrom = String(filters.dateFrom ?? '').trim();
  const dateTo = String(filters.dateTo ?? '').trim();

  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(
      CAST(l.id AS TEXT) ILIKE $${idx}
      OR l.full_name ILIKE $${idx}
      OR l.phone ILIKE $${idx}
      OR l.email ILIKE $${idx}
      OR COALESCE(l.pincode, '') ILIKE $${idx}
      OR COALESCE(l.address, '') ILIKE $${idx}
      OR COALESCE(l.promo_code, '') ILIKE $${idx}
      OR COALESCE(l.remarks, '') ILIKE $${idx}
      OR COALESCE(l.lender_partner, '') ILIKE $${idx}
      OR COALESCE(l.assigned_to, '') ILIKE $${idx}
    )`);
    idx += 1;
  }

  if (status && ALLOWED_STATUSES.has(status)) {
    params.push(status);
    conditions.push(`LOWER(COALESCE(l.status, 'pending')) = $${idx}`);
    idx += 1;
  }

  if (purpose) {
    params.push(purpose);
    conditions.push(`l.purpose = $${idx}`);
    idx += 1;
  }

  if (priority) {
    if (priority === 'high_urgent') {
      conditions.push(`LOWER(COALESCE(l.priority, 'medium')) IN ('high', 'urgent')`);
    } else if (ALLOWED_PRIORITIES.has(priority)) {
      params.push(priority);
      conditions.push(`LOWER(COALESCE(l.priority, 'medium')) = $${idx}`);
      idx += 1;
    }
  }

  if (assignedTo === '__unassigned__') {
    conditions.push(`(l.assigned_to IS NULL OR TRIM(l.assigned_to) = '')`);
  } else if (assignedTo) {
    params.push(assignedTo);
    conditions.push(`LOWER(COALESCE(l.assigned_to, '')) = LOWER($${idx})`);
    idx += 1;
  }

  if (telegramStatus === 'sent') {
    conditions.push(`l.telegram_sent_at IS NOT NULL`);
  } else if (telegramStatus === 'failed') {
    conditions.push(`l.telegram_sent_at IS NULL AND l.telegram_failed_permanently = TRUE`);
  } else if (telegramStatus === 'pending') {
    conditions.push(`l.telegram_sent_at IS NULL AND l.telegram_failed_permanently = FALSE AND l.telegram_next_retry_at IS NOT NULL`);
  }

  if (followUpBucket === 'overdue') {
    conditions.push(`l.next_follow_up_at IS NOT NULL AND l.next_follow_up_at < CURRENT_TIMESTAMP AND LOWER(COALESCE(l.status, 'pending')) NOT IN ('disbursed', 'rejected', 'not_interested', 'closed')`);
  } else if (followUpBucket === 'today') {
    conditions.push(`l.next_follow_up_at IS NOT NULL AND (l.next_follow_up_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date`);
  } else if (followUpBucket === 'upcoming') {
    conditions.push(`l.next_follow_up_at IS NOT NULL AND l.next_follow_up_at >= CURRENT_TIMESTAMP`);
  } else if (followUpBucket === 'none') {
    conditions.push(`l.next_follow_up_at IS NULL`);
  }

  if (isValidIsoDate(dateFrom)) {
    params.push(`${dateFrom}T00:00:00Z`);
    conditions.push(`l.created_at >= $${idx}::timestamp`);
    idx += 1;
  }

  if (isValidIsoDate(dateTo)) {
    params.push(`${dateTo}T23:59:59.999Z`);
    conditions.push(`l.created_at <= $${idx}::timestamp`);
    idx += 1;
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
    nextIndex: idx
  };
}

function validateCrmPatch(body = {}) {
  const errors = [];
  const updates = {};

  // Full application / applicant fields (allows completing Quick Leads in admin panel)
  if (Object.prototype.hasOwnProperty.call(body, 'fullName')) {
    const fullName = String(body.fullName ?? '').trim().slice(0, 255);
    if (!fullName) {
      errors.push('Full name cannot be empty.');
    } else {
      updates.full_name = fullName;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'phone')) {
    const phone = String(body.phone ?? '').trim().slice(0, 50);
    if (!phone) {
      errors.push('Mobile number cannot be empty.');
    } else {
      updates.phone = phone;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'email')) {
    // Column is NOT NULL in Postgres — store empty string when blank
    updates.email = String(body.email ?? '').trim().slice(0, 255);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'loanAmount')) {
    const rawStr = String(body.loanAmount ?? '').trim();
    const cleaned = rawStr.replace(/[^0-9.]/g, '');
    const num = Number(cleaned);
    if (rawStr.startsWith('-') || !cleaned || !Number.isFinite(num) || num <= 0) {
      errors.push('Loan amount must be a valid positive number.');
    } else {
      updates.loan_amount = num;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'purpose')) {
    const purpose = String(body.purpose ?? '').trim().slice(0, 255);
    if (!purpose) {
      errors.push('Loan type cannot be empty.');
    } else {
      updates.purpose = purpose;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'employment')) {
    updates.employment = String(body.employment ?? '').trim().slice(0, 100) || '';
  }

  if (Object.prototype.hasOwnProperty.call(body, 'address')) {
    updates.address = String(body.address ?? '').trim().slice(0, 255) || '';
  }

  if (Object.prototype.hasOwnProperty.call(body, 'pincode')) {
    updates.pincode = String(body.pincode ?? '').trim().slice(0, 20) || '';
  }

  if (Object.prototype.hasOwnProperty.call(body, 'promoCode')) {
    updates.promo_code = String(body.promoCode ?? '').trim().slice(0, 100) || '';
  }

  if (Object.prototype.hasOwnProperty.call(body, 'status')) {
    const status = String(body.status ?? '').trim().toLowerCase();
    if (!ALLOWED_STATUSES.has(status)) {
      errors.push('Invalid status value.');
    } else {
      updates.status = status;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'priority')) {
    const priority = String(body.priority ?? '').trim().toLowerCase();
    if (!ALLOWED_PRIORITIES.has(priority)) {
      errors.push('Invalid priority value.');
    } else {
      updates.priority = priority;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'assignedTo')) {
    updates.assigned_to = String(body.assignedTo ?? '').trim().slice(0, 100) || null;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'lenderPartner')) {
    updates.lender_partner = String(body.lenderPartner ?? '').trim().slice(0, 120) || null;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'nextAction')) {
    updates.next_action = String(body.nextAction ?? '').trim().slice(0, 255) || null;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'remarks')) {
    updates.remarks = String(body.remarks ?? '').trim().slice(0, 4000) || null;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'nextFollowUpAt')) {
    const raw = body.nextFollowUpAt;
    if (raw === null || raw === '') {
      updates.next_follow_up_at = null;
    } else {
      const parsed = new Date(raw);
      if (Number.isNaN(parsed.getTime())) {
        errors.push('Invalid next follow-up date/time.');
      } else {
        updates.next_follow_up_at = parsed.toISOString();
      }
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'cibilScore')) {
    const raw = body.cibilScore;
    if (raw === null || raw === '') {
      updates.cibil_score = null;
    } else {
      const num = Number.parseInt(String(raw), 10);
      if (!Number.isFinite(num) || num < 300 || num > 900) {
        errors.push('CIBIL score must be between 300 and 900.');
      } else {
        updates.cibil_score = num;
      }
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'monthlyIncome')) {
    const raw = body.monthlyIncome;
    if (raw === null || raw === '') {
      updates.monthly_income = null;
    } else {
      const cleaned = String(raw).replace(/[^0-9.]/g, '');
      const num = Number(cleaned);
      if (!cleaned || !Number.isFinite(num) || num < 0) {
        errors.push('Monthly income must be a valid non-negative amount.');
      } else {
        updates.monthly_income = num;
      }
    }
  }

  return { updates, errors };
}

let cachedStats = null;
let cachedStatsAt = 0;

function invalidateStatsCache() {
  cachedStats = null;
  cachedStatsAt = 0;
}

async function getLeadStats(pool, options = {}) {
  const now = Date.now();
  if (!options.fresh && cachedStats && now - cachedStatsAt < STATS_CACHE_TTL_MS) {
    return { stats: cachedStats, cached: true };
  }

  const statsQuery = `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE LOWER(COALESCE(status, 'pending')) = 'pending')::int AS pending,
      COUNT(*) FILTER (WHERE LOWER(full_name) = 'quick lead' AND LOWER(purpose) = 'general')::int AS quick_leads,
      COUNT(*) FILTER (WHERE LOWER(COALESCE(priority, 'medium')) IN ('high', 'urgent'))::int AS high_priority,
      COUNT(*) FILTER (WHERE assigned_to IS NULL OR TRIM(assigned_to) = '')::int AS unassigned,
      COUNT(*) FILTER (
        WHERE next_follow_up_at IS NOT NULL
          AND next_follow_up_at < CURRENT_TIMESTAMP
          AND LOWER(COALESCE(status, 'pending')) NOT IN ('disbursed', 'rejected', 'not_interested', 'closed')
      )::int AS overdue_follow_ups,
      COUNT(*) FILTER (
        WHERE next_follow_up_at IS NOT NULL
          AND (next_follow_up_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date
      )::int AS due_today,
      COUNT(*) FILTER (WHERE telegram_sent_at IS NOT NULL)::int AS telegram_sent,
      COUNT(*) FILTER (WHERE telegram_sent_at IS NULL AND telegram_failed_permanently = FALSE AND telegram_next_retry_at IS NOT NULL)::int AS telegram_pending,
      COUNT(*) FILTER (WHERE telegram_sent_at IS NULL AND telegram_failed_permanently = TRUE)::int AS telegram_failed
    FROM leads;
  `;

  const ownersQuery = `
    SELECT DISTINCT assigned_to
    FROM leads
    WHERE assigned_to IS NOT NULL AND TRIM(assigned_to) <> ''
    ORDER BY assigned_to ASC
    LIMIT 50;
  `;

  const [statsRes, ownersRes] = await Promise.all([
    pool.query(statsQuery),
    pool.query(ownersQuery)
  ]);

  const s = statsRes.rows[0] || {};
  const stats = {
    total: s.total ?? 0,
    pending: s.pending ?? 0,
    quickLeads: s.quick_leads ?? 0,
    highPriority: s.high_priority ?? 0,
    unassigned: s.unassigned ?? 0,
    overdueFollowUps: s.overdue_follow_ups ?? 0,
    dueToday: s.due_today ?? 0,
    telegramSent: s.telegram_sent ?? 0,
    telegramPending: s.telegram_pending ?? 0,
    telegramFailed: s.telegram_failed ?? 0,
    owners: ownersRes.rows.map((r) => r.assigned_to)
  };

  cachedStats = stats;
  cachedStatsAt = now;
  return { stats, cached: false };
}

module.exports = {
  PAGE_SIZE,
  ALLOWED_STATUSES,
  ALLOWED_PRIORITIES,
  ALLOWED_NOTE_TYPES,
  STATUS_LABELS,
  parsePaginationParams,
  buildPaginationMeta,
  buildLeadFilterClause,
  validateCrmPatch,
  getLeadStats,
  invalidateStatsCache
};

