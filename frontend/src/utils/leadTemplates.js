const PLACEHOLDER_EMAILS = new Set(['pending@user.com']);
const PLACEHOLDER_PINCODES = new Set(['000000']);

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

export function normalizePhoneForWhatsApp(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function formatStatusLabel(status) {
  const raw = cleanField(status) || 'pending';
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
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
  const rawStatus = cleanField(lead.status) || 'pending';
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
    purpose: isQuickLead ? 'General Enquiry' : (rawPurpose || 'General Enquiry'),
    employment: rawEmployment,
    address: rawAddress,
    pincode,
    location,
    promoCode: rawPromoCode,
    status: rawStatus.toLowerCase(),
    statusLabel: formatStatusLabel(rawStatus),
    timeFormatted: formatTimestampIST(createdAt)
  };
}

export function buildLeadShareTemplates(lead) {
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
  standardLines.push(`• Status: ${d.statusLabel}`);
  standardLines.push(`• Source: ${d.sourceLabel}`);
  standardLines.push(`• Received: ${d.timeFormatted}`);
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
  if (d.location) partnerLines.push(`Location: ${d.location}`);
  if (d.phone) partnerLines.push(`Contact: ${d.phone}`);
  if (d.email) partnerLines.push(`Email: ${d.email}`);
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
    `Loansolutions Application Confirmation`,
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

