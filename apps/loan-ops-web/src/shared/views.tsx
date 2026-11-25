import { Alert, Badge, formatDateTime, formatVND } from '@lendflow/ui';
import { ApiError } from '../api/client';
import type { CollateralStatus, ContractStatus, ItemStatus, OrderStatus, PaymentStatus } from '../api/types';
import {
  COLLATERAL_STATUS_LABELS, CONTRACT_STATUS_LABELS, DEBT_GROUP_LABELS, ITEM_STATUS_LABELS,
  ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, refusalHelp,
} from './labels';

export function ContractStatusBadge({ status }: { status: ContractStatus }) {
  const tone =
    status === 'ACTIVE' ? 'success'
      : status === 'OVERDUE' ? 'danger'
        : status === 'SETTLED' || status === 'CLOSED' ? 'neutral'
          : status === 'EXPIRED' ? 'warning' : 'info';
  return <Badge tone={tone} data-testid={`contract-status-${status}`}>{CONTRACT_STATUS_LABELS[status]}</Badge>;
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const tone = status === 'APPROVED' ? 'success' : status === 'REJECTED' ? 'danger' : 'warning';
  return <Badge tone={tone} data-testid={`order-status-${status}`}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

export function CollateralStatusBadge({ status }: { status: CollateralStatus }) {
  const tone =
    status === 'PLEDGED' ? 'success'
      : status === 'RELEASED' ? 'neutral'
        : status === 'REJECTED' || status === 'EXPIRED' ? 'danger' : 'info';
  return <Badge tone={tone} data-testid={`collateral-status-${status}`}>{COLLATERAL_STATUS_LABELS[status]}</Badge>;
}

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  const tone =
    status === 'PAID' ? 'success'
      : status === 'OVERDUE' ? 'danger'
        : status === 'PARTIAL' || status === 'DUE' ? 'warning' : 'neutral';
  return <Badge tone={tone}>{ITEM_STATUS_LABELS[status]}</Badge>;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const tone = status === 'COMPLETED' ? 'success' : status === 'REJECTED' ? 'danger' : 'info';
  return <Badge tone={tone}>{PAYMENT_STATUS_LABELS[status]}</Badge>;
}

/** Days past due with the debt group they put the loan in. */
export function DebtGroup({ dpd, group }: { dpd: number; group: number }) {
  if (dpd <= 0) return <span className="lf-muted">Nothing overdue</span>;
  const tone = group >= 3 ? 'danger' : group === 2 ? 'warning' : 'info';
  return (
    <span className="lf-row" style={{ gap: 6 }} data-testid="debt-group">
      <strong>{dpd} days</strong>
      <Badge tone={tone}>Group {DEBT_GROUP_LABELS[group] ?? group}</Badge>
    </span>
  );
}

export const money = (n: number | null | undefined) => (n == null ? '—' : formatVND(n));
export const dateTime = (iso: string | null | undefined) => (iso ? formatDateTime(iso) : '—');

/** The server's refusal, with what to do about it in the workbench's own words. */
export function RefusalAlert({ error, testId = 'refusal' }: { error: unknown; testId?: string }) {
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : null;
  const message = error instanceof ApiError ? error.message : (error as Error).message;
  const help = refusalHelp(code);
  return (
    <Alert tone="error" title={code ? `Refused: ${code}` : 'Refused'} data-testid={testId}>
      <span data-testid={`${testId}-message`}>{message}</span>
      {help && <> <span className="lf-muted">{help}</span></>}
    </Alert>
  );
}
