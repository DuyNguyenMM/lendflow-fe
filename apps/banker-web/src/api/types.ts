/**
 * The banker-api contract, mirroring `services/banker-api/.../dto/BankerDtos.java` and the enums
 * next to it. Nothing here is invented: when the service changes, this file changes with it.
 */

/* ---------------- enums ---------------- */

export type Product = 'PL' | 'SA' | 'SL';
export type Priority = 'GREEN' | 'YELLOW' | 'RED';
export type CaseStatus = 'PENDING' | 'INFO_REQUESTED' | 'DECIDED';
export type Grade = 'A' | 'B' | 'C' | 'D' | 'E';
export type AutoOutcome = 'AUTO_APPROVED' | 'MANUAL_REVIEW' | 'AUTO_REJECTED';
export type AuthorityLevel = 'OFFICER' | 'MANAGER' | 'SYSTEM';
export type CollateralType = 'PROPERTY' | 'CAR';
export type AppraisalStatus = 'UNDER_APPRAISAL' | 'APPRAISED' | 'REJECTED' | 'EXPIRED';
export type Ownership = 'SOLE' | 'JOINT_SPOUSE';
export type ApplicationStatus =
  | 'SUBMITTED' | 'MANUAL_REVIEW' | 'ESCALATED' | 'APPROVED' | 'REJECTED'
  | 'COUNTER_OFFERED' | 'WITHDRAWN' | 'CANCELLED';
export type DocType =
  | 'INCOME_PROOF' | 'EMPLOYMENT_CONTRACT' | 'RESIDENCE_CONFIRMATION' | 'LAND_USE_CERTIFICATE'
  | 'PROPERTY_PHOTOS' | 'VEHICLE_REGISTRATION' | 'VEHICLE_PHOTOS' | 'VEHICLE_INSURANCE'
  | 'SPOUSE_CONSENT';

export type KycDecisionOutcome = 'VERIFIED' | 'REJECTED' | 'INFO_REQUESTED';
export type KycRejectionReason = 'DOCUMENTS_INVALID' | 'IDENTITY_MISMATCH' | 'OTHER';
export type LoanDecisionOutcome = 'APPROVED' | 'REJECTED' | 'COUNTER_OFFERED';
export type LoanRejectionReason = 'BANKER_DECLINED' | 'DOCUMENTS_INVALID' | 'OTHER';

/* ---------------- nested values ---------------- */

export interface Ocr {
  fullName: string;
  idNumber: string;
  dateOfBirth: string;
  gender: string | null;
  expiryDate: string;
  address: string;
}

export interface CustomerProfile {
  employmentType: string;
  occupation: string | null;
  employerName: string | null;
  monthlyIncome: number;
  existingMonthlyDebt: number;
  currentAddressSameAsId: boolean;
  currentAddress: string | null;
}

export interface DocumentRef {
  id: string;
  type: DocType | string;
  fileName: string;
  objectPath?: string;
  contentType: string | null;
  size: number | null;
  afterInfoRequest: boolean | null;
}

export type ScanStatus = 'PENDING' | 'CLEAN' | 'INFECTED';

export type DocReviewVerdict = 'ACCEPTED' | 'REJECTED';

export type DocReviewReason =
  | 'UNREADABLE' | 'WRONG_DOCUMENT' | 'EXPIRED' | 'INCOMPLETE' | 'NAME_MISMATCH' | 'ALTERED' | 'OTHER';

/** What one officer said about one file. */
export interface DocumentReview {
  verdict: DocReviewVerdict | string;
  reasonCode?: DocReviewReason | string | null;
  note?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
}

export interface DocumentView {
  id: string;
  type: DocType | string;
  fileName: string;
  contentType: string | null;
  size: number | null;
  afterInfoRequest: boolean | null;
  /** Signed URL, good for ten minutes. Null when the scan did not clear the file. */
  url: string | null;
  scanStatus: ScanStatus | string;
  uploadedAt: string | null;
  review: DocumentReview | null;
}

export interface DocumentReviewRequest {
  verdict: DocReviewVerdict;
  reasonCode?: DocReviewReason | null;
  note?: string | null;
}

export interface KycDecision {
  decision: KycDecisionOutcome | string;
  reasonCode?: string | null;
  requestedDocTypes?: string[] | null;
  note?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
}

export interface LoanDecision {
  decision: string;
  amount: number;
  termMonths: number;
  annualRate: number;
  fee: number;
  reasonCode?: string | null;
  note?: string | null;
  decidedBy?: string | null;
  authorityLevel?: AuthorityLevel | null;
  decidedAt?: string | null;
}

export interface Offer {
  amount: number;
  termMonths: number;
  annualRate: number;
  emi: number;
  expiresOn: string;
}

