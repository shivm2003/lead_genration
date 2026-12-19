const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');

const {
  PAGE_SIZE,
  parsePaginationParams,
  buildPaginationMeta,
  buildLeadFilterClause,
  validateCrmPatch
} = require('../services/leadQueries');
const {
  resolveExportColumns,
  sanitizeCsvCell,
  serializeCsv,
  buildExcelBuffer
} = require('../services/leadExport');

test('parsePaginationParams strictly enforces max 50 leads per page', () => {
  const big = parsePaginationParams({ page: '2', limit: '5000' });
  assert.equal(big.pageSize, PAGE_SIZE);
  assert.equal(big.pageSize, 50);
  assert.equal(big.page, 2);
  assert.equal(big.offset, 50);

  const neg = parsePaginationParams({ page: '-4', limit: '0' });
  assert.equal(neg.page, 1);
  assert.equal(neg.pageSize, 1);

  const fromOffset = parsePaginationParams({ offset: '100', limit: '50' });
  assert.equal(fromOffset.page, 3);
  assert.equal(fromOffset.offset, 100);
});

test('buildPaginationMeta computes accurate page window and clamps page', () => {
  const meta = buildPaginationMeta(2, 50, 125);
  assert.deepEqual(meta, {
    page: 2,
    pageSize: 50,
    total: 125,
    totalPages: 3,
    hasNext: true,
    hasPrev: true,
    from: 51,
    to: 100
  });

  const clamped = buildPaginationMeta(99, 50, 125);
  assert.equal(clamped.page, 3);
  assert.equal(clamped.from, 101);
  assert.equal(clamped.to, 125);
  assert.equal(clamped.hasNext, false);

  const empty = buildPaginationMeta(1, 50, 0);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.from, 0);
  assert.equal(empty.to, 0);
});

test('buildLeadFilterClause builds parameterized SQL for all filters', () => {
  const { whereClause, params } = buildLeadFilterClause({
    search: 'Rahul',
    status: 'follow_up',
    purpose: 'Home Loan',
    priority: 'high_urgent',
    assignedTo: '__unassigned__',
    telegramStatus: 'sent',
    followUpBucket: 'overdue',
    dateFrom: '2026-12-01',
    dateTo: '2026-12-19'
  });

  assert.match(whereClause, /ILIKE \$1/);
  assert.match(whereClause, /\$2/);
  assert.match(whereClause, /IN \('high', 'urgent'\)/);
  assert.match(whereClause, /assigned_to IS NULL/);
  assert.match(whereClause, /telegram_sent_at IS NOT NULL/);
  assert.match(whereClause, /next_follow_up_at < CURRENT_TIMESTAMP/);
  assert.deepEqual(params, [
    '%Rahul%',
    'follow_up',
    'Home Loan',
    '2026-12-01T00:00:00Z',
    '2026-12-19T23:59:59.999Z'
  ]);
});

test('validateCrmPatch validates status, priority, CIBIL, and monthly income', () => {
  const good = validateCrmPatch({
    status: 'docs_pending',
    priority: 'urgent',
    assignedTo: 'Shivam',
    lenderPartner: 'HDFC Bank',
    cibilScore: 760,
    monthlyIncome: '₹65,000',
    nextFollowUpAt: '2026-12-20T10:30:00.000Z',
    nextAction: 'Collect bank statement',
    remarks: 'Interested in 8.4% offer'
  });
  assert.equal(good.errors.length, 0);
  assert.equal(good.updates.status, 'docs_pending');
  assert.equal(good.updates.priority, 'urgent');
  assert.equal(good.updates.cibil_score, 760);
  assert.equal(good.updates.monthly_income, 65000);

  const bad = validateCrmPatch({
    status: 'hacked',
    priority: 'mega',
    cibilScore: 999,
    monthlyIncome: 'abc'
  });
  assert.equal(bad.errors.length, 4);
});

test('sanitizeCsvCell escapes quotes/commas and neutralizes formula injection', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('+91 9876543210'), "'+91 9876543210");
  assert.equal(sanitizeCsvCell('@cmd'), "'@cmd");
  assert.equal(sanitizeCsvCell('Hello, "World"'), '"Hello, ""World"""');
});

test('serializeCsv adds UTF-8 BOM and exports requested columns', () => {
  const cols = resolveExportColumns(['id', 'fullName', 'loanAmount', 'remarks']);
  const csv = serializeCsv(
    [
      {
        id: 1,
        full_name: 'Rahul Sharma',
        purpose: 'Home Loan',
        loan_amount: 500000,
        remarks: '=HYPERLINK("http://evil")'
      }
    ],
    cols
  );

  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /Lead ID,Full Name,Loan Amount \(₹\),Remarks/);
  assert.match(csv, /1,Rahul Sharma,500000,"'=HYPERLINK\(""http:\/\/evil""\)"/);
});

test('buildExcelBuffer generates valid 2-sheet xlsx workbook with formatted values', async () => {
  const cols = resolveExportColumns(['id', 'fullName', 'loanAmount', 'status', 'remarks']);
  const buffer = await buildExcelBuffer(
    [
      {
        id: 10,
        full_name: 'Anjali Verma',
        purpose: 'Personal Loan',
        loan_amount: 350000,
        status: 'follow_up',
        remarks: '=2+2 suspicious'
      }
    ],
    cols,
    { mode: 'filtered', filters: { status: 'follow_up' } }
  );

  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 1000);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  assert.equal(wb.worksheets.length, 2);
  assert.equal(wb.worksheets[0].name, 'Leads');
  assert.equal(wb.worksheets[1].name, 'Export Summary');

  const dataRow = wb.worksheets[0].getRow(2);
  assert.equal(dataRow.getCell(1).value, 10);
  assert.equal(dataRow.getCell(2).value, 'Anjali Verma');
  assert.equal(dataRow.getCell(3).value, 350000);
  assert.equal(dataRow.getCell(4).value, 'Follow-Up');
  assert.equal(dataRow.getCell(5).value, "'=2+2 suspicious");
});


test('validateCrmPatch validates full application fields and keeps email NOT NULL safe', () => {
  const res = validateCrmPatch({
    fullName: 'Vikram Singh',
    phone: '+91 9876543210',
    email: '',
    purpose: 'Home Loan',
    loanAmount: '₹15,00,000',
    employment: 'Salaried',
    address: 'Delhi',
    pincode: '110001',
    promoCode: 'HOME2026'
  });
  assert.equal(res.errors.length, 0);
  assert.equal(res.updates.full_name, 'Vikram Singh');
  assert.equal(res.updates.email, '');
  assert.equal(res.updates.purpose, 'Home Loan');
  assert.equal(res.updates.loan_amount, 1500000);
  assert.equal(res.updates.pincode, '110001');

  const bad = validateCrmPatch({
    fullName: '   ',
    phone: '',
    purpose: '',
    loanAmount: -100
  });
  assert.equal(bad.errors.length, 4);
});
