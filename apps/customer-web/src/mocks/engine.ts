/**
 * Business logic of the mock: A's own rules, plus simulated B (KYC, scoring, decisions, appraisal)
 * and C (contracts, disbursement, repayment, EOD). Every cross-app change goes through a task with
 * a delay, so the UI sees the same eventual consistency as with Kafka.
 */
import { formatDate, formatVND } from '@lendflow/ui';
import type {
  Assessment,
  CollateralView,
  Contract,
  DocumentItem,
  LoanApplication,
  NotificationItem,
  OnboardingDocType,
  OnboardingView,
  Product,
  Quote,
  ScheduleItem,
  SettlementQuote,
} from '../api/types';
import { msg } from '../shared/messages';
import { REASON_TEXT } from '../shared/status';
import {
  COLLATERAL_RULES,
  EKYC,
  OTP,
  addDays,
  addMonths,
  daysBetween,
  debtGroupOf,
  emiOf,
  feeOf,
  gradeOf,
  rateFor,
  requiredOnboardingDocs,
} from '../shared/rules';
import {
  type AppRec,
  type ChallengeRec,
  type CollateralRec,
  type ContractRec,
  type CustomerRec,
  type DB,
  type DocRec,
  type ItemRec,
  type TaskKind,
  nextId,
  nowIso,
} from './db';
import { personaByKey } from './personas';

export const SYNC_MS = 1200;
export const DELAYED_SYNC_MS = 30_000;

/* ---------------- errors ---------------- */
export class MockError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>, public details?: Record<string, unknown>) {
    super(message);
  }
}
export const fail = (status: number, code: string, message: string, fields?: Record<string, string>, details?: Record<string, unknown>): never => {
  throw new MockError(status, code, message, fields, details);
};

/* ---------------- notifications, mail, tasks ---------------- */
export function notify(d: DB, customerId: string, title: string, body: string, link: string | null = null) {
  d.notifications.unshift({ id: nextId(d, 'NTF'), customerId, at: nowIso(), title, body, read: false, link });
}
export function sendMail(d: DB, to: string, subject: string, body: string) {
  d.mailbox.unshift({ id: nextId(d, 'MAIL'), to, subject, body, at: nowIso() });
  d.mailbox = d.mailbox.slice(0, 50);
}
export function enqueue(d: DB, kind: TaskKind, entity: string, payload: Record<string, unknown> = {}, delay?: number) {
  const ms = delay ?? (d.settings.eventDelay ? DELAYED_SYNC_MS : SYNC_MS);
  d.tasks.push({ id: nextId(d, 'TSK'), dueAt: Date.now() + ms, kind, entity, payload });
}
export const isSyncing = (d: DB, entity: string) => d.tasks.some((t) => t.entity === entity);

/** Runs tasks whose time has come. Returns true when something changed. */
export function runDueTasks(d: DB): boolean {
  const now = Date.now();
  const due = d.tasks.filter((t) => t.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt);
  if (!due.length) return false;
  d.tasks = d.tasks.filter((t) => t.dueAt > now);
  for (const t of due) {
    try {
      HANDLERS[t.kind](d, t.entity, t.payload);
    } catch (e) {
      console.warn('[mock] task failed', t.kind, e);
    }
  }
  return true;
}

/* ---------------- OTP ---------------- */

/**
 * The same local flag the real service reads as `OTP_MODE`: `random` is the real thing, `fixed`
 * always issues `VITE_OTP_CODE`, and `off` asks for no code at all when registering.
 */
export const OTP_MODE: 'random' | 'fixed' | 'off' =
  import.meta.env.VITE_OTP_MODE === 'off' ? 'off'
    : import.meta.env.VITE_OTP_MODE === 'fixed' ? 'fixed'
      : 'random';
export const OTP_CODE = /^\d{6}$/.test(import.meta.env.VITE_OTP_CODE ?? '')
  ? (import.meta.env.VITE_OTP_CODE as string)
  : '123456';

/** The code this environment can be told, or null when codes are random and secret. */
export const knownOtpCode = (d: DB) => (d.settings.fixedOtp ? '123456' : OTP_MODE === 'random' ? null : OTP_CODE);
const skipsOtp = (ch: ChallengeRec) => OTP_MODE === 'off' && ch.purpose === 'REGISTER';
const freshCode = (d: DB) => knownOtpCode(d) ?? String(Math.floor(100000 + Math.random() * 900000));

