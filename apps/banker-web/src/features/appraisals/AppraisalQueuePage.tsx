import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Card, EmptyState, Field, PageHeader, Select, Spinner, formatDate, formatVND } from '@lendflow/ui';
import { useAppraisals } from '../../api/endpoints';
import type { AppraisalStatus } from '../../api/types';
import { APPRAISAL_STATUS_LABELS, COLLATERAL_TYPE_LABELS, TEXT } from '../../shared/labels';
import { AppraisalStatusBadge, RefusalAlert, SlaBadge, waitedFor } from '../../shared/views';

const STATUSES: AppraisalStatus[] = ['UNDER_APPRAISAL', 'APPRAISED', 'REJECTED', 'EXPIRED'];

export function AppraisalQueuePage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as AppraisalStatus | null) ?? 'UNDER_APPRAISAL';
  const list = useAppraisals(status);

  const rows = useMemo(() => {
    const data = list.data ? [...list.data] : [];
    data.sort((a, b) => Date.parse(a.createdOn) - Date.parse(b.createdOn));
    return data;
  }, [list.data]);

  const set = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('status', value); else next.delete('status');
    setParams(next, { replace: true });
  };

  return (
    <div className="lf-stack">
      <PageHeader
        title="Appraisal queue"
        subtitle="A secured application opens a job here as soon as it reaches a banker. Three working days each."
      />

      <Card>
        <div className="filters">
          <Field label="Status">
            <Select value={status} onChange={(e) => set(e.target.value)} data-testid="filter-status">
              {STATUSES.map((s) => <option key={s} value={s}>{APPRAISAL_STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
          <span className="lf-small lf-muted">
            {list.isFetching ? 'Refreshing…' : `Oldest first · ${rows.length} job${rows.length === 1 ? '' : 's'}`}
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
              {status === 'UNDER_APPRAISAL'
                ? 'No collateral is waiting to be valued.'
                : `Nothing is ${APPRAISAL_STATUS_LABELS[status].toLowerCase()}.`}
            </EmptyState>
          </div>
        </Card>
      ) : (
        <Card flush>
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="appraisal-queue">
              <caption className="lf-sr-only">Collateral waiting to be valued</caption>
              <thead>
                <tr>
                  <th scope="col">Job</th>
                  <th scope="col">Type</th>
                  <th scope="col">What it is</th>
                  <th scope="col" className="num">Declared value</th>
                  <th scope="col" className="num">Appraised</th>
                  <th scope="col">Due</th>
                  <th scope="col">Waiting</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="queue-row" data-testid={`appraisal-${row.id}`}>
                    <td>
                      <Link to={`/appraisals/${row.id}`} data-testid={`open-appraisal-${row.id}`}>{row.id}</Link>
                      <div className="lf-small lf-muted">{row.collateralId}</div>
                    </td>
                    <td>{COLLATERAL_TYPE_LABELS[row.type]}</td>
                    <td>
                      {row.description}
                      {row.manufactureYear != null && <div className="lf-small lf-muted">Made in {row.manufactureYear}</div>}
                    </td>
                    <td className="num">{formatVND(row.declaredValue)}</td>
                    <td className="num" data-testid={`value-${row.id}`}>{row.value != null ? formatVND(row.value) : '—'}</td>
                    <td>
                      {formatDate(row.dueOn)} <SlaBadge breached={row.slaBreached} what="Overdue" />
                    </td>
                    <td>{waitedFor(row.createdOn)}</td>
                    <td><AppraisalStatusBadge status={row.status} /></td>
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

export default AppraisalQueuePage;
