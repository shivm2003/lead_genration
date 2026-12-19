const ExcelJS = require('exceljs');
const { formatTimestampIST, normalizeLeadForDisplay } = require('./leadTemplates');
const { STATUS_LABELS, buildLeadFilterClause } = require('./leadQueries');

const MAX_EXPORT_ROWS = 10000;
const MAX_SELECTED_IDS = 5000;
const EXPORT_BATCH_SIZE = 500;

const EXPORT_COLUMNS = [
  { key: 'id', label: 'Lead ID', width: 10 },
  { key: 'source', label: 'Source', width: 18 },
  { key: 'fullName', label: 'Full Name', width: 22 },
  { key: 'phone', label: 'Mobile', width: 18 },
  { key: 'email', label: 'Email', width: 26 },
  { key: 'purpose', label: 'Loan Type', width: 22 },
  { key: 'loanAmount', label: 'Loan Amount (₹)', width: 18, type: 'currency' },
  { key: 'employment', label: 'Employment', width: 18 },
  { key: 'address', label: 'Address / City', width: 22 },
  { key: 'pincode', label: 'Pincode', width: 12 },
  { key: 'promoCode', label: 'Promo Code', width: 14 },
  { key: 'status', label: 'Status', width: 16 },
  { key: 'priority', label: 'Priority', width: 12 },
  { key: 'assignedTo', label: 'Assigned To', width: 18 },
  { key: 'lenderPartner', label: 'Lender Partner', width: 20 },
  { key: 'cibilScore', label: 'CIBIL Score', width: 13, type: 'number' },
  { key: 'monthlyIncome', label: 'Monthly Income (₹)', width: 18, type: 'currency' },
  { key: 'nextFollowUpAt', label: 'Next Follow-Up (IST)', width: 24 },
  { key: 'nextAction', label: 'Next Action / To-Do', width: 28, wrap: true },
  { key: 'remarks', label: 'Remarks', width: 38, wrap: true },
  { key: 'telegramStatus', label: 'Telegram Status', width: 16 },
  { key: 'createdAt', label: 'Created At (IST)', width: 24 },
  { key: 'updatedAt', label: 'Updated At (IST)', width: 24 }
];

const COLUMN_MAP = new Map(EXPORT_COLUMNS.map((c) => [c.key, c]));

const DEFAULT_EXPORT_KEYS = EXPORT_COLUMNS.map((c) => c.key);

function resolveExportColumns(requestedKeys) {
  if (!Array.isArray(requestedKeys) || requestedKeys.length === 0) {
    return EXPORT_COLUMNS;
  }
  const seen = new Set();
  const resolved = [];
  for (const key of requestedKeys) {
    const col = COLUMN_MAP.get(String(key));
    if (col && !seen.has(col.key)) {
      seen.add(col.key);
      resolved.push(col);
    }
  }
  return resolved.length > 0 ? resolved : EXPORT_COLUMNS;
}

function getTelegramLabel(row) {
  if (row.telegram_sent_at) return 'Sent';
  if (row.telegram_failed_permanently) return 'Failed';
  if (row.telegram_next_retry_at) return row.telegram_attempts > 0 ? 'Retrying' : 'Queued';
  return 'Not sent';
}

function formatPriorityLabel(priority) {
  const raw = String(priority ?? 'medium').trim().toLowerCase() || 'medium';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function extractCellValue(row, key) {
  const display = normalizeLeadForDisplay(row);

  switch (key) {
    case 'id':
      return Number(row.id) || row.id;
    case 'source':
      return display.sourceLabel;
    case 'fullName':
      return display.displayName;
    case 'phone':
      return display.phone;
    case 'email':
      return display.email;
    case 'purpose':
      return display.purpose;
    case 'loanAmount': {
      const n = Number(row.loan_amount);
      return Number.isFinite(n) ? n : '';
    }
    case 'employment':
      return display.employment;
    case 'address':
      return display.address;
    case 'pincode':
      return display.pincode;
    case 'promoCode':
      return display.promoCode;
    case 'status': {
      const s = String(row.status ?? 'pending').toLowerCase();
      return STATUS_LABELS[s] || display.statusLabel;
    }
    case 'priority':
      return formatPriorityLabel(row.priority);
    case 'assignedTo':
      return row.assigned_to || '';
    case 'lenderPartner':
      return row.lender_partner || '';
    case 'cibilScore': {
      if (row.cibil_score === null || row.cibil_score === undefined || row.cibil_score === '') return '';
      const n = Number(row.cibil_score);
      return Number.isFinite(n) ? n : '';
    }
    case 'monthlyIncome': {
      if (row.monthly_income === null || row.monthly_income === undefined || row.monthly_income === '') return '';
      const n = Number(row.monthly_income);
      return Number.isFinite(n) ? n : '';
    }
    case 'nextFollowUpAt':
      return row.next_follow_up_at ? formatTimestampIST(row.next_follow_up_at) : '';
    case 'nextAction':
      return row.next_action || '';
    case 'remarks':
      return row.remarks || '';
    case 'telegramStatus':
      return getTelegramLabel(row);
    case 'createdAt':
      return row.created_at ? formatTimestampIST(row.created_at) : '';
    case 'updatedAt':
      return row.updated_at ? formatTimestampIST(row.updated_at) : '';
    default:
      return '';
  }
}

// Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function serializeCsv(rows, columns) {
  const header = columns.map((c) => sanitizeCsvCell(c.label)).join(',');
  const lines = rows.map((row) =>
    columns.map((col) => sanitizeCsvCell(extractCellValue(row, col.key))).join(',')
  );
  // Prefix UTF-8 BOM so Microsoft Excel renders ₹ and Unicode properly
  return `\uFEFF${[header, ...lines].join('\r\n')}\r\n`;
}