export interface Quote {
  rate: number;
  emi: number;
  totalInterest: number;
  totalPayable: number;
  fee: number;
  netAmount: number;
  indicativeGrade: Grade | null;
}

export interface CollateralRef {
  collateralId: string;
  type: CollateralType | string;
  description: string;
  estimatedValue: number;
  ownership: Ownership | string;
  manufactureYear: number | null;
  documents: DocumentRef[] | null;
}

export interface ScoreFactor {
  factor: string;
  points: number;
  note: string | null;
}

/* ---------------- queue rows and detail views ---------------- */

export interface KycCaseSummary {
  id: string;
  customerId: string;
  fullName: string | null;
  phone: string | null;
  priority: Priority;
  status: CaseStatus;
  reviewFlags: string[] | null;
  amlResult: string | null;
  faceScore: number | null;
  infoRequestRounds: number;
  submittedAt: string;
  slaBreached: boolean;
}

export interface KycCaseDetail {
  summary: KycCaseSummary;
  ocr: Ocr | null;
  profile: CustomerProfile | null;
  manualData: boolean;
  ekycAttempts: number;
  documents: DocumentView[];
  /** `front`, `back`, `selfie` → signed URL, each good for ten minutes. */
  ekycImageUrls: Record<string, string>;
  decision: KycDecision | null;
  kycLevel: string | null;
  assignee: string | null;
  persona: string | null;
}

export interface ApplicationSummary {
  id: string;
  customerId: string;
  fullName: string | null;
  product: Product;
  amount: number;
  termMonths: number;
  purpose: string | null;
  status: ApplicationStatus;
  creditScore: number | null;
  riskGrade: Grade | null;
  dti: number | null;
  autoOutcome: AutoOutcome | null;
  reasonCodes: string[] | null;
  annualRate: number | null;
  collateralStatus: AppraisalStatus | string | null;
  createdAt: string;
  slaBreached: boolean;
}

export interface AppraisalView {
  id: string;
  collateralId: string;
  type: CollateralType;
  description: string;
  declaredValue: number;
  manufactureYear: number | null;
  ownership: Ownership;
  status: AppraisalStatus;
  appraiser: string | null;
  value: number | null;
  maxLtv: number | null;
  maxAmount: number | null;
  validUntil: string | null;
  note: string | null;
  rejectionReason: string | null;
  createdOn: string;
  dueOn: string;
  appraisedAt: string | null;
  documents: DocumentView[] | null;
  slaBreached: boolean;
}

export interface CreditProfileView {
  customerId: string;
  verified: boolean;
  kycDecidedBy: string | null;
  outstandingTotal: number;
  monthlyCommitment: number;
  hasOverdue: boolean;
  maxDpd: number;
  settledOnTime: number;
  activeContracts: number;
  updatedAt: string | null;
}

export interface AuditView {
  at: string;
  actor: string | null;
  role: string | null;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  reason: string | null;
}

export interface ApplicationDetail {
  summary: ApplicationSummary;
  quote: Quote | null;
  decision: LoanDecision | null;
  offer: Offer | null;
  collateral: CollateralRef | null;
  appraisal: AppraisalView | null;
  scoreBreakdown: ScoreFactor[] | null;
  customerProfile: CustomerProfile | null;
  ocr: Ocr | null;
  creditProfile: CreditProfileView | null;
  auditTrail: AuditView[] | null;
  /** The most the collateral allows; null when the loan is unsecured. */
  maxApprovableAmount: number | null;
  requiresEscalation: boolean;
}

export interface Customer360 {
  customerId: string;
  ocr: Ocr | null;
  profile: CustomerProfile | null;
  creditProfile: CreditProfileView | null;
  kycCases: KycCaseSummary[];
  applications: ApplicationSummary[];
  appraisals: AppraisalView[];
  auditTrail: AuditView[] | null;
}

/* ---------------- requests ---------------- */

export interface KycDecisionRequest {
  decision: KycDecisionOutcome;
  reasonCode?: KycRejectionReason | null;
  docTypes?: DocType[] | null;
  note?: string | null;
}

export interface LoanDecisionRequest {
  decision: LoanDecisionOutcome;
  amount?: number | null;
  termMonths?: number | null;
  reasonCode?: LoanRejectionReason | null;
  note?: string | null;
}

export interface AppraisalResultRequest {
  outcome: 'APPRAISED' | 'REJECTED';
  value?: number | null;
  note?: string | null;
  rejectionReason?: string | null;
}

/* ---------------- infrastructure ---------------- */

export interface Health {
  status: string;
  service: string;
  businessDate: string;
  pendingOutboxEvents: number;
  checks: Record<string, string>;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
    details?: Record<string, unknown>;
  };
}

export type CreditQueue = 'review' | 'escalated' | 'open' | 'all';
