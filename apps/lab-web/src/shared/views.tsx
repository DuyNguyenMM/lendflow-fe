import { Alert, Badge } from '@lendflow/ui';
import { ApiError } from '../api/client';
import { refusalHelp } from './labels';

/** How long an event took from publish to the Lab seeing it, against the design's two seconds. */
export function DelayBadge({ ms, normalMs }: { ms: number; normalMs: number }) {
  const tone = ms > normalMs * 10 ? 'danger' : ms > normalMs ? 'warning' : 'success';
  return <Badge tone={tone} data-testid="delay">{ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`}</Badge>;
}

export function EventTypeBadge({ type }: { type: string }) {
  const area = type.split('.')[0];
  const tone = area === 'customer' ? 'info' : area === 'loan' ? 'brand' : area === 'system' ? 'neutral' : 'success';
  return <Badge tone={tone}>{type}</Badge>;
}

export function RefusalAlert({ error, testId = 'refusal' }: { error: unknown; testId?: string }) {
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : null;
  const message = error instanceof ApiError ? error.message : (error as Error).message;
  const help = refusalHelp(code);
  return (
    <Alert tone="error" title={code ? `Refused: ${code}` : 'Refused'} data-testid={testId}>
      <span data-testid={`${testId}-message`}>{message}</span>
      {help && <> <span className="lf-muted">{help}</span></>}
    </Alert>
  );
}

export const clock = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString();
};

export const ms = (value: number) => (value < 1000 ? `${value} ms` : `${(value / 1000).toFixed(1)} s`);
