import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert, Card, EmptyState, Field, PageHeader, Select, Spinner } from '@lendflow/ui';
import { useKycQueue } from '../../api/endpoints';
import type { CaseStatus, Priority } from '../../api/types';
import { CASE_STATUS_LABELS, PRIORITY_LABELS, TEXT } from '../../shared/labels';
import {
  CaseStatusBadge, FlagChips, PriorityCell, RefusalAlert, SlaBadge, dateTime, waitedFor,
} from '../../shared/views';

const STATUSES: CaseStatus[] = ['PENDING', 'INFO_REQUESTED', 'DECIDED'];
const PRIORITIES: Priority[] = ['RED', 'YELLOW', 'GREEN'];

/** Red first, then yellow, then green; inside a colour the oldest case first. */
const ORDER: Record<Priority, number> = { RED: 0, YELLOW: 1, GREEN: 2 };

export function KycQueuePage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as CaseStatus | null) ?? 'PENDING';
  const priority = (params.get('priority') as Priority | null) ?? undefined;
  const queue = useKycQueue(status, priority);

  const rows = useMemo(() => {
    const list = queue.data ? [...queue.data] : [];
    list.sort((a, b) =>
      ORDER[a.priority] - ORDER[b.priority] || Date.parse(a.submittedAt) - Date.parse(b.submittedAt));
    return list;
  }, [queue.data]);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  const late = rows.filter((r) => r.slaBreached).length;

  return (
    <div className="lf-stack">
      <PageHeader
        title="Onboarding queue"
        subtitle="Cases arrive from the customer app by event. A blacklist match never gets here: the service refuses it."
      />
      <Card>
        <div className="filters">
          <Field label="Status">
            <Select value={status} onChange={(e) => set('status', e.target.value)} data-testid="filter-status">
              {STATUSES.map((s) => <option key={s} value={s}>{CASE_STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
          <Field label="Colour">
            <Select value={priority ?? ''} onChange={(e) => set('priority', e.target.value)} data-testid="filter-priority">
              <option value="">Every colour</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
            </Select>
          </Field>
          <div className="lf-stack-sm">
            <span className="lf-small lf-muted">
              {queue.isFetching ? 'Refreshing…' : `Refreshes every 3 seconds · ${rows.length} case${rows.length === 1 ? '' : 's'}`}
            </span>
            {late > 0 && <span className="lf-small" data-testid="late-count">{late} past the two working days</span>}
          </div>
        </div>
      </Card>

      {queue.isError && <RefusalAlert error={queue.error} testId="queue-error" />}

      {queue.isLoading ? (
        <Card><Spinner label="Loading the queue" /></Card>
      ) : rows.length === 0 ? (
        <Card>
          <div data-testid="queue-empty">
            <EmptyState title={TEXT.queueClear}>
              {status === 'PENDING'
                ? 'Nothing is waiting for a decision. New cases appear here on their own.'
                : `No case is ${CASE_STATUS_LABELS[status].toLowerCase()}.`}
            </EmptyState>
          </div>
        </Card>
      ) : (
        <Card flush>
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="kyc-queue">
              <caption className="lf-sr-only">Onboarding cases waiting for a decision</caption>
              <thead>
                <tr>
                  <th scope="col">Colour</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Face score</th>
                  <th scope="col">Why it is flagged</th>
                  <th scope="col">Rounds</th>
                  <th scope="col">Waiting</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="queue-row" data-testid={`case-${row.id}`}>
                    <td><PriorityCell priority={row.priority} /></td>
                    <td>
                      <Link to={`/kyc/${row.id}`} data-testid={`open-case-${row.id}`}>
                        {row.fullName ?? row.customerId}
                      </Link>
                      <div className="lf-small lf-muted">
                        {row.customerId}{row.phone ? ` · ${row.phone}` : ''}
                      </div>
                    </td>
                    <td className="num" data-testid={`face-${row.id}`}>{row.faceScore ?? '—'}</td>
                    <td><FlagChips codes={row.reviewFlags} testId={`flags-${row.id}`} /></td>
                    <td className="num">{row.infoRequestRounds}</td>
                    <td>
                      <span title={dateTime(row.submittedAt)}>{waitedFor(row.submittedAt)}</span>{' '}
                      <SlaBadge breached={row.slaBreached} />
                    </td>
                    <td><CaseStatusBadge status={row.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {status === 'DECIDED' && (
        <Alert tone="info" title="Where a blacklist match ends up">
          A case refused automatically for <strong>AML_BLACKLIST</strong> appears in this decided list, never in the
          pending one. It was never a banker's decision to make.
        </Alert>
      )}
    </div>
  );
}

export default KycQueuePage;