async function buildExcelBuffer(rows, columns, meta = {}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Loansolutions Admin';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Leads', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  sheet.columns = columns.map((col) => ({
    header: col.label,
    key: col.key,
    width: col.width || 18
  }));

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF3730A3' }
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: false };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FF1E1B4B' } }
    };
  });

  // Add data rows with strict type handling & subtle zebra striping
  rows.forEach((row, idx) => {
    const rowData = {};
    for (const col of columns) {
      const value = extractCellValue(row, col.key);
      if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) {
        rowData[col.key] = `'${value}`;
      } else {
        rowData[col.key] = value;
      }
    }

    const excelRow = sheet.addRow(rowData);
    const isEven = idx % 2 === 1;

    columns.forEach((col, colIdx) => {
      const cell = excelRow.getCell(colIdx + 1);
      cell.alignment = {
        vertical: 'top',
        horizontal: col.type === 'currency' || col.type === 'number' ? 'right' : 'left',
        wrapText: Boolean(col.wrap)
      };
      if (col.type === 'currency' && typeof cell.value === 'number') {
        cell.numFmt = '₹#,##,##0';
      } else if (col.type === 'number' && typeof cell.value === 'number') {
        cell.numFmt = '#,##0';
      }
      if (isEven) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' }
        };
      }
    });
  });

  if (columns.length > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: columns.length }
    };
  }

  // Add Export Summary metadata sheet
  const summarySheet = workbook.addWorksheet('Export Summary');
  summarySheet.columns = [
    { header: 'Field', key: 'field', width: 26 },
    { header: 'Value', key: 'value', width: 54 }
  ];
  summarySheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  });

  const activeFilters = Object.entries(meta.filters || {})
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
    .map(([k, v]) => `${k}: ${v}`)
    .join(' | ');

  summarySheet.addRow({ field: 'Exported At (IST)', value: formatTimestampIST(new Date()) });
  summarySheet.addRow({ field: 'Mode', value: meta.mode === 'selected' ? 'Selected Leads Only' : 'All Matching Filtered Leads' });
  summarySheet.addRow({ field: 'Total Exported Rows', value: rows.length });
  summarySheet.addRow({ field: 'Applied Filters', value: activeFilters || 'None (All leads)' });
  summarySheet.addRow({ field: 'Columns Included', value: columns.map((c) => c.label).join(', ') });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

async function fetchLeadsForExport(pool, { mode, selectedIds, filters }) {
  const selectCols = `
    l.id, l.full_name, l.email, l.phone, l.loan_amount, l.purpose, l.address, l.pincode,
    l.employment, l.promo_code, l.status, l.remarks, l.priority, l.assigned_to,
    l.next_follow_up_at, l.next_action, l.lender_partner, l.cibil_score, l.monthly_income,
    l.created_at, l.updated_at, l.telegram_sent_at, l.telegram_attempts,
    l.telegram_next_retry_at, l.telegram_failed_permanently
  `;

  if (mode === 'selected') {
    const cleanIds = Array.from(
      new Set(
        (Array.isArray(selectedIds) ? selectedIds : [])
          .map((x) => Number.parseInt(String(x), 10))
          .filter((n) => Number.isFinite(n) && n > 0)
      )
    );

    if (cleanIds.length === 0) {
      return { error: 'Please select at least one lead to export.', statusCode: 400 };
    }
    if (cleanIds.length > MAX_SELECTED_IDS) {
      return { error: `You can export at most ${MAX_SELECTED_IDS.toLocaleString('en-IN')} selected leads at once.`, statusCode: 400 };
    }

    const res = await pool.query(
      `SELECT ${selectCols} FROM leads l WHERE l.id = ANY($1::int[]) ORDER BY l.created_at DESC, l.id DESC;`,
      [cleanIds]
    );
    return { rows: res.rows };
  }

  const { whereClause, params } = buildLeadFilterClause(filters || {});
  const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM leads l ${whereClause};`, params);
  const total = countRes.rows[0]?.total ?? 0;

  if (total > MAX_EXPORT_ROWS) {
    return {
      error: `Filter matches ${total.toLocaleString('en-IN')} leads, exceeding the ${MAX_EXPORT_ROWS.toLocaleString('en-IN')}-row export limit. Please narrow your date range or filters.`,
      statusCode: 400
    };
  }

  // Chunked fetching to keep memory usage bounded
  const rows = [];
  for (let offset = 0; offset < total; offset += EXPORT_BATCH_SIZE) {
    const batchRes = await pool.query(
      `SELECT ${selectCols} FROM leads l ${whereClause} ORDER BY l.created_at DESC, l.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2};`,
      [...params, EXPORT_BATCH_SIZE, offset]
    );
    if (batchRes.rows.length === 0) break;
    rows.push(...batchRes.rows);
  }

  return { rows };
}

module.exports = {
  MAX_EXPORT_ROWS,
  MAX_SELECTED_IDS,
  EXPORT_COLUMNS,
  DEFAULT_EXPORT_KEYS,
  resolveExportColumns,
  sanitizeCsvCell,
  extractCellValue,
  serializeCsv,
  buildExcelBuffer,
  fetchLeadsForExport
};