export function newChallenge(d: DB, purpose: ChallengeRec['purpose'], subject: string, phone: string, email: string): ChallengeRec {
  const code = freshCode(d);
  const now = Date.now();
  const ch: ChallengeRec = {
    id: nextId(d, 'OTP'), purpose, subject, phone, code, sentAt: now,
    expiresAt: now + OTP.validitySeconds * 1000, wrong: 0, lockedUntil: null, sends: [now], used: false,
  };
  d.challenges = d.challenges.filter((c) => !(c.subject === subject && c.purpose === purpose && !c.used));
  d.challenges.push(ch);
  deliverOtp(d, ch, email);
  return ch;
}
function deliverOtp(d: DB, ch: ChallengeRec, email: string) {
  const what = ch.purpose === 'REGISTER' ? 'verify your mobile number' : `sign contract ${ch.subject}`;
  sendMail(d, email, `Your LendFlow code: ${ch.code}`, `Use ${ch.code} to ${what}. The code expires in 2 minutes. SMS to ${ch.phone} (simulated).`);
}
export function resendChallenge(d: DB, ch: ChallengeRec, email: string) {
  const now = Date.now();
  if (ch.lockedUntil && ch.lockedUntil > now) fail(423, 'OTP_LOCKED', msg('OTP_LOCKED', { until: clock(ch.lockedUntil) }));
  const wait = Math.ceil((ch.sentAt + OTP.resendAfterSeconds * 1000 - now) / 1000);
  if (wait > 0) fail(429, 'OTP_RESEND_TOO_SOON', msg('OTP_RESEND_TOO_SOON', { seconds: wait }), undefined, { retryAfterSeconds: wait });
  const recent = ch.sends.filter((s) => s > now - 15 * 60_000);
  if (recent.length >= OTP.maxResendsPer15Min + 1) {
    fail(429, 'OTP_RESEND_LIMIT', msg('OTP_RESEND_LIMIT', { until: clock(recent[0] + 15 * 60_000) }));
  }
  ch.code = freshCode(d);
  ch.sentAt = now;
  ch.expiresAt = now + OTP.validitySeconds * 1000;
  ch.sends.push(now);
  deliverOtp(d, ch, email);
}
export function verifyChallenge(ch: ChallengeRec, code: string) {
  const now = Date.now();
  if (skipsOtp(ch)) {
    if (ch.used) fail(409, 'INVALID_TRANSITION', msg('INVALID_TRANSITION'));
    ch.used = true;
    return;
  }
  if (!/^\d{6}$/.test(code)) fail(422, 'OTP_FORMAT', msg('OTP_FORMAT'), { code: msg('OTP_FORMAT') });
  if (ch.lockedUntil && ch.lockedUntil > now) fail(423, 'OTP_LOCKED', msg('OTP_LOCKED', { until: clock(ch.lockedUntil) }));
  if (ch.used) fail(409, 'INVALID_TRANSITION', msg('INVALID_TRANSITION'));
  if (now > ch.expiresAt) fail(422, 'OTP_EXPIRED', msg('OTP_EXPIRED'));
  if (code !== ch.code) {
    ch.wrong += 1;
    if (ch.wrong >= OTP.maxWrongAttempts) {
      ch.lockedUntil = now + OTP.lockMinutes * 60_000;
      fail(423, 'OTP_LOCKED', msg('OTP_LOCKED', { until: clock(ch.lockedUntil) }));
    }
    fail(422, 'OTP_INVALID', msg('OTP_INVALID', { left: OTP.maxWrongAttempts - ch.wrong }));
  }
  ch.used = true;
}
export function resendState(d: DB, ch: ChallengeRec) {
  const now = Date.now();
  const recent = ch.sends.filter((s) => s > now - 15 * 60_000).length;
  return {
    challengeId: ch.id,
    maskedPhone: maskPhone(ch.phone),
    expiresInSeconds: Math.max(0, Math.ceil((ch.expiresAt - now) / 1000)),
    resendAvailableInSeconds: Math.max(0, Math.ceil((ch.sentAt + OTP.resendAfterSeconds * 1000 - now) / 1000)),
    resendsLeft: Math.max(0, OTP.maxResendsPer15Min + 1 - recent),
    code: knownOtpCode(d),
    autoVerify: skipsOtp(ch),
  };
}

/** What `GET /api/auth/otp-settings` answers in mock mode. */
export function otpSettings(d: DB) {
  const code = knownOtpCode(d);
  return { mode: code ? (OTP_MODE === 'off' ? 'off' : 'fixed') : 'random', code, autoVerify: OTP_MODE === 'off' };
}
export const maskPhone = (p: string) => `${p.slice(0, 3)}****${p.slice(-3)}`;
const clock = (ms: number) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));

/* ---------------- onboarding view ---------------- */
export function docView(r: DocRec): DocumentItem {
  return { id: r.id, type: r.type, fileName: r.fileName, size: r.size, contentType: r.contentType, uploadedAt: r.uploadedAt, afterInfoRequest: r.afterInfoRequest, scanStatus: r.scanStatus ?? 'CLEAN', review: r.review ?? null };
}

