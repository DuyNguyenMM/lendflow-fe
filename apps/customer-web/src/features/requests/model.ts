import type { BadgeTone } from '@lendflow/ui';
import type {
  Contract,
  DocType,
  LoanApplication,
  LoanDraft,
  OnboardingView,
} from '../../api/types';
import { COLLATERAL_RULES, DOC_LABEL } from '../../shared/rules';
import { APPLICATION_LABEL, ONBOARDING_LABEL, PRODUCT_NAME } from '../../shared/status';
import { t } from '../../shared/text';

/**
 * Everything the customer has asked the bank for, in one shape, so one screen can show loans
 * beside identity verification — and beside whatever is added next, a card or a limit change,
 * without the screen learning anything about it.
 */
export type RequestGroup = 'APPROVED' | 'IN_PROGRESS' | 'REJECTED';

/** One required document and whether it has been handed over. */
export interface DocCheck {
  type: DocType;
  label: string;
  provided: boolean;
}

export interface RequestRow {
  key: string;
  title: string;
  reference: string | null;
  summary: string | null;
  group: RequestGroup;
  status: string;
  tone: BadgeTone;
  /** Empty when this request asks for no documents. */
  docs: DocCheck[];
  missing: number;
  action: { label: string; to: string } | null;
  /** What the row is sorted by, newest first. */
  at: string;
}

const GROUP_OF: Record<LoanApplication['status'], RequestGroup> = {
  SUBMITTED: 'IN_PROGRESS',
  MANUAL_REVIEW: 'IN_PROGRESS',
  ESCALATED: 'IN_PROGRESS',
  COUNTER_OFFERED: 'IN_PROGRESS',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  WITHDRAWN: 'REJECTED',
  CANCELLED: 'REJECTED',
};

export const GROUPS: RequestGroup[] = ['IN_PROGRESS', 'APPROVED', 'REJECTED'];

function check(type: DocType, provided: boolean): DocCheck {
  return { type, label: DOC_LABEL[type], provided };
}

/**
 * The verification request. It is shown only while it is unfinished: once the customer is
 * verified there is nothing left to do with it, and a permanent "done" row is noise.
 *
 * Its document list is the one place in the system where something can really be outstanding —
 * either the documents the profile calls for, or the ones an officer has asked for by name.
 */
function verificationRow(view: OnboardingView): RequestRow | null {
  if (view.status === 'VERIFIED') return null;
  const [status, tone] = ONBOARDING_LABEL[view.status];
  const request = view.infoRequest;

  // Before the documents step there is nothing to tick off yet, so the checklist stays out of the
  // way and the row simply points at the next step of the wizard.
  const listed = request ? request.docTypes
    : view.status === 'EKYC_PASSED' ? view.requiredDocTypes
      : [];
  const docs = listed.map((type) => check(
    type,
    view.documents.some((d) => d.type === type && (!request || d.afterInfoRequest)),
  ));
  const missing = docs.filter((d) => !d.provided).length;

  return {
    key: 'verification',
    title: t('REQ_VERIFICATION'),
    reference: null,
    summary: request ? request.note : t('REQ_VERIFICATION_SUMMARY'),
    group: view.status === 'REJECTED' ? 'REJECTED' : 'IN_PROGRESS',
    status,
    tone,
    docs,
    missing,
    action: view.status === 'REJECTED' ? null : {
      label: missing > 0 ? t('REQ_ACTION_UPLOAD') : t('REQ_ACTION_CONTINUE'),
      to: '/app/onboarding',
    },
    at: view.submittedAt ?? '',
  };
}

/** A secured loan carries its own papers; an unsecured one asks for none of its own. */
function collateralDocs(application: LoanApplication): DocCheck[] {
  const collateral = application.collateral;
  if (!collateral) return [];
  const rule = COLLATERAL_RULES[collateral.type];
  const required: DocType[] = [
    ...rule.docs,
    ...(collateral.ownership === 'JOINT_SPOUSE' ? (['SPOUSE_CONSENT'] as const) : []),
  ];
  return required.map((type) => check(type, collateral.documents.some((d) => d.type === type)));
}

function applicationRow(application: LoanApplication, contracts: Contract[]): RequestRow {
  const [status, tone] = APPLICATION_LABEL[application.status];
  const contract = application.contractNo
    ? contracts.find((k) => k.contractNo === application.contractNo) ?? null
    : null;
  const docs = collateralDocs(application);

  let action: RequestRow['action'] = {
    label: t('REQ_ACTION_VIEW'),
    to: `/app/loans/applications/${application.id}`,
  };
  if (application.status === 'COUNTER_OFFERED') {
    action = { label: t('REQ_ACTION_OFFER'), to: `/app/loans/applications/${application.id}` };
  } else if (contract) {
    action = {
      label: contract.status === 'PENDING_SIGNATURE' ? t('REQ_ACTION_SIGN') : t('REQ_ACTION_LOAN'),
      to: `/app/contracts/${contract.contractNo}`,
    };
  }

  return {
    key: application.id,
    title: PRODUCT_NAME[application.product],
    reference: application.id,
    summary: t('REQ_LOAN_SUMMARY', {
      amount: application.amount.toLocaleString('en-US'),
      months: application.termMonths,
    }),
    group: GROUP_OF[application.status],
    status,
    tone,
    docs,
    missing: docs.filter((d) => !d.provided).length,
    action,
    at: application.updatedAt || application.createdAt,
  };
}

/**
 * A loan the customer started and has not sent. It belongs here because, to them, it is a thing
 * they began — and the one row on this screen whose next step is theirs alone.
 */
function draftRow(draft: LoanDraft): RequestRow {
  const parts = [
    draft.amount == null ? null : t('REQ_DRAFT_AMOUNT', { amount: draft.amount.toLocaleString('en-US') }),
    draft.termMonths == null ? null : t('REQ_DRAFT_TERM', { months: draft.termMonths }),
  ].filter(Boolean);
  return {
    key: `draft-${draft.product}`,
    title: PRODUCT_NAME[draft.product],
    reference: null,
    summary: parts.length ? parts.join(' · ') : t('REQ_DRAFT_EMPTY'),
    group: 'IN_PROGRESS',
    status: t('REQ_DRAFT_STATUS'),
    tone: 'warning',
    docs: [],
    missing: 0,
    action: { label: t('REQ_ACTION_RESUME'), to: `/app/loans/apply?product=${draft.product}` },
    at: draft.updatedAt,
  };
}

/** Newest first, and anything still waiting on the customer before anything that is not. */
export function buildRequests(
  onboarding: OnboardingView | undefined,
  applications: LoanApplication[] | undefined,
  contracts: Contract[] | undefined,
  drafts: LoanDraft[] | undefined,
): RequestRow[] {
  const rows: RequestRow[] = [];
  const verification = onboarding ? verificationRow(onboarding) : null;
  if (verification) rows.push(verification);
  for (const draft of drafts ?? []) {
    rows.push(draftRow(draft));
  }
  for (const application of applications ?? []) {
    rows.push(applicationRow(application, contracts ?? []));
  }
  return rows.sort((a, b) => {
    if ((a.missing > 0) !== (b.missing > 0)) return a.missing > 0 ? -1 : 1;
    return b.at.localeCompare(a.at);
  });
}

export function inGroup(rows: RequestRow[], group: RequestGroup): RequestRow[] {
  return rows.filter((r) => r.group === group);
}
