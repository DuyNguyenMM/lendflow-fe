import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type {
  ApplicationDetail, ApplicationSummary, AppraisalResultRequest, AppraisalStatus, AppraisalView,
  CaseStatus, CreditQueue, Customer360, DocumentReviewRequest, Health, KycCaseDetail, KycCaseSummary,
  KycDecisionRequest, LoanDecisionRequest, Priority,
} from './types';

const query = (params: Record<string, string | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : '';
};

/* ---------------- raw calls ---------------- */

export const Api = {
  health: () => api<Health>('GET', '/api/health'),

  kycQueue: (status?: CaseStatus, priority?: Priority) =>
    api<KycCaseSummary[]>('GET', `/api/kyc-cases${query({ status, priority })}`),
  kycCase: (caseId: string) => api<KycCaseDetail>('GET', `/api/kyc-cases/${caseId}`),
  decideKyc: (caseId: string, body: KycDecisionRequest, idempotencyKey: string) =>
    api<KycCaseDetail>('POST', `/api/kyc-cases/${caseId}/decision`, body, { idempotencyKey }),
  reviewDocument: (caseId: string, documentId: string, body: DocumentReviewRequest, idempotencyKey: string) =>
    api<KycCaseDetail>('POST', `/api/kyc-cases/${caseId}/documents/${documentId}/review`, body,
      { idempotencyKey }),

  applications: (queue: CreditQueue = 'review') =>
    api<ApplicationSummary[]>('GET', `/api/applications${query({ queue })}`),
  application: (id: string) => api<ApplicationDetail>('GET', `/api/applications/${id}`),
  decideApplication: (id: string, body: LoanDecisionRequest, idempotencyKey: string) =>
    api<ApplicationDetail>('POST', `/api/applications/${id}/decision`, body, { idempotencyKey }),
  escalate: (id: string, note: string, idempotencyKey: string) =>
    api<ApplicationDetail>('POST', `/api/applications/${id}/escalate`, { note }, { idempotencyKey }),
  override: (id: string, note: string, idempotencyKey: string) =>
    api<ApplicationDetail>('POST', `/api/applications/${id}/override`, { note }, { idempotencyKey }),

  appraisals: (status?: AppraisalStatus) =>
    api<AppraisalView[]>('GET', `/api/appraisals${query({ status })}`),
  appraisal: (id: string) => api<AppraisalView>('GET', `/api/appraisals/${id}`),
  suggestedValue: (id: string) =>
    api<{ suggestedValue?: number }>('GET', `/api/appraisals/${id}/suggested-value`),
  submitAppraisal: (id: string, body: AppraisalResultRequest, idempotencyKey: string) =>
    api<AppraisalView>('POST', `/api/appraisals/${id}/result`, body, { idempotencyKey }),

  customer360: (customerId: string) => api<Customer360>('GET', `/api/customers/${customerId}/360`),
};

/* ---------------- query keys ---------------- */

export const qk = {
  health: ['health'] as const,
  kycQueue: (status?: string, priority?: string) => ['kyc-cases', { status, priority }] as const,
  kycCase: (id: string) => ['kyc-cases', id] as const,
  applications: (queue: string) => ['applications', { queue }] as const,
  application: (id: string) => ['applications', id] as const,
  appraisals: (status?: string) => ['appraisals', { status }] as const,
  appraisal: (id: string) => ['appraisals', id] as const,
  customer360: (id: string) => ['customers', id, '360'] as const,
};

/**
 * A queue is a shared worklist: another banker may decide a case at any moment, so the queues poll.
 * Three seconds is inside the design's two-second sync window plus a little slack, and is cheap:
 * each call is one indexed query.
 */
const QUEUE_POLL_MS = 3_000;
/** A detail screen waiting for an event from another app polls faster. */
const DETAIL_POLL_MS = 2_000;

/* ---------------- hooks ---------------- */

export const useHealth = (enabled = true) =>
  useQuery({ queryKey: qk.health, queryFn: Api.health, enabled, refetchInterval: 30_000, retry: 1 });

