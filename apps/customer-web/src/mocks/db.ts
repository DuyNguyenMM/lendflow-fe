/**
 * In-browser database for the mock customer API. Persisted in localStorage so a reload keeps state.
 * It holds A's own data plus what B and C would send back as events (the simulator plays B and C).
 */
import type {
  ApplicationStatus,
  CollateralStatus,
  CollateralType,
  ContractStatus,
  DocType,
  OcrData,
  OnboardingDocType,
  OnboardingStatus,
  Product,
  Profile,
  Quote,
  Assessment,
} from '../api/types';

export interface ChallengeRec {
  id: string;
  purpose: 'REGISTER' | 'SIGN';
  subject: string; // customerId or contractNo
  phone: string;
  code: string;
  sentAt: number;
  expiresAt: number;
  wrong: number;
  lockedUntil: number | null;
  sends: number[];
  used: boolean;
}

export interface CustomerRec {
  id: string;
  phone: string;
  email: string;
  password: string;
  status: OnboardingStatus;
  createdAt: string;
  persona: string | null;
  ekyc: {
    ocrFailures: number;
    idCard: null | { ocr: OcrData; extracted: OcrData | null; manualData: boolean; confirmed: boolean; frontFileName: string; backFileName: string };
    selfie: null | { faceScore: number; passed: boolean };
    faceFailures: { date: string; count: number };
    lockedUntil: string | null; // business date
    flags: string[];
  };
  aml: 'CLEAR' | 'PEP' | 'BLACKLIST';
  profile: Profile | null;
  infoRequest: null | { docTypes: OnboardingDocType[]; note: string; requestedAt: string; round: number };
  infoRequestRounds: number;
  rejection: null | { reasonCode: string; message: string };
  submittedAt: string | null;
  verifiedAt: string | null;
}

export interface DocRec {
  id: string;
  customerId: string;
  type: DocType;
  fileName: string;
  size: number;
  contentType: string;
  uploadedAt: string;
  afterInfoRequest: boolean;
  collateralId: string | null;
  deleted?: boolean;
  contentHash?: string;
  scanStatus?: 'PENDING' | 'CLEAN' | 'INFECTED';
  /** A banker's verdict on this one file, as the mock lab can set it. */
  review?: { verdict: 'ACCEPTED' | 'REJECTED'; reasonCode: string | null; reason: string; note: string | null; reviewedAt: string | null };
}

export interface AppRec {
  id: string;
  customerId: string;
  product: Product;
  amount: number;
  termMonths: number;
  purpose: string;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
  quote: Quote;
  assessment: Assessment | null;
  decision: null | { amount: number; termMonths: number; rate: number; fee: number; decidedAt: string; reasonCode: string | null; message: string | null };
  offer: null | { amount: number; termMonths: number; rate: number; emi: number; expiresOn: string };
  collateralId: string | null;
  contractNo: string | null;
  history: Array<{ status: string; at: string; note?: string }>;
}

export interface CollateralRec {
  id: string;
  customerId: string;
  applicationId: string;
  type: CollateralType;
  description: string;
  estimatedValue: number;
  ownership: 'SOLE' | 'JOINT_SPOUSE';
  manufactureYear?: number;
  status: CollateralStatus;
  appraisal: null | { value: number; maxLtv: number; maxAmount: number; validUntil: string; appraisedAt: string; note: string };
  rejectionReason: string | null;
  pledge: null | { registrationNo: string; registeredAt: string };
  releasedAt: string | null;
}

export interface ItemRec {
  no: number;
  dueDate: string;
  principal: number;
  interest: number;
  paidPrincipal: number;
  paidInterest: number;
}

export interface PaymentRec {
  id: string;
  contractNo: string;
  type: 'INSTALLMENT' | 'SETTLEMENT';
  amount: number;
  createdAt: string;
  valueDate: string;
  status: 'PROCESSING' | 'COMPLETED';
  allocation: null | { penalty: number; overdueInterest: number; overduePrincipal: number; interest: number; principal: number; fee?: number };
}

