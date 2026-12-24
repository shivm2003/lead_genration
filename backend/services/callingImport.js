const ExcelJS = require('exceljs');
const { normalizeMobilePhone } = require('../middleware/mobileAuth');
const { sanitizeCsvCell } = require('./leadExport');
const { formatTimestampIST } = require('./leadTemplates');

const MAX_IMPORT_ROWS = 5000;
const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const CALLING_STATUSES = new Set([
  'new',
  'no_answer',
  'follow_up',
  'lead',
  'rejected',
  'not_interested'
]);

const CALLING_STATUS_LABELS = {
  new: 'New',
  no_answer: 'No Answer / Busy',
  follow_up: 'Following',
  lead: 'Lead',
  rejected: 'Rejected',
  not_interested: 'Not Interested'
};

const HEADER_ALIASES = {
  phone: ['mobile', 'mobile number', 'mob', 'phone', 'phone number', 'contact', 'contact number', 'number', 'cell', 'whatsapp'],
  fullName: ['name', 'full name', 'customer name', 'applicant', 'applicant name', 'client name', 'party name'],
  loanType: ['loan type', 'purpose', 'product', 'loan category', 'type'],
  loanAmount: ['loan amount', 'amount', 'desired amount', 'loan amt'],
  city: ['city', 'address', 'location', 'area'],
  pincode: ['pincode', 'pin', 'pin code', 'zip', 'postal code'],
  remarks: ['remark', 'remarks', 'note', 'notes', 'comment', 'comments']
};

function normalizeHeader(h) {
  return String(h ?? '')
    .replace(/\uFEFF/g, '')
    .trim()
    .toLowerCase()
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function detectColumnMapping(headers = []) {
  const normHeaders = headers.map((h) => normalizeHeader(h));
  const mapping = {};

  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const exactIdx = normHeaders.findIndex((nh) => aliases.includes(nh));
    if (exactIdx >= 0) {
      mapping[field] = headers[exactIdx];
      continue;
    }
    const partialIdx = normHeaders.findIndex((nh) =>
      aliases.some((alias) => nh && nh.includes(alias))
    );
    if (partialIdx >= 0 && !Object.values(mapping).includes(headers[partialIdx])) {
      mapping[field] = headers[partialIdx];
    }
  }
  return mapping;
}

// Simple RFC 4180 CSV parser supporting quoted fields & CRLF/LF
function parseCsvText(text) {
  const cleaned = String(text ?? '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((cell) => String(cell ?? '').trim() !== ''));
  if (nonEmpty.length === 0) return { headers: [], records: [] };

  const headers = nonEmpty[0].map((h, idx) => String(h ?? '').trim() || `Column ${idx + 1}`);
  const records = nonEmpty.slice(1).map((vals) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] !== undefined ? String(vals[idx]).trim() : '';
    });
    return obj;
  });

  return { headers, records };
}

function cellValueToString(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if (val.text) return String(val.text).trim();
    if (val.result !== undefined) return String(val.result).trim();
    if (Array.isArray(val.richText)) return val.richText.map((r) => r.text || '').join('').trim();
  }
  return String(val).trim();
}

async function parseCallingSpreadsheet(buffer, fileName = '') {
  const lowerName = String(fileName).toLowerCase();
  if (lowerName.endsWith('.csv')) {
    return parseCsvText(buffer.toString('utf8'));
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheet = wb.worksheets[0];
  if (!sheet) return { headers: [], records: [] };

  const headerRow = sheet.getRow(1);
  const headers = [];
  const colIndices = [];
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const label = cellValueToString(cell.value) || `Column ${colNumber}`;
    headers.push(label);
    colIndices.push(colNumber);
  });

  if (headers.length === 0) return { headers: [], records: [] };

  const records = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj = {};
    let hasValue = false;
    headers.forEach((h, idx) => {
      const val = cellValueToString(row.getCell(colIndices[idx]).value);
      if (val) hasValue = true;
      obj[h] = val;
    });
    if (hasValue) records.push(obj);
  });

  return { headers, records };
}

