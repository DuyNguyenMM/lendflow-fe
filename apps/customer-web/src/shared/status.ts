import type { BadgeTone } from '@lendflow/ui';
import type { ApplicationStatus, CollateralStatus, ContractStatus, OnboardingStatus, Product, ScheduleItem } from '../api/types';

export const ONBOARDING_LABEL: Record<OnboardingStatus, [string, BadgeTone]> = {
  REGISTERED: ['Mobile not verified', 'neutral'],
  PHONE_VERIFIED: ['Identity check needed', 'warning'],
  EKYC_LOCKED: ['Identity check locked', 'danger'],
  EKYC_PASSED: ['Details and documents needed', 'warning'],
  UNDER_REVIEW: ['Under review', 'info'],
  INFO_REQUESTED: ['More information needed', 'warning'],
  VERIFIED: ['Verified', 'success'],
  REJECTED: ['Not approved', 'danger'],
};

export const APPLICATION_LABEL: Record<ApplicationStatus, [string, BadgeTone]> = {
  SUBMITTED: ['Submitted', 'info'],
  MANUAL_REVIEW: ['Under review', 'info'],
  ESCALATED: ['Under review', 'info'],
  APPROVED: ['Approved', 'success'],
  REJECTED: ['Not approved', 'danger'],
  COUNTER_OFFERED: ['Offer to review', 'warning'],
  WITHDRAWN: ['Withdrawn', 'neutral'],
  CANCELLED: ['Cancelled', 'neutral'],
};

export const CONTRACT_LABEL: Record<ContractStatus, [string, BadgeTone]> = {
  PENDING_SIGNATURE: ['Ready to sign', 'warning'],
  SIGNED: ['Signed — awaiting disbursement', 'info'],
  PENDING_DISBURSEMENT: ['Disbursement in progress', 'info'],
  ACTIVE: ['Active', 'success'],
  OVERDUE: ['Overdue', 'danger'],
  SETTLED: ['Settled early', 'neutral'],
  CLOSED: ['Paid off', 'neutral'],
  EXPIRED: ['Expired', 'neutral'],
};

export const COLLATERAL_LABEL: Record<CollateralStatus, [string, BadgeTone]> = {
  DECLARED: ['Declared', 'neutral'],
  UNDER_APPRAISAL: ['Being appraised', 'info'],
  APPRAISED: ['Appraised', 'success'],
  REJECTED: ['Not accepted', 'danger'],
  EXPIRED: ['Appraisal expired', 'neutral'],
  PLEDGED: ['Registered as security', 'brand'],
  RELEASED: ['Released', 'neutral'],
};

export const ITEM_LABEL: Record<ScheduleItem['status'], [string, BadgeTone]> = {
  UPCOMING: ['Upcoming', 'neutral'],
  DUE: ['Due today', 'warning'],
  PARTIAL: ['Partly paid', 'info'],
  PAID: ['Paid', 'success'],
  OVERDUE: ['Overdue', 'danger'],
};

export const PRODUCT_NAME: Record<Product, string> = { PL: 'Personal Loan', SA: 'Salary Advance', SL: 'Secured Loan' };

/** Customer-facing text for reason codes sent by B (KYC and credit decisions). */
export const REASON_TEXT: Record<string, string> = {
  AML_BLACKLIST: "We're unable to open an account for you at this time.",
  DOCUMENTS_INVALID: 'The documents you provided could not be verified.',
  IDENTITY_MISMATCH: "We couldn't confirm your identity.",
  OTHER: "Your application didn't meet our requirements.",
  OVERDUE_EXISTING: 'You have an overdue loan. Pay it before applying again.',
  LOW_SCORE: "Your credit score doesn't meet our lending requirements at this time.",
  DTI_TOO_HIGH: 'Your monthly repayments would be more than 50% of your income.',
  BANKER_DECLINED: "Your application didn't meet our lending criteria.",
  COLLATERAL_REJECTED: "Your collateral didn't pass our appraisal.",
};
