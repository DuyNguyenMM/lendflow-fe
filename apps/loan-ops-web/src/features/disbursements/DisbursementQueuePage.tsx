import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  Alert, Badge, Button, Card, EmptyState, Field, Modal, PageHeader, RadioCards, Spinner, Textarea,
  formatVND,
} from '@lendflow/ui';
import { Api, useAction, useContracts, usePendingOrders } from '../../api/endpoints';
import { useAuth } from '../../auth/AuthProvider';
import type { ContractSummary, OrderView } from '../../api/types';
import { PRODUCT_LABELS, REJECT_REASONS, TEXT } from '../../shared/labels';
import { ContractStatusBadge, OrderStatusBadge, RefusalAlert, dateTime } from '../../shared/views';

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/**
 * The disbursement desk: signed contracts waiting for an order on the left, orders waiting for a
 * checker on the right. The maker-checker rule is the whole point of the screen, so it says who
 * raised each order and refuses to let that person approve it.
 */
export function DisbursementQueuePage() {
  const { user, has } = useAuth();
  const isMaker = has('ops_maker', 'admin');
  const isChecker = has('ops_checker', 'admin');
  const signed = useContracts('SIGNED');
  const orders = usePendingOrders();

  const [raising, setRaising] = useState<ContractSummary | null>(null);
  const [deciding, setDeciding] = useState<{ order: OrderView; action: 'approve' | 'reject' } | null>(null);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [key, setKey] = useState(newKey);

  const close = () => { setRaising(null); setDeciding(null); setNote(''); setKey(newKey()); create.reset(); decide.reset(); };

  const create = useAction(
    (body: { contractNo: string; note: string }, idempotencyKey) => Api.createOrder(body.contractNo, body.note, idempotencyKey),
    close,
  );
  const decide = useAction(
    (body: { order: OrderView; action: 'approve' | 'reject'; reason: string }, idempotencyKey) =>
      body.action === 'approve'
        ? Api.approveOrder(body.order.id, idempotencyKey)
        : Api.rejectOrder(body.order.id, body.reason, idempotencyKey),
    close,
  );

  const waiting = useMemo(() => {
    const list = signed.data ? [...signed.data] : [];
    list.sort((a, b) => (a.contractNo < b.contractNo ? -1 : 1));
    return list;
  }, [signed.data]);

  return (
    <div className="lf-stack">
      <PageHeader
        title="Disbursement"
        subtitle="One person raises the order, a different one approves it. A secured loan waits for its security first."
      />

      {(create.isError || decide.isError) && <RefusalAlert error={create.error ?? decide.error} testId="order-error" />}

      <Card title="Signed contracts waiting to be paid out" flush>
        {signed.isLoading ? (
          <div style={{ padding: 24 }}><Spinner /></div>
        ) : waiting.length === 0 ? (
          <div style={{ padding: '0 24px 20px' }} data-testid="signed-empty">
            <EmptyState title={TEXT.queueClear}>No signed contract is waiting for an order.</EmptyState>
          </div>
        ) : (
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="signed-table">
              <thead>
                <tr>
                  <th>Contract</th><th>Borrower</th><th>Product</th>
                  <th className="num">Loan amount</th><th>Collateral</th><th>Term</th><th />
                </tr>
              </thead>
              <tbody>
                {waiting.map((k) => (
                  <tr key={k.contractNo} data-testid={`signed-${k.contractNo}`}>
                    <td><Link to={`/contracts/${k.contractNo}`}>{k.contractNo}</Link></td>
                    <td>
                      {k.borrowerName ?? k.customerId}
                      {k.borrowerName && <div className="lf-small lf-muted">{k.customerId}</div>}
                    </td>
                    <td>{PRODUCT_LABELS[k.product]}</td>
                    <td className="num">{formatVND(k.principal)}</td>
                    <td data-testid={`collateral-${k.contractNo}`}>
                      {k.product === 'SL'
                        ? (k.collateralPending
                          ? <Badge tone="warning">Security not registered</Badge>
                          : <Badge tone="success">Registered</Badge>)
                        : <span className="lf-muted">—</span>}
                    </td>
                    <td>{k.termMonths} months</td>
                    <td>
                      {isMaker ? (
                        <Button size="sm" data-testid={`raise-${k.contractNo}`} onClick={() => { setRaising(k); setKey(newKey()); }}>
                          Raise an order
                        </Button>
                      ) : <span className="lf-small lf-muted">Maker only</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Orders waiting for a checker" flush>
        {orders.isLoading ? (
          <div style={{ padding: 24 }}><Spinner /></div>
        ) : (orders.data?.length ?? 0) === 0 ? (
          <div style={{ padding: '0 24px 20px' }} data-testid="orders-empty">
            <EmptyState title={TEXT.queueClear}>No order is waiting for a decision.</EmptyState>
          </div>
        ) : (
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="orders-table">
              <thead>
                <tr><th>Order</th><th>Contract</th><th className="num">Amount</th><th>Raised by</th><th>Raised</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {(orders.data ?? []).map((o) => {
                  const mine = !!user && o.maker === user.username;
                  return (
                    <tr key={o.id} data-testid={`order-${o.id}`}>
                      <td className="lf-mono">{o.id}</td>
                      <td><Link to={`/contracts/${o.contractNo}`}>{o.contractNo}</Link></td>
                      <td className="num">{formatVND(o.amount)}</td>
                      <td>
                        {o.maker ?? '—'}
                        {mine && <div><Badge tone="warning" data-testid={`your-order-${o.id}`}>You raised this</Badge></div>}
                      </td>
                      <td>{dateTime(o.createdAt)}</td>
                      <td><OrderStatusBadge status={o.status} /></td>
                      <td>
                        {isChecker ? (
                          <span className="lf-row" style={{ gap: 6 }}>
                            <Button
                              size="sm"
                              disabled={mine}
                              title={mine ? 'The person who raised an order cannot approve it' : undefined}
                              data-testid={`approve-${o.id}`}
                              onClick={() => { setDeciding({ order: o, action: 'approve' }); setKey(newKey()); }}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={mine}
                              data-testid={`reject-${o.id}`}
                              onClick={() => { setDeciding({ order: o, action: 'reject' }); setKey(newKey()); }}
                            >
                              Refuse
                            </Button>
                          </span>
                        ) : <span className="lf-small lf-muted">Checker only</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={!!raising}
        title="Raise a disbursement order"
        onClose={close}
        footer={
          <>
            <Button variant="secondary" onClick={close} data-testid="raise-cancel">Back</Button>
            <Button
              loading={create.isPending}
              data-testid="raise-confirm"
              onClick={() => { if (raising) create.mutate({ body: { contractNo: raising.contractNo, note: note.trim() }, idempotencyKey: key }); }}
            >
              Raise the order
            </Button>
          </>
        }
      >
        {raising && (
          <div className="lf-stack-sm">
            <p>
              Contract <strong>{raising.contractNo}</strong> for{' '}
              <strong>{raising.borrowerName ?? raising.customerId}</strong>, {formatVND(raising.principal)}.
            </p>
            {raising.product === 'SL' && raising.collateralPending && (
              <Alert tone="warning" title="The security is not registered yet" data-testid="pledge-warning">
                The service refuses the payout with <strong>COLLATERAL_NOT_PLEDGED</strong> until the registration is
                confirmed. Register it on the Collateral screen first.
              </Alert>
            )}
            <Field label="Note" hint="Optional. It stays on the order for the checker to read.">
              <Textarea data-testid="raise-note" value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <p className="lf-small lf-muted">
              Somebody else then approves it; you cannot approve your own order.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={!!deciding}
        title={deciding?.action === 'approve' ? 'Approve this payout' : 'Refuse this order'}
        onClose={close}
        footer={
          <>
            <Button variant="secondary" onClick={close} data-testid="decide-cancel">Back</Button>
            <Button
              variant={deciding?.action === 'reject' ? 'danger' : 'primary'}
              loading={decide.isPending}
              data-testid="decide-confirm"
              onClick={() => { if (deciding) decide.mutate({ body: { ...deciding, reason }, idempotencyKey: key }); }}
            >
              {deciding?.action === 'approve' ? 'Pay the money out' : 'Refuse the order'}
            </Button>
          </>
        }
      >
        {deciding && (
          <div className="lf-stack-sm">
            <p>
              Order <strong>{deciding.order.id}</strong> on contract <strong>{deciding.order.contractNo}</strong>,
              {' '}{formatVND(deciding.order.amount)}, raised by <strong>{deciding.order.maker}</strong>.
            </p>
            {deciding.action === 'approve' ? (
              <p className="lf-muted">
                The money goes to the customer, the contract starts running and the repayment schedule is fixed to
                today's date.
              </p>
            ) : (
              <RadioCards
                legend="Why are you refusing it?"
                name="reject-reason"
                value={reason}
                onChange={setReason}
                options={REJECT_REASONS.map((r) => ({ value: r, label: r }))}
              />
            )}
          </div>
        )}
      </Modal>

      <Card title="Already decided" subtitle="The last orders, whatever the outcome.">
        <DecidedOrders />
      </Card>
    </div>
  );
}

/** The history a checker glances at: what was paid out or refused, and by whom. */
function DecidedOrders() {
  const all = useContracts();
  const rows = (all.data ?? []).filter((k) => k.status !== 'PENDING_SIGNATURE' && k.status !== 'SIGNED');
  if (rows.length === 0) return <p className="lf-muted">Nothing has been decided yet.</p>;
  return (
    <div className="lf-table-wrap">
      <table className="lf-table" data-testid="decided-table">
        <thead>
          <tr><th>Contract</th><th>Borrower</th><th className="num">Amount</th><th>Paid out</th><th>Status</th></tr>
        </thead>
        <tbody>
          {rows.slice(0, 10).map((k) => (
            <tr key={k.contractNo}>
              <td><Link to={`/contracts/${k.contractNo}`}>{k.contractNo}</Link></td>
              <td>{k.borrowerName ?? k.customerId}</td>
              <td className="num">{formatVND(k.principal)}</td>
              <td>{k.disbursedOn ?? '—'}</td>
              <td><ContractStatusBadge status={k.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default DisbursementQueuePage;