export function onboardingView(d: DB, c: CustomerRec): OnboardingView {
  const today = d.businessDate;
  const failuresToday = c.ekyc.faceFailures.date === today ? c.ekyc.faceFailures.count : 0;
  return {
    status: c.status,
    ekyc: {
      idCard: c.ekyc.idCard && {
        ocr: c.ekyc.idCard.ocr, manualData: c.ekyc.idCard.manualData, confirmed: c.ekyc.idCard.confirmed,
        frontFileName: c.ekyc.idCard.frontFileName, backFileName: c.ekyc.idCard.backFileName,
      },
      selfie: c.ekyc.selfie,
      ocrFailures: c.ekyc.ocrFailures,
      canEnterManually: c.ekyc.ocrFailures >= EKYC.ocrFailuresBeforeManual,
      faceAttemptsLeftToday: Math.max(0, EKYC.maxFaceFailuresPerDay - failuresToday),
      lockedUntil: c.status === 'EKYC_LOCKED' ? c.ekyc.lockedUntil : null,
      reviewFlags: c.ekyc.flags,
    },
    profile: c.profile,
    documents: d.documents.filter((x) => x.customerId === c.id && !x.collateralId && !x.deleted).map(docView),
    requiredDocTypes: requiredOnboardingDocs(c.profile),
    infoRequest: c.infoRequest,
    rejection: c.rejection,
    submittedAt: c.submittedAt,
    verifiedAt: c.verifiedAt,
    syncing: isSyncing(d, c.id),
  };
}

/* ---------------- scoring (B) ---------------- */
export function scoreOf(c: CustomerRec): number {
  const p = personaByKey(c.persona);
  if (p) return p.score;
  const income = c.profile?.monthlyIncome ?? 0;
  return Math.max(300, Math.min(850, 560 + Math.floor(income / 1_000_000) * 7));
}
export function hasOverdue(d: DB, c: CustomerRec): boolean {
  const idNo = c.ekyc.idCard?.ocr.idNumber;
  if (idNo && d.creditOverdue.includes(idNo)) return true;
  return d.contracts.some((k) => k.customerId === c.id && k.status === 'OVERDUE');
}

export function quoteFor(d: DB, c: CustomerRec, product: Product, amount: number, termMonths: number): Quote {
  const grade = gradeOf(scoreOf(c));
  const rate = rateFor(product, grade) ?? rateFor(product, 'D')!;
  const emi = emiOf(amount, rate, termMonths);
  const items = buildSchedule(amount, rate, termMonths, addMonths(d.businessDate, 1, 28));
  const totalInterest = items.reduce((s, i) => s + i.interest, 0);
  const fee = feeOf(amount);
  return { rate, emi, totalInterest, totalPayable: amount + totalInterest, fee, netAmount: amount - fee, indicativeGrade: grade };
}

function assess(d: DB, c: CustomerRec, app: AppRec): Assessment {
  const score = scoreOf(c);
  const grade = gradeOf(score);
  const rate = rateFor(app.product, grade) ?? 0;
  const emi = rate ? emiOf(app.amount, rate, app.termMonths) : 0;
  const income = Math.max(1, c.profile?.monthlyIncome ?? 1);
  const dti = Math.round((((c.profile?.existingMonthlyDebt ?? 0) + emi) / income) * 1000) / 10;
  const base = { score, grade, dti };
  if (hasOverdue(d, c)) return { ...base, outcome: 'AUTO_REJECTED', reasonCodes: ['OVERDUE_EXISTING'] };
  if (grade === 'E') return { ...base, outcome: 'AUTO_REJECTED', reasonCodes: ['LOW_SCORE'] };
  if (dti > 50) return { ...base, outcome: 'AUTO_REJECTED', reasonCodes: ['DTI_TOO_HIGH'] };
  if (app.product !== 'SL' && (grade === 'A' || grade === 'B') && dti <= 40 && app.amount <= 50_000_000) {
    return { ...base, outcome: 'AUTO_APPROVED', reasonCodes: [] };
  }
  const flags: string[] = [];
  if (dti > 40) flags.push('DTI_40_50');
  if (grade === 'C' || grade === 'D') flags.push('GRADE_C_D');
  if (app.amount > 50_000_000) flags.push('AMOUNT_OVER_50M');
  if (app.product === 'SL') flags.push('SECURED');
  return { ...base, outcome: 'MANUAL_REVIEW', reasonCodes: flags };
}

/* ---------------- schedule (C) ---------------- */
export function buildSchedule(principal: number, rate: number, n: number, firstDue: string): ItemRec[] {
  const r = rate / 100 / 12;
  const emi = emiOf(principal, rate, n);
  const items: ItemRec[] = [];
  let bal = principal;
  for (let k = 1; k <= n; k++) {
    const interest = Math.round(bal * r);
    let p = emi - interest;
    if (k === n || p > bal) p = bal;
    items.push({ no: k, dueDate: addMonths(firstDue, k - 1, 28), principal: p, interest, paidPrincipal: 0, paidInterest: 0 });
    bal -= p;
  }
  return items;
}
const unpaid = (i: ItemRec) => i.principal + i.interest - i.paidPrincipal - i.paidInterest;
const itemStatus = (i: ItemRec, today: string): ScheduleItem['status'] => {
  if (unpaid(i) <= 0) return 'PAID';
  if (i.dueDate < today) return 'OVERDUE';
  if (i.dueDate === today) return 'DUE';
  if (i.paidPrincipal + i.paidInterest > 0) return 'PARTIAL';
  return 'UPCOMING';
};

