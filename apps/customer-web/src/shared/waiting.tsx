import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Syncing } from '@lendflow/ui';
import { msg } from './messages';

/**
 * How long the app waits before admitting that the bank is slow. The design's target is under two
 * seconds, and the `event-delay` fault makes it 30, so anything past 40 seconds is genuinely
 * unusual rather than the fault doing its job.
 */
export const SLOW_AFTER_SECONDS = 40;

/** True once something has been syncing without a break for {@link SLOW_AFTER_SECONDS}. */
export function useWaitedTooLong(syncing: boolean, seconds = SLOW_AFTER_SECONDS): boolean {
  const [tooLong, setTooLong] = useState(false);
  const since = useRef<number | null>(null);

  useEffect(() => {
    if (!syncing) {
      since.current = null;
      setTooLong(false);
      return undefined;
    }
    since.current ??= Date.now();
    const id = window.setInterval(() => {
      if (since.current && Date.now() - since.current >= seconds * 1000) setTooLong(true);
    }, 1000);
    return () => window.clearInterval(id);
  }, [syncing, seconds]);

  return tooLong;
}

/**
 * The waiting state in one place: the spinner while the bank answers, and after a long wait a note
 * that says so and a way to look again. Nothing here ever shows a stale value as if it were final.
 */
export function WaitingForBank({ label, syncing, onRefresh, testId = 'waiting' }: {
  label?: string;
  syncing: boolean;
  onRefresh: () => void;
  testId?: string;
}) {
  const tooLong = useWaitedTooLong(syncing);
  if (!syncing) return null;
  if (!tooLong) return <Syncing label={label} />;
  return (
    <Alert tone="warning" title={msg('SYNC_SLOW_TITLE')} data-testid={`${testId}-slow`}>
      {msg('SYNC_SLOW')}
      <Button size="sm" variant="secondary" onClick={onRefresh} data-testid={`${testId}-refresh`}>
        Check again
      </Button>
    </Alert>
  );
}
