import { colors } from '../theme/colors';

export const SUPPORT_CONTACT = {
  phone: '8112570656',
  phoneDisplay: '8112570656',
  hours: 'Mon – Sat | 9 AM – 7 PM',
  whatsappUrl: 'https://wa.me/918112570656?text=Hello%20Loan%20Solutions%2C%20I%20need%20assistance.',
  email: 'loansolutions2026@gmail.com',
};

export const HOME_CATEGORIES = [
  { key: 'Home Loan', label: 'Home\nLoan', icon: 'home', bg: colors.catHomeBg, color: '#0057D9' },
  { key: 'Auto Loan', label: 'Car\nLoan', icon: 'car-sport', bg: colors.catCarBg, color: '#0077E6' },
  { key: 'Personal Loan', label: 'Personal\nLoan', icon: 'people', bg: colors.catPersonalBg, color: '#0052CC' },
  { key: 'Education Loan', label: 'Education\nLoan', icon: 'school', bg: colors.catEducationBg, color: '#009E8E' },
];

export const APPLY_LOAN_TYPES = [
  { key: 'Home Loan', label: 'Home\nLoan', icon: 'home', lib: 'Ionicons' },
  { key: 'Loan Against Property', label: 'Loan Against\nProperty\n(LAP)', icon: 'home-city', lib: 'MCI' },
  { key: 'Auto Loan', label: 'Auto\nLoan', icon: 'car', lib: 'Ionicons' },
  { key: 'Personal Loan', label: 'Personal\nLoan', icon: 'person', lib: 'Ionicons' },
  { key: 'Education Loan', label: 'Education\nLoan', icon: 'school', lib: 'Ionicons' },
  { key: 'Business Loan', label: 'Business\nLoan', icon: 'briefcase', lib: 'Ionicons' },
];

export const LOAN_AMOUNT_OPTIONS = [
  '₹ 1,00,000',
  '₹ 3,00,000',
  '₹ 5,00,000',
  '₹ 10,00,000',
  '₹ 20,00,000',
  '₹ 35,00,000',
  '₹ 50,00,000',
  '₹ 75,00,000',
  '₹ 1,00,00,000',
];

export const REQUIRED_DOCS = [
  { key: 'aadhaar', label: 'Aadhaar\nCard', icon: 'finger-print', color: '#E11D48' },
  { key: 'pan', label: 'PAN Card', icon: 'card-account-details', color: '#0077E6', lib: 'MCI' },
  { key: 'income', label: 'Income\nProof', icon: 'briefcase', color: '#0052CC' },
  { key: 'address', label: 'Address\nProof', icon: 'home', color: '#0057D9' },
];

export const OFFER_CATEGORIES = [
  { key: 'Home Loan', label: 'Home Loan', icon: 'home' },
  { key: 'LAP', label: 'LAP', icon: 'business' },
  { key: 'Auto Loan', label: 'Auto Loan', icon: 'car-sport' },
  { key: 'Personal Loan', label: 'Personal Loan', icon: 'person' },
];

export const PARTNER_OFFERS = [
  {
    id: 'hdfc',
    bank: 'HDFC BANK',
    bankSub: 'We understand your world',
    brandColor: '#004C8F',
    accentColor: '#ED1C24',
    title: 'HDFC Bank Home Loan',
    tagline: 'Build your dream home',
    badge: 'Quick Processing',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '8.50% p.a.',
    amount: '₹5 L – 5 Cr',
    tenure: 'Up to\n30 Years',
    category: 'Home Loan',
  },
  {
    id: 'sbi',
    bank: 'SBI',
    bankSub: 'The banker to every Indian',
    brandColor: '#0B3A7D',
    accentColor: '#00A3E0',
    title: 'SBI Home Loan',
    tagline: 'Turn your dream into reality',
    badge: 'Trusted Partner',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '8.40% p.a.',
    amount: '₹5 L – 10 Cr',
    tenure: 'Up to\n30 Years',
    category: 'Home Loan',
  },
  {
    id: 'lic',
    bank: 'LIC HFL',
    bankSub: 'LIC HOUSING FINANCE LTD.',
    brandColor: '#003B8E',
    accentColor: '#F5B800',
    title: 'LIC HFL Home Loan',
    tagline: 'Home for a better tomorrow',
    badge: 'Government Backed',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '8.75% p.a.',
    amount: '₹5 L – 5 Cr',
    tenure: 'Up to\n30 Years',
    category: 'Home Loan',
  },
  {
    id: 'icici-lap',
    bank: 'ICICI BANK',
    bankSub: 'Hum hai na!',
    brandColor: '#B02A30',
    accentColor: '#F37021',
    title: 'ICICI Loan Against Property',
    tagline: 'Unlock the value of your property',
    badge: 'High LTV',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '9.25% p.a.',
    amount: '₹10 L – 5 Cr',
    tenure: 'Up to\n15 Years',
    category: 'LAP',
  },
  {
    id: 'axis-auto',
    bank: 'AXIS BANK',
    bankSub: 'Badhti Ka Naam Zindagi',
    brandColor: '#97144D',
    accentColor: '#97144D',
    title: 'Axis Bank Auto Loan',
    tagline: 'Drive your dream car home',
    badge: 'Fast Approval',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '9.10% p.a.',
    amount: '₹1 L – 50 L',
    tenure: 'Up to\n7 Years',
    category: 'Auto Loan',
  },
  {
    id: 'bajaj-pl',
    bank: 'BAJAJ FINSERV',
    bankSub: 'Lending made instant',
    brandColor: '#0062AC',
    accentColor: '#00A3E0',
    title: 'Bajaj Finserv Personal Loan',
    tagline: 'Instant funds with zero collateral',
    badge: 'Instant Disbursal',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '10.99% p.a.',
    amount: '₹50 K – 40 L',
    tenure: 'Up to\n7 Years',
    category: 'Personal Loan',
  },
];

