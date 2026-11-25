import { useState } from 'react';
import { Alert, Badge, Button, Card, Modal, PageHeader, Spinner, Stat, formatDate } from '@lendflow/ui';
import { Api, useLabAction, useLabState, useLatency } from '../../api/endpoints';
import { useAuth } from '../../auth/AuthProvider';
import { faultNote } from '../../shared/labels';
import { RefusalAlert, ms } from '../../shared/views';

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const STEPS = [1, 3, 7, 30, 90];

/** Where the whole system stands, and the two controls that move it: the business date and a reset. */
export function StatePage() {
  const { signOut } = useAuth();
  const state = useLabState();
  const latency = useLatency();
  const [resetting, setResetting] = useState(false);
  const [key, setKey] = useState(newKey);

  const move = useLabAction((days: number, idempotencyKey) => Api.moveBusinessDate(days, idempotencyKey));
  const reset = useLabAction(
    (_: unknown, idempotencyKey) => Api.reset(idempotencyKey),
    () => { setResetting(false); setKey(newKey()); },
  );

  const data = state.data;
  const overall = latency.data?.overall;

  return (
    <div className="lf-stack">
      <PageHeader
        title="Where the system stands"
        subtitle="One business date for every service, every event the Lab has seen, and how long they took."
      />

      {(move.isError || reset.isError) && <RefusalAlert error={move.error ?? reset.error} testId="lab-error" />}

      {state.isLoading ? (
        <Card><Spinner label="Asking the Lab" /></Card>
      ) : !data ? (
        <RefusalAlert error={state.error} testId="state-error" />
      ) : (
        <>
          <div className="kpis">
            <Card><Stat label="Business date" value={formatDate(data.businessDate)} testId="kpi-date" /></Card>
            <Card><Stat label="Events recorded" value={data.eventsRecorded.toLocaleString('en-US')} testId="kpi-events" /></Card>
            <Card><Stat label="Dead letters" value={data.deadLetters} testId="kpi-dlq" /></Card>
            <Card><Stat label="Waiting in an outbox" value={data.pendingOutboxEvents} testId="kpi-outbox" /></Card>
            <Card>
              <Stat
                label="Event delivery p95"
                value={overall ? ms(overall.p95Ms) : '—'}
                testId="kpi-p95"
              />
              {overall && (
                <span className="lf-small lf-muted">
                  {overall.withinTarget ? 'inside' : 'over'} the {ms(latency.data!.targetP95Ms)} target, over{' '}
                  {overall.events.toLocaleString('en-US')} events
                </span>
              )}
            </Card>
          </div>

          {!data.businessDateInStep && (
            <Alert tone="warning" title="The services are not on the same date" data-testid="out-of-step">
              One of them has not caught up with the last move. It follows the next time it reads the topic; if it
              stays behind, look at the dead letters.
            </Alert>
          )}

          <Card title="The services">
            <div className="lf-table-wrap">
              <table className="lf-table" data-testid="services-table">
                <thead>
                  <tr><th>Service</th><th>Business date</th><th className="num">Outbox</th><th>Faults switched on</th><th>Address</th></tr>
                </thead>
                <tbody>
                  {data.services.map((s) => (
                    <tr key={s.service} data-testid={`service-${s.service}`}>
                      <td><strong>{s.service}</strong></td>
                      <td>
                        {formatDate(s.businessDate)}{' '}
                        {s.businessDate !== data.businessDate && <Badge tone="warning">behind</Badge>}
                      </td>
                      <td className="num">{s.pendingOutboxEvents}</td>
                      <td>
                        {s.faults.length === 0 ? <span className="lf-muted">none</span> : (
                          <span className="chips">
                            {s.faults.map((f) => (
                              <span className="chip chip-warn" key={f} title={faultNote(f).what}>{f}</span>
                            ))}
                          </span>
                        )}
                      </td>
                      <td className="lf-mono lf-small">{s.baseUrl}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="compare">
            <Card title="Move the business date" subtitle="Every service follows, and app C runs end of day once per day moved.">
              <div className="lf-stack">
                <div className="lf-row" style={{ gap: 8 }}>
                  {STEPS.map((days) => (
                    <Button
                      key={days}
                      variant="secondary"
                      loading={move.isPending}
                      data-testid={`move-${days}`}
                      onClick={() => move.mutate({ body: days, idempotencyKey: newKey() })}
                    >
                      +{days} {days === 1 ? 'day' : 'days'}
                    </Button>
                  ))}
                </div>
                {move.data && (
                  <Alert tone="success" data-testid="move-result">
                    {formatDate(move.data.previousBusinessDate)} → <strong>{formatDate(move.data.businessDate)}</strong>,{' '}
                    {move.data.daysMoved} {move.data.daysMoved === 1 ? 'day' : 'days'}.
                  </Alert>
                )}
                <p className="lf-small lf-muted">
                  The date only moves forward, and at most 400 days at a time. Nothing in the system reads the
                  machine's clock, so this is the only "today" there is.
                </p>
              </div>
            </Card>

            <Card title="Start again" subtitle="Empties the three databases and the file store, and puts the date back.">
              <div className="lf-stack">
                <Button variant="danger" data-testid="reset" onClick={() => { setResetting(true); setKey(newKey()); }}>
                  Reset the whole system
                </Button>
                {reset.data && (
                  <Alert tone="success" data-testid="reset-result">
                    Reset in {reset.data.durationMs} ms. The business date is {formatDate(reset.data.businessDate)}.
                  </Alert>
                )}
                <p className="lf-small lf-muted">
                  Every customer, application, contract and uploaded file goes. Staff accounts stay, because they
                  live in Keycloak.
                </p>
              </div>
            </Card>
          </div>

          {latency.data && (
            <Card title="How long events take" subtitle={`Target: p95 under ${ms(latency.data.targetP95Ms)}.`} flush>
              <div className="lf-table-wrap">
                <table className="lf-table" data-testid="latency-table">
                  <thead>
                    <tr><th>Event</th><th className="num">Events</th><th className="num">p50</th><th className="num">p95</th><th className="num">Worst</th><th>Target</th></tr>
                  </thead>
                  <tbody>
                    {Object.entries(latency.data.byEventType).sort((a, b) => b[1].events - a[1].events).map(([type, b]) => (
                      <tr key={type} data-testid={`latency-${type}`}>
                        <td>{type}</td>
                        <td className="num">{b.events.toLocaleString('en-US')}</td>
                        <td className="num">{ms(b.p50Ms)}</td>
                        <td className="num">{ms(b.p95Ms)}</td>
                        <td className="num">{ms(b.maxMs)}</td>
                        <td>
                          <Badge tone={b.withinTarget ? 'success' : 'warning'}>
                            {b.withinTarget ? 'inside' : 'over'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      <Modal
        open={resetting}
        title="Reset the whole system?"
        onClose={() => setResetting(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetting(false)} data-testid="reset-cancel">Back</Button>
            <Button
              variant="danger"
              loading={reset.isPending}
              data-testid="reset-confirm"
              onClick={async () => { await reset.mutateAsync({ body: null, idempotencyKey: key }); await signOut(); }}
            >
              Empty everything
            </Button>
          </>
        }
      >
        <div className="lf-stack-sm">
          <p>
            This empties the databases of apps A, B and C, clears the file store and the event log, and puts the
            business date back to where it started.
          </p>
          <p className="lf-muted">
            It cannot be undone, and anybody else signed in to the other apps will find their customer gone. You will
            be signed out afterwards.
          </p>
        </div>
      </Modal>
    </div>
  );
}

export default StatePage;