function mapAndValidateRecords(records, mapping, existingPhones = new Set()) {
  const seenPhones = new Set(existingPhones);
  const valid = [];
  const skippedReasons = [];
  let duplicateRows = 0;
  let skippedRows = 0;

  for (let i = 0; i < records.length; i += 1) {
    const raw = records[i];
    const rowNum = i + 2; // 1-indexed + header row

    const rawPhone = mapping.phone ? raw[mapping.phone] : '';
    const rawName = mapping.fullName ? raw[mapping.fullName] : '';
    const phone = normalizeMobilePhone(rawPhone);

    if (phone.length !== 10) {
      skippedRows += 1;
      if (skippedReasons.length < 10) skippedReasons.push(`Row ${rowNum}: invalid mobile "${rawPhone}"`);
      continue;
    }

    if (seenPhones.has(phone)) {
      duplicateRows += 1;
      continue;
    }

    const fullName = String(rawName || '').trim().slice(0, 255) || 'Unknown';
    const loanType = String((mapping.loanType && raw[mapping.loanType]) || 'General').trim().slice(0, 100) || 'General';
    const rawAmt = mapping.loanAmount ? String(raw[mapping.loanAmount] || '') : '';
    const cleanedAmt = rawAmt.replace(/[^0-9.]/g, '');
    const loanAmount = rawAmt.trim().startsWith('-') ? null : (cleanedAmt && Number.isFinite(Number(cleanedAmt)) && Number(cleanedAmt) > 0 ? Number(cleanedAmt) : null);
    const city = String((mapping.city && raw[mapping.city]) || '').trim().slice(0, 150) || null;
    const pincode = String((mapping.pincode && raw[mapping.pincode]) || '').trim().slice(0, 20) || null;
    const remarks = String((mapping.remarks && raw[mapping.remarks]) || '').trim().slice(0, 2000);

    seenPhones.add(phone);
    valid.push({ fullName, phone, loanType, loanAmount, city, pincode, remarks });
  }

  return { valid, duplicateRows, skippedRows, skippedReasons };
}

function validateCallingUpdate(body = {}) {
  const errors = [];
  const updates = {};

  const status = String(body.status ?? '').trim().toLowerCase();
  if (!status || !CALLING_STATUSES.has(status)) {
    errors.push('Please select a valid calling status.');
  } else {
    updates.status = status;
  }

  const remarks = String(body.remarks ?? '').trim().slice(0, 4000);
  if (status !== 'new' && !remarks) {
    errors.push('Remark is required when updating calling status.');
  }
  if (Object.prototype.hasOwnProperty.call(body, 'remarks') || status !== 'new') {
    updates.remarks = remarks;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'loanType')) {
    const loanType = String(body.loanType ?? '').trim().slice(0, 100);
    if (!loanType) {
      errors.push('Loan type cannot be empty.');
    } else {
      updates.loan_type = loanType;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'fullName')) {
    const name = String(body.fullName ?? '').trim().slice(0, 255);
    if (name) updates.full_name = name;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'loanAmount')) {
    const raw = String(body.loanAmount ?? '').trim();
    if (!raw) {
      updates.loan_amount = null;
    } else {
      const cleaned = raw.replace(/[^0-9.]/g, '');
      const num = Number(cleaned);
      if (raw.startsWith('-') || !cleaned || !Number.isFinite(num) || num <= 0) {
        errors.push('Loan amount must be a valid positive number.');
      } else {
        updates.loan_amount = num;
      }
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'city')) {
    updates.city = String(body.city ?? '').trim().slice(0, 150) || null;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'pincode')) {
    updates.pincode = String(body.pincode ?? '').trim().slice(0, 20) || null;
  }

  if (status === 'follow_up') {
    const parsed = body.nextFollowUpAt ? new Date(body.nextFollowUpAt) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) {
      errors.push('Next follow-up date and time is required when status is Following.');
    } else {
      updates.next_follow_up_at = parsed.toISOString();
    }
  } else if (Object.prototype.hasOwnProperty.call(body, 'nextFollowUpAt')) {
    if (!body.nextFollowUpAt) {
      updates.next_follow_up_at = null;
    } else {
      const parsed = new Date(body.nextFollowUpAt);
      if (Number.isNaN(parsed.getTime())) {
        errors.push('Invalid follow-up date/time.');
      } else {
        updates.next_follow_up_at = parsed.toISOString();
      }
    }
  }

  return { updates, errors };
}

