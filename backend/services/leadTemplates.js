const TELEGRAM_MAX_LENGTH = 4096;

const PLACEHOLDER_EMAILS = new Set(['pending@user.com']);
const PLACEHOLDER_PINCODES = new Set(['000000']);

const STATUS_LABEL_MAP = {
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

const CALLING_STATUS_LABEL_MAP = {
  new: 'New',
  no_answer: 'No Answer / Busy',
  follow_up: 'Following',
  lead: 'Lead',
  rejected: 'Rejected',
  not_interested: 'Not Interested'
};

const PRIORITY_BADGE_MAP = {
  low: '🟢 Low',
  medium: '🔵 Medium',
  high: '🟠 High',
  urgent: '🔴 Urgent'
};

const LOAN_TYPE_SHORT_MAP = {
  hl: 'Home Loan',
  lap: 'Loan Against Property',
  pl: 'Personal Loan',
  bl: 'Business Loan',
  vl: 'Vehicle Loan',
  el: 'Education Loan',
  gl: 'Gold Loan'
};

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

function clipText(value, maxLength = 500) {
  const str = String(value ?? '');
  if (str.length <= maxLength) return str;
  return `${str.slice(0, maxLength - 1)}…`;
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
  const key = cleanField(status).toLowerCase() || 'pending';
  return STATUS_LABEL_MAP[key] || (key.charAt(0).toUpperCase() + key.slice(1));
}

function formatCallingStatusLabel(status) {
  const key = cleanField(status).toLowerCase() || 'new';
  return CALLING_STATUS_LABEL_MAP[key] || (key.charAt(0).toUpperCase() + key.slice(1));
}

function formatPriorityBadge(priority) {
  const key = cleanField(priority).toLowerCase() || 'medium';
  return PRIORITY_BADGE_MAP[key] || `🔵 ${key.charAt(0).toUpperCase() + key.slice(1)}`;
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
  const rawStatus = cleanField(lead.status).toLowerCase() || 'pending';
  const rawPriority = cleanField(lead.priority).toLowerCase() || 'medium';
  const createdAt = lead.created_at ?? lead.createdAt ?? null;
  const nextFollowUpAt = lead.next_follow_up_at ?? lead.nextFollowUpAt ?? null;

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
    purpose: rawPurpose.toLowerCase() === 'general' ? 'General Enquiry' : (rawPurpose || 'General Enquiry'),
    employment: rawEmployment,
    address: rawAddress,
    pincode,
    location,
    promoCode: rawPromoCode,
    status: rawStatus,
    statusLabel: formatStatusLabel(rawStatus),
    priority: rawPriority,
    priorityBadge: formatPriorityBadge(rawPriority),
    assignedTo: cleanField(lead.assigned_to ?? lead.assignedTo),
    lenderPartner: cleanField(lead.lender_partner ?? lead.lenderPartner),
    nextAction: cleanField(lead.next_action ?? lead.nextAction),
    remarks: cleanField(lead.remarks),
    cibilScore: lead.cibil_score ?? lead.cibilScore ?? '',
    monthlyIncome: lead.monthly_income ?? lead.monthlyIncome ?? '',
    nextFollowUpAt,
    nextFollowUpFormatted: nextFollowUpAt ? formatTimestampIST(nextFollowUpAt) : '',
    timeFormatted: formatTimestampIST(createdAt)
  };
}

function truncateTelegramText(text, maxLength = TELEGRAM_MAX_LENGTH) {
  if (text.length <= maxLength) return text;
  const suffix = '\n…(truncated)';
  return text.slice(0, maxLength - suffix.length) + suffix;
}

