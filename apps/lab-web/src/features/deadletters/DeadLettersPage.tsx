import { useState } from 'react';
import { Alert, Badge, Button, Card, EmptyState, Field, PageHeader, Select, Spinner } from '@lendflow/ui';
import { Api, useDeadLetters, useLabAction } from '../../api/endpoints';
import type { DeadLetter } from '../../api/types';
import { TOPICS } from '../../shared/labels';
import { RefusalAlert, clock } from '../../shared/views';

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/**
 * Messages a consumer could not handle after its three retries. Replaying one is how a tester
 * proves the message was recoverable rather than lost: fix the cause, put it back, watch the
 * journey carry on.
 */
export function DeadLettersPage() {
  const letters = useDeadLetters();
  const [topic, setTopic] = useState(TOPICS[0]);
  const [open, setOpen] = useState<number | null>(null);

  const replay = useLabAction((id: number, idempotencyKey) => Api.replay(id, idempotencyKey));
  const replayTopic = useLabAction((t: string, idempotencyKey) => Api.replayTopic(t, idempotencyKey));
  const poison = useLabAction((t: string, idempotencyKey) => Api.poison(t, idempotencyKey));

  const rows = letters.data ?? [];
  const pending = rows.filter((d) => !d.replayed);

  return (
    <div className="lf-stack">
      <PageHeader
        title="Dead letters"
        subtitle="What a consumer gave up on after retrying at 1, 5 and 30 seconds — and how to put it back."
      />

      {(replay.isError || replayTopic.isError || poison.isError) && (
        <RefusalAlert error={replay.error ?? replayTopic.error ?? poison.error} testId="dlq-error" />
      )}

      <div className="compare">
        <Card title="Replay a whole topic" subtitle="Oldest first, so the order they failed in is kept.">
          <div className="lf-stack">
            <Field label="Topic">
              <Select value={topic} onChange={(e) => setTopic(e.target.value)} data-testid="replay-topic">
                {TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </Field>
            <Button
              variant="secondary"
              loading={replayTopic.isPending}
              disabled={pending.length === 0}
              data-testid="replay-all"
              onClick={() => replayTopic.mutate({ body: topic, idempotencyKey: newKey() })}
            >
              Replay everything pending on this topic
            </Button>
            <p className="lf-small lf-muted">
              Replaying is safe: the consumers check the event id, so an event whose work already happened changes
              nothing.
            </p>
          </div>
        </Card>

        <Card title="Make one on purpose" subtitle="Puts an unreadable message on a topic, to watch it land here.">
          <div className="lf-stack">
            <Button
              variant="danger"
              loading={poison.isPending}
              data-testid="poison"
              onClick={() => poison.mutate({ body: topic, idempotencyKey: newKey() })}
            >
              Send a poison message to {topic.replace('lendflow.', '')}
            </Button>
            <p className="lf-small lf-muted">
              It is not valid JSON, so the consumer cannot read it at all. What matters is that it reaches this list
              without stopping everything behind it.
            </p>
          </div>
        </Card>
      </div>

      {letters.isLoading ? (
        <Card><Spinner label="Reading the dead-letter list" /></Card>
      ) : rows.length === 0 ? (
        <Card>
          <div data-testid="dlq-empty">
            <EmptyState title="Nothing has been dead-lettered">
              Every event the services published has been handled. Switch on <strong>poison-message</strong> or
              <strong> schema-v2-breaking</strong> to see what happens when one cannot be.
            </EmptyState>
          </div>
        </Card>
      ) : (
        <Card title={`${rows.length} message${rows.length === 1 ? '' : 's'}`} flush>
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="dlq-table">
              <thead>
                <tr><th>Seen</th><th>Topic</th><th>Event</th><th>From</th><th>Why it failed</th><th>Replayed</th><th /></tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <Row key={d.id} letter={d} open={open === d.id} onToggle={() => setOpen(open === d.id ? null : d.id)} onReplay={() => replay.mutate({ body: d.id, idempotencyKey: newKey() })} replaying={replay.isPending} />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Alert tone="info" title="How a message gets here">
        A consumer that throws is retried after 1, 5 and 30 seconds. If it still fails, the message goes to
        <strong> &lt;topic&gt;.dlq</strong> with the reason in its headers, and the partition carries on with the next
        message — one bad event never blocks the rest.
      </Alert>
    </div>
  );
}

function Row({ letter, open, onToggle, onReplay, replaying }: {
  letter: DeadLetter;
  open: boolean;
  onToggle: () => void;
  onReplay: () => void;
  replaying: boolean;
}) {
  return (
    <>
      <tr data-testid={`dlq-${letter.id}`}>
        <td>{clock(letter.seenAt)}</td>
        <td className="lf-mono lf-small">{letter.topic}</td>
        <td>
          {letter.eventType ?? <span className="lf-muted">unreadable</span>}
          {letter.customerId && <div className="lf-small lf-muted">{letter.customerId}</div>}
        </td>
        <td>{letter.producer ?? '—'}</td>
        <td className="lf-small">{letter.reason ?? '—'}</td>
        <td>
          {letter.replayed
            ? <Badge tone="info" data-testid={`replayed-${letter.id}`}>put back</Badge>
            : <Badge tone="warning">waiting</Badge>}
        </td>
        <td>
          <span className="lf-row" style={{ gap: 6 }}>
            <Button size="sm" variant="ghost" onClick={onToggle} data-testid={`message-${letter.id}`}>
              {open ? 'Hide' : 'Message'}
            </Button>
            <Button size="sm" loading={replaying} onClick={onReplay} data-testid={`replay-${letter.id}`}>
              Replay
            </Button>
          </span>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={7}>
            <pre data-testid={`message-body-${letter.id}`}>{letter.message}</pre>
          </td>
        </tr>
      )}
    </>
  );
}

export default DeadLettersPage;