function outstandingPrincipal(k: ContractRec) {
  return k.items.reduce((s, i) => s + i.principal - i.paidPrincipal, 0);
}
function nextUnpaid(k: ContractRec, today: string) {
  return k.items.find((i) => unpaid(i) > 0 && i.dueDate >= today) ?? null;
}
function totalOutstanding(k: ContractRec, today: string) {
  const next = nextUnpaid(k, today);
  const interestDue = k.items.filter((i) => unpaid(i) > 0 && (i.dueDate < today || (next && i.no <= next.no))).reduce((s, i) => s + i.interest - i.paidInterest, 0);
  return outstandingPrincipal(k) + interestDue + (k.penaltyAccrued - k.penaltyPaid);
}
function overdueAmount(k: ContractRec, today: string) {
  return k.items.filter((i) => i.dueDate < today).reduce((s, i) => s + unpaid(i), 0) + (k.penaltyAccrued - k.penaltyPaid);
}

export function settlementQuote(d: DB, k: ContractRec): SettlementQuote {
  const today = d.businessDate;
  const op = outstandingPrincipal(k);
  const overdueItems = k.items.filter((i) => i.dueDate < today && unpaid(i) > 0);
  const overdueInterest = overdueItems.reduce((s, i) => s + i.interest - i.paidInterest, 0);
  const lastDue = [...k.items].reverse().find((i) => i.dueDate < today)?.dueDate ?? k.disbursedAt ?? today;
  const accrued = Math.round((op * k.rate) / 100 / 365 * Math.max(0, daysBetween(lastDue, today)));
  const penalty = k.penaltyAccrued - k.penaltyPaid;
  const feeRate = k.disbursedAt && today < addMonths(k.disbursedAt, 12) ? 3 : 1;
  const fee = Math.round((op * feeRate) / 100);
  return {
    asOf: today, outstandingPrincipal: op, accruedInterest: accrued + overdueInterest, overdueAmount: overdueAmount(k, today),
    penalty, feeRate, fee, total: op + accrued + overdueInterest + penalty + fee,
  };
}

/** Allocates a payment: penalty → overdue interest → overdue principal → current interest → current principal. */
export function allocate(k: ContractRec, amount: number, today: string) {
  let rem = amount;
  const a = { penalty: 0, overdueInterest: 0, overduePrincipal: 0, interest: 0, principal: 0 };
  const take = (max: number) => { const x = Math.max(0, Math.min(rem, max)); rem -= x; return x; };
  a.penalty = take(k.penaltyAccrued - k.penaltyPaid);
  k.penaltyPaid += a.penalty;
  const overdue = k.items.filter((i) => i.dueDate < today && unpaid(i) > 0);
  for (const i of overdue) { const x = take(i.interest - i.paidInterest); i.paidInterest += x; a.overdueInterest += x; }
  for (const i of overdue) { const x = take(i.principal - i.paidPrincipal); i.paidPrincipal += x; a.overduePrincipal += x; }
  for (const i of k.items.filter((i) => i.dueDate >= today && unpaid(i) > 0)) {
    const xi = take(i.interest - i.paidInterest); i.paidInterest += xi; a.interest += xi;
    const xp = take(i.principal - i.paidPrincipal); i.paidPrincipal += xp; a.principal += xp;
    if (rem <= 0) break;
  }
  return a;
}

/** Daily end-of-day for one contract (C). */
function eodContract(d: DB, k: ContractRec, today: string) {
  if (k.status !== 'ACTIVE' && k.status !== 'OVERDUE') return;
  const overdueItems = k.items.filter((i) => i.dueDate < today && unpaid(i) > 0);
  const overduePrincipal = overdueItems.reduce((s, i) => s + i.principal - i.paidPrincipal, 0);
  if (overduePrincipal > 0) k.penaltyAccrued += Math.round((overduePrincipal * k.rate * 1.5) / 100 / 365);
  const prevStatus = k.status;
  const prevGroup = k.debtGroup;
  k.dpd = overdueItems.length ? daysBetween(overdueItems[0].dueDate, today) : 0;
  k.debtGroup = debtGroupOf(k.dpd);
  k.status = k.dpd > 0 ? 'OVERDUE' : 'ACTIVE';
  const c = d.customers.find((x) => x.id === k.customerId);
  if (k.status === 'OVERDUE' && prevStatus !== 'OVERDUE') {
    notify(d, k.customerId, 'Payment overdue', `Your payment for ${k.contractNo} is overdue. Pay now to avoid further late charges.`, `/app/contracts/${k.contractNo}`);
    if (c) sendMail(d, c.email, `Payment overdue on ${k.contractNo}`, 'Your instalment is overdue. Late interest of 150% of your loan rate applies to the overdue principal.');
  } else if (k.debtGroup !== prevGroup && k.debtGroup > 1) {
    notify(d, k.customerId, 'Loan still overdue', `${k.contractNo} is now ${k.dpd} days overdue.`, `/app/contracts/${k.contractNo}`);
  }
  const reminder = k.items.find((i) => unpaid(i) > 0 && daysBetween(today, i.dueDate) === 3);
  if (reminder) notify(d, k.customerId, 'Payment due soon', `Instalment ${reminder.no} of ${formatVND(unpaid(reminder))} is due on ${formatDate(reminder.dueDate)}.`, `/app/contracts/${k.contractNo}`);
}