function buildTelegramLeadHtml(lead) {
  const d = normalizeLeadForDisplay(lead);
  const idPart = d.id !== '' ? ` (#${escapeHtml(d.id)})` : '';
  const heading = d.isQuickLead
    ? `⚡ <b>New Quick Lead${idPart}</b>`
    : `🔔 <b>New Loan Application${idPart}</b>`;

  const lines = [heading, '━━━━━━━━━━━━━━━━━━'];

  if (d.name) lines.push(`👤 <b>Name:</b> ${escapeHtml(clipText(d.name, 200))}`);
  if (d.phone) lines.push(`📱 <b>Phone:</b> <code>${escapeHtml(clipText(d.phone, 60))}</code>`);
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
  if (d.status && d.status !== 'pending') {
    lines.push(`📊 <b>Status:</b> ${escapeHtml(d.statusLabel)}  |  ${escapeHtml(d.priorityBadge)}`);
  }
  if (d.assignedTo) lines.push(`👨‍💼 <b>Owner:</b> ${escapeHtml(clipText(d.assignedTo, 80))}`);
  if (d.lenderPartner) lines.push(`🏦 <b>Lender:</b> ${escapeHtml(clipText(d.lenderPartner, 100))}`);
  if (d.nextFollowUpFormatted) lines.push(`⏰ <b>Follow-Up:</b> ${escapeHtml(d.nextFollowUpFormatted)}`);
  if (d.nextAction) lines.push(`🎯 <b>Next Action:</b> ${escapeHtml(clipText(d.nextAction, 200))}`);
  if (d.remarks) lines.push(`📝 <b>Remarks:</b> ${escapeHtml(clipText(d.remarks, 400))}`);
  lines.push(`🕒 <b>Submitted:</b> ${escapeHtml(d.timeFormatted)}`);

  return truncateTelegramText(lines.join('\n'));
}

function buildFollowUpReminderHtml(lead, options = {}) {
  const d = normalizeLeadForDisplay(lead);
  const title = options.isCard
    ? `📋 <b>LEAD CARD — #${escapeHtml(d.id)}</b>`
    : `⏰ <b>FOLLOW-UP REMINDER — Lead #${escapeHtml(d.id)}</b>`;

  const lines = [
    title,
    '━━━━━━━━━━━━━━━━━━',
    `👤 <b>Applicant:</b> ${escapeHtml(clipText(d.displayName, 200))}`
  ];

  if (d.phone) lines.push(`📱 <b>Phone:</b> <code>${escapeHtml(clipText(d.phone, 60))}</code>`);
  if (d.whatsappUrl) {
    lines.push(`💬 <b>WhatsApp:</b> <a href="${escapeHtml(d.whatsappUrl)}">Open Chat</a>`);
  }
  if (d.email) lines.push(`📧 <b>Email:</b> ${escapeHtml(clipText(d.email, 200))}`);
  lines.push(`💰 <b>Loan:</b> <b>${escapeHtml(d.amountFormatted)}</b> · ${escapeHtml(clipText(d.purpose, 100))}`);
  lines.push(`📊 <b>Status:</b> ${escapeHtml(d.statusLabel)}  |  ${escapeHtml(d.priorityBadge)}`);
  if (d.cibilScore) lines.push(`📈 <b>CIBIL:</b> ${escapeHtml(d.cibilScore)}`);
  if (d.monthlyIncome) lines.push(`💵 <b>Income:</b> ${escapeHtml(formatIndianAmount(d.monthlyIncome))}/mo`);
  if (d.assignedTo) lines.push(`👨‍💼 <b>Owner:</b> ${escapeHtml(clipText(d.assignedTo, 80))}`);
  if (d.lenderPartner) lines.push(`🏦 <b>Lender:</b> ${escapeHtml(clipText(d.lenderPartner, 100))}`);
  if (d.location) lines.push(`📍 <b>Location:</b> ${escapeHtml(clipText(d.location, 200))}`);

  lines.push('━━━━━━━━━━━━━━━━━━');
  lines.push(`🎯 <b>Next Action:</b> ${escapeHtml(clipText(d.nextAction || 'Call applicant & update status', 220))}`);
  if (d.remarks) {
    lines.push(`📝 <b>Last Remark:</b> ${escapeHtml(clipText(d.remarks, 500))}`);
  }
  if (d.nextFollowUpFormatted) {
    lines.push(`🕒 <b>Scheduled:</b> ${escapeHtml(d.nextFollowUpFormatted)}`);
  } else {
    lines.push(`🕒 <b>Received:</b> ${escapeHtml(d.timeFormatted)}`);
  }
  lines.push('');
  lines.push('<i>Tap a button below to update right from Telegram.</i>');

  return truncateTelegramText(lines.join('\n'));
}

