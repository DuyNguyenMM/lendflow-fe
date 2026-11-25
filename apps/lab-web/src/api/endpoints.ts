import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { DeadLetter, FaultsView, Journey, LabState, Latency, MoveBusinessDate, ResetResult, ShortcutResult } from './types';

export const Api = {
  state: () => api<LabState>('GET', '/lab/state'),
  faults: () => api<FaultsView>('GET', '/lab/faults'),
  setFault: (key: string, enabled: boolean, idempotencyKey: string) =>
    api<Record<string, unknown>>('POST', `/lab/faults/${key}`, { enabled }, { idempotencyKey }),
  clearFaults: (idempotencyKey: string) =>
    api<Record<string, string>>('POST', '/lab/faults/clear', {}, { idempotencyKey }),

  moveBusinessDate: (days: number, idempotencyKey: string) =>
    api<MoveBusinessDate>('POST', '/lab/business-date', { days }, { idempotencyKey }),
  reset: (idempotencyKey: string) => api<ResetResult>('POST', '/lab/reset', {}, { idempotencyKey }),

  journey: (subject?: string) => {
    const q = new URLSearchParams();
    if (subject) q.set(subject.startsWith('LN-') ? 'contractNo' : subject.startsWith('APP-') ? 'applicationId' : 'customerId', subject);
    const s = q.toString();
    return api<Journey>('GET', `/lab/journey${s ? `?${s}` : ''}`);
  },
  latency: () => api<Latency>('GET', '/lab/event-latency'),

  deadLetters: () => api<DeadLetter[]>('GET', '/lab/dlq'),
  replay: (id: number, idempotencyKey: string) =>
    api<Record<string, unknown>>('POST', `/lab/dlq/${id}/replay`, {}, { idempotencyKey }),
  replayTopic: (topic: string, idempotencyKey: string) =>
    api<Record<string, unknown>>('POST', `/lab/dlq/replay?topic=${encodeURIComponent(topic)}`, {}, { idempotencyKey }),
  poison: (topic: string, idempotencyKey: string) =>
    api<Record<string, unknown>>('POST', '/lab/poison-message', { topic }, { idempotencyKey }),

  seedCustomer: (body: Record<string, unknown>, idempotencyKey: string) =>
    api<ShortcutResult>('POST', '/lab/customers', body, { idempotencyKey }),
  seedContract: (body: Record<string, unknown>, idempotencyKey: string) =>
    api<ShortcutResult>('POST', '/lab/contracts', body, { idempotencyKey }),
  debtGroupSet: (idempotencyKey: string) =>
    api<ShortcutResult>('POST', '/lab/debt-group-set', {}, { idempotencyKey }),
};

export const qk = {
  state: ['lab-state'] as const,
  faults: ['lab-faults'] as const,
  journey: (subject: string) => ['lab-journey', subject] as const,
  latency: ['lab-latency'] as const,
  dlq: ['lab-dlq'] as const,
};

/** The Lab is a dashboard: it watches rather than waits, so everything refreshes on a timer. */
const WATCH_MS = 4_000;

export const useLabState = () => useQuery({ queryKey: qk.state, queryFn: Api.state, refetchInterval: WATCH_MS });
export const useFaults = () => useQuery({ queryKey: qk.faults, queryFn: Api.faults, refetchInterval: WATCH_MS });
export const useDeadLetters = () => useQuery({ queryKey: qk.dlq, queryFn: Api.deadLetters, refetchInterval: WATCH_MS });
export const useLatency = () => useQuery({ queryKey: qk.latency, queryFn: Api.latency, refetchInterval: 10_000 });
export const useJourney = (subject: string) =>
  useQuery({ queryKey: qk.journey(subject), queryFn: () => Api.journey(subject), enabled: !!subject, refetchInterval: WATCH_MS });

/** Anything done here changes the whole system, so everything the Lab shows is refetched. */
export function useLabAction<TBody, TResult>(
  run: (body: TBody, idempotencyKey: string) => Promise<TResult>,
  onDone?: (result: TResult) => void,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, idempotencyKey }: { body: TBody; idempotencyKey: string }) => run(body, idempotencyKey),
    onSuccess: (result) => { void qc.invalidateQueries(); onDone?.(result); },
  });
}