export const useKycQueue = (status?: CaseStatus, priority?: Priority) =>
  useQuery({
    queryKey: qk.kycQueue(status, priority),
    queryFn: () => Api.kycQueue(status, priority),
    refetchInterval: QUEUE_POLL_MS,
  });

export const useKycCase = (caseId: string) =>
  useQuery({
    queryKey: qk.kycCase(caseId),
    queryFn: () => Api.kycCase(caseId),
    refetchInterval: (q) => (q.state.data?.summary.status === 'DECIDED' ? false : DETAIL_POLL_MS),
  });

/**
 * The officer's verdict on one file. The fresh case comes back in the result, so the row shows the
 * verdict without waiting for the next poll; a second verdict on the same file overwrites the
 * first, which is why each call carries its own key.
 */
export const useReviewDocument = (caseId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ documentId, body }: { documentId: string; body: DocumentReviewRequest }) =>
      Api.reviewDocument(caseId, documentId, body, crypto.randomUUID()),
    onSuccess: (detail) => qc.setQueryData(qk.kycCase(caseId), detail),
  });
};

export const useApplications = (queue: CreditQueue) =>
  useQuery({
    queryKey: qk.applications(queue),
    queryFn: () => Api.applications(queue),
    refetchInterval: QUEUE_POLL_MS,
  });

export const useApplication = (id: string) =>
  useQuery({
    queryKey: qk.application(id),
    queryFn: () => Api.application(id),
    refetchInterval: (q) => {
      const status = q.state.data?.summary.status;
      const open = status === 'MANUAL_REVIEW' || status === 'ESCALATED' || status === 'SUBMITTED';
      // A secured case also waits for the appraiser, who works in another screen.
      const waitingForAppraisal = q.state.data?.appraisal?.status === 'UNDER_APPRAISAL';
      return open || waitingForAppraisal ? DETAIL_POLL_MS : false;
    },
  });

export const useAppraisals = (status?: AppraisalStatus) =>
  useQuery({
    queryKey: qk.appraisals(status),
    queryFn: () => Api.appraisals(status),
    refetchInterval: QUEUE_POLL_MS,
  });

export const useAppraisal = (id: string) =>
  useQuery({
    queryKey: qk.appraisal(id),
    queryFn: () => Api.appraisal(id),
    refetchInterval: (q) => (q.state.data?.status === 'UNDER_APPRAISAL' ? DETAIL_POLL_MS : false),
  });

export const useSuggestedValue = (id: string, enabled: boolean) =>
  useQuery({ queryKey: [...qk.appraisal(id), 'suggested'], queryFn: () => Api.suggestedValue(id), enabled });

export const useCustomer360 = (customerId: string) =>
  useQuery({ queryKey: qk.customer360(customerId), queryFn: () => Api.customer360(customerId), refetchInterval: 5_000 });

/**
 * One place for "a decision was made": the screen gets the fresh detail back and every queue is
 * invalidated, so a case that has just left the queue disappears without waiting for the next poll.
 */
export function useAfterDecision() {
  const qc = useQueryClient();
  return (customerId?: string) => {
    void qc.invalidateQueries({ queryKey: ['kyc-cases'] });
    void qc.invalidateQueries({ queryKey: ['applications'] });
    void qc.invalidateQueries({ queryKey: ['appraisals'] });
    if (customerId) void qc.invalidateQueries({ queryKey: ['customers', customerId] });
  };
}

/** A decision keeps one Idempotency-Key for as long as the form is open, so a retry is safe. */
export function useDecisionMutation<TBody, TResult>(
  run: (body: TBody, idempotencyKey: string) => Promise<TResult>,
  opts: { onDone?: (result: TResult) => void; customerId?: string } = {},
) {
  const refresh = useAfterDecision();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, idempotencyKey }: { body: TBody; idempotencyKey: string }) => run(body, idempotencyKey),
    onSuccess: (result) => {
      refresh(opts.customerId);
      opts.onDone?.(result);
    },
    onError: (error) => {
      // A stale screen (409 INVALID_TRANSITION) is worth reloading at once.
      if ((error as { code?: string }).code === 'INVALID_TRANSITION') void qc.invalidateQueries();
    },
  });
}
