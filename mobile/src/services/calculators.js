export function formatINR(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '₹ 0';
  return `₹ ${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(num))}`;
}

export function formatINRCompact(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '₹ 0';
  if (num >= 10000000) {
    const cr = num / 10000000;
    return `Up to ${Number.isInteger(cr) ? cr : cr.toFixed(1)} Cr`;
  }
  if (num >= 100000) {
    const lakh = num / 100000;
    return `Up to ${Number.isInteger(lakh) ? lakh : lakh.toFixed(1)} Lakhs`;
  }
  return formatINR(num);
}

/**
 * Exact reducing-balance EMI calculation + yearly amortization schedule.
 */
export function calculateEmi(principal, annualRatePercent, tenureYears) {
  const P = Math.max(0, Number(principal) || 0);
  const r = (Math.max(0, Number(annualRatePercent) || 0) / 12) / 100;
  const n = Math.max(1, Math.round((Number(tenureYears) || 1) * 12));

  let emi = 0;
  if (r === 0) {
    emi = P / n;
  } else {
    const factor = Math.pow(1 + r, n);
    emi = (P * r * factor) / (factor - 1);
  }

  const totalPayment = emi * n;
  const totalInterest = totalPayment - P;

  // Build yearly amortization schedule
  const schedule = [];
  let balance = P;
  const totalYears = Math.ceil(n / 12);
  for (let year = 1; year <= totalYears; year += 1) {
    let yearlyPrincipal = 0;
    let yearlyInterest = 0;
    const monthsInYear = year === totalYears ? (n - (year - 1) * 12) : 12;

    for (let m = 0; m < monthsInYear; m += 1) {
      const interestPortion = balance * r;
      const principalPortion = Math.min(balance, emi - interestPortion);
      yearlyInterest += interestPortion;
      yearlyPrincipal += principalPortion;
      balance = Math.max(0, balance - principalPortion);
    }

    schedule.push({
      year,
      principal: Math.round(yearlyPrincipal),
      interest: Math.round(yearlyInterest),
      balance: Math.round(balance),
    });
  }

  return {
    emi: Math.round(emi),
    totalInterest: Math.round(totalInterest),
    totalPayment: Math.round(totalPayment),
    schedule,
  };
}

/**
 * Standard Indian FOIR-based home/personal loan eligibility calculator.
 */
export function calculateEligibility(monthlyIncome, existingEmis, annualRatePercent, tenureYears, foir = 0.55) {
  const income = Math.max(0, Number(monthlyIncome) || 0);
  const currentEmi = Math.max(0, Number(existingEmis) || 0);
  const maxEmi = Math.max(0, income * foir - currentEmi);

  const r = (Math.max(0, Number(annualRatePercent) || 0) / 12) / 100;
  const n = Math.max(1, Math.round((Number(tenureYears) || 1) * 12));

  let eligibleAmount = 0;
  if (r === 0) {
    eligibleAmount = maxEmi * n;
  } else {
    const factor = Math.pow(1 + r, n);
    eligibleAmount = maxEmi * ((factor - 1) / (r * factor));
  }

  // Round down to nearest ₹10,000 for clean lender-style estimate
  const roundedAmount = Math.floor(eligibleAmount / 10000) * 10000;
  const approxEmi = roundedAmount > 0 ? calculateEmi(roundedAmount, annualRatePercent, tenureYears).emi : 0;

  return {
    eligibleAmount: roundedAmount,
    approxEmi,
    maxMonthlyEmi: Math.round(maxEmi),
    compactLabel: formatINRCompact(roundedAmount),
  };
}