export interface ContractRec {
  contractNo: string;
  applicationId: string;
  customerId: string;
  product: Product;
  principal: number;
  rate: number;
  termMonths: number;
  fee: number;
  netAmount: number;
  emi: number;
  status: ContractStatus;
  createdAt: string;
  createdOn: string; // business date
  signDeadline: string;
  signedAt: string | null;
  disbursedAt: string | null; // business date
  firstDueDate: string | null;
  items: ItemRec[];
  penaltyAccrued: number;
  penaltyPaid: number;
  dpd: number;
  debtGroup: number;
  collateralId: string | null;
  settledOn: string | null;
}

export interface NotifRec { id: string; customerId: string; at: string; title: string; body: string; read: boolean; link: string | null }
export interface MailRec { id: string; to: string; subject: string; body: string; at: string }

export type TaskKind =
  | 'B_KYC_AUTO'
  | 'B_KYC_DECISION'
  | 'B_ASSESS'
  | 'B_DECISION'
  | 'B_APPRAISE'
  | 'B_OFFER_RESPONSE'
  | 'C_CREATE_CONTRACT'
  | 'C_SIGN_ACK'
  | 'C_PLEDGE'
  | 'C_DISBURSE'
  | 'C_PAYMENT'
  | 'C_RELEASE';
export interface TaskRec { id: string; dueAt: number; kind: TaskKind; entity: string; payload: Record<string, unknown> }

/** A loan the customer began and has not sent; one per customer per product. */
export interface DraftRec {
  customerId: string;
  product: string;
  amount: number | null;
  termMonths: number | null;
  purpose: string | null;
  step: string | null;
  collateral: Record<string, unknown> | null;
  startedAt: string;
  updatedAt: string;
  updatedOn: string;
}

export interface DB {
  version: number;
  seq: Record<string, number>;
  businessDate: string;
  settings: { fixedOtp: boolean; eventDelay: boolean };
  customers: CustomerRec[];
  challenges: ChallengeRec[];
  loanDrafts: DraftRec[];
  documents: DocRec[];
  applications: AppRec[];
  collaterals: CollateralRec[];
  contracts: ContractRec[];
  payments: PaymentRec[];
  notifications: NotifRec[];
  mailbox: MailRec[];
  tasks: TaskRec[];
  /** B's credit profile keyed by ID number; fed by C in the real system. */
  creditOverdue: string[];
  idempotency: Array<{ key: string; status: number; body: unknown }>;
}

export const DB_VERSION = 4;
const STORAGE_KEY = 'lendflow.customer.mock';

let db: DB | null = null;

export function getDb(): DB {
  if (db) return db;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      if (parsed.version === DB_VERSION) db = parsed;
    }
  } catch {
    /* corrupted or unavailable storage → fresh seed */
  }
  if (!db) {
    db = seedFn ? seedFn() : emptyDb('2026-11-15');
    save();
  }
  return db;
}

export function save(): void {
  if (!db) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* storage full or blocked: keep in memory */
  }
}

export function resetDb(): DB {
  db = seedFn ? seedFn() : emptyDb('2026-11-15');
  save();
  return db;
}

let seedFn: (() => DB) | null = null;
export function registerSeed(fn: () => DB) {
  seedFn = fn;
}

export function emptyDb(businessDate: string): DB {
  return {
    version: DB_VERSION,
    seq: {},
    businessDate,
    settings: { fixedOtp: false, eventDelay: false },
    customers: [],
    challenges: [],
    loanDrafts: [],
    documents: [],
    applications: [],
    collaterals: [],
    contracts: [],
    payments: [],
    notifications: [],
    mailbox: [],
    tasks: [],
    creditOverdue: [],
    idempotency: [],
  };
}

export function nextId(d: DB, kind: 'CUS' | 'APP' | 'COL' | 'DOC' | 'NTF' | 'PAY' | 'OTP' | 'MAIL' | 'TSK' | 'LN'): string {
  d.seq[kind] = (d.seq[kind] ?? 0) + 1;
  const n = d.seq[kind];
  if (kind === 'LN') return `LN-${d.businessDate.slice(0, 4)}-${String(n).padStart(6, '0')}`;
  return `${kind}-${String(n).padStart(6, '0')}`;
}

export const nowIso = () => new Date().toISOString();