/** Moves the business date forward one day at a time, running EOD in A, B and C. */
export function advanceBusinessDate(d: DB, days: number) {
  for (let n = 0; n < days; n++) {
    const today = addDays(d.businessDate, 1);
    d.businessDate = today;
    for (const c of d.customers) {
      if (c.status === 'EKYC_LOCKED' && c.ekyc.lockedUntil && c.ekyc.lockedUntil <= today) {
        c.status = 'PHONE_VERIFIED';
        c.ekyc.faceFailures = { date: today, count: 0 };
        c.ekyc.lockedUntil = null;
        notify(d, c.id, 'Identity check unlocked', 'You can try the identity check again.', '/app/onboarding/identity');
      }
    }
    for (const a of d.applications) {
      if (a.status === 'COUNTER_OFFERED' && a.offer && a.offer.expiresOn < today) {
        setAppStatus(a, 'CANCELLED', 'Offer expired');
        notify(d, a.customerId, 'Offer expired', `The offer for ${a.id} has expired.`, `/app/loans/applications/${a.id}`);
      }
    }
    for (const k of d.contracts) {
      if (k.status === 'PENDING_SIGNATURE' && k.signDeadline < today) {
        k.status = 'EXPIRED';
        notify(d, k.customerId, 'Contract expired', `Contract ${k.contractNo} was not signed in time and has expired.`, `/app/contracts/${k.contractNo}`);
      }
      eodContract(d, k, today);
    }
    for (const col of d.collaterals) {
      if (col.status === 'APPRAISED' && col.appraisal && col.appraisal.validUntil < today) {
        const k = d.contracts.find((x) => x.collateralId === col.id);
        if (!k || k.status === 'PENDING_SIGNATURE' || k.status === 'EXPIRED') col.status = 'EXPIRED';
      }
    }
  }
}

/* ---------------- views ---------------- */
export function collateralView(d: DB, col: CollateralRec | undefined | null): CollateralView | null {
  if (!col) return null;
  return {
    id: col.id, type: col.type, description: col.description, estimatedValue: col.estimatedValue, ownership: col.ownership,
    manufactureYear: col.manufactureYear, status: col.status,
    documents: d.documents.filter((x) => x.collateralId === col.id && !x.deleted).map(docView),
    appraisal: col.appraisal, rejectionReason: col.rejectionReason, pledge: col.pledge, releasedAt: col.releasedAt,
  };
}
export function applicationView(d: DB, a: AppRec): LoanApplication {
  return {
    id: a.id, product: a.product, amount: a.amount, termMonths: a.termMonths, purpose: a.purpose, status: a.status,
    createdAt: a.createdAt, updatedAt: a.updatedAt, quote: a.quote, assessment: a.assessment, decision: a.decision, offer: a.offer,
    collateral: collateralView(d, d.collaterals.find((c) => c.id === a.collateralId)),
    contractNo: a.contractNo, history: a.history,
    syncing: isSyncing(d, a.id) || (!!a.collateralId && isSyncing(d, a.collateralId)),
  };
}
export function contractView(d: DB, k: ContractRec): Contract {
  const today = d.businessDate;
  const next = nextUnpaid(k, today);
  const firstOverdue = k.items.find((i) => i.dueDate < today && unpaid(i) > 0);
  const live = k.status === 'ACTIVE' || k.status === 'OVERDUE';
  return {
    contractNo: k.contractNo, applicationId: k.applicationId, product: k.product, principal: k.principal, rate: k.rate,
    termMonths: k.termMonths, fee: k.fee, netAmount: k.netAmount, emi: k.emi, status: k.status, createdAt: k.createdAt,
    signDeadline: k.signDeadline, signedAt: k.signedAt, disbursedAt: k.disbursedAt, firstDueDate: k.firstDueDate,
    outstandingPrincipal: outstandingPrincipal(k),
    totalOutstanding: live ? totalOutstanding(k, today) : 0,
    overdueAmount: live ? overdueAmount(k, today) : 0,
    penaltyAccrued: k.penaltyAccrued - k.penaltyPaid,
    dpd: k.dpd, debtGroup: k.debtGroup,
    nextDue: live && (firstOverdue ?? next)
      ? { dueDate: (firstOverdue ?? next)!.dueDate, amount: firstOverdue ? overdueAmount(k, today) : unpaid(next!) }
      : null,
    schedule: k.items.map((i) => ({
      no: i.no, dueDate: i.dueDate, principal: i.principal, interest: i.interest, amount: i.principal + i.interest,
      paidAmount: i.paidPrincipal + i.paidInterest, status: k.disbursedAt ? itemStatus(i, today) : 'UPCOMING',
    })),
    payments: d.payments.filter((p) => p.contractNo === k.contractNo).map((p) => ({
      id: p.id, type: p.type, amount: p.amount, createdAt: p.createdAt, status: p.status, allocation: p.allocation,
    })),
    collateral: collateralView(d, d.collaterals.find((c) => c.id === k.collateralId)),
    syncing: isSyncing(d, k.contractNo),
  };
}
export function notificationView(n: { id: string; at: string; title: string; body: string; read: boolean; link: string | null }): NotificationItem {
  return { id: n.id, at: n.at, title: n.title, body: n.body, read: n.read, link: n.link };
}