function buildLeadActionKeyboard(lead) {
  const id = lead?.id;
  if (!id || !/^\d+$/.test(String(id))) return null;
  const d = normalizeLeadForDisplay(lead);

  const row1 = [];
  if (d.whatsappUrl) {
    row1.push({ text: '💬 WhatsApp', url: d.whatsappUrl });
  }
  row1.push({ text: '🔄 Status', callback_data: `stmenu:${id}` });
  row1.push({ text: '📋 Loan Type', callback_data: `ltmenu:${id}` });

  const row2 = [
    { text: '⏰ +2 Hours', callback_data: `fu:${id}:2h` },
    { text: '📅 Tmrw 11AM', callback_data: `fu:${id}:tmrw` },
    { text: '📆 +7 Days', callback_data: `fu:${id}:7d` }
  ];

  const row3 = [
    { text: '📝 Add Remark', callback_data: `rem:${id}` },
    { text: '✅ Close Lead', callback_data: `st:${id}:closed` }
  ];

  return { inline_keyboard: [row1, row2, row3] };
}

function buildStatusPickerKeyboard(leadId) {
  return {
    inline_keyboard: [
      [
        { text: 'Contacted', callback_data: `st:${leadId}:contacted` },
        { text: 'Follow-Up', callback_data: `st:${leadId}:follow_up` }
      ],
      [
        { text: 'Docs Pending', callback_data: `st:${leadId}:docs_pending` },
        { text: 'Qualified', callback_data: `st:${leadId}:qualified` }
      ],
      [
        { text: 'Approved', callback_data: `st:${leadId}:approved` },
        { text: 'Disbursed', callback_data: `st:${leadId}:disbursed` }
      ],
      [
        { text: 'Rejected', callback_data: `st:${leadId}:rejected` },
        { text: 'Not Interested', callback_data: `st:${leadId}:not_interested` }
      ],
      [
        { text: 'Closed', callback_data: `st:${leadId}:closed` },
        { text: '← Back', callback_data: `back:${leadId}` }
      ]
    ]
  };
}

function buildLoanTypePickerKeyboard(leadId) {
  return {
    inline_keyboard: [
      [
        { text: '🏠 Home Loan', callback_data: `lt:${leadId}:hl` },
        { text: '👤 Personal Loan', callback_data: `lt:${leadId}:pl` }
      ],
      [
        { text: '💼 Business Loan', callback_data: `lt:${leadId}:bl` },
        { text: '🏢 LAP', callback_data: `lt:${leadId}:lap` }
      ],
      [
        { text: '🚗 Vehicle Loan', callback_data: `lt:${leadId}:vl` },
        { text: '🎓 Education Loan', callback_data: `lt:${leadId}:el` }
      ],
      [
        { text: '✨ Gold Loan', callback_data: `lt:${leadId}:gl` },
        { text: '← Back', callback_data: `back:${leadId}` }
      ]
    ]
  };
}

