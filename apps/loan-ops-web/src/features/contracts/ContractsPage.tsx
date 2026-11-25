import { Link, useSearchParams } from 'react-router';
import { Card, EmptyState, Field, PageHeader, Select, Spinner, formatDate, formatVND } from '@lendflow/ui';
import { useContracts } from '../../api/endpoints';
import type { ContractStatus } from '../../api/types';
import { CONTRACT_STATUS_LABELS, PRODUCT_LABELS, TEXT } from '../../shared/labels';
import { ContractStatusBadge, DebtGroup, RefusalAlert } from '../../shared/views';

const STATUSES: ContractStatus[] = [
  'PENDING_SIGNATURE', 'SIGNED', 'PENDING_DISBURSEMENT', 'ACTIVE', 'OVERDUE', 'SETTLED', 'CLOSED', 'EXPIRED',
];

export function ContractsPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as ContractStatus | null) ?? undefined;
  const list = useContracts(status);

  const set = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('status', value); else next.delete('status');
    setParams(next, { replace: true });
  };

  const rows = list.data ?? [];

  return (
    <div className="lf-stack">
      <PageHeader title="Contracts" subtitle="Every loan app C holds, from the signature to the day it closes." />

      <Card>
        <div className="filters">
          <Field label="Status">
            <Select value={status ?? ''} onChange={(e) => set(e.target.value)} data-testid="filter-status">
              <option value="">Every status</option>
              {STATUSES.map((s) => <option key={s} value={s}>{CONTRACT_STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
          <span className="lf-small lf-muted">
            {list.isFetching ? 'Refreshing…' : `${rows.length} contract${rows.length === 1 ? '' : 's'}`}
          </span>
        </div>
      </Card>

      {list.isError && <RefusalAlert error={list.error} testId="contracts-error" />}

      {list.isLoading ? (
        <Card><Spinner label="Loading the contracts" /></Card>
      ) : rows.length === 0 ? (
        <Card>
          <div data-testid="contracts-empty">
            <EmptyState title={TEXT.queueClear}>Nothing matches this filter.</EmptyState>
          </div>
        </Card>
      ) : (
        <Card flush>
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="contracts-table">
              <thead>
                <tr>
                  <th>Contract</th><th>Borrower</th><th>Product</th>
                  <th className="num">Principal</th><th className="num">Outstanding</th>
                  <th className="num">Instalment</th><th>Next due</th><th>Overdue</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((k) => (
                  <tr key={k.contractNo} data-testid={`contract-${k.contractNo}`}>
                    <td>
                      <Link to={`/contracts/${k.contractNo}`} data-testid={`open-${k.contractNo}`}>{k.contractNo}</Link>
                      <div className="lf-small lf-muted">{k.applicationId}</div>
                    </td>
                    <td>
                      {k.borrowerName ?? k.customerId}
                      {k.borrowerName && <div className="lf-small lf-muted">{k.customerId}</div>}
                    </td>
                    <td>{PRODUCT_LABELS[k.product]}</td>
                    <td className="num">{formatVND(k.principal)}</td>
                    <td className="num">{formatVND(k.outstandingPrincipal)}</td>
                    <td className="num">{formatVND(k.emi)}</td>
                    <td>{k.nextDueDate ? formatDate(k.nextDueDate) : '—'}</td>
                    <td><DebtGroup dpd={k.dpd} group={k.debtGroup} /></td>
                    <td><ContractStatusBadge status={k.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

export default ContractsPage;
