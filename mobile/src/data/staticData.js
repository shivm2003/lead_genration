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
  // Home Loan (3 partners)
  {
    id: 'hdfc-hl',
    title: 'HDFC Bank Home Loan',
    tagline: 'Build your dream home',
    badge: 'Quick Processing',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '8.50% p.a.',
    amount: '₹5 L – 5 Cr',
    tenure: 'Up to\n30 Years',
    category: 'Home Loan',
    fee: '0.50% + GST',
    highlights: ['Quick digital approval', 'Minimal documentation', 'Flexible balance transfer'],
  },
  {
    id: 'sbi-hl',
    title: 'SBI Home Loan',
    tagline: 'Turn your dream into reality',
    badge: 'Trusted Partner',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '8.40% p.a.',
    amount: '₹5 L – 10 Cr',
    tenure: 'Up to\n30 Years',
    category: 'Home Loan',
    fee: 'Nil – 0.35%',
    highlights: ['Zero hidden charges', 'Low interest rates', 'Long repayment tenure'],
  },
  {
    id: 'lic-hl',
    title: 'LIC HFL Home Loan',
    tagline: 'Home for a better tomorrow',
    badge: 'Government Backed',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '8.75% p.a.',
    amount: '₹5 L – 5 Cr',
    tenure: 'Up to\n30 Years',
    category: 'Home Loan',
    fee: '0.50% + GST',
    highlights: ['Trusted housing finance', 'Simple eligibility norms', 'Doorstep assistance'],
  },

  // LAP (3 partners)
  {
    id: 'icici-lap',
    title: 'ICICI Bank LAP',
    tagline: 'Unlock your property value',
    badge: 'High LTV',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '9.25% p.a.',
    amount: '₹10 L – 5 Cr',
    tenure: 'Up to\n15 Years',
    category: 'LAP',
    fee: '0.50% – 1%',
    highlights: ['Up to 70% property value', 'Overdraft facility available', 'Fast sanction'],
  },
  {
    id: 'hdfc-lap',
    title: 'HDFC Bank LAP',
    tagline: 'Grow business or meet needs',
    badge: 'Quick Processing',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '9.40% p.a.',
    amount: '₹10 L – 10 Cr',
    tenure: 'Up to\n15 Years',
    category: 'LAP',
    fee: 'Up to 1%',
    highlights: ['Residential & commercial accepted', 'Flexible tenure options', 'Dedicated RM'],
  },
  {
    id: 'bajaj-lap',
    title: 'Bajaj Finserv LAP',
    tagline: 'High-value property finance',
    badge: 'Flexi Loan',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '9.60% p.a.',
    amount: '₹10 L – 5 Cr',
    tenure: 'Up to\n15 Years',
    category: 'LAP',
    fee: 'Up to 1.5%',
    highlights: ['Fast 72-hour disbursal', 'Part-prepayment flexibility', 'Minimal paperwork'],
  },

  // Auto Loan (3 partners)
  {
    id: 'axis-auto',
    title: 'Axis Bank Auto Loan',
    tagline: 'Drive your dream car home',
    badge: 'Fast Approval',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '9.10% p.a.',
    amount: '₹1 L – 50 L',
    tenure: 'Up to\n7 Years',
    category: 'Auto Loan',
    fee: '₹3,500 – ₹7,000',
    highlights: ['Up to 100% on-road funding', 'New & used cars covered', 'Instant approval'],
  },
  {
    id: 'hdfc-auto',
    title: 'HDFC Bank Auto Loan',
    tagline: 'Easy car finance in minutes',
    badge: 'Quick Processing',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '8.95% p.a.',
    amount: '₹1 L – 75 L',
    tenure: 'Up to\n7 Years',
    category: 'Auto Loan',
    fee: '0.50% + GST',
    highlights: ['Competitive fixed rates', 'Express disbursal', 'Zero foreclosure surprises'],
  },
  {
    id: 'sbi-auto',
    title: 'SBI Auto Loan',
    tagline: 'Affordable monthly car EMIs',
    badge: 'Trusted Partner',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '8.85% p.a.',
    amount: '₹1 L – 1 Cr',
    tenure: 'Up to\n7 Years',
    category: 'Auto Loan',
    fee: 'Nil',
    highlights: ['Lowest interest rates', 'No prepayment penalty', 'Transparent terms'],
  },

  // Personal Loan (3 partners)
  {
    id: 'bajaj-pl',
    title: 'Bajaj Personal Loan',
    tagline: 'Instant funds, zero collateral',
    badge: 'Instant Disbursal',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '10.99% p.a.',
    amount: '₹50 K – 40 L',
    tenure: 'Up to\n7 Years',
    category: 'Personal Loan',
    fee: 'Up to 2%',
    highlights: ['Money in bank in 24 hrs', 'Zero collateral needed', '100% digital process'],
  },
  {
    id: 'hdfc-pl',
    title: 'HDFC Personal Loan',
    tagline: 'Funds for every milestone',
    badge: 'Quick Processing',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '10.75% p.a.',
    amount: '₹50 K – 40 L',
    tenure: 'Up to\n6 Years',
    category: 'Personal Loan',
    fee: 'Up to 2.5%',
    highlights: ['Pocket-friendly EMIs', 'Minimal paperwork', 'Fast eligibility check'],
  },
  {
    id: 'icici-pl',
    title: 'ICICI Personal Loan',
    tagline: 'Quick cash when you need it',
    badge: 'Paperless',
    badgeBg: '#E3F8F0',
    badgeText: '#0A7A49',
    rate: '10.85% p.a.',
    amount: '₹50 K – 50 L',
    tenure: 'Up to\n6 Years',
    category: 'Personal Loan',
    fee: 'Up to 2%',
    highlights: ['Fixed rate of interest', 'No security required', 'Easy online tracking'],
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

