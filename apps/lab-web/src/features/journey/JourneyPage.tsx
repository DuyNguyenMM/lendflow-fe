import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Alert, Badge, Button, Card, EmptyState, Field, PageHeader, Spinner, Stat, TextInput } from '@lendflow/ui';
import { useJourney } from '../../api/endpoints';
import type { JourneyEvent } from '../../api/types';
import { RefusalAlert, DelayBadge, EventTypeBadge, clock, ms } from '../../shared/views';

/**
 * One customer's events across all three apps, in the order the Lab saw them. This is the screen
 * that answers "where did it get stuck?", which is the question a tester asks most.
 */
export function JourneyPage() {
  const [params, setParams] = useSearchParams();
  const subject = params.get('subject') ?? '';
  const [text, setText] = useState(subject);
  const [open, setOpen] = useState<string | null>(null);
  const journey = useJourney(subject);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(params);
    if (text.trim()) next.set('subject', text.trim()); else next.delete('subject');
    setParams(next, { replace: true });
  };

  return (
    <div className="lf-stack">
      <PageHeader
        title="Journey"
        subtitle="Every event of one customer, application or contract, with how long each took to arrive."
      />

      <Card>
        <form className="filters" onSubmit={submit}>
          <Field label="Customer, application or contract" hint="CUS-000001, APP-000003 or LN-2026-001003.">
            <TextInput
              data-testid="journey-subject"
              value={text}
              placeholder="CUS-000001"
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <Button type="submit" data-testid="journey-search">Show the journey</Button>
        </form>
      </Card>

      {journey.isError && <RefusalAlert error={journey.error} testId="journey-error" />}

      {!subject ? (
        <Card>
          <EmptyState title="Pick somebody to follow">
            Type a customer id and the Lab shows every event about them, whichever service published it.
          </EmptyState>
        </Card>
      ) : journey.isLoading ? (
        <Card><Spinner label="Reading the event log" /></Card>
      ) : !journey.data || journey.data.timeline.length === 0 ? (
        <Card>
          <div data-testid="journey-empty">
            <EmptyState title="No events for that id">
              Either nothing has happened to them yet, or the id is wrong. A reset clears the log as well.
            </EmptyState>
          </div>
        </Card>
      ) : (
        <>
          <div className="kpis">
            <Card><Stat label="Events" value={journey.data.events} testId="journey-events" /></Card>
            <Card><Stat label="Slower than usual" value={journey.data.slowEvents} testId="journey-slow" /></Card>
            <Card><Stat label="Dead-lettered" value={journey.data.deadLetteredEvents} testId="journey-dlq" /></Card>
            <Card><Stat label="Normal is under" value={ms(journey.data.normalDelayMs)} /></Card>
          </div>

          {journey.data.deadLetteredEvents > 0 && (
            <Alert tone="error" title="Something never arrived" data-testid="journey-has-dlq">
              One of these events was dead-lettered. The Dead letters screen is where it can be put back.
            </Alert>
          )}

          <Card title={`What happened to ${journey.data.subject ?? subject}`} flush>
            <div style={{ padding: '4px 24px 16px' }} data-testid="journey-timeline">
              {journey.data.timeline.map((event) => (
                <EventRow
                  key={event.eventId}
                  event={event}
                  normalMs={journey.data!.normalDelayMs}
                  open={open === event.eventId}
                  onToggle={() => setOpen(open === event.eventId ? null : event.eventId)}
                />
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

function EventRow({ event, normalMs, open, onToggle }: {
  event: JourneyEvent;
  normalMs: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="event-row" data-testid={`event-${event.eventType}`}>
      <span className="when">{clock(event.occurredAt)}</span>
      <div>
        <div className="lf-row" style={{ gap: 8 }}>
          <EventTypeBadge type={event.eventType} />
          {event.deadLetter && <Badge tone="danger" data-testid="event-dlq">dead-lettered</Badge>}
          {event.replayed && <Badge tone="info">replayed</Badge>}
          {event.slow && !event.deadLetter && <Badge tone="warning">slower than usual</Badge>}
        </div>
        <div className="lf-small lf-muted">
          {event.producer} → {event.consumers.length ? event.consumers.join(', ') : 'nobody'} · {event.topic} ·
          business date {event.businessDate}
        </div>
        {event.dlqReason && <div className="lf-small" style={{ color: 'var(--lf-danger)' }}>{event.dlqReason}</div>}
        {open && <pre data-testid="event-payload">{JSON.stringify(event.payload, null, 2)}</pre>}
      </div>
      <span className="lf-row" style={{ gap: 8 }}>
        <DelayBadge ms={event.delayMs} normalMs={normalMs} />
        <Button variant="ghost" size="sm" onClick={onToggle} data-testid={`payload-${event.eventId}`}>
          {open ? 'Hide' : 'Payload'}
        </Button>
      </span>
    </div>
  );
}

export default JourneyPage;
