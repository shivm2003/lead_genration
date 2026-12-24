const { formatTimestampIST } = require('./leadTemplates');

function formatRefNo(leadId, createdAt, existingRef) {
  if (existingRef) return existingRef;
  const year = createdAt ? new Date(createdAt).getFullYear() : new Date().getFullYear();
  return `LS${year}${String(leadId).padStart(6, '0')}`;
}

function formatDateTimePartsIST(value) {
  if (!value) return { date: '', time: '', full: '' };
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return { date: '', time: '', full: '' };
  const date = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata'
  }).format(d);
  const time = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata'
  }).format(d);
  return { date, time, full: `${date}, ${time}` };
}

function getMobileStatusBadge(rawStatus) {
  const status = String(rawStatus || 'pending').toLowerCase();
  if (status === 'disbursed') return { label: 'Disbursed', key: 'approved' };
  if (status === 'approved') return { label: 'Approved', key: 'approved' };
  if (status === 'rejected') return { label: 'Rejected', key: 'rejected' };
  if (status === 'not_interested' || status === 'closed') return { label: 'Closed', key: 'pending' };
  if (status === 'qualified' || status === 'docs_pending' || status === 'follow_up' || status === 'contacted') {
    return { label: 'Under Review', key: 'review' };
  }
  return { label: 'Pending', key: 'pending' };
}

function getIconForLoanType(purpose = '') {
  const p = String(purpose).toLowerCase();
  if (p.includes('home') || p.includes('property')) return 'home';
  if (p.includes('auto') || p.includes('car') || p.includes('vehicle')) return 'car-sport';
  if (p.includes('education')) return 'school';
  return 'briefcase';
}

function buildTrackingPayload(lead, notes = []) {
  const status = String(lead.status || 'pending').toLowerCase();
  const refNo = formatRefNo(lead.id, lead.created_at, lead.reference_no);
  const createdParts = formatDateTimePartsIST(lead.created_at);
  const updatedParts = formatDateTimePartsIST(lead.updated_at || lead.created_at);
  const badge = getMobileStatusBadge(status);

  // Determine step progress (0=Submitted, 1=Profile Captured, 2=Forwarded, 3=Decision)
  let stage = 0;
  if (status === 'contacted' || status === 'follow_up' || status === 'docs_pending') stage = 1;
  if (status === 'qualified') stage = 2;
  if (['approved', 'disbursed', 'rejected', 'not_interested', 'closed'].includes(status)) stage = 3;

  const hasProfile = Boolean(lead.employment || lead.has_app_details || stage >= 1);
  if (hasProfile && stage < 1) stage = 1;

  const decisionTitle =
    status === 'approved' || status === 'disbursed'
      ? (status === 'disbursed' ? 'Loan Disbursed' : 'Loan Approved')
      : status === 'rejected'
        ? 'Application Declined'
        : 'Decision Pending';

  const steps = [
    {
      label: 'Enquiry\nSubmitted',
      date: `${createdParts.date}\n${createdParts.time}`,
      state: 'done'
    },
    {
      label: 'Profile\nCaptured',
      date: stage >= 1 ? `${updatedParts.date}\n${updatedParts.time}` : '',
      state: stage >= 1 ? 'done' : 'pending'
    },
    {
      label: 'Forwarded to\nPartner Bank/NBFC',
      date: stage >= 2 ? `${updatedParts.date}\n${updatedParts.time}` : '',
      state: stage > 2 ? 'done' : stage === 2 ? 'current' : 'pending'
    },
    {
      label: decisionTitle.replace(' ', '\n'),
      date: stage >= 3 ? `${updatedParts.date}\n${updatedParts.time}` : '',
      state: stage >= 3 ? 'done' : 'pending'
    }
  ];

  const timeline = [
    {
      time: createdParts.full,
      title: 'Enquiry Received',
      desc: 'Your loan enquiry has been securely submitted.',
      state: 'done'
    },
    {
      time: stage >= 1 ? updatedParts.full : '',
      title: 'Profile Completed',
      desc: stage >= 1 ? 'Your details have been captured.' : 'Our loan specialist will review your profile shortly.',
      state: stage >= 1 ? 'done' : 'pending'
    },
    {
      time: stage >= 2 ? updatedParts.full : '',
      title: 'Forwarded to Partner',
      desc: lead.lender_partner
        ? `Shared with ${lead.lender_partner} for review.`
        : stage >= 2
          ? 'Your application is shared with our partner banks/NBFCs.'
          : 'Pending forwarding to matching lending partners.',
      state: stage > 2 ? 'done' : stage === 2 ? 'current' : 'pending'
    },
    {
      time: stage >= 3 ? updatedParts.full : '',
      title: status === 'disbursed' ? 'Loan Disbursed' : status === 'approved' ? 'Loan Approved' : status === 'rejected' ? 'Partner Decision: Declined' : 'Partner Decision',
      desc:
        status === 'disbursed'
          ? 'Congratulations! Your loan has been disbursed.'
          : status === 'approved'
            ? 'Congratulations! Your loan offer has been approved.'
            : status === 'rejected'
              ? 'Not eligible under current partner policy.'
              : 'You will be notified once the partner responds.',
      state: stage >= 3 ? 'done' : 'pending'
    }
  ];

  // Append only non-internal customer-safe status milestones if any (never expose internal admin remarks!)
  const amountVal = Number(lead.loan_amount);
  const amountFormatted = Number.isFinite(amountVal) && amountVal > 0
    ? `₹ ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amountVal)}`
    : '';

  return {
    id: lead.id,
    refNo,
    loanCategory: String(lead.purpose || '').toLowerCase() === 'general' ? 'General Enquiry' : (lead.purpose || 'General Enquiry'),
    amount: amountFormatted,
    status: badge.label,
    statusKey: badge.key,
    lenderPartner: lead.lender_partner || '',
    submittedAt: formatTimestampIST(lead.created_at),
    steps,
    timeline,
    hasUpdates: Array.isArray(notes) && notes.length > 0
  };
}

module.exports = {
  formatRefNo,
  formatDateTimePartsIST,
  getMobileStatusBadge,
  getIconForLoanType,
  buildTrackingPayload
};
