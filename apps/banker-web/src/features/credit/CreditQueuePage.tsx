import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Badge, Card, EmptyState, Field, PageHeader, Select, Spinner, formatVND } from '@lendflow/ui';
import { useApplications } from '../../api/endpoints';
import { useAuth } from '../../auth/AuthProvider';
import type { CreditQueue, Grade, Product } from '../../api/types';
import {
  APPRAISAL_STATUS_LABELS, GRADE_LABELS, OFFICER_LIMIT, PRODUCT_LABELS, TEXT,
} from '../../shared/labels';
import {
  ApplicationStatusBadge, Dti, FlagChips, GradeBadge, RefusalAlert, SlaBadge, dateTime, waitedFor,
} from '../../shared/views';

const TABS: Array<{ key: CreditQueue; label: string; hint: string }> = [
  { key: 'review', label: 'To review', hint: 'Rule R5: what the decision table left to a banker' },
  { key: 'escalated', label: 'Escalated', hint: 'Above an officer’s limit, or grade D' },
  { key: 'open', label: 'Everything open', hint: 'Review, escalated and counter-offered' },
  { key: 'all', label: 'All applications', hint: 'Including the ones decided automatically' },
];

const PRODUCTS: Product[] = ['PL', 'SA', 'SL'];
const GRADES: Grade[] = ['A', 'B', 'C', 'D', 'E'];

/** Above an officer's own limit, or grade D: an officer can only escalate it. */
export const needsManager = (amount: number, grade: Grade | null): boolean =>
  amount > OFFICER_LIMIT || grade === 'D' || grade === 'E';

export function CreditQueuePage() {
  const { has } = useAuth();
  const isManager = has('credit_manager', 'admin');
  const [params, setParams] = useSearchParams();
  const queue = (params.get('queue') as CreditQueue | null) ?? (isManager ? 'escalated' : 'review');
  const product = params.get('product') as Product | null;
  const grade = params.get('grade') as Grade | null;

  const list = useApplications(queue);

  const rows = useMemo(() => {
    let data = list.data ? [...list.data] : [];
    if (product) data = data.filter((r) => r.product === product);
    if (grade) data = data.filter((r) => r.riskGrade === grade);
    data.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    return data;
  }, [list.data, product, grade]);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <div className="lf-stack">
      <PageHeader
        title="Credit queue"
        subtitle="Most applications never reach a human. What is here needed a banker, or was escalated to a manager."
      />

      <div className="tabs" role="tablist" aria-label="Credit queues">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={queue === tab.key}
            title={tab.hint}
            data-testid={`tab-${tab.key}`}
            onClick={() => set('queue', tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Card>
        <div className="filters">
          <Field label="Product">
            <Select value={product ?? ''} onChange={(e) => set('product', e.target.value)} data-testid="filter-product">
              <option value="">Every product</option>
              {PRODUCTS.map((p) => <option key={p} value={p}>{PRODUCT_LABELS[p]}</option>)}
            </Select>
          </Field>
          <Field label="Risk grade">
            <Select value={grade ?? ''} onChange={(e) => set('grade', e.target.value)} data-testid="filter-grade">
              <option value="">Every grade</option>
              {GRADES.map((g) => <option key={g} value={g}>{GRADE_LABELS[g]}</option>)}
            </Select>
          </Field>
          <span className="lf-small lf-muted">
            {list.isFetching ? 'Refreshing…' : `Oldest first · ${rows.length} application${rows.length === 1 ? '' : 's'}`}
          </span>
        </div>
      </Card>

      {list.isError && <RefusalAlert error={list.error} testId="queue-error" />}

      {list.isLoading ? (
        <Card><Spinner label="Loading the queue" /></Card>
      ) : rows.length === 0 ? (
        <Card>
          <div data-testid="queue-empty">
            <EmptyState title={TEXT.queueClear}>
              {queue === 'review'
                ? 'No application is waiting for a credit decision.'
                : queue === 'escalated'
                  ? 'Nothing has been escalated to a manager.'
                  : 'Nothing matches this filter.'}
            </EmptyState>
          </div>
        </Card>
      ) : (
        <Card flush>
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="credit-queue">
              <caption className="lf-sr-only">Loan applications waiting for a credit decision</caption>
              <thead>
                <tr>
                  <th scope="col">Application</th>
                  <th scope="col">Product</th>
                  <th scope="col" className="num">Amount</th>
                  <th scope="col" className="num">Term</th>
                  <th scope="col">Grade</th>
                  <th scope="col" className="num">Score</th>
                  <th scope="col">DTI</th>
                  <th scope="col">Why a banker sees it</th>
                  <th scope="col">Collateral</th>
                  <th scope="col">Waiting</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const manager = needsManager(row.amount, row.riskGrade);
                  return (
                    <tr key={row.id} className="queue-row" data-testid={`application-${row.id}`}>
                      <td>
                        <Link to={`/credit/${row.id}`} data-testid={`open-application-${row.id}`}>{row.id}</Link>
                        <div className="lf-small lf-muted">{row.fullName ?? row.customerId}</div>
                      </td>
                      <td>{PRODUCT_LABELS[row.product]}</td>
                      <td className="num" data-testid={`amount-${row.id}`}>{formatVND(row.amount)}</td>
                      <td className="num">{row.termMonths} mo</td>
                      <td>
                        <GradeBadge grade={row.riskGrade} />
                        {manager && (
                          <div>
                            <Badge tone="warning" data-testid={`needs-manager-${row.id}`}>Manager only</Badge>
                          </div>
                        )}
                      </td>
                      <td className="num">{row.creditScore ?? '—'}</td>
                      <td><Dti value={row.dti} /></td>
                      <td><FlagChips codes={row.reasonCodes} testId={`reasons-${row.id}`} /></td>
                      <td data-testid={`collateral-${row.id}`}>
                        {row.product === 'SL'
                          ? (row.collateralStatus
                            ? (APPRAISAL_STATUS_LABELS[row.collateralStatus as keyof typeof APPRAISAL_STATUS_LABELS] ?? row.collateralStatus)
                            : 'Declared')
                          : <span className="lf-muted">—</span>}
                      </td>
                      <td>
                        <span title={dateTime(row.createdAt)}>{waitedFor(row.createdAt)}</span>{' '}
                        <SlaBadge breached={row.slaBreached} />
                      </td>
                      <td><ApplicationStatusBadge status={row.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

export default CreditQueuePage;