function buildCallingFollowUpHtml(row = {}, options = {}) {
  const id = row.id ?? '';
  const name = cleanField(row.full_name ?? row.fullName) || 'Unknown';
  const phone = cleanField(row.phone);
  const waDigits = normalizePhoneForWhatsApp(phone);
  const waUrl = waDigits ? `https://wa.me/${waDigits}` : '';
  const loanType = cleanField(row.loan_type ?? row.loanType) || 'General';
  const status = cleanField(row.status).toLowerCase() || 'new';
  const remarks = cleanField(row.remarks);
  const city = cleanField(row.city);
  const pincode = cleanField(row.pincode);
  const location = city && pincode ? `${city} - ${pincode}` : (city || pincode);
  const loanAmount = row.loan_amount ?? row.loanAmount;
  const convertedLeadId = row.converted_lead_id ?? row.convertedLeadId ?? null;
  const nextFollowUpAt = row.next_follow_up_at ?? row.nextFollowUpAt ?? null;
  const scheduledText = nextFollowUpAt ? formatTimestampIST(nextFollowUpAt) : '';

  const title = options.isCard
    ? `📞 <b>CALLING CARD — #C-${escapeHtml(id)}</b>`
    : `📞 <b>CALLING FOLLOW-UP — #C-${escapeHtml(id)}</b>`;

  const lines = [
    title,
    '━━━━━━━━━━━━━━━━━━',
    `👤 <b>Name:</b> ${escapeHtml(clipText(name, 200))}`
  ];

  if (phone) lines.push(`📱 <b>Phone:</b> <code>${escapeHtml(clipText(phone, 60))}</code>`);
  if (waUrl) lines.push(`💬 <b>WhatsApp:</b> <a href="${escapeHtml(waUrl)}">Open Chat</a>`);
  lines.push(`📋 <b>Loan Type:</b> ${escapeHtml(clipText(loanType, 100))}`);
  if (loanAmount && Number(loanAmount) > 0) {
    lines.push(`💰 <b>Amount:</b> ${escapeHtml(formatIndianAmount(loanAmount))}`);
  }
  if (location) lines.push(`📍 <b>Location:</b> ${escapeHtml(clipText(location, 200))}`);
  lines.push(`📊 <b>Status:</b> ${escapeHtml(formatCallingStatusLabel(status))}`);
  if (convertedLeadId) {
    lines.push(`🔗 <b>Converted Lead:</b> #${escapeHtml(convertedLeadId)}`);
  }
  lines.push('━━━━━━━━━━━━━━━━━━');
  if (remarks) {
    lines.push(`📝 <b>Remark:</b> ${escapeHtml(clipText(remarks, 500))}`);
  }
  if (scheduledText) {
    lines.push(`🕒 <b>Scheduled:</b> ${escapeHtml(scheduledText)}`);
  }
  lines.push('');
  lines.push('<i>Tap a button below to update this calling record.</i>');

  return truncateTelegramText(lines.join('\n'));
}

function buildCallingActionKeyboard(row) {
  const id = row?.id;
  if (!id || !/^\d+$/.test(String(id))) return null;
  const waDigits = normalizePhoneForWhatsApp(row?.phone);

  const row1 = [];
  if (waDigits) {
    row1.push({ text: '💬 WhatsApp', url: `https://wa.me/${waDigits}` });
  }
  row1.push({ text: '✅ Mark Lead', callback_data: `cst:${id}:lead` });
  row1.push({ text: '❌ Reject', callback_data: `cst:${id}:rejected` });

  const row2 = [
    { text: '📋 Loan Type', callback_data: `cltmenu:${id}` },
    { text: '⏰ +2h', callback_data: `cfu:${id}:2h` },
    { text: '📅 Tmrw 11AM', callback_data: `cfu:${id}:tmrw` }
  ];

  const row3 = [
    { text: '📝 Add Remark', callback_data: `crem:${id}` }
  ];

  return { inline_keyboard: [row1, row2, row3] };
}

function buildCallingLoanTypeKeyboard(callingId) {
  return {
    inline_keyboard: [
      [
        { text: '🏠 Home Loan', callback_data: `clt:${callingId}:hl` },
        { text: '👤 Personal Loan', callback_data: `clt:${callingId}:pl` }
      ],
      [
        { text: '💼 Business Loan', callback_data: `clt:${callingId}:bl` },
        { text: '🏢 LAP', callback_data: `clt:${callingId}:lap` }
      ],
      [
        { text: '🚗 Vehicle Loan', callback_data: `clt:${callingId}:vl` },
        { text: '🎓 Education Loan', callback_data: `clt:${callingId}:el` }
      ],
      [
        { text: '✨ Gold Loan', callback_data: `clt:${callingId}:gl` },
        { text: '← Back', callback_data: `cback:${callingId}` }
      ]
    ]
  };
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
  STATUS_LABEL_MAP,
  CALLING_STATUS_LABEL_MAP,
  LOAN_TYPE_SHORT_MAP,
  escapeHtml,
  formatIndianAmount,
  formatTimestampIST,
  formatStatusLabel,
  formatCallingStatusLabel,
  normalizePhoneForWhatsApp,
  normalizeLeadForDisplay,
  truncateTelegramText,
  buildTelegramLeadHtml,
  buildFollowUpReminderHtml,
  buildLeadActionKeyboard,
  buildStatusPickerKeyboard,
  buildLoanTypePickerKeyboard,
  buildCallingFollowUpHtml,
  buildCallingActionKeyboard,
  buildCallingLoanTypeKeyboard,
  buildLeadShareTemplates
};
