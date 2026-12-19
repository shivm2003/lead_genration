const PLACEHOLDER_EMAILS = new Set(['pending@user.com']);
const PLACEHOLDER_PINCODES = new Set(['000000']);

export const STATUS_OPTIONS = [
  { value: 'pending', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'follow_up', label: 'Follow-Up' },
  { value: 'docs_pending', label: 'Docs Pending' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'approved', label: 'Approved' },
  { value: 'disbursed', label: 'Disbursed' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'closed', label: 'Closed' }
];

export const STATUS_LABEL_MAP = Object.fromEntries(
  STATUS_OPTIONS.map((opt) => [opt.value, opt.label])
);

export const LOAN_TYPE_OPTIONS = [
  'Home Loan',
  'Loan Against Property',
  'Personal Loan',
  'Business Loan',
  'Vehicle Loan',
  'Education Loan',
  'Gold Loan',
  'General'
];

export const EMPLOYMENT_OPTIONS = [
  'Salaried',
  'Self-Employed',
  'Business Owner',
  'Professional',
  'Student',
  'Other'
];

export const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' }
];

export const CLOSED_STATUSES = new Set([
  'disbursed',
  'rejected',
  'not_interested',
  'closed'
]);

function cleanField(value) {
  return String(value ?? '').trim();
}

export function formatIndianAmount(amount) {
  const num = Number(String(amount ?? '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) {
    return cleanField(amount) || 'N/A';
  }
  return `₹${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2
  }).format(num)}`;
}

export function formatTimestampIST(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) {
    return 'Just now';
  }
  const formatted = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata'
  }).format(date);
  return `${formatted} IST`;
}

