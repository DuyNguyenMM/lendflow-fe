/**
 * The two calculations the workbench shows before it asks the service: the instalment of a
 * counter-offer and the most a collateral allows. Both mirror `platform-common/.../finance/Money.java`
 * exactly, and both are only ever a preview — the service computes the figure that counts.
 */

/** Equal instalment on a reducing balance, rounded up to the next 1,000 VND. */
export function instalment(principal: number, annualRatePercent: number, months: number): number {
  if (months <= 0) return 0;
  const r = annualRatePercent / 100 / 12;
  const raw = r === 0 ? principal / months : (principal * r) / (1 - Math.pow(1 + r, -months));
  return Math.ceil(raw / 1000) * 1000;
}

/** The highest loan a valuation allows: the loan-to-value, rounded down to 10,000,000 VND. */
export function maxLoanFor(value: number, maxLtvPercent: number): number {
  return Math.floor((value * maxLtvPercent) / 100 / 10_000_000) * 10_000_000;
}

/** Total interest over the whole schedule, for the preview beside an instalment. */
export function totalInterest(principal: number, annualRatePercent: number, months: number): number {
  const emi = instalment(principal, annualRatePercent, months);
  const monthly = annualRatePercent / 100 / 12;
  let balance = principal;
  let interest = 0;
  for (let i = 1; i <= months; i++) {
    const due = Math.round(balance * monthly);
    const principalPart = i === months ? balance : Math.min(emi - due, balance);
    interest += due;
    balance -= principalPart;
  }
  return interest;
}