export function setAppStatus(a: AppRec, status: AppRec['status'], note?: string) {
  a.status = status;
  a.updatedAt = nowIso();
  a.history.push({ status, at: a.updatedAt, note });
}

/* ---------------- simulated B and C (task handlers) ---------------- */
const HANDLERS: Record<TaskKind, (d: DB, entity: string, p: Record<string, unknown>) => void> = {
  B_KYC_AUTO(d, id) {
    const c = d.customers.find((x) => x.id === id);
    if (!c || c.status !== 'UNDER_REVIEW') return;
    if (c.aml === 'BLACKLIST') {
      c.status = 'REJECTED';
      c.rejection = { reasonCode: 'AML_BLACKLIST', message: REASON_TEXT.AML_BLACKLIST };
      notify(d, c.id, 'Application not approved', REASON_TEXT.AML_BLACKLIST, '/app/onboarding/status');
      sendMail(d, c.email, 'Your LendFlow application', REASON_TEXT.AML_BLACKLIST);
    }
  },
  B_KYC_DECISION(d, id, p) {
    const c = d.customers.find((x) => x.id === id);
    if (!c || c.status !== 'UNDER_REVIEW') return;
    const decision = p.decision as 'VERIFIED' | 'REJECTED' | 'INFO_REQUESTED';
    if (decision === 'VERIFIED') {
      c.status = 'VERIFIED';
      c.verifiedAt = nowIso();
      c.infoRequest = null;
      notify(d, c.id, 'Your account is verified', 'You can now apply for a loan.', '/app/loans/apply');
      sendMail(d, c.email, 'Welcome to LendFlow — your account is verified', 'Your identity has been verified. You can now apply for a loan.');
    } else if (decision === 'REJECTED') {
      const code = String(p.reasonCode ?? 'OTHER');
      c.status = 'REJECTED';
      c.rejection = { reasonCode: code, message: REASON_TEXT[code] ?? REASON_TEXT.OTHER };
      notify(d, c.id, 'Application not approved', c.rejection.message, '/app/onboarding/status');
      sendMail(d, c.email, 'Your LendFlow application', c.rejection.message);
    } else {
      c.infoRequestRounds += 1;
      c.status = 'INFO_REQUESTED';
      c.infoRequest = { docTypes: p.docTypes as OnboardingDocType[], note: String(p.note ?? ''), requestedAt: nowIso(), round: c.infoRequestRounds };
      d.documents.filter((x) => x.customerId === c.id).forEach((x) => (x.afterInfoRequest = false));
      notify(d, c.id, 'More information needed', 'The bank needs more documents to verify your account.', '/app/onboarding/status');
      sendMail(d, c.email, 'Action needed: more documents', `The bank asked for more documents. Note from the officer: ${c.infoRequest.note}`);
    }
  },
  B_ASSESS(d, id) {
    const a = d.applications.find((x) => x.id === id);
    const c = a && d.customers.find((x) => x.id === a.customerId);
    if (!a || !c || a.status !== 'SUBMITTED') return;
    a.assessment = assess(d, c, a);
    if (a.assessment.outcome === 'AUTO_REJECTED') {
      const code = a.assessment.reasonCodes[0];
      a.decision = { amount: a.amount, termMonths: a.termMonths, rate: 0, fee: 0, decidedAt: nowIso(), reasonCode: code, message: REASON_TEXT[code] };
      setAppStatus(a, 'REJECTED', 'Automatic decision');
      notify(d, c.id, 'Loan application not approved', REASON_TEXT[code], `/app/loans/applications/${a.id}`);
    } else if (a.assessment.outcome === 'AUTO_APPROVED') {
      approve(d, a, a.amount, a.termMonths, 'Automatic approval');
    } else {
      setAppStatus(a, 'MANUAL_REVIEW', 'Sent to a credit officer');
      if (a.collateralId) {
        const col = d.collaterals.find((x) => x.id === a.collateralId);
        if (col && col.status === 'DECLARED') col.status = 'UNDER_APPRAISAL';
      }
    }
  },
  B_DECISION(d, id, p) {
    const a = d.applications.find((x) => x.id === id);
    if (!a || !['MANUAL_REVIEW', 'ESCALATED'].includes(a.status)) return;
    const outcome = p.outcome as 'APPROVED' | 'REJECTED' | 'COUNTER_OFFERED' | 'ESCALATED';
    if (outcome === 'ESCALATED') { setAppStatus(a, 'ESCALATED', 'Escalated to a credit manager'); return; }
    if (outcome === 'APPROVED') { approve(d, a, a.amount, a.termMonths, 'Approved by a credit officer'); return; }
    if (outcome === 'REJECTED') {
      const code = String(p.reasonCode ?? 'BANKER_DECLINED');
      a.decision = { amount: a.amount, termMonths: a.termMonths, rate: 0, fee: 0, decidedAt: nowIso(), reasonCode: code, message: REASON_TEXT[code] ?? REASON_TEXT.BANKER_DECLINED };
      setAppStatus(a, 'REJECTED', 'Declined by a credit officer');
      notify(d, a.customerId, 'Loan application not approved', a.decision.message!, `/app/loans/applications/${a.id}`);
      return;
    }
    const amount = Number(p.amount);
    const term = Number(p.termMonths);
    const rate = a.quote.rate;
    a.offer = { amount, termMonths: term, rate, emi: emiOf(amount, rate, term), expiresOn: addDays(d.businessDate, 7) };
    setAppStatus(a, 'COUNTER_OFFERED', `Counter-offer: ${formatVND(amount)} over ${term} months`);
    notify(d, a.customerId, 'You have a new offer', `We can offer ${formatVND(amount)} over ${term} months. Reply by ${formatDate(a.offer.expiresOn)}.`, `/app/loans/applications/${a.id}`);
  },
  B_OFFER_RESPONSE(d, id, p) {
    const a = d.applications.find((x) => x.id === id);
    if (!a || a.status !== 'COUNTER_OFFERED' || !a.offer) return;
    if (p.accept) {
      const { amount, termMonths } = a.offer;
      a.amount = amount; a.termMonths = termMonths;
      approve(d, a, amount, termMonths, 'Offer accepted by customer');
    } else {
      setAppStatus(a, 'CANCELLED', 'Offer declined by customer');
    }
  },
  B_APPRAISE(d, id, p) {
    const col = d.collaterals.find((x) => x.id === id);
    if (!col || col.status !== 'UNDER_APPRAISAL') return;
    if (p.outcome === 'REJECTED') {
      col.status = 'REJECTED';
      col.rejectionReason = String(p.reason ?? 'Collateral not eligible');
      notify(d, col.customerId, 'Collateral not accepted', `The appraisal of your collateral was not successful: ${col.rejectionReason}.`, `/app/loans/applications/${col.applicationId}`);
      return;
    }
    const value = Number(p.value);
    const rule = COLLATERAL_RULES[col.type];
    col.status = 'APPRAISED';
    col.appraisal = {
      value, maxLtv: rule.maxLtv, maxAmount: Math.floor((value * rule.maxLtv) / 100 / 10_000_000) * 10_000_000,
      validUntil: addMonths(d.businessDate, rule.validityMonths), appraisedAt: nowIso(), note: String(p.note ?? ''),
    };
    notify(d, col.customerId, 'Collateral appraised', `Your ${col.type === 'CAR' ? 'car' : 'property'} was appraised at ${formatVND(value)}.`, `/app/loans/applications/${col.applicationId}`);
  },
  C_CREATE_CONTRACT(d, appId) {
    const a = d.applications.find((x) => x.id === appId);
    const c = a && d.customers.find((x) => x.id === a.customerId);
    if (!a || !c || a.status !== 'APPROVED' || a.contractNo || !a.decision) return;
    const { amount, termMonths, rate, fee } = a.decision;
    const contractNo = nextId(d, 'LN');
    const k: ContractRec = {
      contractNo, applicationId: a.id, customerId: c.id, product: a.product, principal: amount, rate, termMonths, fee,
      netAmount: amount - fee, emi: emiOf(amount, rate, termMonths), status: 'PENDING_SIGNATURE', createdAt: nowIso(),
      createdOn: d.businessDate, signDeadline: addDays(d.businessDate, 7), signedAt: null, disbursedAt: null, firstDueDate: null,
      items: buildSchedule(amount, rate, termMonths, addMonths(d.businessDate, 1, 28)), penaltyAccrued: 0, penaltyPaid: 0,
      dpd: 0, debtGroup: 1, collateralId: a.collateralId, settledOn: null,
    };
    d.contracts.push(k);
    a.contractNo = contractNo;
    a.updatedAt = nowIso();
    notify(d, c.id, 'Your contract is ready to sign', `Review and sign contract ${contractNo} by ${formatDate(k.signDeadline)}.`, `/app/contracts/${contractNo}`);
    sendMail(d, c.email, `Contract ${contractNo} is ready to sign`, `Sign your loan contract in the LendFlow app by ${formatDate(k.signDeadline)}.`);
  },
  C_SIGN_ACK(d, no, p) {
    const k = d.contracts.find((x) => x.contractNo === no);
    if (!k || k.status !== 'PENDING_SIGNATURE') return;
    k.status = 'SIGNED';
    k.signedAt = String(p.signedAt);
    notify(d, k.customerId, 'Contract signed', `We received your signature on ${no}. We'll let you know when the money is sent.`, `/app/contracts/${no}`);
  },
  C_PLEDGE(d, no, p) {
    const k = d.contracts.find((x) => x.contractNo === no);
    const col = k && d.collaterals.find((x) => x.id === k.collateralId);
    if (!k || !col || col.status !== 'APPRAISED') return;
    col.status = 'PLEDGED';
    col.pledge = { registrationNo: String(p.registrationNo), registeredAt: d.businessDate };
    notify(d, k.customerId, 'Collateral registered', `Your collateral was registered as security for ${no}.`, `/app/contracts/${no}`);
  },
  C_DISBURSE(d, no) {
    const k = d.contracts.find((x) => x.contractNo === no);
    const c = k && d.customers.find((x) => x.id === k.customerId);
    if (!k || !c || k.status !== 'SIGNED') return;
    disburse(k, d.businessDate);
    notify(d, c.id, 'Money sent', `${formatVND(k.netAmount)} has been sent to your account. First payment due ${formatDate(k.firstDueDate)}.`, `/app/contracts/${no}`);
    sendMail(d, c.email, `Your loan ${no} has been disbursed`, `${formatVND(k.netAmount)} has been sent to your account.`);
  },
  C_PAYMENT(d, _no, p) {
    const pay = d.payments.find((x) => x.id === p.paymentId);
    const k = pay && d.contracts.find((x) => x.contractNo === pay.contractNo);
    if (!pay || !k || pay.status !== 'PROCESSING') return;
    const today = d.businessDate;
    if (pay.type === 'SETTLEMENT') {
      const q = settlementQuote(d, k);
      const overdue = k.items.filter((i) => i.dueDate < today && unpaid(i) > 0);
      const overdueInterest = overdue.reduce((s, i) => s + i.interest - i.paidInterest, 0);
      const overduePrincipal = overdue.reduce((s, i) => s + i.principal - i.paidPrincipal, 0);
      pay.allocation = {
        penalty: q.penalty, overdueInterest, overduePrincipal,
        interest: q.accruedInterest - overdueInterest, principal: q.outstandingPrincipal - overduePrincipal, fee: q.fee,
      };
      k.penaltyPaid = k.penaltyAccrued;
      // Future interest is not charged after early settlement; accrued interest is paid above.
      k.items.forEach((i) => { i.paidPrincipal = i.principal; if (i.dueDate < today) i.paidInterest = i.interest; else i.interest = i.paidInterest; });
      k.status = 'SETTLED';
      k.settledOn = today;
      k.dpd = 0; k.debtGroup = 1;
      notify(d, k.customerId, 'Loan settled', `${k.contractNo} is fully paid. Thank you!`, `/app/contracts/${k.contractNo}`);
    } else {
      pay.allocation = allocate(k, pay.amount, today);
      const overdueLeft = k.items.some((i) => i.dueDate < today && unpaid(i) > 0);
      k.dpd = overdueLeft ? k.dpd : 0;
      k.debtGroup = debtGroupOf(k.dpd);
      if (k.items.every((i) => unpaid(i) <= 0)) {
        k.status = 'CLOSED';
        notify(d, k.customerId, 'Loan closed', `You paid off ${k.contractNo}. Thank you!`, `/app/contracts/${k.contractNo}`);
      } else {
        if (!overdueLeft) k.status = 'ACTIVE';
        notify(d, k.customerId, 'Payment received', `We received ${formatVND(pay.amount)} for ${k.contractNo}.`, `/app/contracts/${k.contractNo}`);
      }
    }
    pay.status = 'COMPLETED';
    if (k.status !== 'OVERDUE') {
      const c = d.customers.find((x) => x.id === k.customerId);
      const idNo = c?.ekyc.idCard?.ocr.idNumber;
      if (idNo && !d.contracts.some((x) => x.customerId === k.customerId && x.status === 'OVERDUE')) {
        const persona = personaByKey(c?.persona);
        if (!persona?.overdueHistory) d.creditOverdue = d.creditOverdue.filter((x) => x !== idNo);
      }
    }
  },
  C_RELEASE(d, no) {
    const k = d.contracts.find((x) => x.contractNo === no);
    const col = k && d.collaterals.find((x) => x.id === k.collateralId);
    if (!k || !col || col.status !== 'PLEDGED' || !['SETTLED', 'CLOSED'].includes(k.status)) return;
    col.status = 'RELEASED';
    col.releasedAt = d.businessDate;
    notify(d, k.customerId, 'Collateral released', `Your collateral for ${no} has been released.`, `/app/contracts/${no}`);
  },
};