export function toDateTimeLocalValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function normalizePhoneForWhatsApp(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function formatStatusLabel(status) {
  const key = cleanField(status).toLowerCase() || 'pending';
  return STATUS_LABEL_MAP[key] || (key.charAt(0).toUpperCase() + key.slice(1));
}

export function formatPriorityLabel(priority) {
  const key = cleanField(priority).toLowerCase() || 'medium';
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function getFollowUpState(lead) {
  const raw = lead?.next_follow_up_at;
  if (!raw) return null;
  const due = new Date(raw);
  if (Number.isNaN(due.getTime())) return null;

  const status = cleanField(lead?.status).toLowerCase() || 'pending';
  const isClosed = CLOSED_STATUSES.has(status);
  const now = new Date();
  const formatted = formatTimestampIST(due);

  const dayKey = (d) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);

  if (isClosed) {
    return { key: 'done', label: formatted };
  }
  if (due.getTime() < now.getTime()) {
    return { key: 'overdue', label: `Overdue · ${formatted}` };
  }
  if (dayKey(due) === dayKey(now)) {
    return { key: 'today', label: `Today · ${formatted}` };
  }
  return { key: 'upcoming', label: formatted };
}

export function normalizeLeadForDisplay(lead = {}) {
  const id = lead.id ?? lead.leadId ?? '';
  const rawName = cleanField(lead.full_name ?? lead.fullName);
  const rawEmail = cleanField(lead.email);
  const rawPhone = cleanField(lead.phone);
  const rawPurpose = cleanField(lead.purpose);
  const rawAddress = cleanField(lead.address ?? lead.city);
  const rawPincode = cleanField(lead.pincode);
  const rawEmployment = cleanField(lead.employment);
  const rawPromoCode = cleanField(lead.promo_code ?? lead.promoCode);
  const rawAmount = lead.loan_amount ?? lead.loanAmount;
  const rawStatus = cleanField(lead.status).toLowerCase() || 'pending';
  const rawPriority = cleanField(lead.priority).toLowerCase() || 'medium';
  const createdAt = lead.created_at ?? lead.createdAt ?? null;

  const isQuickLead =
    rawName.toLowerCase() === 'quick lead' &&
    rawPurpose.toLowerCase() === 'general';

  const email = PLACEHOLDER_EMAILS.has(rawEmail.toLowerCase()) ? '' : rawEmail;
  const pincode = PLACEHOLDER_PINCODES.has(rawPincode) ? '' : rawPincode;
  const waDigits = normalizePhoneForWhatsApp(rawPhone);

  let location = '';
  if (rawAddress && pincode) {
    location = `${rawAddress} - ${pincode}`;
  } else {
    location = rawAddress || pincode || '';
  }

  return {
    id,
    isQuickLead,
    sourceLabel: isQuickLead ? 'Quick Lead' : 'Full Application',
    name: isQuickLead ? '' : rawName,
    displayName: isQuickLead ? 'Quick Lead' : (rawName || 'Applicant'),
    phone: rawPhone,
    telUrl: waDigits ? `tel:+${waDigits}` : '',
    waDigits,
    whatsappUrl: waDigits ? `https://wa.me/${waDigits}` : '',
    email,
    amountFormatted: formatIndianAmount(rawAmount),
    rawPurpose,
    purpose: rawPurpose.toLowerCase() === 'general' ? 'General Enquiry' : (rawPurpose || 'General Enquiry'),
    employment: rawEmployment,
    address: rawAddress,
    pincode,
    location,
    promoCode: rawPromoCode,
    status: rawStatus,
    statusLabel: formatStatusLabel(rawStatus),
    priority: rawPriority,
    priorityLabel: formatPriorityLabel(rawPriority),
    assignedTo: cleanField(lead.assigned_to ?? lead.assignedTo),
    lenderPartner: cleanField(lead.lender_partner ?? lead.lenderPartner),
    nextAction: cleanField(lead.next_action ?? lead.nextAction),
    remarks: cleanField(lead.remarks ?? lead.remarks_preview),
    cibilScore: lead.cibil_score ?? lead.cibilScore ?? '',
    monthlyIncome: lead.monthly_income ?? lead.monthlyIncome ?? '',
    timeFormatted: formatTimestampIST(createdAt)
  };
}

export function buildLeadShareTemplates(lead, options = {}) {
  const includeInternal = Boolean(options.includeInternal);
  const d = normalizeLeadForDisplay(lead);
  const ref = d.id !== '' ? `#${d.id}` : 'N/A';

  const standardLines = [
    `*NEW LOAN LEAD — ${ref}*`,
    '━━━━━━━━━━━━━━━━━━',
    `• Type: ${d.purpose}`,
    `• Amount: ${d.amountFormatted}`
  ];
  if (d.name) standardLines.push(`• Name: ${d.name}`);
  if (d.phone) standardLines.push(`• Mobile: ${d.phone}`);
  if (d.email) standardLines.push(`• Email: ${d.email}`);
  if (d.employment) standardLines.push(`• Employment: ${d.employment}`);
  if (d.location) standardLines.push(`• Location: ${d.location}`);
  if (d.promoCode) standardLines.push(`• Promo Code: ${d.promoCode}`);
  if (d.cibilScore) standardLines.push(`• CIBIL: ${d.cibilScore}`);
  if (d.monthlyIncome) standardLines.push(`• Monthly Income: ${formatIndianAmount(d.monthlyIncome)}`);
  if (d.lenderPartner) standardLines.push(`• Lender: ${d.lenderPartner}`);
  standardLines.push(`• Status: ${d.statusLabel} (${d.priorityLabel})`);
  if (d.assignedTo) standardLines.push(`• Assigned To: ${d.assignedTo}`);
  standardLines.push(`• Source: ${d.sourceLabel}`);
  standardLines.push(`• Received: ${d.timeFormatted}`);
  if (includeInternal) {
    if (d.nextAction) standardLines.push(`• Next Action: ${d.nextAction}`);
    if (d.remarks) standardLines.push(`• Remarks: ${d.remarks}`);
  }
  if (d.whatsappUrl) {
    standardLines.push('━━━━━━━━━━━━━━━━━━');
    standardLines.push(`Chat: ${d.whatsappUrl}`);
  }

  const partnerLines = [
    'Hi Team, sharing a new loan enquiry for review:',
    '',
    `Lead Ref: ${ref}`,
    `Product: ${d.purpose}`,
    `Required Amount: ${d.amountFormatted}`
  ];
  if (d.name) partnerLines.push(`Applicant: ${d.name}`);
  if (d.employment) partnerLines.push(`Profile: ${d.employment}`);
  if (d.cibilScore) partnerLines.push(`CIBIL Score: ${d.cibilScore}`);
  if (d.monthlyIncome) partnerLines.push(`Net Monthly Income: ${formatIndianAmount(d.monthlyIncome)}`);
  if (d.location) partnerLines.push(`Location: ${d.location}`);
  if (d.phone) partnerLines.push(`Contact: ${d.phone}`);
  if (d.email) partnerLines.push(`Email: ${d.email}`);
  if (includeInternal && d.remarks) {
    partnerLines.push(`Notes: ${d.remarks}`);
  }
  partnerLines.push('');
  partnerLines.push('Please share eligibility and next steps. Thank you!');

  const greetingName = d.name || 'there';
  const applicant =
    `Hello ${greetingName}, thank you for applying for a ${d.purpose} of ${d.amountFormatted} ` +
    `with Loansolutions (Ref ${ref}). Our loan specialist will assist you shortly. ` +
    `Please reply when it's a good time to connect.`;

  return {
    standard: standardLines.join('\n'),
    partner: partnerLines.join('\n'),
    applicant
  };
}

export function buildApplicantConfirmationText(summary) {
  const d = normalizeLeadForDisplay(summary);
  const ref = d.id !== '' ? `#${d.id}` : 'Pending';
  const lines = [
    'Loansolutions Application Confirmation',
    `Reference ID: ${ref}`,
    `Loan Type: ${d.purpose}`,
    `Amount: ${d.amountFormatted}`
  ];
  if (d.name) lines.push(`Applicant: ${d.name}`);
  if (d.phone) lines.push(`Mobile: ${d.phone}`);
  lines.push(`Submitted: ${d.timeFormatted}`);
  return lines.join('\n');
}

export function getTelegramDeliveryState(lead) {
  if (lead?.telegram_sent_at) {
    return { key: 'sent', label: 'Sent' };
  }
  if (lead?.telegram_failed_permanently) {
    return { key: 'failed', label: 'Failed' };
  }
  if (lead?.telegram_next_retry_at) {
    return { key: 'pending', label: lead.telegram_attempts > 0 ? 'Retrying' : 'Queued' };
  }
  return { key: 'unsent', label: 'Not sent' };
}