async function buildSampleTemplateBuffer() {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Calling Data');
  sheet.columns = [
    { header: 'Name', key: 'name', width: 22 },
    { header: 'Mobile Number', key: 'phone', width: 18 },
    { header: 'Loan Type', key: 'loanType', width: 20 },
    { header: 'Loan Amount', key: 'loanAmount', width: 16 },
    { header: 'City', key: 'city', width: 18 },
    { header: 'Remarks', key: 'remarks', width: 32 }
  ];
  sheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0057D9' } };
  });
  sheet.addRow({ name: 'Sample Customer', phone: '9876543210', loanType: 'Home Loan', loanAmount: 2500000, city: 'Mumbai', remarks: 'Imported for calling' });
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

async function buildCallingExport(rows, format = 'xlsx') {
  const cols = [
    { key: 'id', label: 'ID', width: 10 },
    { key: 'full_name', label: 'Name', width: 22 },
    { key: 'phone', label: 'Mobile Number', width: 16 },
    { key: 'loan_type', label: 'Loan Type', width: 20 },
    { key: 'loan_amount', label: 'Loan Amount (₹)', width: 16 },
    { key: 'status', label: 'Status', width: 18 },
    { key: 'remarks', label: 'Remarks', width: 36 },
    { key: 'next_follow_up_at', label: 'Next Follow-Up (IST)', width: 24 },
    { key: 'converted_lead_id', label: 'Lead Ref ID', width: 13 },
    { key: 'city', label: 'City', width: 18 },
    { key: 'updated_at', label: 'Updated At (IST)', width: 24 }
  ];

  const getVal = (r, key) => {
    if (key === 'status') return CALLING_STATUS_LABELS[r.status] || r.status;
    if (key === 'next_follow_up_at') return r.next_follow_up_at ? formatTimestampIST(r.next_follow_up_at) : '';
    if (key === 'updated_at') return r.updated_at ? formatTimestampIST(r.updated_at) : '';
    if (key === 'loan_amount') return r.loan_amount ? Number(r.loan_amount) : '';
    return r[key] ?? '';
  };

  if (format === 'csv') {
    const header = cols.map((c) => sanitizeCsvCell(c.label)).join(',');
    const lines = rows.map((r) => cols.map((c) => sanitizeCsvCell(getVal(r, c.key))).join(','));
    return `\uFEFF${[header, ...lines].join('\r\n')}\r\n`;
  }

  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Calling Data', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = cols.map((c) => ({ header: c.label, key: c.key, width: c.width }));
  sheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2253' } };
  });
  rows.forEach((r) => {
    const obj = {};
    cols.forEach((c) => {
      const v = getVal(r, c.key);
      obj[c.key] = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    });
    sheet.addRow(obj);
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

module.exports = {
  MAX_IMPORT_ROWS,
  MAX_IMPORT_FILE_BYTES,
  CALLING_STATUSES,
  CALLING_STATUS_LABELS,
  detectColumnMapping,
  parseCsvText,
  parseCallingSpreadsheet,
  mapAndValidateRecords,
  validateCallingUpdate,
  buildSampleTemplateBuffer,
  buildCallingExport
};