function approve(d: DB, a: AppRec, amount: number, termMonths: number, note: string) {
  const rate = a.offer?.rate ?? a.quote.rate;
  a.decision = { amount, termMonths, rate, fee: feeOf(amount), decidedAt: nowIso(), reasonCode: null, message: null };
  setAppStatus(a, 'APPROVED', note);
  notify(d, a.customerId, 'Loan approved', `Your loan of ${formatVND(amount)} is approved. We're preparing your contract.`, `/app/loans/applications/${a.id}`);
  enqueue(d, 'C_CREATE_CONTRACT', a.id);
}

export function disburse(k: ContractRec, today: string) {
  k.disbursedAt = today;
  k.firstDueDate = addMonths(today, 1, 28);
  k.items = buildSchedule(k.principal, k.rate, k.termMonths, k.firstDueDate);
  k.status = 'ACTIVE';
}

/** Used by the seed: lets a contract live through past days. */
export function runEodForSeed(d: DB, k: ContractRec, from: string, to: string, payItems: number[]) {
  let day = from;
  while (day < to) {
    day = addDays(day, 1);
    for (const i of k.items) {
      if (i.dueDate === day && payItems.includes(i.no)) allocate(k, unpaid(i), day);
    }
    eodContract({ ...d, notifications: [], mailbox: [] }, k, day);
  }
}
