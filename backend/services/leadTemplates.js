const TELEGRAM_MAX_LENGTH = 4096;

const PLACEHOLDER_EMAILS = new Set(['pending@user.com']);
const PLACEHOLDER_PINCODES = new Set(['000000']);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function cleanField(value) {
  const trimmed = String(value ?? '').trim();
  return trimmed || '';
}

function formatIndianAmount(amount) {
  const num = Number(String(amount ?? '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) {
    return cleanField(amount) || 'N/A';
  }
  return `₹${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2
  }).format(num)}`;
}

function formatTimestampIST(value) {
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

function normalizePhoneForWhatsApp(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

function formatStatusLabel(status) {
  const raw = cleanField(status) || 'pending';
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

function normalizeLeadForDisplay(lead = {}) {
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
    whatsappUrl: waDigits ? `https://wa.me/${waDigits}` : '',
    email,
    amountFormatted: formatIndianAmount(rawAmount),
    purpose: isQuickLead ? 'General Enquiry' : (rawPurpose || 'General Enquiry'),
    employment: rawEmployment,
    address: rawAddress,
    pincode,
    location,
    promoCode: rawPromoCode,
    status: rawStatus,
    statusLabel: formatStatusLabel(rawStatus),
    timeFormatted: formatTimestampIST(createdAt)
  };
}

function truncateTelegramText(text, maxLength = TELEGRAM_MAX_LENGTH) {
  if (text.length <= maxLength) return text;
  const suffix = '\n…(truncated)';
  return text.slice(0, maxLength - suffix.length) + suffix;
}

function clipText(value, maxLength = 500) {
  const str = String(value ?? '');
  if (str.length <= maxLength) return str;
  return `${str.slice(0, maxLength - 1)}…`;
}

function buildTelegramLeadHtml(lead) {
  const d = normalizeLeadForDisplay(lead);
  const idPart = d.id !== '' ? ` (#${escapeHtml(d.id)})` : '';
  const heading = d.isQuickLead
    ? `⚡ <b>New Quick Lead${idPart}</b>`
    : `🔔 <b>New Loan Application${idPart}</b>`;

  const lines = [heading, ''];

  if (d.name) lines.push(`👤 <b>Name:</b> ${escapeHtml(clipText(d.name, 200))}`);
  if (d.phone) lines.push(`📱 <b>Phone:</b> ${escapeHtml(clipText(d.phone, 60))}`);
  if (d.whatsappUrl) {
    lines.push(`💬 <b>WhatsApp:</b> <a href="${escapeHtml(d.whatsappUrl)}">${escapeHtml(d.whatsappUrl)}</a>`);
  }
  if (d.email) lines.push(`📧 <b>Email:</b> ${escapeHtml(clipText(d.email, 200))}`);
  lines.push(`💰 <b>Loan Amount:</b> ${escapeHtml(d.amountFormatted)}`);
  if (!d.isQuickLead) {
    lines.push(`📋 <b>Loan Type:</b> ${escapeHtml(clipText(d.purpose, 120))}`);
  }
  if (d.employment) lines.push(`🏢 <b>Employment:</b> ${escapeHtml(clipText(d.employment, 120))}`);
  if (d.location) lines.push(`📍 <b>Location:</b> ${escapeHtml(clipText(d.location, 300))}`);
  if (d.promoCode) lines.push(`🏷️ <b>Promo Code:</b> ${escapeHtml(clipText(d.promoCode, 100))}`);
  lines.push(`🕒 <b>Submitted:</b> ${escapeHtml(d.timeFormatted)}`);

  return truncateTelegramText(lines.join('\n'));
}

function buildLeadShareTemplates(lead) {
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
  const applicantGreeting =
    `Hello ${greetingName}, thank you for applying for a ${d.purpose} of ${d.amountFormatted} ` +
    `with Loansolutions (Ref ${ref}). Our loan specialist will assist you shortly. ` +
    `Please reply when it's a good time to connect.`;

  return {
    standard: standardLines.join('\n'),
    partner: partnerLines.join('\n'),
    applicant: applicantGreeting
  };
}

module.exports = {
  TELEGRAM_MAX_LENGTH,
  escapeHtml,
  formatIndianAmount,
  formatTimestampIST,
  normalizePhoneForWhatsApp,
  normalizeLeadForDisplay,
  truncateTelegramText,
  buildTelegramLeadHtml,
  buildLeadShareTemplates
};