export const MOCK_APPLICATIONS = [
  {
    id: 'LS2026001',
    loanType: 'Home Loan',
    icon: 'home',
    status: 'Under Review',
    statusKey: 'review',
    date: '12 Dec 2026',
    time: '10:30 AM',
    amount: '₹ 25,00,000',
  },
  {
    id: 'LS2026002',
    loanType: 'Auto Loan',
    icon: 'car-sport',
    status: 'Approved',
    statusKey: 'approved',
    date: '08 Dec 2026',
    time: '03:15 PM',
    amount: '₹ 8,00,000',
  },
  {
    id: 'LS2026003',
    loanType: 'Personal Loan',
    icon: 'briefcase',
    status: 'Pending',
    statusKey: 'pending',
    date: '05 Dec 2026',
    time: '11:20 AM',
    amount: '₹ 5,00,000',
  },
];

export const MOCK_REFERRALS = [
  {
    id: 'REF001',
    name: 'Rahul Sharma',
    loanType: 'Home Loan',
    amount: '₹25 Lakh',
    status: 'Converted',
    payoutNote: 'You Earned\nup to 1% Payout',
  },
  {
    id: 'REF002',
    name: 'Priya Verma',
    loanType: 'Personal Loan',
    amount: '₹5 Lakh',
    status: 'In Progress',
    payoutNote: '',
  },
];

export const SUPPORT_FAQS = [
  {
    q: 'How does Refer & Earn work?',
    a: 'Share a friend’s details under Loan Refer. Once their loan is disbursed through our partner bank or NBFC, you earn up to 1% payout.',
  },
  {
    q: 'What are the loan options available?',
    a: 'We offer Home Loans, Loan Against Property (LAP), Auto Loans, Personal Loans, Education Loans, and Business Loans from leading banks & NBFCs.',
  },
  {
    q: 'How can I track my application?',
    a: 'Open the My Applications tab from the bottom bar and tap any enquiry to view real-time tracking steps and timeline updates.',
  },
  {
    q: 'What is the payout for loan referrals?',
    a: 'Eligible loan referrals earn up to 1% payout upon successful conversion and disbursement, subject to applicable terms & conditions.',
  },
];

export const TRACKING_SAMPLE = {
  refNo: 'LS202612000123',
  loanCategory: 'Home Loan',
  activeStep: 2,
  steps: [
    { label: 'Enquiry\nSubmitted', date: '22 Dec 2026\n10:15 AM', state: 'done' },
    { label: 'Profile\nCaptured', date: '22 Dec 2026\n12:30 PM', state: 'done' },
    { label: 'Forwarded to\nPartner Bank/NBFC', date: '', state: 'current' },
    { label: 'Decision\nPending', date: '', state: 'pending' },
  ],
  timeline: [
    {
      time: '22 Dec 2026, 10:15 AM',
      title: 'Enquiry Received',
      desc: 'Your loan enquiry has been submitted.',
      state: 'done',
    },
    {
      time: '22 Dec 2026, 12:30 PM',
      title: 'Profile Completed',
      desc: 'Your details are complete.',
      state: 'done',
    },
    {
      time: '22 Dec 2026, 03:00 PM',
      title: 'Forwarded to Partner',
      desc: 'Your application is shared with our partner banks/NBFCs.',
      state: 'current',
    },
    {
      time: '',
      title: 'Partner Decision',
      desc: 'You will be notified once the partner responds.',
      state: 'pending',
    },
  ],
};

