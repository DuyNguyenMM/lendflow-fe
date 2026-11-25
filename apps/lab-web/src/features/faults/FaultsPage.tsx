import { Alert, Badge, Button, Card, PageHeader, Spinner } from '@lendflow/ui';
import { Api, useFaults, useLabAction, useLabState } from '../../api/endpoints';
import { FAULT_GROUPS, faultNote } from '../../shared/labels';
import { RefusalAlert } from '../../shared/views';

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/**
 * The switchboard of design section 9. Every switch breaks one thing on purpose, so each one says
 * what it does and where it shows itself — a fault nobody can explain is a fault nobody can test.
 */
export function FaultsPage() {
  const state = useLabState();
  const faults = useFaults();
  const set = useLabAction((body: { key: string; on: boolean }, idempotencyKey) =>
    Api.setFault(body.key, body.on, idempotencyKey));
  const clear = useLabAction((_: unknown, idempotencyKey) => Api.clearFaults(idempotencyKey));

  const enabled = new Set(Object.values(faults.data?.enabled ?? {}).flat());
  const available = new Set(state.data?.availableFaults ?? faults.data?.available ?? []);
  const known = new Set(FAULT_GROUPS.flatMap((g) => g.keys));
  const ungrouped = [...available].filter((k) => !known.has(k));

  return (
    <div className="lf-stack">
      <PageHeader
        title="Faults"
        subtitle="Each switch breaks one thing across every service at once. Switching it off puts the system straight back."
        actions={
          <Button
            variant="secondary"
            loading={clear.isPending}
            disabled={enabled.size === 0}
            data-testid="clear-faults"
            onClick={() => clear.mutate({ body: null, idempotencyKey: newKey() })}
          >
            Switch everything off
          </Button>
        }
      />

      {(set.isError || clear.isError) && <RefusalAlert error={set.error ?? clear.error} testId="faults-error" />}

      {enabled.size > 0 && (
        <Alert tone="warning" title={`${enabled.size} fault${enabled.size === 1 ? '' : 's'} switched on`} data-testid="faults-on">
          <span className="chips">
            {[...enabled].map((k) => <span className="chip chip-warn" key={k}>{k}</span>)}
          </span>
          <span className="lf-muted"> The system is misbehaving on purpose until you switch them off.</span>
        </Alert>
      )}

      {faults.isLoading ? (
        <Card><Spinner label="Reading the switchboard" /></Card>
      ) : (
        FAULT_GROUPS.map((group) => (
          <Card key={group.title} title={group.title} subtitle={group.hint}>
            <div className="lf-stack">
              {group.keys.filter((k) => available.has(k)).map((key) => {
                const note = faultNote(key);
                const on = enabled.has(key);
                return (
                  <label className="fault-row" key={key} data-testid={`fault-${key}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      data-testid={`toggle-${key}`}
                      onChange={(e) => set.mutate({ body: { key, on: e.target.checked }, idempotencyKey: newKey() })}
                    />
                    <span>
                      <span className="lf-row" style={{ gap: 8 }}>
                        <strong className="lf-mono">{key}</strong>
                        {on && <Badge tone="warning">on</Badge>}
                      </span>
                      <span className="lf-small">{note.what}</span>
                      {note.where && <span className="lf-small lf-muted">{note.where}</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          </Card>
        ))
      )}

      {ungrouped.length > 0 && (
        <Card title="Other switches" subtitle="Known to the services but not yet described here.">
          <div className="lf-stack">
            {ungrouped.map((key) => (
              <label className="fault-row" key={key} data-testid={`fault-${key}`}>
                <input
                  type="checkbox"
                  checked={enabled.has(key)}
                  data-testid={`toggle-${key}`}
                  onChange={(e) => set.mutate({ body: { key, on: e.target.checked }, idempotencyKey: newKey() })}
                />
                <span><strong className="lf-mono">{key}</strong></span>
              </label>
            ))}
          </div>
        </Card>
      )}

      <Card title="Where a fault applies">
        <p className="lf-muted">
          A switch is sent to every service at once, so a fault is on across apps A, B and C or it is off everywhere.
          The state screen shows which services are carrying which switch, which is the quickest way to see that one
          of them did not get the message.
        </p>
      </Card>
    </div>
  );
}

export default FaultsPage;
