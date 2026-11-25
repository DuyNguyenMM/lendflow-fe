import type { OcrData, Profile } from '../api/types';
import { type CustomerRec, type DB, emptyDb, nextId, registerSeed } from './db';
import { buildSchedule, disburse, runEodForSeed } from './engine';
import { emiOf, feeOf } from '../shared/rules';
import { PERSONAS } from './personas';

export const SEED_PASSWORD = 'Lendflow1';
export const SEED_BUSINESS_DATE = '2026-11-15';

function verifiedCustomer(d: DB, phone: string, email: string, persona: string | null, ocr: OcrData, profile: Profile): CustomerRec {
  const c: CustomerRec = {
    id: nextId(d, 'CUS'), phone, email, password: SEED_PASSWORD, status: 'VERIFIED', createdAt: '2026-06-01T03:00:00.000Z', persona,
    ekyc: {
      ocrFailures: 0, idCard: { ocr, extracted: ocr, manualData: false, confirmed: true, frontFileName: 'id-front.png', backFileName: 'id-back.png' },
      selfie: { faceScore: 90, passed: true }, faceFailures: { date: '', count: 0 }, lockedUntil: null, flags: [],
    },
    aml: 'CLEAR', profile, infoRequest: null, infoRequestRounds: 0, rejection: null,
    submittedAt: '2026-06-01T04:00:00.000Z', verifiedAt: '2026-06-02T02:00:00.000Z',
  };
  d.customers.push(c);
  for (const type of ['INCOME_PROOF', 'EMPLOYMENT_CONTRACT'] as const) {
    d.documents.push({ id: nextId(d, 'DOC'), customerId: c.id, type, fileName: `${type.toLowerCase()}.pdf`, size: 182_000, contentType: 'application/pdf', uploadedAt: '2026-06-01T03:30:00.000Z', afterInfoRequest: false, collateralId: null });
  }
  return c;
}

function seededLoan(d: DB, c: CustomerRec, amount: number, term: number, rate: number, disbursedOn: string, paidItems: number[]) {
  const appId = nextId(d, 'APP');
  const fee = feeOf(amount);
  const emi = emiOf(amount, rate, term);
  d.applications.push({
    id: appId, customerId: c.id, product: 'PL', amount, termMonths: term, purpose: 'Home improvement', status: 'APPROVED',
    createdAt: `${disbursedOn}T02:00:00.000Z`, updatedAt: `${disbursedOn}T05:00:00.000Z`,
    quote: { rate, emi, totalInterest: 0, totalPayable: amount, fee, netAmount: amount - fee, indicativeGrade: null },
    assessment: { score: 700, grade: 'B', dti: 30, outcome: 'MANUAL_REVIEW', reasonCodes: ['AMOUNT_OVER_50M'] },
    decision: { amount, termMonths: term, rate, fee, decidedAt: `${disbursedOn}T03:00:00.000Z`, reasonCode: null, message: null },
    offer: null, collateralId: null, contractNo: null,
    history: [{ status: 'SUBMITTED', at: `${disbursedOn}T02:00:00.000Z` }, { status: 'APPROVED', at: `${disbursedOn}T03:00:00.000Z` }],
  });
  const savedDate = d.businessDate;
  d.businessDate = disbursedOn;
  const contractNo = nextId(d, 'LN');
  d.businessDate = savedDate;
  const k = {
    contractNo, applicationId: appId, customerId: c.id, product: 'PL' as const, principal: amount, rate, termMonths: term, fee,
    netAmount: amount - fee, emi, status: 'SIGNED' as const, createdAt: `${disbursedOn}T03:10:00.000Z`, createdOn: disbursedOn,
    signDeadline: disbursedOn, signedAt: `${disbursedOn}T04:00:00.000Z`, disbursedAt: null, firstDueDate: null,
    items: buildSchedule(amount, rate, term, disbursedOn), penaltyAccrued: 0, penaltyPaid: 0, dpd: 0, debtGroup: 1, collateralId: null, settledOn: null,
  };
  const rec = k as unknown as import('./db').ContractRec;
  disburse(rec, disbursedOn);
  d.contracts.push(rec);
  d.applications[d.applications.length - 1].contractNo = contractNo;
  runEodForSeed(d, rec, disbursedOn, d.businessDate, paidItems);
  return rec;
}

export function seed(): DB {
  const d = emptyDb(SEED_BUSINESS_DATE);
  const salaried = (income: number, debt: number): Profile => ({
    employmentType: 'SALARIED', occupation: 'Accountant', employerName: 'Saigon Trading Co.', monthlyIncome: income,
    existingMonthlyDebt: debt, currentAddressSameAsId: true, currentAddress: '',
  });

  const khoaPersona = PERSONAS.find((p) => p.key === 'khoa')!;
  const khoa = verifiedCustomer(d, '0902000001', 'khoa@example.test', 'khoa', khoaPersona.ocr, { ...salaried(18_000_000, 0), occupation: 'Sales manager' });
  seededLoan(d, khoa, 60_000_000, 12, 19, '2026-07-01', [1, 2, 3]);
  d.creditOverdue.push(khoaPersona.ocr.idNumber);

  verifiedCustomer(d, '0902000002', 'quynh@example.test', null, {
    fullName: 'TRUONG NGOC QUYNH', idNumber: '079194012345', dateOfBirth: '1994-10-02', gender: 'FEMALE', expiryDate: '2039-10-02',
    address: '14 Ly Tu Trong, Ben Thanh Ward, District 1, Ho Chi Minh City',
  }, salaried(30_000_000, 2_000_000));

  const phuc = verifiedCustomer(d, '0902000003', 'phuc@example.test', null, {
    fullName: 'MAI HOANG PHUC', idNumber: '079091013456', dateOfBirth: '1991-01-20', gender: 'MALE', expiryDate: '2036-01-20',
    address: '210 Nguyen Thi Minh Khai, Ward 6, District 3, Ho Chi Minh City',
  }, { ...salaried(20_000_000, 0), occupation: 'Software engineer', employerName: 'Thu Duc Tech JSC' });
  seededLoan(d, phuc, 120_000_000, 24, 16, '2026-08-10', [1, 2, 3]);

  d.notifications = [];
  d.mailbox = [];
  return d;
}

registerSeed(seed);

export const SEED_ACCOUNTS = [
  { phone: '0902000001', name: 'Bui Dang Khoa', note: 'Loan 14 days overdue → new loan rejected (OVERDUE_EXISTING)' },
  { phone: '0902000002', name: 'Truong Ngoc Quynh', note: 'Verified, no loans, score 770 (grade A)' },
  { phone: '0902000003', name: 'Mai Hoang Phuc', note: 'Verified, Personal Loan active and up to date' },
];
