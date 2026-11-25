import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type {
  CollateralView, ContractDetail, ContractStatus, ContractSummary, EodRunView, Health, OrderView,
  PaymentRequest, PaymentView, PledgeRequest, SettlementQuote,
} from './types';

const query = (params: Record<string, string | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : '';
};

export const Api = {
  health: () => api<Health>('GET', '/api/health'),

  contracts: (status?: ContractStatus) => api<ContractSummary[]>('GET', `/api/contracts${query({ status })}`),
  contract: (contractNo: string) => api<ContractDetail>('GET', `/api/contracts/${contractNo}`),

  pendingOrders: () => api<OrderView[]>('GET', '/api/disbursements'),
  createOrder: (contractNo: string, note: string, idempotencyKey: string) =>
    api<OrderView>('POST', `/api/contracts/${contractNo}/disbursements`, { note }, { idempotencyKey }),
  approveOrder: (orderId: string, idempotencyKey: string) =>
    api<OrderView>('POST', `/api/disbursements/${orderId}/approve`, {}, { idempotencyKey }),
  rejectOrder: (orderId: string, reason: string, idempotencyKey: string) =>
    api<OrderView>('POST', `/api/disbursements/${orderId}/reject`, { reason }, { idempotencyKey }),

  recordPayment: (contractNo: string, body: PaymentRequest, idempotencyKey: string) =>
    api<PaymentView>('POST', `/api/contracts/${contractNo}/payments`, body, { idempotencyKey }),
  settlementQuote: (contractNo: string) =>
    api<SettlementQuote>('GET', `/api/contracts/${contractNo}/settlement-quote`),
  settle: (contractNo: string, idempotencyKey: string) =>
    api<PaymentView>('POST', `/api/contracts/${contractNo}/settle`, {}, { idempotencyKey }),

  awaitingPledge: () => api<CollateralView[]>('GET', '/api/pledges'),
  registerPledge: (contractNo: string, body: PledgeRequest, idempotencyKey: string) =>
    api<CollateralView>('POST', `/api/contracts/${contractNo}/collateral/pledge`, body, { idempotencyKey }),
  confirmPledge: (collateralId: string, idempotencyKey: string) =>
    api<CollateralView>('POST', `/api/pledges/${collateralId}/confirm`, {}, { idempotencyKey }),
  releaseCollateral: (contractNo: string, idempotencyKey: string) =>
    api<CollateralView>('POST', `/api/contracts/${contractNo}/collateral/release`, {}, { idempotencyKey }),

  eodRuns: () => api<EodRunView[]>('GET', '/api/eod-runs'),
};

export const qk = {
  health: ['health'] as const,
  contracts: (status?: string) => ['contracts', { status }] as const,
  contract: (no: string) => ['contracts', no] as const,
  orders: ['disbursements'] as const,
  pledges: ['pledges'] as const,
  eod: ['eod-runs'] as const,
};

/** A worklist two people share, so it refreshes on its own. */
const QUEUE_POLL_MS = 3_000;
/** A contract waiting for an event from another app. */
const DETAIL_POLL_MS = 2_000;

export const useHealth = () => useQuery({ queryKey: qk.health, queryFn: Api.health, refetchInterval: 30_000, retry: 1 });

export const useContracts = (status?: ContractStatus) =>
  useQuery({ queryKey: qk.contracts(status), queryFn: () => Api.contracts(status), refetchInterval: QUEUE_POLL_MS });

export const useContract = (contractNo: string) =>
  useQuery({
    queryKey: qk.contract(contractNo),
    queryFn: () => Api.contract(contractNo),
    refetchInterval: (q) => {
      const status = q.state.data?.summary.status;
      const waiting = status === 'SIGNED' || status === 'PENDING_DISBURSEMENT'
        || q.state.data?.payments.some((p) => p.status === 'PROCESSING');
      return waiting ? DETAIL_POLL_MS : false;
    },
  });

export const usePendingOrders = () =>
  useQuery({ queryKey: qk.orders, queryFn: Api.pendingOrders, refetchInterval: QUEUE_POLL_MS });

export const usePledges = () =>
  useQuery({ queryKey: qk.pledges, queryFn: Api.awaitingPledge, refetchInterval: QUEUE_POLL_MS });

export const useEodRuns = () =>
  useQuery({ queryKey: qk.eod, queryFn: Api.eodRuns, refetchInterval: 10_000 });

/** After anything is done, every worklist is stale: a case may have left somebody else's screen. */
export function useAfterAction() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['contracts'] });
    void qc.invalidateQueries({ queryKey: ['disbursements'] });
    void qc.invalidateQueries({ queryKey: ['pledges'] });
  };
}

/** One idempotency key for as long as a form is open, so a retry never does the work twice. */
export function useAction<TBody, TResult>(
  run: (body: TBody, idempotencyKey: string) => Promise<TResult>,
  onDone?: (result: TResult) => void,
) {
  const refresh = useAfterAction();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, idempotencyKey }: { body: TBody; idempotencyKey: string }) => run(body, idempotencyKey),
    onSuccess: (result) => { refresh(); onDone?.(result); },
    onError: (error) => {
      if ((error as { code?: string }).code === 'INVALID_TRANSITION') void qc.invalidateQueries();
    },
  });
}
